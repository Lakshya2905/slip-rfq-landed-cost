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
// A label is read only if it is text, so no caller toString runs (reliability slice-8 P4).
const label = (a) => (typeof a?.provenance === 'string' ? a.provenance : null);
const defaultLabel = (a) => (ALLOWED.has(label(a)) ? label(a) : (label(a) ?? '').startsWith('default') || a?.provenance == null ? PROVENANCE.DEFAULT : PROVENANCE.USER);
const adviceNote = (a) => (/verify with broker/.test(label(a) ?? '') ? 'verify with broker' : null);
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
  const a = assumptions ?? {};
  let needs = quoteNeeds(quote, rfq, a);
  if (needs.length) return { ok: false, needs, flags: [] };
  let rankable;
  try { rankable = structuredClone(quote); } catch { return { ok: false, needs: ['quote'], flags: [] }; } // e.g. a function-valued field
  // P2 (reliability slice-8): an inherited or hidden field is not in the copy that is priced, so check the copy too.
  needs = quoteNeeds(rankable, rfq, a);
  if (needs.length) return { ok: false, needs, flags: [] };
  Object.freeze(rankable); RANKABLE.add(rankable);
  return { ok: true, quote: rankable };
}

function quoteNeeds(quote, rfq, a) {
  const needs = [];
  const need = (ok, path) => { if (!ok) needs.push(path); };
  const nonNeg = (x) => isNum(x) && x >= 0 && x <= BIG;
  const pos = (x) => nonNeg(x) && Math.round(x * 1e6) > 0; // above 0 after conversion to millionths
  const posInt = (x) => isInt(x) && x > 0;

  need(posInt(rfq?.needQty), 'rfq.needQty');
  if (rfq?.annualQty != null) need(posInt(rfq.annualQty), 'rfq.annualQty');
  const cur = quote.currency;
  if (typeof cur !== 'string' || !/^[A-Z]{3}$/.test(cur)) needs.push('currency'); // never echo odd text
  else if (cur !== 'USD' && !(Object.hasOwn(a.fx ?? {}, cur) && pos(a.fx[cur]))) needs.push('currency', `fx.${cur}`);
  const incoterm = quote.incoterm;
  const known = typeof incoterm === 'string' && Object.hasOwn(FREIGHT_NEEDED, incoterm); // never convert a caller object (P4)
  need(known, 'incoterm');
  need(MODES.has(quote.mode), 'mode');
  const breaksOk = Array.isArray(quote.priceBreaks) && quote.priceBreaks.length > 0
    && Array.from({ length: quote.priceBreaks.length }, (_, i) => quote.priceBreaks[i]).every((b) => isInt(b?.minQty) && pos(b?.unitPrice)); // P1: a hole is undefined, not skipped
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
  return needs;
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
    .sort((x, y) => x.landedRank - y.landedRank || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0)); // code-unit order, the same in every runtime (P3)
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

// ---------- Slice 7: a quote typed into a form (spec section 11, slice 7 rules; reliability slice-7 item 4) ----------
/** Currencies the form offers (spec section 11, slice 7). */
export const CURRENCIES = Object.freeze(['USD', 'CNY', 'EUR', 'MXN', 'TWD', 'JPY', 'KRW', 'CAD']);
/** Incoterms and modes the engine knows, for the form's lists. */
export const INCOTERMS = Object.freeze(Object.keys(FREIGHT_NEEDED));
export const QUOTE_MODES = Object.freeze([...MODES]);
const PRICE_ROWS = ['1', '2', '3', '4'];
/** The form's closed field list, in order. Every field is text except usmcaQualifies (a tick). */
export const FORM_FIELDS = Object.freeze(['supplier', 'currency', 'incoterm', 'mode', ...PRICE_ROWS.flatMap((r) => [`minQty${r}`, `unitPrice${r}`]),
  'moq', 'packMultiple', 'leadTimeDays', 'transitDays', 'freightOrigin', 'freightMain', 'freightDestination', 'dutyMfnPct', 'dutyAdditionalPct', 'usmcaQualifies',
  'intlFreightInsuranceInPrice', 'nre', 'nreAmortizationQty', 'depositPct', 'daysPaidEarly', 'validUntil', 'fxRate']);
