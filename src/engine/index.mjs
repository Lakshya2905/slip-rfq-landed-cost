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

/** A deliberate refusal (spec section 11, slice 2). code is a short constant such as NOT_APPROVED. */
export class Refusal extends Error {
  constructor(code, message) { super(message); this.name = 'Refusal'; this.code = code; }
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
// Assumption labels are one of the four values; extra advice such as "verify with broker" becomes a note (spec section 11).
const ALLOWED = new Set(Object.values(PROVENANCE));
const defaultLabel = (a) => (ALLOWED.has(a?.provenance) ? a.provenance : String(a?.provenance ?? '').startsWith('default') || a?.provenance == null ? PROVENANCE.DEFAULT : PROVENANCE.USER);
const adviceNote = (a) => (/verify with broker/.test(String(a?.provenance ?? '')) ? 'verify with broker' : null);
const FREIGHT_KEYS = new Set(['origin', 'main', 'destination']);

// Dates: YYYY-MM-DD that round-trip as a real calendar day, as a whole UTC day number. The engine never reads the clock.
function dayNumber(text) {
  const m = typeof text === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const dim = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  if (!dim || d < 1 || d > dim) return null;
  return Date.UTC(y, mo - 1, d) / 86_400_000;
}
const COMPARISONS = new WeakSet(); // only compare() output
const APPROVED = new WeakSet(); // only approve() output (slice 6)
const deepFreeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); } return o; };

// Only validateQuote can mark a quote rankable, so landedCost and the ranker never receive an incomplete quote.
const RANKABLE = new WeakSet();

/**
 * Check one quote against the RFQ: required fields, whole numbers, allow-lists and real dates (spec section 11). Flags come from quoteFlags().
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
  const cur = quote.currency;
  if (typeof cur !== 'string' || !/^[A-Z]{3}$/.test(cur)) needs.push('currency'); // never echo odd text
  else if (cur !== 'USD' && !(Object.hasOwn(a.fx ?? {}, cur) && pos(a.fx[cur]))) needs.push('currency', `fx.${cur}`);
  const incoterm = quote.incoterm;
  const known = Object.hasOwn(FREIGHT_NEEDED, incoterm ?? '');
  need(known, 'incoterm');
  need(MODES.has(quote.mode), 'mode');
  const breaksOk = Array.isArray(quote.priceBreaks) && quote.priceBreaks.length > 0
    && quote.priceBreaks.every((b) => isInt(b?.minQty) && pos(b?.unitPrice));
  need(breaksOk, 'priceBreaks');
  need(posInt(quote.moq), 'moq');
  need(posInt(quote.packMultiple), 'packMultiple');
  need(isInt(quote.leadTimeDays), 'leadTimeDays');
  if (quote.freight != null && (typeof quote.freight !== 'object' || Object.keys(quote.freight).some((k) => !FREIGHT_KEYS.has(k)))) needs.push('freight');
  if (quote.validUntil != null && quote.validUntil !== '' && dayNumber(quote.validUntil) === null) needs.push('validUntil');
  need(isInt(quote.transitDays), 'transitDays');
  if (known && !needs.includes('freight')) for (const k of FREIGHT_NEEDED[incoterm]) need(nonNeg(quote.freight?.[k]), `freight.${k}`);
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
 * Returns { orderQty, unitLanded, totalLanded, lines, memo }. Flags live on compare() output only.
 * lines: always 10, each { name, amount, provenance, inputs: [{ name, value, provenance }], formula, note? }; Duty also has detail { mfn, additional }.
 * memo: always one entry [{ name: 'Excess MOQ carrying', amount, provenance, inputs, formula, note }]; amount is 0 when order qty equals need.
 * Units (spec section 11): amount, totalLanded and memo amount are integer cents (memo amount is null when annual qty is blank).
 * unitLanded is dollars at 4 decimals from integer math. unitSticker (dollars, 4 decimals) is on compare()'s ranked entries.
 */
