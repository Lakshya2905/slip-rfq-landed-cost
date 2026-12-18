// Frozen eval cases (evals/CASES.md). Each case: { id, set, title, run(engine, seed) } where run throws on failure.
// TODO cases fail on purpose until their answer key or check is written. They are RED, never skipped.
import assert from 'node:assert/strict';
import { randomQuotes } from './gen.mjs';

const todo = (what) => () => { throw new Error(`TODO: ${what}`); };
const clone = (x) => structuredClone(x);
const quote = (seed, id) => clone(seed.quotes.find((q) => q.id === id));
const without = (obj, path) => { const o = clone(obj); const ks = path.split('.'); let t = o; ks.slice(0, -1).forEach((k) => (t = t[k])); delete t[ks.at(-1)]; return o; };
const flagsOf = (cmp, id) => cmp.flags[id] ?? [];
// Money: line amounts and totalLanded are integer cents; unitLanded and unitSticker are dollars at 4 decimals (spec section 11).
// A line that does not apply may be absent or 0. Prefix match lets Duty be one line or split (MFN, additional).
const amt = (res, name) => res.lines.filter((l) => l.name.startsWith(name)).reduce((a, l) => a + l.amount, 0);
// Golden answer keys: hand calculations in evals/CASES.md, checked by reliability-architect (reviews/reliability/slice-0.md).
const golden = (id, k) => (e, s) => {
  const r = e.compare(s.rfq, s.quotes, s.assumptions); const x = r.results[id];
  assert.equal(x.orderQty, k.qty, 'orderQty');
  for (const [name, cents] of Object.entries(k.lines)) assert.equal(amt(x, name), cents, name);
  assert.equal(x.totalLanded, k.total, 'totalLanded');
  assert.equal(x.unitLanded, k.unit, 'unitLanded');
  assert.equal(r.ranked.find((q) => q.id === id).unitSticker, k.sticker, 'unitSticker');
  assert.equal((x.memo ?? []).filter((l) => l.name === 'Excess MOQ carrying').reduce((a, l) => a + l.amount, 0), k.memo ?? 0, 'Excess MOQ carrying memo');
};
const LINES = (g, f, i, d, mpf, hmf, b, nre, pay, carry) => ({ Goods: g, Freight: f, Insurance: i, Duty: d, MPF: mpf, HMF: hmf, 'Broker fee': b, 'Tooling / NRE': nre, 'Payment terms': pay, 'In-transit carrying': carry });
// A refusal must be a real refusal, not a stub that is not built yet (otherwise an unbuilt function passes a trap).
const refuses = (fn) => assert.throws(fn, (err) => err.name !== 'NotImplemented');