// Fixed sentences per rule; a refusal names the field (from FORM_FIELDS) and the rule, never the typed text.
const FORM_RULES = {
  'not-a-form': 'the form must be a plain object', 'unknown-field': 'the form has a field that is not on the list', 'missing-field': 'a form field is missing',
  'not-text': 'must be text', 'required': 'is required', 'name': 'must be 1 to 120 visible characters with no tab, line break, control character, or space at the start or end',
  'whole-number': 'must be a whole number such as 40, with no sign, spaces, commas or leading zeros', 'above-zero': 'must be above 0',
  'decimal': 'must be a plain decimal such as 9.75, with no sign, spaces, commas or currency symbol, and not too many decimal places',
  'percent': 'must be a percent such as 3.5 (at most four decimal places), with no % sign', 'too-large': 'is too large', 'deposit': 'cannot be above one hundred percent',
  'not-on-list': 'must be one of the listed values', 'date': 'must be a real date written YYYY-MM-DD', 'not-a-tick': 'must be ticked or not ticked',
  'repeated-min-qty': 'repeats the minimum quantity of another price row', 'fx-needed': 'is needed: this currency has no rate yet (units of the currency per US dollar)',
  'fx-not-asked': 'must be left blank: this currency already has a rate, or is the US dollar',
};
const formErr = (code, field, rule) => { const r = new Refusal(code, `${field ?? 'form'}: ${FORM_RULES[rule]}`); r.field = field; r.rule = rule; return r; };
const BIG_N = 1_000_000_000n;

/**
 * Parse the add-a-quote form (spec section 11, slice 7). fields has exactly FORM_FIELDS; options = { fx } (the current rates).
 * Blank text is null, never 0. Returns frozen { quote (the seed quote shape, no id), fx: null or { code, rate } } or throws a Refusal
 * (BAD_FORM, FX_REQUIRED or FX_NOT_ASKED) with .field and .rule.
 */
export function parseQuoteForm(fields, options) {
  if (fields === null || typeof fields !== 'object' || Array.isArray(fields)) throw formErr('BAD_FORM', null, 'not-a-form');
  let keys, rates;
  try {
    if (!plainProto(fields)) throw formErr('BAD_FORM', null, 'not-a-form');
    keys = Reflect.ownKeys(fields);
    rates = options !== null && typeof options === 'object' ? readData(options, 'fx') : { ok: false };
  } catch (err) { if (err instanceof Refusal) throw err; throw formErr('BAD_FORM', null, 'not-a-form'); }
  if (keys.some((k) => typeof k !== 'string' || !FORM_FIELDS.includes(k))) throw formErr('BAD_FORM', null, 'unknown-field');
  const f = {};
  for (const k of FORM_FIELDS) {
    const r = readData(fields, k);
    if (!r.ok) throw formErr('BAD_FORM', k, 'missing-field');
    if (k === 'usmcaQualifies' ? typeof r.value !== 'boolean' : typeof r.value !== 'string' || !r.value.isWellFormed()) throw formErr('BAD_FORM', k, k === 'usmcaQualifies' ? 'not-a-tick' : 'not-text');
    f[k] = r.value;
  }
  const whole = (k, min = 0n) => {
    const v = f[k]; if (v === '') return null;
    if (!/^(0|[1-9][0-9]*)$/.test(v)) throw formErr('BAD_FORM', k, 'whole-number');
    const n = BigInt(v); if (n > BIG_N) throw formErr('BAD_FORM', k, 'too-large'); if (n < min) throw formErr('BAD_FORM', k, 'above-zero');
    return Number(v);
  };
  const dec = (k, places, positive) => {
    const v = f[k]; if (v === '') return null;
    const m = new RegExp(`^(0|[1-9][0-9]*)(?:\\.([0-9]{1,${places}}))?$`).exec(v);
    if (!m) throw formErr('BAD_FORM', k, 'decimal');
    const n = BigInt(m[1] + (m[2] ?? '').padEnd(places, '0')), scale = 10n ** BigInt(places);
    if (n > BIG_N * scale) throw formErr('BAD_FORM', k, 'too-large');
    if (positive && n === 0n) throw formErr('BAD_FORM', k, 'above-zero');
    return Number(v); // a plain decimal text is read once; no arithmetic on it here
  };
  // Percent to a fraction by moving the decimal point in the text (no float division): n is the value in millionths.
  const pctOf = (k, maxN) => {
    const v = f[k]; if (v === '') return null;
    const m = /^(0|[1-9][0-9]*)(?:\.([0-9]{1,4}))?$/.exec(v);
    if (!m) throw formErr('BAD_FORM', k, 'percent');
    const n = BigInt(m[1] + (m[2] ?? '').padEnd(4, '0'));
    if (n > maxN) throw formErr('BAD_FORM', k, maxN === 1_000_000n ? 'deposit' : 'too-large');
    return Number(`${n / M}.${String(n % M).padStart(6, '0')}`);
  };
  const pick = (k, list) => { const v = f[k]; if (v === '') return null; if (!list.includes(v)) throw formErr('BAD_FORM', k, 'not-on-list'); return v; };
  if (f.supplier === '') throw formErr('BAD_FORM', 'supplier', 'required');
  if (!nameOk(120)(f.supplier)) throw formErr('BAD_FORM', 'supplier', 'name');
  const currency = pick('currency', CURRENCIES), incoterm = pick('incoterm', INCOTERMS), mode = pick('mode', QUOTE_MODES);
  const priceBreaks = [];
  for (const r of PRICE_ROWS) {
    const minQty = whole(`minQty${r}`), unitPrice = dec(`unitPrice${r}`, 6, true);
    if (f[`minQty${r}`] === '' && f[`unitPrice${r}`] === '') continue; // a fully blank row is not a row
    if (minQty !== null && priceBreaks.some((b) => b.minQty === minQty)) throw formErr('BAD_FORM', `minQty${r}`, 'repeated-min-qty');
    priceBreaks.push({ minQty, unitPrice });
  }
  const moq = whole('moq', 1n), packMultiple = whole('packMultiple', 1n), leadTimeDays = whole('leadTimeDays'), transitDays = whole('transitDays');
  const freight = { origin: dec('freightOrigin', 2, false), main: dec('freightMain', 2, false), destination: dec('freightDestination', 2, false) }; // USD cents (Lakshya L3 b)
  const mfn = pctOf('dutyMfnPct', BIG_N * M), additional = pctOf('dutyAdditionalPct', BIG_N * M);
  const quote = {
    supplier: f.supplier, currency, incoterm, mode, priceBreaks, moq, packMultiple, leadTimeDays, transitDays, freight,
    dutyRate: mfn === null && additional === null ? null : { mfn, additional }, // both blank is no duty rate, so DDP and USMCA get no false INPUT CONFLICT
    usmcaQualifies: f.usmcaQualifies, intlFreightInsuranceInPrice: dec('intlFreightInsuranceInPrice', 6, false), nre: dec('nre', 6, false),
    nreAmortizationQty: whole('nreAmortizationQty', 1n), depositPct: pctOf('depositPct', M), daysPaidEarly: whole('daysPaidEarly'),
    validUntil: f.validUntil === '' ? null : dayNumber(f.validUntil) === null ? (() => { throw formErr('BAD_FORM', 'validUntil', 'date'); })() : f.validUntil,
  };
  // FX (spec section 11, slice 7): a currency with no rate needs one; a rated currency or USD must leave it blank. Never guessed, never overwritten.
  const table = rates.ok && rates.value !== null && typeof rates.value === 'object' ? rates.value : {};
  let rated = false; try { const d = readData(table, currency ?? ''); rated = d.ok && isNum(d.value) && d.value > 0; } catch { rated = false; }
  let fx = null;
  if (currency !== null && currency !== 'USD' && !rated) {
    if (f.fxRate === '') throw formErr('FX_REQUIRED', 'fxRate', 'fx-needed');
    fx = { code: currency, rate: dec('fxRate', 6, true) };
  } else if (f.fxRate !== '') throw formErr('FX_NOT_ASKED', 'fxRate', 'fx-not-asked');
  return deepFreeze({ quote, fx });
}