export function landedCost(rankableQuote, rfq, assumptions) {
  if (!RANKABLE.has(rankableQuote)) throw new TypeError('landedCost needs a RankableQuote from validateQuote');
  const q = rankableQuote, a = assumptions, c = compute(q, rfq, a);
  const Pq = PROVENANCE.QUOTE, Pu = PROVENANCE.USER;
  const inp = (name, value, provenance, note) => ({ name, value, provenance, ...(note ? { note } : {}) });
  const asm = (name, x, value = x.value) => inp(name, value, defaultLabel(x), adviceNote(x));
  const zeroIn = c.ddp ? [inp('incoterm', 'DDP', Pq)] : c.usmca ? [inp('USMCA qualifies', true, Pq)] : [];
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
    line('Insurance', c.I, [asm('insurance rate', a.insuranceRate)],
      BUYER_INSURES.has(q.incoterm) ? `${pct(c.insM)} x (${money(c.G)} + ${money(c.F)})` : `0 (${q.incoterm} includes insurance)`,
      BUYER_INSURES.has(q.incoterm) ? null : `${q.incoterm}: seller carries transit risk`),
    { ...line('Duty', c.D, why ? zeroIn : [...cvIn, inp('MFN rate', q.dutyRate.mfn, Pu), inp('additional rate', q.dutyRate.additional, Pu)],
      why ? `0 (${why})` : `${cvText} x (${pct(c.mfnM)} + ${pct(c.addM)})`, why), detail: { mfn: Number(c.dMfn), additional: Number(c.D - c.dMfn) } },
    line('MPF', c.MPF, why ? zeroIn : [...cvIn, asm('MPF rate', a.mpf, a.mpf.rate), asm('MPF min', a.mpf, a.mpf.min), asm('MPF max', a.mpf, a.mpf.max)],
      why ? `0 (${why})` : `${pct(c.mpfM)} x ${cvText}, kept between ${money(c.mpfMin)} and ${money(c.mpfMax)}`, why),
    line('HMF', c.HMF, oceanHmf ? [...cvIn, asm('HMF rate', a.hmfRate)] : [inp('mode', q.mode, Pq)],
      oceanHmf ? `${pct(c.hmfM)} x ${cvText}` : `0 (${c.ddp ? 'DDP' : 'ocean only'})`, c.ddp ? 'DDP, supplier pays it' : oceanHmf ? null : `${q.mode}: HMF is ocean only`),
    line('Broker fee', c.B, c.ddp ? zeroIn : [asm('broker fee', a.brokerFee)],
      c.ddp ? '0 (DDP, supplier clears customs)' : `flat ${money(c.B)}`, c.ddp ? 'DDP, supplier clears customs' : null),
    line('Tooling / NRE', c.N, q.nre > 0 ? [inp('NRE', q.nre, Pq), inp('amortization qty', q.nreAmortizationQty, Pq), inp('order qty', Number(c.Q), PROVENANCE.COMPUTED), ...fxIn] : [inp('NRE', q.nre, Pq)],
      q.nre > 0 ? `${money(c.nreTotal)} / ${q.nreAmortizationQty} x ${c.Q}${c.capped ? ', capped at the NRE total' : ''}` : '0 (no tooling charge)',
      q.nre > 0 ? (c.ddp ? null : 'also added to customs value') : 'no tooling charge'),
    line('Payment terms', c.P, [inp('deposit', q.depositPct, Pq), inp('days paid early', q.daysPaidEarly, Pq), asm('cost of capital', a.costOfCapitalAnnual)],
      `${pct(c.depM)} x ${money(c.G)} x ${pct(c.cocM)} x ${c.days} / 365`, c.P ? null : 'no deposit paid early'),
    line('In-transit carrying', c.C, [inp('transit days', q.transitDays, Pq), asm('carrying rate', a.carryingRateAnnual)],
      `(${money(c.G)} + ${money(c.F)} + ${money(c.D)}) x ${pct(c.carM)} x ${c.transit} / 365`),
  ];

  const memo = [{
    name: 'Excess MOQ carrying', amount: c.memo === null ? null : Number(c.memo), provenance: PROVENANCE.COMPUTED,
    inputs: [inp('need qty', rfq.needQty, Pu), inp('annual qty', rfq.annualQty ?? null, Pu), asm('carrying rate', a.carryingRateAnnual)],
    formula: `(${c.Q} - ${c.need}) x (${money(c.total)} / ${c.Q}) x ${pct(c.carM)} x months / 12, months = ${c.need} / (annual qty / 12)`,
    note: c.Q === c.need ? 'order qty equals need, no excess units' : c.memo === null ? 'annual qty is blank, so months to consume is unknown' : 'assumes steady annual demand; outside the landed total',
  }];
  return { orderQty: Number(c.Q), unitLanded: dollars4(c.unit), totalLanded: Number(c.total), lines, memo };
}

// Rank 1 is the lowest. Equal values share a rank and the next rank is skipped (1, 1, 3).
function rankBy(items, cmp) {
  return new Map(items.map((x) => [x.id, 1 + items.filter((y) => cmp(y, x) < 0).length]));
}
const sign = (d) => (d < 0n ? -1 : d > 0n ? 1 : 0);

