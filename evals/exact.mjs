// Independent exact reference calculator for the eval harness (E3.7).
// Written from specs/landed-cost-comparator-v1.md sections 5 and 11 and evals/CASES.md only.
// It never imports src/. All money math is exact BigInt fractions, rounded half-up to the cent once per line.
// Assumes the quote is valid (complete). It does not validate.

import { readFileSync } from 'node:fs';

// A fraction is [numerator, denominator] with denominator > 0.
const R = (n, d = 1n) => [BigInt(n), BigInt(d)];
const add = (a, b) => [a[0] * b[1] + b[0] * a[1], a[1] * b[1]];
const sub = (a, b) => [a[0] * b[1] - b[0] * a[1], a[1] * b[1]];
const mul = (a, b) => [a[0] * b[0], a[1] * b[1]];
const div = (a, b) => (b[0] < 0n ? [-a[0] * b[1], a[1] * -b[0]] : [a[0] * b[1], a[1] * b[0]]);
const cmp = (a, b) => { const x = a[0] * b[1] - b[0] * a[1]; return x < 0n ? -1 : x > 0n ? 1 : 0; };
const min = (a, b) => (cmp(a, b) <= 0 ? a : b);
const max = (a, b) => (cmp(a, b) >= 0 ? a : b);

// Half-up (away from zero on an exact half) to an integer.
function roundHalfUp([n, d]) {
  const neg = n < 0n; const m = neg ? -n : n;
  const q = (2n * m + d) / (2n * d);
  return neg ? -q : q;
}