// ---------- Slice 6: approval, exports and the run summary (spec section 11, slice 6 rules; reliability slice-6 items 1 to 3) ----------
/** Reason codes an approval may carry (spec section 11, slice 6). */
export const REASON_CODES = Object.freeze(['LOWEST_LANDED', 'SUPPLIER_RELIABILITY', 'LEAD_TIME', 'QUALITY_OR_FIT', 'EXISTING_RELATIONSHIP', 'DUAL_SOURCE', 'OTHER']);
/** CSV columns, in order (docs/export-fields.md). */
export const EXPORT_COLUMNS = Object.freeze(['rfq_id', 'quote_id', 'supplier_name', 'award', 'landed_rank', 'sticker_rank', 'incoterm', 'currency', 'order_qty',
  'sticker_unit_price_usd', 'landed_unit_cost_usd', 'total_landed_usd', 'goods_usd', 'freight_usd', 'insurance_usd', 'duty_usd', 'mpf_usd', 'hmf_usd',
  'broker_fee_usd', 'tooling_nre_usd', 'payment_terms_usd', 'in_transit_carrying_usd', 'excess_moq_memo_usd', 'flags', 'rfq_flags', 'decision_date',
  'approved_by', 'reason_codes', 'approval_note', 'override', 'approved_at', 'ledger_head', 'data_label']);
const LINE_COLUMNS = [['goods_usd', 'Goods'], ['freight_usd', 'Freight'], ['insurance_usd', 'Insurance'], ['duty_usd', 'Duty'], ['mpf_usd', 'MPF'], ['hmf_usd', 'HMF'],
  ['broker_fee_usd', 'Broker fee'], ['tooling_nre_usd', 'Tooling / NRE'], ['payment_terms_usd', 'Payment terms'], ['in_transit_carrying_usd', 'In-transit carrying']];