// Flags for one ranked quote. Reads inputs and the computed numbers; returns text only and never changes a number.
function quoteFlags(q, c, rfq, a, dates) {
  const out = [];
  const add = (name, note) => out.push([name, note]);
  if (c.ddp) add('DDP CHECK', 'DDP: supplier pays freight, duty and fees. Confirm the price includes current duties, who is importer of record, and that no tariff surcharge clause can be added later.');
  if (q.moq > 2 * rfq.needQty) add('EXCESS MOQ', `MOQ ${q.moq} is more than 2x need ${rfq.needQty}. ` + (c.memo === null ? 'Carrying cost of the extra units needs annual qty.' : `Carrying the extra units costs about ${money(c.memo)} (memo, outside the landed total).`));
  if (q.currency !== 'USD') add('FX EXPOSURE', `Priced in ${q.currency} at ${c.fx} per USD (user assumption). A rate change moves this quote only.`);
  if (c.usmca) add('USMCA CHECK', 'USMCA qualifies is ticked, so duty and MPF are 0. Confirm a valid certification of origin before relying on it.');
  if (['FOB', 'CIF'].includes(q.incoterm) && q.mode !== 'ocean') add('MODE MISMATCH', `${q.incoterm} is a sea term but mode is ${q.mode}. FCA or CIP usually fits; confirm with the supplier.`);
  const conflicts = [];
  if (!PRICE_INCLUDES_FREIGHT.has(q.incoterm) && q.intlFreightInsuranceInPrice) conflicts.push(`freight and insurance in price is entered on a ${q.incoterm} quote and is not deducted`);
  if (c.fIgnored.length) conflicts.push(`freight ${c.fIgnored.join(', ')} entered but ${q.incoterm} does not need it, not added`);
  if ((c.ddp || c.usmca) && q.dutyRate != null) conflicts.push(`a duty rate is entered but ${c.ddp ? 'DDP' : 'USMCA qualifies'} sets duty to 0, not used`);
  if (conflicts.length) add('INPUT CONFLICT', `${conflicts.join('; ')}.`);
  if (dates.today !== null) {
    const until = dayNumber(q.validUntil);
    if (until === null) add('VALIDITY UNKNOWN', 'No quote validity date. Ask the supplier how long the price holds.');
    else if (until < dates.today) add('EXPIRED', `Valid until ${q.validUntil}, before the decision date ${rfq.today} (user assumption). Acknowledge before approval.`);
    if (dates.needBy !== null && dates.today + q.leadTimeDays + q.transitDays > dates.needBy) {
      add('LATE RISK', `Decision date ${rfq.today} (user assumption) + lead ${q.leadTimeDays} + transit ${q.transitDays} days lands after need-by ${rfq.needBy}.`);
    }
  }
  return out;
}

/**
 * Compare every quote for one RFQ line.
 * Returns { ranked: [{ id, unitLanded, unitSticker, landedRank, stickerRank }], abstained: [{ id, needs }],
 *           flags: { [quoteId]: string[], _rfq: string[] }, flagNotes: { [quoteId]: { [flag]: text } }, results: { [quoteId]: landedCost output } }.
 * Abstained quotes have no entry in results, are never ranked and carry only NEEDS INPUT. Ranking compares exact cost per unit.
 * The output is frozen and branded; only this output can be passed to approve().
 */
export function compare(rfq, quotes, assumptions) {
  return rankStage(costStage(validateStage(ingestStage(rfq, quotes, assumptions))));
}

// ---------- Slice 4: compare() as four stages (spec section 11, slice 4 rules) ----------
// Each stage takes and returns internal state; only the pipeline driver hashes views between stages.
function ingestStage(rfq, quotes, assumptions) { return { rfq, quotes, assumptions }; }
function validateStage(s) {
  const { rfq, quotes, assumptions } = s;
  const today = dayNumber(rfq?.today), needBy = dayNumber(rfq?.needBy);
  const entries = [], abstained = [], seen = new Set();
  for (const q of quotes) {
    const id = q?.id;
    if (typeof id !== 'string' || id === '' || id === '_rfq' || seen.has(id)) { abstained.push({ id: null, needs: ['id'] }); entries.push({ kind: 'reject' }); continue; }
    seen.add(id);
    const v = validateQuote(q, rfq, assumptions);
    if (!v.ok) { abstained.push({ id, needs: v.needs }); entries.push({ kind: 'abstain', id, needs: v.needs }); continue; }
    entries.push({ kind: 'valid', id, quote: v.quote });
  }
  return { ...s, today, needBy, entries, abstained };
}
function costStage(s) {
  const results = Object.create(null);
  const entries = s.entries.map((e) => {
    if (e.kind !== 'valid') return e;
    const c = compute(e.quote, s.rfq, s.assumptions);
    results[e.id] = landedCost(e.quote, s.rfq, s.assumptions);
    return { ...e, c };
  });
  return { ...s, entries, results };
}
function rankStage(s) {
  const { rfq, assumptions, today, needBy, abstained, results } = s;
  const flags = Object.create(null), flagNotes = Object.create(null), valid = [];
  for (const e of s.entries) { // input order, so flags keys keep compare()'s insertion order
    if (e.kind === 'abstain') {
      flags[e.id] = ['NEEDS INPUT'];
      flagNotes[e.id] = { 'NEEDS INPUT': `Not ranked. Needs: ${e.needs.join(', ')}.` };
    } else if (e.kind === 'valid') {
      const f = quoteFlags(e.quote, e.c, rfq, assumptions, { today, needBy });
      flags[e.id] = f.map(([name]) => name);
      flagNotes[e.id] = Object.fromEntries(f);
      valid.push({ id: e.id, c: e.c });
    }
  }
  const landed = rankBy(valid, (x, y) => sign(x.c.total * y.c.Q - y.c.total * x.c.Q));
  const sticker = rankBy(valid, (x, y) => sign(x.c.upM * y.c.fxM - y.c.upM * x.c.fxM));
  const ranked = valid
    .map(({ id, c }) => ({ id, unitLanded: dollars4(c.unit), unitSticker: dollars4(c.sticker), landedRank: landed.get(id), stickerRank: sticker.get(id) }))
    .sort((x, y) => x.landedRank - y.landedRank || x.id.localeCompare(y.id));
  const rfqFlags = [], rfqNotes = {};
  if (ranked.length === 1) { rfqFlags.push('SINGLE VALID QUOTE'); rfqNotes['SINGLE VALID QUOTE'] = 'Only one quote ranks, so there is no real comparison.'; }
  if (ranked.length === 0) { rfqFlags.push('NO VALID QUOTE'); rfqNotes['NO VALID QUOTE'] = 'No quote has every required input.'; }
  const badDates = [today === null && 'rfq.today', needBy === null && 'rfq.needBy'].filter(Boolean);
  if (badDates.length) { rfqFlags.push('DATE CHECKS SKIPPED'); rfqNotes['DATE CHECKS SKIPPED'] = `Missing or not a real date: ${badDates.join(', ')}. Expiry and late checks were not run.`; }
  flags._rfq = rfqFlags; flagNotes._rfq = rfqNotes;
  const out = deepFreeze({ ranked, abstained, flags, flagNotes, results });
  COMPARISONS.add(out);
  return out;
}

