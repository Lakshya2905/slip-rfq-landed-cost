// Landed cost engine: the contract every eval calls.
// Rules (CLAUDE.md): plain deterministic functions, no LLM, no network.
// Every value carries provenance. Validation flags, never fixes.
// Missing required input means abstain, never a guessed default.
// Money math (spec section 11): BigInt integer cents and rates in millionths, each line rounded half-up once.

export const PROVENANCE = Object.freeze({
  QUOTE: 'from quote',
  USER: 'user assumption',
  DEFAULT: 'default (illustrative)',
  COMPUTED: 'computed',
});

/** A number with where it came from. */
export function val(value, provenance) {
  return Object.freeze({ value, provenance });
}

class NotImplemented extends Error {
  constructor(fn, slice) { super(`${fn} not implemented yet (slice ${slice})`); this.name = 'NotImplemented'; }
}

// Freight lines the buyer pays, by Incoterm (spec section 11).
const FREIGHT_NEEDED = Object.freeze({
  EXW: ['origin', 'main', 'destination'], FCA: ['main', 'destination'], FOB: ['main', 'destination'],
  CIF: ['destination'], CIP: ['destination'], DAP: [], DDP: [],
});
const BUYER_INSURES = new Set(['EXW', 'FCA', 'FOB']);
const PRICE_INCLUDES_FREIGHT = new Set(['CIF', 'CIP', 'DAP']);
const MODES = new Set(['ocean', 'air', 'truck']);
const ASSUMPTIONS = ['carryingRateAnnual', 'costOfCapitalAnnual', 'insuranceRate', 'hmfRate', 'brokerFee'];

const M = 1_000_000n;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const BIG = 1e9; // largest accepted amount, quantity or day count; keeps BigInt conversion safe
const isInt = (x) => Number.isInteger(x) && x >= 0 && x <= BIG;
const toM = (x) => BigInt(Math.round(x * 1e6)); // rate or price in millionths
const toC = (x) => BigInt(Math.round(x * 100)); // dollars to cents
const divR = (n, d) => (2n * n + d) / (2n * d); // half-up division, n >= 0 and d > 0
const money = (c) => `${(c / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${String(c % 100n).padStart(2, '0')}`;
const pct = (m) => { const f = String(m % 10000n).padStart(4, '0').replace(/0+$/, ''); return `${m / 10000n}${f ? `.${f}` : ''}%`; };
const defaultLabel = (a) => a?.provenance ?? PROVENANCE.DEFAULT;

// Only validateQuote can mark a quote rankable, so landedCost and the ranker never receive an incomplete quote.
const RANKABLE = new WeakSet();

/**
 * Check one quote against the RFQ. Slice 1 is a presence check only (spec section 11); flags arrive in slice 2.
 * Returns { ok: true, quote: RankableQuote } or { ok: false, needs: string[], flags: string[] }.
 */