const AFTER_RUN = new Set(['FLAG_ACKNOWLEDGED', 'OVERRIDE', 'APPROVAL', 'EXPORT']);
export const NOTE_MAX = 200; // characters in an approval note (spec section 11, slice 7)
const DECISION_KEYS = ['reviewer', 'reasonCodes', 'note', 'awardQuoteId', 'acknowledgedFlags'];
// Quotes added through the form get session ids U1, U2, ... (spec section 11, slice 7, Lakshya L2a); the CSV labels them USER ENTERED (L1a).
const USER_ID = /^U[1-9][0-9]{0,8}$/;
const flagTotal = (out) => Object.keys(out.flags).reduce((n, k) => n + out.flags[k].length, 0);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Counts and one plain sentence for a run. quotesIn counts every quote sent in, including ones not ranked. */
export function summarizeRun(comparison) {
  if (!COMPARISONS.has(comparison)) throw new Refusal('NOT_A_COMPARISON', 'summarizeRun needs the output of compare()');
  const ranked = comparison.ranked.length, needsInput = comparison.abstained.length, quotesIn = ranked + needsInput, flagCount = flagTotal(comparison);
  const sentence = `${plural(quotesIn, 'quote', 'quotes')} in: ${ranked} ranked, ${needsInput} ${needsInput === 1 ? 'needs' : 'need'} input. ${plural(flagCount, 'flag', 'flags')}${needsInput ? ', counting NEEDS INPUT' : ''}.`;
  return Object.freeze({ quotesIn, ranked, needsInput, flagCount, sentence });
}

// A list read by index through descriptors: no holes, no extra keys, no getters, no duplicates, not a Proxy. Else null.
function plainList(v) {
  try {
    if (!Array.isArray(v) || Object.getPrototypeOf(v) !== Array.prototype || Reflect.ownKeys(v).length !== v.length + 1) return null;
    const out = [];
    for (let i = 0; i < v.length; i++) { const r = readData(v, i); if (!r.ok || typeof r.value !== 'string') return null; out.push(r.value); }
    if (new Set(out).size !== out.length) return null;
    structuredClone(v); // throws on a Proxy; every element is already known to be plain data
    return out;
  } catch { return null; }
}
const readOpts = (options, keys, fn) => {
  try { const o = options !== null && typeof options === 'object' ? options : null; return keys.map((k) => o?.[k]); }
  catch { throw new Refusal('NOT_A_LEDGER', `${fn} options could not be read`); }
};
const checkAt = (ledger, at) => {
  const lastAt = ledger.entries().at(-1)?.at;
  if (!validAt(at) || (lastAt !== undefined && at < lastAt)) throw new Refusal('BAD_TIME', 'time must be YYYY-MM-DDTHH:MM:SSZ and not earlier than the last event');
};

/**
 * Human approval, recorded before it counts (spec section 11, slice 6 rules).
 * decision = { reviewer, reasonCodes: string[] (1 to 7 listed codes), note ('' or one line of up to 200 characters), awardQuoteId, acknowledgedFlags: string[] }
 * options = { ledger, at, inputs: { rfq, quotes, assumptions } }: the ledger holding this comparison's latest run and the inputs that run used.
 * Appends FLAG_ACKNOWLEDGED (one per acknowledged flag), OVERRIDE (when the award is not landed rank 1), then APPROVAL, or nothing.
 * Returns a frozen, branded approved record; only this record can be exported.
 */