/**
 * Human approval. Slice 2 builds the refusals only (spec section 11); the success path lands in slice 6.
 * decision = { reviewer, reasonCode, awardQuoteId, acknowledgedFlags: string[] }
 */
export function approve(comparison, decision) {
  if (!COMPARISONS.has(comparison)) throw new Refusal('NOT_A_COMPARISON', 'approve needs the output of compare()');
  if (decision === null || typeof decision !== 'object') throw new Refusal('BAD_DECISION', 'decision must be an object');
  const { reviewer, reasonCode, awardQuoteId, acknowledgedFlags } = decision;
  if (typeof reviewer !== 'string' || reviewer.trim() === '') throw new Refusal('MISSING_REVIEWER', 'a reviewer name is required');
  if (typeof reasonCode !== 'string' || !/^[A-Z_]{1,40}$/.test(reasonCode)) throw new Refusal('BAD_REASON_CODE', 'reason code must be 1 to 40 capital letters or underscores');
  if (!comparison.ranked.some((x) => x.id === awardQuoteId)) throw new Refusal('AWARD_NOT_RANKED', 'the awarded quote must be ranked');
  if (!Array.isArray(acknowledgedFlags) || !acknowledgedFlags.every((f) => typeof f === 'string')) throw new Refusal('BAD_DECISION', 'acknowledgedFlags must be a list of flag names');
  if (comparison.flags[awardQuoteId].includes('EXPIRED') && !acknowledgedFlags.includes('EXPIRED')) throw new Refusal('UNACKNOWLEDGED_FLAG', 'the awarded quote is EXPIRED; acknowledge it first');
  throw new NotImplemented('approve', 6);
}

/** Exits by contract: accepts only an ApprovedComparison from approve(), else refuses. Writing the CSV lands in slice 6. */
export function exportCsv(approvedComparison) {
  if (!APPROVED.has(approvedComparison)) throw new Refusal('NOT_APPROVED', 'export needs an approved comparison');
  throw new NotImplemented('exportCsv', 6);
}

// ---------- Slice 3: append-only, hash-chained ledger (spec section 11, slice 3 rules and format detail) ----------