export function validateQuote(quote, rfq, assumptions) {
  if (quote === null || typeof quote !== 'object') return { ok: false, needs: ['quote'], flags: [] };
  const needs = [];
  const need = (ok, path) => { if (!ok) needs.push(path); };
  const nonNeg = (x) => isNum(x) && x >= 0 && x <= BIG;
  const pos = (x) => nonNeg(x) && Math.round(x * 1e6) > 0; // above 0 after conversion to millionths
  const posInt = (x) => isInt(x) && x > 0;
  const a = assumptions ?? {};

  need(posInt(rfq?.needQty), 'rfq.needQty');
  if (rfq?.annualQty != null) need(posInt(rfq.annualQty), 'rfq.annualQty');
  if (!quote.currency) needs.push('currency');
  else if (quote.currency !== 'USD') need(pos(a.fx?.[quote.currency]), `fx.${quote.currency}`);
  const incoterm = quote.incoterm;
  const known = Object.hasOwn(FREIGHT_NEEDED, incoterm ?? '');
  need(known, 'incoterm');
  need(MODES.has(quote.mode), 'mode');
  const breaksOk = Array.isArray(quote.priceBreaks) && quote.priceBreaks.length > 0
    && quote.priceBreaks.every((b) => isInt(b?.minQty) && pos(b?.unitPrice));
  need(breaksOk, 'priceBreaks');
  need(posInt(quote.moq), 'moq');
  need(posInt(quote.packMultiple), 'packMultiple');
  need(nonNeg(quote.leadTimeDays), 'leadTimeDays');
  need(isInt(quote.transitDays), 'transitDays');
  if (known) for (const k of FREIGHT_NEEDED[incoterm]) need(nonNeg(quote.freight?.[k]), `freight.${k}`);
  if (known && incoterm !== 'DDP' && !quote.usmcaQualifies) {
    if (quote.dutyRate == null) needs.push('dutyRate');
    else { need(nonNeg(quote.dutyRate.mfn), 'dutyRate.mfn'); need(nonNeg(quote.dutyRate.additional), 'dutyRate.additional'); }
  }
  if (PRICE_INCLUDES_FREIGHT.has(incoterm)) need(nonNeg(quote.intlFreightInsuranceInPrice), 'intlFreightInsuranceInPrice');
  need(nonNeg(quote.nre), 'nre');
  if (pos(quote.nre)) need(posInt(quote.nreAmortizationQty), 'nreAmortizationQty');
  need(nonNeg(quote.depositPct) && quote.depositPct <= 1, 'depositPct');
  need(isInt(quote.daysPaidEarly), 'daysPaidEarly');
  for (const k of ASSUMPTIONS) need(nonNeg(a[k]?.value), `assumptions.${k}`);
  need(nonNeg(a.mpf?.rate) && nonNeg(a.mpf?.min) && nonNeg(a.mpf?.max) && a.mpf.min <= a.mpf.max, 'assumptions.mpf');

  if (!needs.length) {
    const c = compute(quote, rfq, a);
    if (!c.brk) needs.push('priceBreaks'); // order qty is below every price break
    else if (c.cv < 0n) needs.push('intlFreightInsuranceInPrice'); // customs value below 0
  }
  if (needs.length) return { ok: false, needs, flags: [] };
  let rankable;
  try { rankable = Object.freeze(structuredClone(quote)); } catch { return { ok: false, needs: ['quote'], flags: [] }; } // e.g. a function-valued field
  RANKABLE.add(rankable);
  return { ok: true, quote: rankable };
}