export function approve(comparison, decision, options) {
  if (!COMPARISONS.has(comparison)) throw new Refusal('NOT_A_COMPARISON', 'approve needs the output of compare()');
  if (decision === null || typeof decision !== 'object') throw new Refusal('BAD_DECISION', 'decision must be an object');
  let dKeys; try { dKeys = Reflect.ownKeys(decision); } catch { throw new Refusal('BAD_DECISION', 'decision could not be read'); }
  if (dKeys.some((k) => !DECISION_KEYS.includes(k))) throw new Refusal('BAD_DECISION', 'decision has a field that is not allowed'); // the old reasonCode key too (reliability slice-7 R7)
  const { reviewer, reasonCodes, note, awardQuoteId, acknowledgedFlags } = decision;
  if (typeof reviewer !== 'string' || !/[\p{L}\p{N}]/u.test(reviewer)) throw new Refusal('MISSING_REVIEWER', 'a reviewer name is required');
  if (!T.reviewer(reviewer)) throw new Refusal('BAD_REVIEWER', 'the reviewer name has a character that is not allowed, a leading or trailing space, or is over 80 characters');
  const codes = plainList(reasonCodes);
  if (!codes || codes.length < 1 || codes.length > REASON_CODES.length || !codes.every((c) => REASON_CODES.includes(c))) throw new Refusal('BAD_REASON_CODE', 'tick 1 to 7 of the listed reasons, each once');
  const reasons = REASON_CODES.filter((c) => codes.includes(c)); // one set, one order
  if (typeof note !== 'string' || (note !== '' && !nameOk(NOTE_MAX)(note))) throw new Refusal('BAD_NOTE', `the note must be one line of up to ${NOTE_MAX} characters with no tab, control character, or space at the start or end`);
  if (note === '' && reasons.includes('OTHER')) throw new Refusal('NOTE_REQUIRED', 'reason OTHER needs a note');
  const award = comparison.ranked.find((x) => x.id === awardQuoteId);
  if (!award) throw new Refusal('AWARD_NOT_RANKED', 'the awarded quote must be ranked');
  const carried = comparison.flags[awardQuoteId];
  const acked = plainList(acknowledgedFlags);
  if (!acked || !acked.every((f) => FLAG_NAMES.has(f) && carried.includes(f))) throw new Refusal('BAD_DECISION', 'acknowledgedFlags must be a plain list of flags the awarded quote carries');
  if (carried.includes('EXPIRED') && !acked.includes('EXPIRED')) throw new Refusal('UNACKNOWLEDGED_FLAG', 'the awarded quote is EXPIRED; acknowledge it first');
  const override = award.landedRank !== 1;
  if (override && reasons.includes('LOWEST_LANDED')) throw new Refusal('OVERRIDE_REASON', 'the awarded quote is not landed rank 1, so LOWEST_LANDED cannot be a reason');
  if (comparison.flags._rfq.includes('DATE CHECKS SKIPPED')) throw new Refusal('DATE_CHECKS_SKIPPED', 'expiry was never checked because the decision date is missing; fix the date first');
  const [ledger, at, inputs] = readOpts(options, ['ledger', 'at', 'inputs'], 'approve');
  if (!LEDGERS.has(ledger)) throw new Refusal('NOT_A_LEDGER', 'approve needs the ledger from createLedger() that recorded the run');
  checkAt(ledger, at);
  const outputHash = stageHash(comparison);
  const list = ledger.entries();
  const run = list.findLast((x) => x.type === 'COMPARE_RUN' && x.payload.outputHash === outputHash);
  if (!run) throw new Refusal('NOT_RECORDED', 'this ledger has no run with this output');
  // Only approval and export events may follow the run; a newer run or edit (always non-empty) makes it stale.
  if (list.slice(run.seq + 1).some((x) => !AFTER_RUN.has(x.type))) throw new Refusal('STALE_COMPARISON', 'a newer run or edit came after this comparison');
  if (list.slice(run.seq + 1).some((x) => x.type === 'APPROVAL')) throw new Refusal('ALREADY_APPROVED', 'this run already has an approval'); // one approval per run (Lakshya, 2026-12-19)
  let rfq, quotes, now;
  try { ({ rfq, quotes } = inputs); now = inputsHashOf(rfq, quotes, inputs.assumptions); } catch { now = null; }
  if (now !== run.payload.inputsHash) throw new Refusal('INPUTS_CHANGED', 'the inputs differ from the ones this run used');
  // Snapshot (reliability slice-6 R5): plain data only, read once; the CSV never reads the caller's inputs again.
  const snap = { quotes: {} };
  const rId = readData(rfq, 'id'), rToday = readData(rfq, 'today');
  if (!rId.ok || !nameOk(40)(rId.value)) throw new Refusal('BAD_INPUTS', 'rfq.id must be 1 to 40 visible characters');
  if (!rToday.ok || dayNumber(rToday.value) === null) throw new Refusal('BAD_INPUTS', 'rfq.today must be a real date');
  snap.rfqId = rId.value; snap.decisionDate = rToday.value;
  for (const r of comparison.ranked) {
    let q = null;
    for (let i = 0; i < quotes.length && !q; i++) { const d = readData(quotes, i); if (d.ok && readData(d.value, 'id').value === r.id) q = d.value; }
    const [sup, inc, cur] = ['supplier', 'incoterm', 'currency'].map((k) => (q ? readData(q, k) : { ok: false }));
    if (!sup.ok || !nameOk(120)(sup.value)) throw new Refusal('BAD_INPUTS', `quote ${r.id}: supplier name must be 1 to 120 visible characters with no tab, line break or control character`);
    if (!inc.ok || !cur.ok || !T.text120(inc.value) || !T.text120(cur.value)) throw new Refusal('BAD_INPUTS', `quote ${r.id}: incoterm and currency must be plain text`);
    snap.quotes[r.id] = Object.freeze({ supplier: sup.value, incoterm: inc.value, currency: cur.value });
  }
  const ackOrdered = carried.filter((f) => acked.includes(f));
  const events = [
    ...ackOrdered.map((flag) => ['FLAG_ACKNOWLEDGED', { quoteId: awardQuoteId, flag }]),
    ...(override ? [['OVERRIDE', { quoteId: awardQuoteId, field: 'award', old: comparison.ranked[0].id, new: awardQuoteId, reasonCodes: reasons }]] : []),
    ['APPROVAL', { reviewer, reasonCodes: reasons, note, awardQuoteId, acknowledgedFlags: ackOrdered, outputHash }],
  ];
  if (list.length + events.length > LEDGER_MAX) throw new Refusal('LEDGER_FULL', `the ledger holds at most ${LEDGER_MAX} events`);
  if (events.some(([type, p]) => !cleanPayload(type, p))) throw new Refusal('BAD_PAYLOAD', 'an approval event did not pass the ledger check');
  let last;
  for (const [type, p] of events) last = ledger.append(type, p, at);
  const out = deepFreeze({ comparison, reviewer, reasonCodes: reasons, note, awardQuoteId, acknowledgedFlags: ackOrdered, override, approvalSeq: last.seq, approvalHash: last.hash,
    approvedAt: at, outputHash, inputsHash: run.payload.inputsHash, snapshot: { ...snap, quotes: Object.freeze(snap.quotes) } });
  APPROVED.add(out);
  return out;
}