// SHA-256 (FIPS 180-4) over the UTF-8 bytes of a string. Plain synchronous JS so Node and the browser match.
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
export function sha256Hex(text) {
  if (typeof text !== 'string' || !text.isWellFormed()) throw new TypeError('sha256Hex needs well-formed text');
  const bytes = new TextEncoder().encode(text);
  const len = bytes.length, total = Math.ceil((len + 9) / 64) * 64;
  const m = new Uint8Array(total); m.set(bytes); m[len] = 0x80;
  const bits = len * 8; const dv = new DataView(m.buffer);
  dv.setUint32(total - 8, Math.floor(bits / 2 ** 32)); dv.setUint32(total - 4, bits >>> 0);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + W[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map((x) => x.toString(16).padStart(8, '0')).join('');
}

// Canonical JSON (RFC 8785 style): keys sorted by UTF-16 code units, no whitespace, -0 written as 0.
// Refuses undefined, non-finite numbers, lone surrogates, sparse arrays and anything but plain objects and arrays.
const plainProto = (o) => { const p = Object.getPrototypeOf(o); return p === Object.prototype || p === null; };
export function canonicalJson(x, depth = 0) {
  if (depth > 32) throw new TypeError('too deep');
  if (x === null || x === true || x === false) return String(x);
  if (typeof x === 'number') { if (!Number.isFinite(x)) throw new TypeError('number must be finite'); return JSON.stringify(x); }
  if (typeof x === 'string') { if (!x.isWellFormed()) throw new TypeError('lone surrogate'); return JSON.stringify(x); }
  if (typeof x !== 'object') throw new TypeError(`cannot hash a ${typeof x}`);
  if (Array.isArray(x)) {
    if (Object.getPrototypeOf(x) !== Array.prototype) throw new TypeError('odd array');
    const keys = Reflect.ownKeys(x);
    if (keys.length !== x.length + 1) throw new TypeError('sparse or extra keys in array');
    const out = [];
    for (let i = 0; i < x.length; i++) { const d = Object.getOwnPropertyDescriptor(x, i); if (!d || !('value' in d)) throw new TypeError('sparse array'); out.push(canonicalJson(d.value, depth + 1)); }
    return `[${out.join(',')}]`;
  }
  if (!plainProto(x)) throw new TypeError('only plain objects');
  const keys = Reflect.ownKeys(x);
  const parts = [];
  for (const k of keys) {
    if (typeof k !== 'string' || !k.isWellFormed()) throw new TypeError('bad key');
    const d = Object.getOwnPropertyDescriptor(x, k);
    if (!('value' in d) || !d.enumerable) throw new TypeError('accessor or hidden key');
    parts.push([k, canonicalJson(d.value, depth + 1)]);
  }
  parts.sort((p1, p2) => (p1[0] < p2[0] ? -1 : 1)); // code-unit order, never localeCompare
  return `{${parts.map(([k, v]) => `${JSON.stringify(k)}:${v}`).join(',')}}`;
}

// Payload schemas (reliability slice-3 item 5). Every field required, no others; refusals name the field, never the value.
const FORBIDDEN_CHARS = /[\u0000-\u001F\u007F-\u009F\u2028\u2029\u200E\u200F\u202A-\u202E\u2066-\u2069]/;
const FLAG_NAMES = new Set(['DDP CHECK', 'EXCESS MOQ', 'FX EXPOSURE', 'USMCA CHECK', 'MODE MISMATCH', 'INPUT CONFLICT', 'VALIDITY UNKNOWN', 'EXPIRED', 'LATE RISK']);
const str = (max, min = 0) => (v) => typeof v === 'string' && v.length >= min && v.length <= max && v.isWellFormed() && !FORBIDDEN_CHARS.test(v);
const T = {
  text120: str(120), id: str(40, 1),
  reviewer: (v) => str(80, 1)(v) && v.trim() !== '',
  path: (v) => typeof v === 'string' && v.length <= 80 && /^[A-Za-z][A-Za-z0-9]{0,39}(\.[A-Za-z0-9]{1,40}){0,3}$/.test(v),
  hash64: (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v),
  count: (v) => Number.isSafeInteger(v) && !Object.is(v, -0) && v >= 0 && v <= BIG,
  reasonCode: (v) => typeof v === 'string' && /^[A-Z_]{1,40}$/.test(v),
  flagName: (v) => FLAG_NAMES.has(v),
};
T.scalar = (v) => v === null || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v) && !Object.is(v, -0)) || T.text120(v);
const oneOf = (...xs) => (v) => xs.includes(v);
const list = (t, max) => ({ list: t, max });
/** Pipeline stage names, in run order (spec section 11, slice 4 rules). review and export arrive at slices 5 and 6. */
export const STAGES = Object.freeze(['ingest', 'validate', 'cost', 'rank']);
const SCHEMAS = Object.assign(Object.create(null), {
  INPUT_EDITED: { scope: oneOf('quote', 'rfq', 'assumption'), target: (v, p) => (p.scope === 'quote' ? T.id(v) : v === null), field: T.path, old: T.scalar, new: T.scalar },
  COMPARE_RUN: { inputsHash: T.hash64, outputHash: T.hash64, rankedIds: list(T.id, 1000), flagCount: T.count },
  FLAG_ACKNOWLEDGED: { quoteId: T.id, flag: T.flagName },
  APPROVAL: { reviewer: T.reviewer, reasonCode: T.reasonCode, awardQuoteId: T.id, acknowledgedFlags: list(T.flagName, 9), outputHash: T.hash64 },
  EXPORT: { format: oneOf('csv', 'summary', 'dry-run'), approvalSeq: (v) => T.count(v) && v < 10_000, rowCount: T.count, fileHash: T.hash64 },
  OVERRIDE: { quoteId: T.id, field: T.path, old: T.scalar, new: T.scalar, reasonCode: T.reasonCode },
  STAGE_CHECKPOINT: { stage: oneOf(...STAGES), inHash: T.hash64, outHash: T.hash64 },
  HALTED: { stage: oneOf(...STAGES), reasonCode: T.reasonCode },
});
const LEDGER_MAX = 10_000, LINE_MAX = 65_536, ZERO_HASH = '0'.repeat(64), FORMAT_V = 1;
const ENTRY_KEYS = ['at', 'hash', 'payload', 'prev', 'seq', 'type', 'v'];