// All the math for one complete quote, as BigInt cents. Internal: callers outside go through validateQuote.
function compute(q, rfq, a) {
  const inc = q.incoterm, ddp = inc === 'DDP', usmca = !!q.usmcaQualifies;
  const fx = q.currency === 'USD' ? 1 : a.fx[q.currency];
  const fxM = toM(fx);
  const need = BigInt(rfq.needQty), pack = BigInt(q.packMultiple);
  let Q = need > BigInt(q.moq) ? need : BigInt(q.moq);
  Q = ((Q + pack - 1n) / pack) * pack;
  const brk = [...q.priceBreaks].sort((x, y) => x.minQty - y.minQty).filter((b) => BigInt(b.minQty) <= Q).at(-1);
  if (!brk) return { brk };
  const upM = toM(brk.unitPrice);
  const G = divR(upM * Q * 100n, fxM);
  const fNeeded = FREIGHT_NEEDED[inc];
  const F = fNeeded.reduce((s, k) => s + toC(q.freight[k]), 0n);
  const fIgnored = Object.keys(q.freight ?? {}).filter((k) => !fNeeded.includes(k) && q.freight[k]);
  const insM = toM(a.insuranceRate.value);
  const I = BUYER_INSURES.has(inc) ? divR(insM * (G + F), M) : 0n;
  const nreM = toM(q.nre);
  const nreTotal = q.nre > 0 ? divR(nreM * 100n, fxM) : 0n;
  let N = q.nre > 0 ? divR(nreM * 100n * Q, fxM * BigInt(q.nreAmortizationQty)) : 0n;
  const capped = N > nreTotal;
  if (capped) N = nreTotal;
  const ded = PRICE_INCLUDES_FREIGHT.has(inc) ? divR(toM(q.intlFreightInsuranceInPrice) * 100n, fxM) : 0n;
  const cv = G - ded + (ddp ? 0n : N);
  const noDuty = ddp || usmca;
  const mfnM = noDuty ? 0n : toM(q.dutyRate.mfn), addM = noDuty ? 0n : toM(q.dutyRate.additional);
  const D = noDuty || cv < 0n ? 0n : divR(cv * (mfnM + addM), M);
  const dMfn = noDuty || cv < 0n ? 0n : divR(cv * mfnM, M);
  const mpfM = toM(a.mpf.rate), mpfMin = toC(a.mpf.min), mpfMax = toC(a.mpf.max);
  let MPF = 0n;
  if (!noDuty && cv >= 0n) { MPF = divR(cv * mpfM, M); MPF = MPF < mpfMin ? mpfMin : MPF > mpfMax ? mpfMax : MPF; }
  const hmfM = toM(a.hmfRate.value);
  const HMF = !ddp && q.mode === 'ocean' && cv >= 0n ? divR(cv * hmfM, M) : 0n;
  const B = ddp ? 0n : toC(a.brokerFee.value);
  const depM = toM(q.depositPct), cocM = toM(a.costOfCapitalAnnual.value), days = BigInt(q.daysPaidEarly);
  const P = divR(depM * G * cocM * days, M * M * 365n);
  const carM = toM(a.carryingRateAnnual.value), transit = BigInt(q.transitDays);
  const C = divR((G + F + D) * carM * transit, M * 365n);
  const total = G + F + I + D + MPF + HMF + B + N + P + C;
  const unit = divR(total * 100n, Q); // ten-thousandths of a dollar
  const sticker = divR(upM * 10000n, fxM);
  const annual = rfq.annualQty;
  const memo = Q === need ? 0n : !(isNum(annual) && annual > 0) ? null
    : divR((Q - need) * total * carM * need, Q * M * BigInt(annual));
  return { brk, fx, fxM, upM, Q, need, G, F, fNeeded, fIgnored, I, insM, nreTotal, N, capped, ded, cv, mfnM, addM, D, dMfn,
    mpfM, mpfMin, mpfMax, MPF, hmfM, HMF, B, depM, cocM, days, P, carM, transit, C, total, unit, sticker, memo, ddp, usmca };
}

const dollars4 = (tenK) => Number(tenK) / 10000;

/**
 * Landed cost for one RankableQuote (only validateQuote makes one).
 * Returns { orderQty, unitLanded, totalLanded, lines, memo, flags }.
 * lines: always 10, each { name, amount, provenance, inputs: [{ name, value, provenance }], formula, note? }; Duty also has detail { mfn, additional }.
 * memo: always one entry [{ name: 'Excess MOQ carrying', amount, provenance, inputs, formula, note }]; amount is 0 when order qty equals need.
 * Units (spec section 11): amount, totalLanded and memo amount are integer cents (memo amount is null when annual qty is blank).
 * unitLanded is dollars at 4 decimals from integer math. unitSticker (dollars, 4 decimals) is on compare()'s ranked entries.
 */