// CSV text cells (RFC 4180 quoting). A leading = + - @ tab or CR gets an apostrophe so spreadsheets do not run it.
const csvText = (v) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replaceAll('"', '""')}"`;
const csvCents = (c) => {
  if (!Number.isSafeInteger(c) || c < 0) throw new TypeError('csv money must be non-negative integer cents');
  const s = String(c).padStart(3, '0'); return `${s.slice(0, -2)}.${s.slice(-2)}`;
};
const csvUnit = (x) => { if (!/^\d+(\.\d{1,4})?$/.test(String(x))) throw new TypeError('csv unit needs at most 4 decimals'); const [w, f = ''] = String(x).split('.'); return `${w}.${f.padEnd(4, '0')}`; };
const csvInt = (n) => { if (!Number.isSafeInteger(n) || n < 0) throw new TypeError('csv integer'); return String(n); };
// Split CSV text back into raw cells with a small state machine (not split(',')), for the self check.
function csvCells(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { cell += ch; if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } continue; }
    if (ch === '"') { q = true; cell += ch; } else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\r' && text[i + 1] === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; } else cell += ch;
  }
  if (q || cell !== '' || row.length) return null;
  return rows;
}
function approvedTail(approved, options, formats, fn) {
  if (!APPROVED.has(approved)) throw new Refusal('NOT_APPROVED', 'export needs an approved comparison');
  const [ledger, at, asked] = readOpts(options, ['ledger', 'at', 'format'], fn);
  const format = formats.length === 1 ? formats[0] : asked; // the summary has one format and the caller does not name it
  if (!formats.includes(format)) throw new Refusal('BAD_FORMAT', `format must be ${formats.join(' or ')}`);
  if (!LEDGERS.has(ledger)) throw new Refusal('NOT_A_LEDGER', `${fn} needs the ledger that holds the approval`);
  const list = ledger.entries();
  const ap = list[approved.approvalSeq];
  if (!ap || ap.type !== 'APPROVAL' || ap.hash !== approved.approvalHash) throw new Refusal('APPROVAL_NOT_IN_LEDGER', 'this ledger does not hold the approval');
  if (list.slice(ap.seq + 1).some((x) => x.type !== 'EXPORT')) throw new Refusal('STALE_APPROVAL', 'something other than an export came after the approval');
  checkAt(ledger, at);
  if (list.length + 1 > LEDGER_MAX) throw new Refusal('LEDGER_FULL', `the ledger holds at most ${LEDGER_MAX} events`);
  return { ledger, at, format };
}
function release(ledger, at, format, approved, text, rowCount, extra) {
  const fileHash = sha256Hex(text);
  const e = ledger.append('EXPORT', { format, approvalSeq: approved.approvalSeq, rowCount, fileHash }, at);
  return Object.freeze({ text, fileHash, rowCount, exportSeq: e.seq, ...extra });
}

/**
 * Exits by contract: only an approved record from approve(), only with the ledger that holds it, and only while nothing
 * but exports came after the approval. options = { ledger, at, format: 'csv' or 'dry-run' }. Appends one EXPORT.
 * Returns frozen { text, fileName, fileHash, rowCount, exportSeq }. text is UTF-8 CSV, no BOM, CRLF line ends.
 */