// Read a value once through its descriptor (getters never run). Returns { ok, value }.
const readData = (o, k) => { const d = Object.getOwnPropertyDescriptor(o, k); return d && 'value' in d && d.enumerable ? { ok: true, value: d.value } : { ok: false }; };
// Check a payload against its schema and return a fresh frozen copy, or null. Never throws (a Proxy trap becomes null).
function cleanPayload(type, payload) {
  try {
    const schema = SCHEMAS[type];
    if (payload === null || typeof payload !== 'object' || Array.isArray(payload) || !plainProto(payload)) return null;
    const keys = Reflect.ownKeys(payload); const want = Object.keys(schema);
    if (keys.length !== want.length || !keys.every((k) => typeof k === 'string' && Object.hasOwn(schema, k))) return null;
    const raw = {};
    for (const k of want) { const r = readData(payload, k); if (!r.ok) return null; raw[k] = r.value; }
    const out = {};
    for (const k of want) {
      const rule = schema[k], v = raw[k];
      if (typeof rule === 'function') { if (!rule(v, raw)) return null; out[k] = v; continue; }
      if (!Array.isArray(v) || Object.getPrototypeOf(v) !== Array.prototype || v.length > rule.max) return null;
      if (Reflect.ownKeys(v).length !== v.length + 1) return null;
      const items = [];
      for (let i = 0; i < v.length; i++) { const r = readData(v, i); if (!r.ok || !rule.list(r.value)) return null; items.push(r.value); }
      if (new Set(items).size !== items.length) return null;
      out[k] = Object.freeze(items);
    }
    return Object.freeze(out);
  } catch { return null; }
}
// Time: caller-supplied UTC whole seconds, YYYY-MM-DDTHH:MM:SSZ. The engine never reads the clock.
function validAt(at) {
  const m = typeof at === 'string' && /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/.exec(at);
  return !!m && dayNumber(m[1]) !== null && Number(m[2]) <= 23 && Number(m[3]) <= 59 && Number(m[4]) <= 59;
}
const entryHash = (e) => sha256Hex(canonicalJson({ v: e.v, seq: e.seq, at: e.at, type: e.type, payload: e.payload, prev: e.prev }));

// One check core for verify() and verifyJsonl(). Stops at the first bad line. Never throws.
function verifyLines(lines, expectedHead) {
  try {
    let prev = ZERO_HASH, lastAt = null;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.length > LINE_MAX) return { ok: false, badSeq: i, reason: 'BAD_LINE' };
      let o; try { o = JSON.parse(line); } catch { return { ok: false, badSeq: i, reason: 'BAD_LINE' }; }
      if (o === null || typeof o !== 'object' || Array.isArray(o)) return { ok: false, badSeq: i, reason: 'BAD_LINE' };
      let canon; try { canon = canonicalJson(o); } catch { canon = null; }
      if (canon !== line) return { ok: false, badSeq: i, reason: 'NOT_CANONICAL' };
      const keys = Object.keys(o).sort();
      if (keys.length !== ENTRY_KEYS.length || keys.some((k, j) => k !== ENTRY_KEYS[j])) return { ok: false, badSeq: i, reason: 'BAD_SHAPE' };
      if (o.v !== FORMAT_V) return { ok: false, badSeq: i, reason: 'BAD_VERSION' };
      if (o.seq !== i) return { ok: false, badSeq: i, reason: 'BAD_SEQ' };
      if (o.prev !== prev) return { ok: false, badSeq: i, reason: 'BAD_PREV' };
      if (!T.hash64(o.hash) || o.hash !== entryHash(o)) return { ok: false, badSeq: i, reason: 'BAD_HASH' };
      if (typeof o.type !== 'string' || !Object.hasOwn(SCHEMAS, o.type)) return { ok: false, badSeq: i, reason: 'BAD_TYPE' };
      if (!cleanPayload(o.type, o.payload)) return { ok: false, badSeq: i, reason: 'BAD_PAYLOAD' };
      if (!validAt(o.at) || (lastAt !== null && o.at < lastAt)) return { ok: false, badSeq: i, reason: 'BAD_TIME' };
      prev = o.hash; lastAt = o.at;
    }
    if (expectedHead !== undefined) {
      if (!T.hash64(expectedHead)) return { ok: false, badSeq: null, reason: 'BAD_EXPECTED_HEAD' };
      if (expectedHead !== prev) return { ok: false, badSeq: lines.length, reason: 'HEAD_MISMATCH' };
    }
    return { ok: true, length: lines.length, head: prev };
  } catch { return { ok: false, badSeq: null, reason: 'BAD_INPUT' }; }
}