// Parse a number from its String() form into an exact fraction ("7.1" -> 71/10, "1e-7" -> 1/10000000).
export function exact(x) {
  const s = String(x).trim().toLowerCase();
  const m = /^(-?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/.exec(s);
  if (!m || (m[2] === '' && (m[3] ?? '') === '')) throw new Error(`exact: cannot parse ${s}`);
  const frac = m[3] ?? '';
  let n = BigInt((m[2] || '0') + frac); let d = 10n ** BigInt(frac.length);
  const e = Number(m[4] ?? 0);
  if (e > 0) n *= 10n ** BigInt(e); else if (e < 0) d *= 10n ** BigInt(-e);
  return [m[1] === '-' ? -n : n, d];
}

const dollars = (x) => mul(exact(x ?? 0), R(100)); // dollars to exact cents
const cents = (c) => R(c); // BigInt cents back to a fraction

const FREIGHT_LINES = { EXW: ['origin', 'main', 'destination'], FOB: ['main', 'destination'], FCA: ['main', 'destination'],
  CIF: ['destination'], CIP: ['destination'], DAP: [], DDP: [] };

export function exactLanded(rfq, quote, assumptions) {
  const need = rfq.needQty;
  const inco = quote.incoterm;
  const ddp = inco === 'DDP';
  const usmca = quote.usmcaQualifies === true;

  // Order qty: max of need and MOQ, rounded up to the pack multiple.
  const pack = quote.packMultiple;
  const Q = Math.ceil(Math.max(need, quote.moq) / pack) * pack;
  const breaks = [...quote.priceBreaks].sort((a, b) => a.minQty - b.minQty);
  const brk = breaks.filter((b) => b.minQty <= Q).pop() ?? breaks[0]; // highest break at or below Q

  const fx = quote.currency === 'USD' ? R(1) : exact(assumptions.fx[quote.currency]);
  const toUsdCents = (x) => div(dollars(x), fx); // quote currency amount to exact USD cents

  const val = (k) => exact(assumptions[k].value);
  const carry = val('carryingRateAnnual'); const coc = val('costOfCapitalAnnual');
  const ins = val('insuranceRate'); const hmfRate = val('hmfRate');
  const mpf = assumptions.mpf;

  // Goods: whole line converted once.
  const G = roundHalfUp(mul(toUsdCents(brk.unitPrice), R(Q)));

  // Freight: only the lines this Incoterm needs; USD.
  let F = 0n;
  for (const k of FREIGHT_LINES[inco]) F += roundHalfUp(dollars(quote.freight?.[k] ?? 0));

  // Insurance only where the price does not include it.
  const I = ['CIF', 'CIP', 'DAP', 'DDP'].includes(inco) ? 0n : roundHalfUp(mul(ins, cents(G + F)));

  // Tooling / NRE share, capped at the converted NRE total, cap applied before customs value.
  let N = 0n;
  if (quote.nre) {
    // Spec section 11: share rounded once from exact values, then capped at the NRE total converted and rounded on its own.
    const share = roundHalfUp(div(mul(toUsdCents(quote.nre), R(Q)), exact(quote.nreAmortizationQty)));
    const cap = roundHalfUp(toUsdCents(quote.nre));
    N = share < cap ? share : cap;
  }

  // Customs value: goods minus international freight and insurance in the price (CIF/CIP/DAP), plus NRE share (non-DDP).
  let CV = G;
  // Deduction converted and rounded on its own (spec section 11).
  if (['CIF', 'CIP', 'DAP'].includes(inco)) CV -= roundHalfUp(toUsdCents(quote.intlFreightInsuranceInPrice));
  if (!ddp) CV += N;

  const rate = ddp || usmca ? R(0) : add(exact(quote.dutyRate.mfn), exact(quote.dutyRate.additional ?? 0));
  const D = roundHalfUp(mul(cents(CV), rate));

  const MPF = ddp || usmca ? 0n
    : roundHalfUp(max(dollars(mpf.min), min(dollars(mpf.max), mul(exact(mpf.rate), cents(CV)))));
  const HMF = ddp || quote.mode !== 'ocean' ? 0n : roundHalfUp(mul(hmfRate, cents(CV)));
  const BF = ddp ? 0n : roundHalfUp(dollars(assumptions.brokerFee.value));

  const P = roundHalfUp(div(mul(mul(mul(exact(quote.depositPct ?? 0), cents(G)), coc), exact(quote.daysPaidEarly ?? 0)), R(365)));
  const C = roundHalfUp(div(mul(mul(cents(G + F + D), carry), exact(quote.transitDays)), R(365)));

  const lines = { Goods: G, Freight: F, Insurance: I, Duty: D, MPF, HMF, 'Broker fee': BF, 'Tooling / NRE': N,
    'Payment terms': P, 'In-transit carrying': C };
  const total = Object.values(lines).reduce((a, b) => a + b, 0n);
  const unitTenThousandths = roundHalfUp(R(total * 100n, BigInt(Q)));

  // Excess MOQ memo, rule (c): (Q - need) x (total / Q) x carry x months / 12, months = need / (annual / 12).
  let memo;
  if (rfq.annualQty == null || rfq.annualQty === '') memo = null;
  else if (Q === need) memo = 0n;
  else memo = roundHalfUp(div(mul(R(BigInt(Q - need) * total * BigInt(need)), carry), R(BigInt(Q) * BigInt(rfq.annualQty))));

  return { orderQty: Q, lines, total, unitTenThousandths, memo };
}

// Self-test against the hand calculations in evals/CASES.md (E1). Throws on the first mismatch.
export function selfTest(seed = JSON.parse(readFileSync(new URL('../data/seed.json', import.meta.url), 'utf8'))) {
  const { rfq, assumptions } = seed;
  const q = Object.fromEntries(seed.quotes.map((x) => [x.id, x]));
  const run = (name, quote, exp, r = rfq) => {
    const out = exactLanded(r, quote, assumptions);
    const fail = (what, got, want) => { throw new Error(`${name} ${what}: got ${got}, CASES.md says ${want}`); };
    if (exp.Q !== undefined && out.orderQty !== exp.Q) fail('order qty', out.orderQty, exp.Q);
    for (const [k, v] of Object.entries(exp.lines ?? {})) if (out.lines[k] !== BigInt(v)) fail(k, out.lines[k], v);
    if (exp.total !== undefined && out.total !== BigInt(exp.total)) fail('total', out.total, exp.total);
    if (exp.unit !== undefined && out.unitTenThousandths !== BigInt(exp.unit)) fail('unit', out.unitTenThousandths, exp.unit);
    if (exp.memo !== undefined && out.memo !== (exp.memo === null ? null : BigInt(exp.memo))) fail('memo', out.memo, exp.memo);
  };
  const L = (G, F, I, D, MPF, HMF, BF, N, P, C) => ({ Goods: G, Freight: F, Insurance: I, Duty: D, MPF, HMF,
    'Broker fee': BF, 'Tooling / NRE': N, 'Payment terms': P, 'In-transit carrying': C });

  // E1.1 to E1.4
  run('E1.1 A', q.A, { Q: 500, lines: L(9507042, 315000, 29466, 2642958, 32932, 11884, 15000, 0, 58605, 218564), total: 12831451, unit: 2566290, memo: 85543 });
  run('E1.2 B', q.B, { Q: 400, lines: L(8560000, 50000, 0, 232960, 28820, 10400, 15000, 0, 0, 145364), total: 9042544, unit: 2260636, memo: 0 });
  run('E1.3 C', q.C, { Q: 400, lines: L(9160000, 215000, 28125, 0, 0, 0, 15000, 0, 0, 20548), total: 9438673, unit: 2359668, memo: 0 });
  run('E1.4 D', q.D, { Q: 400, lines: L(10480000, 0, 0, 0, 0, 0, 0, 100000, 0, 5742), total: 10585742, unit: 2646436, memo: 0 });

  // E1.5 price break boundary
  run('E1.5 need 1000', q.A, { Q: 1000, lines: { Goods: 18169014 } }, { ...rfq, needQty: 1000 });
  run('E1.5 need 950', q.A, { Q: 950, lines: { Goods: 18063380 } }, { ...rfq, needQty: 950 });
  // E1.6 pack rounding
  run('E1.6', { ...q.B, packMultiple: 48, moq: 1 }, { Q: 432 });
  // E1.7 and E1.8 MPF clamps
  run('E1.7', { ...q.B, priceBreaks: [{ minQty: 300, unitPrice: 20 }] }, { lines: { Goods: 800000, MPF: 3458 } });
  run('E1.8', { ...q.B, priceBreaks: [{ minQty: 300, unitPrice: 600 }] }, { lines: { Goods: 24000000, MPF: 67086 } });
  // E1.10 tooling amortization
  run('E1.10', q.D, { lines: { 'Tooling / NRE': 100000 } });

  // E1.11 to E1.14
  run('E1.11 EXW', { ...q.A, incoterm: 'EXW', freight: { origin: 400, main: 2600, destination: 550 } },
    { Q: 500, lines: L(9507042, 355000, 29586, 2642958, 32932, 11884, 15000, 0, 58605, 219266), total: 12872273, unit: 2574455, memo: 85815 });
  run('E1.12 CIP', { ...q.B, incoterm: 'CIP', freight: { destination: 650 }, intlFreightInsuranceInPrice: 1800, dutyRate: { mfn: 0.035, additional: 0 } },
    { Q: 400, lines: L(8560000, 65000, 0, 293300, 29028, 10475, 15000, 0, 0, 146602), total: 9119405, unit: 2279851, memo: 0 });
  run('E1.13 DAP', { ...q.B, incoterm: 'DAP', priceBreaks: [{ minQty: 300, unitPrice: 224 }], freight: {}, intlFreightInsuranceInPrice: 2900,
    dutyRate: { mfn: 0.028, additional: 0.10 }, nre: 3000, nreAmortizationQty: 2400 },
    { Q: 400, lines: L(8960000, 0, 0, 1116160, 30206, 10900, 15000, 50000, 0, 165636), total: 10347902, unit: 2586976, memo: 0 });
  run('E1.14 air', { ...q.A, incoterm: 'FCA', mode: 'air', freight: { main: 9800, destination: 300 }, transitDays: 5 },
    { Q: 500, lines: L(9507042, 1010000, 31551, 2642958, 32932, 0, 15000, 0, 58605, 36055), total: 13334143, unit: 2666829, memo: 88894 });

  // Memo is null when annual qty is missing.
  run('memo null', q.A, { memo: null }, { ...rfq, annualQty: null });
  return true;
}