export function exportCsv(approved, options) {
  const { ledger, at, format } = approvedTail(approved, options, ['csv', 'dry-run'], 'exportCsv');
  const c = approved.comparison, sn = approved.snapshot;
  const rows = [EXPORT_COLUMNS.map(csvText)];
  for (const r of c.ranked) {
    const res = c.results[r.id], q = sn.quotes[r.id];
    const line = (name) => { const l = res.lines.find((x) => x.name === name); if (!l) throw new TypeError(`line ${name} missing`); return csvCents(l.amount); };
    const unit = csvUnit(dollars4(divR(BigInt(res.totalLanded) * 100n, BigInt(res.orderQty))));
    if (unit !== csvUnit(res.unitLanded)) throw new TypeError('landed unit does not match the total');
    const memo = res.memo[0].amount;
    const cell = {
      rfq_id: csvText(sn.rfqId), quote_id: csvText(r.id), supplier_name: csvText(q.supplier), award: csvText(r.id === approved.awardQuoteId ? 'YES' : 'NO'),
      landed_rank: csvInt(r.landedRank), sticker_rank: csvInt(r.stickerRank), incoterm: csvText(q.incoterm), currency: csvText(q.currency), order_qty: csvInt(res.orderQty),
      sticker_unit_price_usd: csvUnit(r.unitSticker), landed_unit_cost_usd: unit, total_landed_usd: csvCents(res.totalLanded),
      ...Object.fromEntries(LINE_COLUMNS.map(([col, name]) => [col, line(name)])),
      excess_moq_memo_usd: memo === null ? csvText('NEEDS INPUT') : csvCents(memo),
      flags: csvText(c.flags[r.id].join('; ')), rfq_flags: csvText(c.flags._rfq.join('; ')), decision_date: csvText(sn.decisionDate),
      approved_by: csvText(approved.reviewer), reason_codes: csvText(approved.reasonCodes.join('; ')), approval_note: csvText(approved.note),
      override: csvText(approved.override ? 'YES' : 'NO'), approved_at: csvText(approved.approvedAt), ledger_head: csvText(approved.approvalHash),
      data_label: csvText(USER_ID.test(r.id) ? 'USER ENTERED' : 'SYNTHETIC'),
    };
    rows.push(EXPORT_COLUMNS.map((k) => cell[k]));
  }
  const text = rows.map((r) => r.join(',') + '\r\n').join('');
  const back = csvCells(text); // self check (reliability slice-6 R8): the text parses back to exactly the cells meant
  if (!back || back.length !== rows.length || back.some((r, i) => r.length !== rows[i].length || r.some((x, j) => x !== rows[i][j]))) throw new Refusal('EXPORT_MISMATCH', 'the CSV did not read back to the cells it was built from');
  return release(ledger, at, format, approved, text, c.ranked.length, { fileName: `synthetic-rfq-comparison-${approved.outputHash.slice(0, 8)}.csv` });
}