/** Check a downloaded ledger file (JSON Lines). Pass the full 64-character head to catch entries cut off the end. Never throws. */
export function verifyJsonl(text, expectedHead) {
  try {
    if (typeof text !== 'string') return { ok: false, badSeq: null, reason: 'BAD_INPUT' };
    if (text === '') return verifyLines([], expectedHead);
    if (text.length > LEDGER_MAX * (LINE_MAX + 1)) return { ok: false, badSeq: null, reason: 'TOO_LARGE' };
    const lines = text.split('\n');
    if (lines.length - 1 > LEDGER_MAX) return { ok: false, badSeq: null, reason: 'TOO_LARGE' };
    if (lines.at(-1) !== '') return { ok: false, badSeq: lines.length - 1, reason: 'BAD_LINE' };
    lines.pop();
    return verifyLines(lines, expectedHead);
  } catch { return { ok: false, badSeq: null, reason: 'BAD_INPUT' }; }
}

const LEDGERS = new WeakSet(); // only createLedger() output (slice 6 refuses a fake ledger)

/** Append-only ledger. append(type, payload, at) returns the frozen entry; no update, delete or clear. */
export function createLedger() {
  const list = []; const lines = []; let head = ZERO_HASH, lastAt = null;
  const ledger = Object.freeze({
    append(type, payload, at) {
      if (list.length >= LEDGER_MAX) throw new Refusal('LEDGER_FULL', `the ledger holds at most ${LEDGER_MAX} events`);
      if (typeof type !== 'string' || !Object.hasOwn(SCHEMAS, type)) throw new Refusal('UNKNOWN_EVENT_TYPE', 'not a known event type');
      const clean = cleanPayload(type, payload);
      if (!clean) throw new Refusal('BAD_PAYLOAD', `payload does not match the ${type} fields`);
      if (!validAt(at) || (lastAt !== null && at < lastAt)) throw new Refusal('BAD_TIME', 'time must be YYYY-MM-DDTHH:MM:SSZ and not earlier than the last event');
      const body = { v: FORMAT_V, seq: list.length, at, type, payload: clean, prev: head };
      const entry = Object.freeze({ ...body, hash: sha256Hex(canonicalJson(body)) });
      const line = canonicalJson(entry);
      if (line.length > LINE_MAX) throw new Refusal('BAD_PAYLOAD', 'entry is too long');
      list.push(entry); lines.push(line); head = entry.hash; lastAt = at;
      return entry;
    },
    entries: () => Object.freeze(list.slice()),
    head: () => head,
    toJsonl: () => lines.map((l) => l + '\n').join(''),
    verify: () => verifyLines(lines, head),
  });
  LEDGERS.add(ledger);
  return ledger;
}

// ---------- Slice 4: pipeline (spec section 11, slice 4 rules; reliability slice-4 items 2 to 5) ----------
// Input fingerprint view: values are read through descriptors (no getter runs); anything canonicalJson cannot take
// gets a {"~": kind} tag. Real keys starting with "~" get one more "~", so a tag can never collide with real data.
const VIEW_MAX = 1_000_000;
function inputsHashOf(rfq, quotes, assumptions) {
  let count = 0;
  const onPath = new Set();
  const tag = (kind, extra) => Object.assign(Object.create(null), { '~': kind }, extra);
  const key = (k) => (!k.isWellFormed() ? '~u:' + Array.from({ length: k.length }, (_, i) => k.charCodeAt(i).toString(16)).join('.') : k.startsWith('~') ? '~' + k : k);
  const own = (o, d) => {
    const out = Object.create(null);
    for (const k of Reflect.ownKeys(o)) {
      if (typeof k !== 'string') continue; // symbol keys are never read by compare()
      const desc = Object.getOwnPropertyDescriptor(o, k);
      if (!desc) continue;
      out[key(k)] = !('value' in desc) ? (count++, tag('accessor')) : desc.enumerable ? V(desc.value, d + 1) : tag('hidden', { value: V(desc.value, d + 2) });
    }
    return out;
  };
  const V = (x, d) => {
    if (++count > VIEW_MAX) throw new RangeError('too many values');
    if (x === null || x === true || x === false) return x;
    switch (typeof x) {
      case 'undefined': return tag('undefined');
      case 'number': return Number.isFinite(x) ? x : tag('number', { value: String(x) });
      case 'string': return x.isWellFormed() ? x : tag('string', { units: Array.from({ length: x.length }, (_, i) => x.charCodeAt(i)) });
      case 'bigint': return tag('bigint', { value: x.toString() });
      case 'symbol': return tag('symbol');
      case 'function': return tag('function');
    }
    if (onPath.has(x)) return tag('cycle');
    if (d >= 30) return tag('too-deep'); // keeps the view inside canonicalJson's depth cap
    onPath.add(x);
    try {
      const proto = Object.getPrototypeOf(x);
      if (Array.isArray(x) && proto === Array.prototype) {
        const arr = [];
        const len = Object.getOwnPropertyDescriptor(x, 'length').value; // no Proxy get trap (security slice-4 LOW-5)
        for (let i = 0; i < len; i++) {
          const desc = Object.getOwnPropertyDescriptor(x, i);
          arr.push(!desc ? (count++, tag('hole')) : 'value' in desc ? V(desc.value, d + 1) : (count++, tag('accessor')));
          if (count > VIEW_MAX) throw new RangeError('too many values');
        }
        return arr;
      }
      return proto === Object.prototype || proto === null ? own(x, d) : tag('object', { own: own(x, d + 1) });
    } finally { onPath.delete(x); }
  };
  try { return sha256Hex(canonicalJson(V({ rfq, quotes, assumptions }, 0))); }
  catch { throw new Refusal('INPUT_NOT_HASHABLE', 'the inputs cannot be fingerprinted (a trap threw or there are too many values)'); }
}
const stageHash = (view) => {
  try { return sha256Hex(canonicalJson(view)); }
  catch { throw new Refusal('NOT_RECORDABLE', 'a stage result cannot be recorded (for example an id with a lone surrogate)'); }
};