export function landedCost(rankableQuote, rfq, assumptions) {
  if (!RANKABLE.has(rankableQuote)) throw new TypeError('landedCost needs a RankableQuote from validateQuote');
  const q = rankableQuote, a = assumptions, c = compute(q, rfq, a);
  const Pq = PROVENANCE.QUOTE, Pu = PROVENANCE.USER;
  const inp = (name, value, provenance) => ({ name, value, provenance });
  const fxIn = q.currency === 'USD' ? [] : [inp(`FX ${q.currency} per USD`, c.fx, Pu)];
  const cvText = money(c.cv);
  const cvIn = [inp('customs value (cents)', Number(c.cv), PROVENANCE.COMPUTED)];
  const line = (name, amount, inputs, formula, note) => ({ name, amount: Number(amount), provenance: PROVENANCE.COMPUTED, inputs, formula, ...(note ? { note } : {}) });
  const why = c.ddp ? 'DDP, supplier pays it' : c.usmca ? 'USMCA qualifies' : null;
  const oceanHmf = !c.ddp && q.mode === 'ocean';

  const lines = [
    line('Goods', c.G, [inp('unit price', c.brk.unitPrice, Pq), inp('order qty', Number(c.Q), PROVENANCE.COMPUTED), inp('currency', q.currency, Pq), ...fxIn],
      `${c.brk.unitPrice} ${q.currency} x ${c.Q}${q.currency === 'USD' ? '' : ` / ${c.fx} ${q.currency} per USD`}`),
    line('Freight', c.F, c.fNeeded.map((k) => inp(`freight ${k}`, q.freight[k], Pu)),
      c.fNeeded.length ? c.fNeeded.map((k) => `${k} ${money(toC(q.freight[k]))}`).join(' + ') : `0 (${q.incoterm}, supplier delivers)`,
      c.fIgnored.length ? `not added, ${q.incoterm} does not need: ${c.fIgnored.join(', ')}` : c.fNeeded.length ? null : `${q.incoterm}: buyer pays no freight`),
    line('Insurance', c.I, [inp('insurance rate', a.insuranceRate.value, defaultLabel(a.insuranceRate))],
      BUYER_INSURES.has(q.incoterm) ? `${pct(c.insM)} x (${money(c.G)} + ${money(c.F)})` : `0 (${q.incoterm} includes insurance)`,
      BUYER_INSURES.has(q.incoterm) ? null : `${q.incoterm}: seller carries transit risk`),
    { ...line('Duty', c.D, why ? [] : [...cvIn, inp('MFN rate', q.dutyRate.mfn, Pu), inp('additional rate', q.dutyRate.additional, Pu)],
      why ? `0 (${why})` : `${cvText} x (${pct(c.mfnM)} + ${pct(c.addM)})`, why), detail: { mfn: Number(c.dMfn), additional: Number(c.D - c.dMfn) } },
    line('MPF', c.MPF, why ? [] : [...cvIn, inp('MPF rate', a.mpf.rate, defaultLabel(a.mpf)), inp('MPF min', a.mpf.min, defaultLabel(a.mpf)), inp('MPF max', a.mpf.max, defaultLabel(a.mpf))],
      why ? `0 (${why})` : `${pct(c.mpfM)} x ${cvText}, kept between ${money(c.mpfMin)} and ${money(c.mpfMax)}`, why),
    line('HMF', c.HMF, oceanHmf ? [...cvIn, inp('HMF rate', a.hmfRate.value, defaultLabel(a.hmfRate))] : [inp('mode', q.mode, Pq)],
      oceanHmf ? `${pct(c.hmfM)} x ${cvText}` : `0 (${c.ddp ? 'DDP' : 'ocean only'})`, c.ddp ? 'DDP, supplier pays it' : oceanHmf ? null : `${q.mode}: HMF is ocean only`),
    line('Broker fee', c.B, c.ddp ? [] : [inp('broker fee', a.brokerFee.value, defaultLabel(a.brokerFee))],
      c.ddp ? '0 (DDP, supplier clears customs)' : `flat ${money(c.B)}`, c.ddp ? 'DDP, supplier clears customs' : null),
    line('Tooling / NRE', c.N, q.nre > 0 ? [inp('NRE', q.nre, Pq), inp('amortization qty', q.nreAmortizationQty, Pq), inp('order qty', Number(c.Q), PROVENANCE.COMPUTED), ...fxIn] : [inp('NRE', q.nre, Pq)],
      q.nre > 0 ? `${money(c.nreTotal)} / ${q.nreAmortizationQty} x ${c.Q}${c.capped ? ', capped at the NRE total' : ''}` : '0 (no tooling charge)',
      q.nre > 0 ? (c.ddp ? null : 'also added to customs value') : 'no tooling charge'),
    line('Payment terms', c.P, [inp('deposit', q.depositPct, Pq), inp('days paid early', q.daysPaidEarly, Pq), inp('cost of capital', a.costOfCapitalAnnual.value, defaultLabel(a.costOfCapitalAnnual))],
      `${pct(c.depM)} x ${money(c.G)} x ${pct(c.cocM)} x ${c.days} / 365`, c.P ? null : 'no deposit paid early'),
    line('In-transit carrying', c.C, [inp('transit days', q.transitDays, Pq), inp('carrying rate', a.carryingRateAnnual.value, defaultLabel(a.carryingRateAnnual))],
      `(${money(c.G)} + ${money(c.F)} + ${money(c.D)}) x ${pct(c.carM)} x ${c.transit} / 365`),
  ];

  const memo = [{
    name: 'Excess MOQ carrying', amount: c.memo === null ? null : Number(c.memo), provenance: PROVENANCE.COMPUTED,
    inputs: [inp('need qty', rfq.needQty, Pu), inp('annual qty', rfq.annualQty ?? null, Pu), inp('carrying rate', a.carryingRateAnnual.value, defaultLabel(a.carryingRateAnnual))],
    formula: `(${c.Q} - ${c.need}) x (${money(c.total)} / ${c.Q}) x ${pct(c.carM)} x months / 12, months = ${c.need} / (annual qty / 12)`,
    note: c.Q === c.need ? 'order qty equals need, no excess units' : c.memo === null ? 'annual qty is blank, so months to consume is unknown' : 'assumes steady annual demand; outside the landed total',
  }];
  return { orderQty: Number(c.Q), unitLanded: dollars4(c.unit), totalLanded: Number(c.total), lines, memo, flags: [] };
}