/** The printable one-page summary, recorded like a CSV export (format 'summary'). Returns frozen { lines, text, fileHash, rowCount, exportSeq }. */
export function exportSummary(approved, options) {
  const { ledger, at } = approvedTail(approved, options, ['summary'], 'exportSummary');
  const c = approved.comparison, sn = approved.snapshot, s = summarizeRun(c);
  const lines = [
    'SYNTHETIC DATA. Concept prototype, not built by or for Slip Robotics. Rates illustrative, verify with your customs broker.',
    `RFQ ${sn.rfqId}, decision date ${sn.decisionDate}.`,
    s.sentence,
    ...(c.ranked.some((r) => USER_ID.test(r.id)) ? ['Quotes with ids starting U were typed into the form by a user and are not synthetic seed data.'] : []),
    ...c.ranked.map((r) => `Landed rank ${r.landedRank}: ${r.id}, ${sn.quotes[r.id].supplier}${USER_ID.test(r.id) ? ' (user entered)' : ''}. Landed $${csvUnit(r.unitLanded)} per unit, total $${money(BigInt(c.results[r.id].totalLanded))}. Sticker rank ${r.stickerRank}. Flags: ${c.flags[r.id].join('; ') || 'none'}.`),
    ...c.abstained.map((a) => `Not ranked: ${a.id ?? 'a quote with no id'}, needs ${a.needs.join(', ')}.`),
    ...(c.flags._rfq.length ? [`Whole RFQ flags: ${c.flags._rfq.join('; ')}.`] : []),
    `Awarded: ${approved.awardQuoteId}. Override of landed rank: ${approved.override ? 'yes' : 'no'}. Reasons: ${approved.reasonCodes.join('; ')}. Acknowledged flags: ${approved.acknowledgedFlags.join('; ') || 'none'}.`,
    ...(approved.note ? [`Note: ${approved.note}`] : []),
    `Approved by ${approved.reviewer} at ${approved.approvedAt} (time reported by the browser).`,
    `Approval event hash: ${approved.approvalHash}.`,
  ];
  return release(ledger, at, 'summary', approved, lines.map((l) => l + '\n').join(''), c.ranked.length, { lines: Object.freeze(lines) });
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
// Name rule (reliability slice-6 item 2.1): a fixed list of invisible, control, format, private-use and non-ASCII space code points,
// so Node and every browser agree; no leading space or mark, no trailing space, at least one letter or digit; length in UTF-16 units.
const NAME_BAD = /[\u0000-\u001F\u007F-\u009F\u00A0\u00AD\u034F\u061C\u115F\u1160\u1680\u17B4\u17B5\u180B-\u180F\u2000-\u200F\u2028-\u202F\u205F-\u206F\u2800\u3000\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFFB\u0600-\u0605\u06DD\u070F\u08E2\uFDD0-\uFDEF\uFFFE\uFFFF\u{110BD}\u{110CD}\u{13430}-\u{13455}\u{1FFFE}\u{1FFFF}\u{2FFFE}\u{2FFFF}\u{3FFFE}\u{3FFFF}\u{4FFFE}\u{4FFFF}\u{5FFFE}\u{5FFFF}\u{6FFFE}\u{6FFFF}\u{7FFFE}\u{7FFFF}\u{8FFFE}\u{8FFFF}\u{9FFFE}\u{9FFFF}\u{AFFFE}\u{AFFFF}\u{BFFFE}\u{BFFFF}\u{CFFFE}\u{CFFFF}\u{DFFFE}\u{DFFFF}\u{EFFFE}\u{EFFFF}\uE000-\uF8FF\u{1BCA0}-\u{1BCA3}\u{1D173}-\u{1D17A}\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}\u{F0000}-\u{10FFFF}]/u;
const nameOk = (max) => (v) => typeof v === 'string' && v.length >= 1 && v.length <= max && v.isWellFormed() && !NAME_BAD.test(v) && !/^[ \p{M}]/u.test(v) && !v.endsWith(' ') && /[\p{L}\p{N}]/u.test(v);
const str = (max, min = 0) => (v) => typeof v === 'string' && v.length >= min && v.length <= max && v.isWellFormed() && !FORBIDDEN_CHARS.test(v);
const T = {
  text120: str(120), id: str(40, 1),
  reviewer: nameOk(80),
  path: (v) => typeof v === 'string' && v.length <= 80 && /^[A-Za-z][A-Za-z0-9]{0,39}(\.[A-Za-z0-9]{1,40}){0,3}$/.test(v),
  hash64: (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v),
  count: (v) => Number.isSafeInteger(v) && !Object.is(v, -0) && v >= 0 && v <= BIG,
  reasonCode: (v) => typeof v === 'string' && /^[A-Z_]{1,40}$/.test(v),
  flagName: (v) => FLAG_NAMES.has(v),
};
T.scalar = (v) => v === null || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v) && !Object.is(v, -0)) || T.text120(v);
const oneOf = (...xs) => (v) => xs.includes(v);
const list = (t, max, min = 0, order = null) => ({ list: t, max, min, order }); // order: items must follow this list's order
const sessionId = (v) => typeof v === 'string' && USER_ID.test(v);
/** Pipeline stage names, in run order (spec section 11, slice 4 rules). review and export arrive at slices 5 and 6. */
export const STAGES = Object.freeze(['ingest', 'validate', 'cost', 'rank']);
const SCHEMAS = Object.assign(Object.create(null), {
  INPUT_EDITED: { scope: oneOf('quote', 'rfq', 'assumption'), target: (v, p) => (p.scope === 'quote' ? T.id(v) : v === null), field: T.path, old: T.scalar, new: T.scalar },
  COMPARE_RUN: { inputsHash: T.hash64, outputHash: T.hash64, rankedIds: list(T.id, 1000), flagCount: T.count },
  FLAG_ACKNOWLEDGED: { quoteId: T.id, flag: T.flagName },
  APPROVAL: { reviewer: T.reviewer, reasonCodes: list((v) => REASON_CODES.includes(v), 7, 1, REASON_CODES), note: (v, p) => (v === '' ? !p.reasonCodes.includes('OTHER') : nameOk(NOTE_MAX)(v)),
    awardQuoteId: T.id, acknowledgedFlags: list(T.flagName, 9), outputHash: T.hash64 },
  EXPORT: { format: oneOf('csv', 'summary', 'dry-run'), approvalSeq: (v) => T.count(v) && v < 10_000, rowCount: T.count, fileHash: T.hash64 },
  OVERRIDE: { quoteId: T.id, field: T.path, old: T.scalar, new: T.scalar, reasonCodes: list(T.reasonCode, 7, 1) },
  QUOTE_ADDED: { quoteId: sessionId, quoteHash: T.hash64 },
  QUOTE_REMOVED: { quoteId: sessionId, quoteHash: T.hash64 },
  STAGE_CHECKPOINT: { stage: oneOf(...STAGES), inHash: T.hash64, outHash: T.hash64 },
  HALTED: { stage: oneOf(...STAGES), reasonCode: T.reasonCode },
});
export const LEDGER_MAX = 10_000; // events per ledger; the page checks free slots before a multi-event step
const LINE_MAX = 65_536, ZERO_HASH = '0'.repeat(64), FORMAT_V = 1;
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
      if (typeof rule === 'function') { if (!rule(v, out)) return null; out[k] = v; continue; } // rules see the cleaned fields so far (reliability slice-7 R6)
      if (!Array.isArray(v) || Object.getPrototypeOf(v) !== Array.prototype || v.length > rule.max || v.length < rule.min) return null;
      if (Reflect.ownKeys(v).length !== v.length + 1) return null;
      const items = [];
      for (let i = 0; i < v.length; i++) { const r = readData(v, i); if (!r.ok || !rule.list(r.value)) return null; items.push(r.value); }
      if (new Set(items).size !== items.length) return null;
      if (rule.order && items.some((x, i) => i > 0 && rule.order.indexOf(x) <= rule.order.indexOf(items[i - 1]))) return null;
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