/**
 * Run compare()'s four stages with a ledger checkpoint after each and a halt check before each.
 * options: { ledger (from createLedger), at (YYYY-MM-DDTHH:MM:SSZ, one time for the whole run), halt (optional (nextStage) => null or a reason code) }.
 * Returns a frozen { halted: false, output } after COMPARE_RUN is stored, or { halted: true, stage, reasonCode, completed } after HALTED.
 * A refused append throws its Refusal; earlier checkpoints stay and nothing is returned. There is no resume.
 */
export function runPipeline(rfq, quotes, assumptions, options) {
  let ledger, at, halt;
  try { const opts = options !== null && typeof options === 'object' ? options : null; ledger = opts?.ledger; at = opts?.at; halt = opts?.halt; } // each read once
  catch { throw new Refusal('NOT_A_LEDGER', 'runPipeline options could not be read'); } // security slice-4 LOW-3
  if (!LEDGERS.has(ledger)) throw new Refusal('NOT_A_LEDGER', 'runPipeline needs a ledger from createLedger()');
  const lastAt = ledger.entries().at(-1)?.at;
  if (!validAt(at) || (lastAt !== undefined && at < lastAt)) throw new Refusal('BAD_TIME', 'time must be YYYY-MM-DDTHH:MM:SSZ and not earlier than the last event');
  const completed = [];
  let seen = ledger.head(), inputsHash = null;
  const check = (stage) => {
    if (halt === undefined) return null;
    let code;
    if (typeof halt !== 'function') code = 'HALT_CHECK_FAILED';
    else { try { const v = halt(stage); code = v === null ? null : T.reasonCode(v) ? v : 'HALT_CHECK_FAILED'; } catch { code = 'HALT_CHECK_FAILED'; } }
    if (ledger.head() !== seen) return 'LEDGER_CHANGED';
    if (inputsHash !== null) { let now; try { now = inputsHashOf(rfq, quotes, assumptions); } catch { now = null; } if (now !== inputsHash) return 'INPUTS_CHANGED'; } // LOW-4: unhashable now counts as changed
    return code;
  };
  const stop = (stage, reasonCode) => {
    ledger.append('HALTED', { stage, reasonCode }, at);
    return Object.freeze({ halted: true, stage, reasonCode, completed: Object.freeze(completed.slice()) });
  };
  const checkpoint = (stage, inHash, outHash) => { ledger.append('STAGE_CHECKPOINT', { stage, inHash, outHash }, at); seen = ledger.head(); completed.push(stage); };
  let code;
  if ((code = check('ingest'))) return stop('ingest', code);
  const s0 = ingestStage(rfq, quotes, assumptions);
  inputsHash = inputsHashOf(rfq, quotes, assumptions);
  checkpoint('ingest', inputsHash, inputsHash);
  if ((code = check('validate'))) return stop('validate', code);
  const s1 = validateStage(s0);
  const hV = stageHash({ abstained: s1.abstained, valid: s1.entries.filter((e) => e.kind === 'valid').map((e) => e.id) });
  checkpoint('validate', inputsHash, hV);
  if ((code = check('cost'))) return stop('cost', code);
  const s2 = costStage(s1);
  const hC = stageHash(s2.results);
  checkpoint('cost', hV, hC);
  if ((code = check('rank'))) return stop('rank', code);
  const output = rankStage(s2);
  const hO = stageHash(output);
  checkpoint('rank', hC, hO);
  const flagCount = Object.keys(output.flags).reduce((n, k) => n + output.flags[k].length, 0);
  ledger.append('COMPARE_RUN', { inputsHash, outputHash: hO, rankedIds: output.ranked.map((r) => r.id), flagCount }, at);
  return Object.freeze({ halted: false, output });
}