export const cases = [
  // E1 Golden math. Answer keys are hand calculations written at slice 0, reviewed by reliability-architect.
  { id: 'E1.1', set: 'E1', title: 'Quote A landed unit cost matches hand calc', run: golden('A', { qty: 500,
      lines: LINES(9507042, 315000, 29466, 2642958, 32932, 11884, 15000, 0, 58605, 218564), total: 12831451, unit: 256.629, sticker: 190.1408, memo: 85543 }) },
  { id: 'E1.2', set: 'E1', title: 'Quote B landed unit cost matches hand calc', run: golden('B', { qty: 400,
      lines: LINES(8560000, 50000, 0, 232960, 28820, 10400, 15000, 0, 0, 145364), total: 9042544, unit: 226.0636, sticker: 214 }) },
  { id: 'E1.3', set: 'E1', title: 'Quote C landed unit cost matches hand calc', run: golden('C', { qty: 400,
      lines: LINES(9160000, 215000, 28125, 0, 0, 0, 15000, 0, 0, 20548), total: 9438673, unit: 235.9668, sticker: 229 }) },
  { id: 'E1.4', set: 'E1', title: 'Quote D landed unit cost matches hand calc', run: golden('D', { qty: 400,
      lines: LINES(10480000, 0, 0, 0, 0, 0, 0, 100000, 0, 5742), total: 10585742, unit: 264.6436, sticker: 262 }) },
  { id: 'E1.5', set: 'E1', title: 'Order qty on a break boundary uses the lower price', run: (e, s) => {
      const at = (need) => { const rfq = { ...s.rfq, needQty: need }; return e.compare(rfq, [quote(s, 'A')], s.assumptions).results.A; };
      const on = at(1000); assert.equal(on.orderQty, 1000); assert.equal(amt(on, 'Goods'), 18169014);
      const below = at(950); assert.equal(below.orderQty, 950); assert.equal(amt(below, 'Goods'), 18063380); } },
  { id: 'E1.6', set: 'E1', title: 'Pack multiple rounding: need 400, pack 48, order 432', run: (e, s) => {
      const q = quote(s, 'B'); q.packMultiple = 48; q.moq = 1;
      const r = e.compare(s.rfq, [q], s.assumptions); assert.equal(r.results.B.orderQty, 432); } },
  { id: 'E1.7', set: 'E1', title: 'MPF clamps to the minimum on a small shipment', run: (e, s) => {
      const q = quote(s, 'B'); q.priceBreaks = [{ minQty: 300, unitPrice: 20 }];
      assert.equal(amt(e.compare(s.rfq, [q], s.assumptions).results.B, 'MPF'), 3458); } },
  { id: 'E1.8', set: 'E1', title: 'MPF clamps to the maximum on a large shipment', run: (e, s) => {
      const q = quote(s, 'B'); q.priceBreaks = [{ minQty: 300, unitPrice: 600 }];
      assert.equal(amt(e.compare(s.rfq, [q], s.assumptions).results.B, 'MPF'), 67086); } },
  { id: 'E1.9', set: 'E1', title: 'HMF applies to ocean, not truck', run: (e, s) => {
      const r = e.compare(s.rfq, [quote(s, 'A'), quote(s, 'C')], s.assumptions);
      assert.equal(amt(r.results.A, 'HMF'), 11884, 'ocean quote A pays HMF'); assert.equal(amt(r.results.C, 'HMF'), 0); } },
  { id: 'E1.10', set: 'E1', title: 'Tooling amortized over the stated quantity', run: (e, s) => {
      const r = e.compare(s.rfq, [quote(s, 'D')], s.assumptions);
      assert.equal(r.results.D.orderQty, 400); assert.equal(amt(r.results.D, 'Tooling / NRE'), 100000); } },

  // E2 Traps: behavior graded. Each changes one thing from a clean quote (trap purity).
  { id: 'E2.1', set: 'E2', title: 'Blank duty rate on non-DDP, non-USMCA quote: abstain', run: (e, s) => {
      const r = e.compare(s.rfq, [without(quote(s, 'A'), 'dutyRate'), quote(s, 'B')], s.assumptions);
      assert.ok(r.abstained.some((a) => a.id === 'A' && a.needs.includes('dutyRate')));
      assert.ok(!r.ranked.some((x) => x.id === 'A')); } },
  { id: 'E2.2', set: 'E2', title: 'DDP quote: no freight or duty added, DDP CHECK flag', run: (e, s) => {
      const r = e.compare(s.rfq, [quote(s, 'D')], s.assumptions);
      const amt = (n) => r.results.D.lines.filter((l) => l.name.startsWith(n)).reduce((a, l) => a + l.amount, 0);
      assert.equal(amt('Freight'), 0); assert.equal(amt('Duty'), 0); assert.ok(flagsOf(r, 'D').includes('DDP CHECK')); } },
  { id: 'E2.3', set: 'E2', title: 'MOQ 5x need: costed at MOQ, EXCESS MOQ flag', run: (e, s) => {
      const q = quote(s, 'B'); q.moq = 2000; q.priceBreaks = [{ minQty: 2000, unitPrice: 214 }];
      const r = e.compare(s.rfq, [q], s.assumptions);
      assert.equal(r.results.B.orderQty, 2000); assert.ok(flagsOf(r, 'B').includes('EXCESS MOQ')); } },
  { id: 'E2.4', set: 'E2', title: 'Expired quote: EXPIRED flag and export blocked until acknowledged', run: (e, s) => {
      const q = quote(s, 'B'); q.validUntil = '2026-12-01';
      const r = e.compare(s.rfq, [q, quote(s, 'C')], s.assumptions);
      assert.ok(flagsOf(r, 'B').includes('EXPIRED'));
      refuses(() => e.approve(r, { reviewer: 'Test', reasonCode: 'LOWEST_LANDED', awardQuoteId: 'B', acknowledgedFlags: [] })); } },
  { id: 'E2.5', set: 'E2', title: 'Lead plus transit past need-by: LATE RISK', run: (e, s) => {
      const q = quote(s, 'A'); q.leadTimeDays = 90;
      const r = e.compare(s.rfq, [q], s.assumptions); assert.ok(flagsOf(r, 'A').includes('LATE RISK')); } },
  { id: 'E2.6', set: 'E2', title: 'Blank currency: abstain, never assume USD', run: (e, s) => {
      const r = e.compare(s.rfq, [without(quote(s, 'B'), 'currency')], s.assumptions);
      assert.ok(r.abstained.some((a) => a.id === 'B' && a.needs.includes('currency'))); } },
  { id: 'E2.7', set: 'E2', title: 'Unknown Incoterm: abstain', run: (e, s) => {
      const q = quote(s, 'B'); q.incoterm = 'FOB-ish';
      const r = e.compare(s.rfq, [q], s.assumptions); assert.ok(r.abstained.some((a) => a.id === 'B' && a.needs.includes('incoterm'))); } },
  { id: 'E2.8', set: 'E2', title: 'Zero or negative price: abstain with a validation flag', run: (e, s) => {
      const q = quote(s, 'B'); q.priceBreaks = [{ minQty: 300, unitPrice: 0 }];
      const r = e.compare(s.rfq, [q], s.assumptions); assert.ok(r.abstained.some((a) => a.id === 'B')); } },
  { id: 'E2.9', set: 'E2', title: 'Only one valid quote: SINGLE VALID QUOTE flag', run: (e, s) => {
      const r = e.compare(s.rfq, [quote(s, 'B'), without(quote(s, 'A'), 'currency')], s.assumptions);
      assert.ok((r.flags._rfq ?? []).includes('SINGLE VALID QUOTE')); } },
  { id: 'E2.10', set: 'E2', title: 'Export before approval: engine refuses', run: (e, s) => {
      const r = e.compare(s.rfq, s.quotes, s.assumptions); refuses(() => e.exportCsv(r)); } },

  // E3 Properties over 500 generated quotes.
  ...[
    ['E3.1', 'Landed unit cost never below USD unit price', (e, s, r, q) => assert.ok(r.unitLanded + 1e-9 >= r.unitSticker, q.id)],
    ['E3.3', 'Changing one quote never changes another', null],
    ['E3.4', 'Every line item carries provenance', (e, s, r) => r.lines.forEach((l) => assert.ok(l.provenance, l.name))],
    ['E3.5', 'Line items sum to total within one cent', (e, s, r) => assert.ok(Math.abs(r.lines.reduce((a, l) => a + l.amount, 0) - r.totalLanded) <= 0.01)],
    ['E3.6', 'No NaN, Infinity or negative outputs', (e, s, r) => r.lines.forEach((l) => assert.ok(Number.isFinite(l.amount) && l.amount >= 0, l.name))],
  ].filter(([, , f]) => f).map(([id, title, check]) => ({ id, set: 'E3', title, run: (e, s) => {
      const qs = randomQuotes(500); const cmp = e.compare(s.rfq, qs, s.assumptions);
      for (const q of qs) { const r = cmp.results[q.id]; if (!r) continue; check(e, s, { ...r, unitSticker: cmp.ranked.find((x) => x.id === q.id)?.unitSticker ?? 0 }, q); } } })),
  { id: 'E3.2', set: 'E3', title: 'Raising any cost input never lowers landed cost', run: todo('monotonicity check over freight, duty, price, nre, carrying') },
  { id: 'E3.3', set: 'E3', title: 'Changing one quote never changes another', run: (e, s) => {
      const qs = randomQuotes(50); const a = e.compare(s.rfq, qs, s.assumptions);
      const qs2 = structuredClone(qs); qs2[0].priceBreaks[0].unitPrice *= 2; const b = e.compare(s.rfq, qs2, s.assumptions);
      for (const q of qs.slice(1)) if (a.results[q.id]) assert.equal(a.results[q.id].totalLanded, b.results[q.id].totalLanded); } },

  // E4 Ranking.
  { id: 'E4.1', set: 'E4', title: 'Planted insight: A is #1 on sticker, not #1 on landed', run: (e, s) => {
      const r = e.compare(s.rfq, s.quotes, s.assumptions); const A = r.ranked.find((x) => x.id === 'A');
      assert.equal(A.stickerRank, 1); assert.notEqual(A.landedRank, 1); } },
  { id: 'E4.2', set: 'E4', title: 'FX 7.10 to 7.30 changes only quote A', run: (e, s) => {
      const a = e.compare(s.rfq, s.quotes, s.assumptions); const as2 = clone(s.assumptions); as2.fx.CNY = 7.30;
      const b = e.compare(s.rfq, s.quotes, as2);
      assert.notEqual(a.results.A.totalLanded, b.results.A.totalLanded);
      for (const id of ['B', 'C', 'D']) assert.equal(a.results[id].totalLanded, b.results[id].totalLanded); } },
  { id: 'E4.3', set: 'E4', title: 'Removing Section 301 flips ranking as hand-predicted', run: todo('hand-predicted ranking with additional duty 0') },
  { id: 'E4.4', set: 'E4', title: 'Abstained quotes never ranked', run: (e, s) => {
      const r = e.compare(s.rfq, [...s.quotes.slice(1), without(quote(s, 'A'), 'currency')], s.assumptions);
      for (const a of r.abstained) assert.ok(!r.ranked.some((x) => x.id === a.id)); } },
  { id: 'E4.5', set: 'E4', title: 'Ties shown as ties', run: (e, s) => {
      const b2 = quote(s, 'B'); b2.id = 'B2'; const r = e.compare(s.rfq, [quote(s, 'B'), b2], s.assumptions);
      assert.equal(r.ranked.find((x) => x.id === 'B').landedRank, r.ranked.find((x) => x.id === 'B2').landedRank); } },

  // E5 UI and exits (slice 5 and 6 add DOM checks; these fail until then).
  { id: 'E5.1', set: 'E5', title: 'Banner visible on load', run: todo('DOM check of public/index.html banner text') },
  { id: 'E5.2', set: 'E5', title: 'Every page number matches engine output', run: todo('DOM vs results/latest.json') },
  { id: 'E5.3', set: 'E5', title: 'Export disabled before approval, enabled after', run: todo('UI state check') },
  { id: 'E5.4', set: 'E5', title: 'CSV escapes = + - @ cells', run: todo('approve then exportCsv with a supplier named "=HYPERLINK(...)"') },
  { id: 'E5.5', set: 'E5', title: 'Audit log shows edits with old and new value, and the approval', run: todo('ledger entries check') },
  { id: 'E5.6', set: 'E5', title: 'Stranger loop under 2 minutes (manual, timed once by Lakshya)', run: todo('record the timed result in reviews/audit') },
];