// Rank 1 is the lowest. Equal values share a rank and the next rank is skipped (1, 1, 3).
function rankBy(items, cmp) {
  return new Map(items.map((x) => [x.id, 1 + items.filter((y) => cmp(y, x) < 0).length]));
}
const sign = (d) => (d < 0n ? -1 : d > 0n ? 1 : 0);

/**
 * Compare every quote for one RFQ line.
 * Returns { ranked: [{ id, unitLanded, unitSticker, landedRank, stickerRank }],
 *           abstained: [{ id, needs }], flags: { [quoteId]: string[] }, results: { [quoteId]: landedCost output } }.
 * Abstained quotes have no entry in results and are never ranked. Ranking compares exact cost per unit, not rounded values.
 */
export function compare(rfq, quotes, assumptions) {
  const results = {}, abstained = [], flags = {}, valid = [];
  for (const q of quotes) {
    const id = q?.id ?? '(no id)';
    flags[id] = [];
    const v = validateQuote(q, rfq, assumptions);
    if (!v.ok) { abstained.push({ id, needs: v.needs }); continue; }
    results[q.id] = landedCost(v.quote, rfq, assumptions);
    valid.push({ id: q.id, c: compute(v.quote, rfq, assumptions) });
  }
  const landed = rankBy(valid, (x, y) => sign(x.c.total * y.c.Q - y.c.total * x.c.Q));
  const sticker = rankBy(valid, (x, y) => sign(x.c.upM * y.c.fxM - y.c.upM * x.c.fxM));
  const ranked = valid
    .map(({ id, c }) => ({ id, unitLanded: dollars4(c.unit), unitSticker: dollars4(c.sticker), landedRank: landed.get(id), stickerRank: sticker.get(id) }))
    .sort((x, y) => x.landedRank - y.landedRank || x.id.localeCompare(y.id));
  return { ranked, abstained, flags, results };
}

/**
 * Slice 6. Human approval. Only this creates an ApprovedComparison.
 * decision = { reviewer, reasonCode, awardQuoteId, acknowledgedFlags: string[] }
 */
export function approve(comparison, decision) { throw new NotImplemented('approve', 6); }

/** Slice 6. Exits by contract: accepts only an ApprovedComparison, else throws. */
export function exportCsv(approvedComparison) { throw new NotImplemented('exportCsv', 6); }

/** Slice 3. Append-only ledger: append(event) and entries() only; no update, no delete. */
export function createLedger() { throw new NotImplemented('createLedger', 3); }
