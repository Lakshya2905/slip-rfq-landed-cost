// Frozen eval cases (evals/CASES.md). Each case: { id, set, title, run(engine, seed) } where run throws on failure.
// TODO cases fail on purpose until their answer key or check is written. They are RED, never skipped.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { randomQuotes, rng } from './gen.mjs';
import { golden as ledgerGolden } from './ledger-golden.mjs';
import { exactLanded } from './exact.mjs';

const todo = (what) => () => { throw new Error(`TODO: ${what}`); };
const clone = (x) => structuredClone(x);
const quote = (seed, id) => clone(seed.quotes.find((q) => q.id === id));
const without = (obj, path) => { const o = clone(obj); const ks = path.split('.'); let t = o; ks.slice(0, -1).forEach((k) => (t = t[k])); delete t[ks.at(-1)]; return o; };
const flagsOf = (cmp, id) => cmp.flags[id] ?? [];
// Money: line amounts and totalLanded are integer cents; unitLanded and unitSticker are dollars at 4 decimals (spec section 11).
// A line that does not apply may be absent or 0. Prefix match lets Duty be one line or split (MFN, additional).
const amt = (res, name) => res.lines.filter((l) => l.name.startsWith(name)).reduce((a, l) => a + l.amount, 0);
// Golden answer keys: hand calculations in evals/CASES.md, checked by reliability-architect (reviews/reliability/slice-0.md).
// build(s) returns the quotes to compare; default is the four seeded quotes.
const golden = (id, k, build = (s) => s.quotes) => (e, s) => {
  const r = e.compare(s.rfq, build(s), s.assumptions); const x = r.results[id];
  assert.ok(x, `${id} abstained: ${JSON.stringify(r.abstained)}`);
  assert.equal(x.orderQty, k.qty, 'orderQty');
  for (const [name, cents] of Object.entries(k.lines)) assert.equal(amt(x, name), cents, name);
  assert.equal(x.totalLanded, k.total, 'totalLanded');
  assert.equal(x.unitLanded, k.unit, 'unitLanded');
  assert.equal(r.ranked.find((q) => q.id === id).unitSticker, k.sticker, 'unitSticker');
  assert.equal((x.memo ?? []).filter((l) => l.name === 'Excess MOQ carrying').reduce((a, l) => a + l.amount, 0), k.memo ?? 0, 'Excess MOQ carrying memo');
};
const variant = (id, change) => (s) => { const q = quote(s, id); change(q); return [q]; };
const LINES = (g, f, i, d, mpf, hmf, b, nre, pay, carry) => ({ Goods: g, Freight: f, Insurance: i, Duty: d, MPF: mpf, HMF: hmf, 'Broker fee': b, 'Tooling / NRE': nre, 'Payment terms': pay, 'In-transit carrying': carry });
// A refusal must be a named Refusal with a code (spec section 11, slice 2), so a crash or an unbuilt stub never passes a trap.
const refuses = (fn, code) => assert.throws(fn, (err) => err.name === 'Refusal' && typeof err.code === 'string' && (code === undefined || err.code === code));
const ALLOWED_PROVENANCE = ['from quote', 'user assumption', 'default (illustrative)', 'computed'];
// E1 golden keys for the seeded quotes; the harness also checks data/answer-key.json against these.
// E6 ledger helpers (slice 3). Times are fixed text, never the clock.
const nodeSha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const ZERO64 = '0'.repeat(64);
const atS = (i) => new Date(Date.UTC(2026, 11, 21, 9, 0, 0) + i * 1000).toISOString().slice(0, 19) + 'Z';
const edit = (i) => ({ scope: 'assumption', target: null, field: 'fx.CNY', old: 7.1, new: Math.round(710 + i) / 100 + 1 });
const fill = (L, n, step = 1) => { for (let i = 0; i < n; i++) L.append('INPUT_EDITED', edit(i), atS(i * step)); return L; };
const bad = (badSeq, reason) => ({ ok: false, badSeq, reason });
// Re-hash one parsed line with node:crypto (the hashed object is every field but hash).
const rehash = (e, o) => { const { hash, ...rest } = o; return { ...o, hash: nodeSha(e.canonicalJson(rest)) }; };
const VALID = {
  INPUT_EDITED: () => edit(0),
  COMPARE_RUN: () => ({ inputsHash: 'cd'.repeat(32), outputHash: 'ef'.repeat(32), rankedIds: ['B', 'C', 'A', 'D'], flagCount: 3 }),
  FLAG_ACKNOWLEDGED: () => ({ quoteId: 'A', flag: 'FX EXPOSURE' }),
  APPROVAL: () => ({ reviewer: 'Test Reviewer', reasonCode: 'LOWEST_LANDED', awardQuoteId: 'B', acknowledgedFlags: ['EXPIRED'], outputHash: 'ab'.repeat(32) }),
  EXPORT: () => ({ format: 'csv', approvalSeq: 0, rowCount: 4, fileHash: '12'.repeat(32) }),
  OVERRIDE: () => ({ quoteId: 'A', field: 'freight.main', old: 3150, new: 3300, reasonCode: 'SUPPLIER_CONFIRMED' }),
};
export const E1_KEY = {
  A: { qty: 500, lines: LINES(9507042, 315000, 29466, 2642958, 32932, 11884, 15000, 0, 58605, 218564), total: 12831451, unit: 256.629, sticker: 190.1408, memo: 85543 },
  B: { qty: 400, lines: LINES(8560000, 50000, 0, 232960, 28820, 10400, 15000, 0, 0, 145364), total: 9042544, unit: 226.0636, sticker: 214 },
  C: { qty: 400, lines: LINES(9160000, 215000, 28125, 0, 0, 0, 15000, 0, 0, 20548), total: 9438673, unit: 235.9668, sticker: 229 },
  D: { qty: 400, lines: LINES(10480000, 0, 0, 0, 0, 0, 0, 100000, 0, 5742), total: 10585742, unit: 264.6436, sticker: 262 },
};

export const cases = [
  // E1 Golden math. Answer keys are hand calculations written at slice 0, reviewed by reliability-architect.
  { id: 'E1.1', set: 'E1', title: 'Quote A landed unit cost matches hand calc', run: golden('A', E1_KEY.A) },
  { id: 'E1.2', set: 'E1', title: 'Quote B landed unit cost matches hand calc', run: golden('B', E1_KEY.B) },
  { id: 'E1.3', set: 'E1', title: 'Quote C landed unit cost matches hand calc', run: golden('C', E1_KEY.C) },
  { id: 'E1.4', set: 'E1', title: 'Quote D landed unit cost matches hand calc', run: golden('D', E1_KEY.D) },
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
  // E1.11 to E1.15 added at slice 1 (Lakshya, 2026-12-18). Hand calcs in evals/CASES.md.
  { id: 'E1.11', set: 'E1', title: 'EXW quote: origin, main and destination freight', run: golden('A', { qty: 500,
      lines: LINES(9507042, 355000, 29586, 2642958, 32932, 11884, 15000, 0, 58605, 219266), total: 12872273, unit: 257.4455, sticker: 190.1408, memo: 85815 },
      variant('A', (q) => { q.incoterm = 'EXW'; q.freight = { origin: 400, main: 2600, destination: 550 }; })) },
  { id: 'E1.12', set: 'E1', title: 'CIP quote: no insurance, customs value deducts freight in the price', run: golden('B', { qty: 400,
      lines: LINES(8560000, 65000, 0, 293300, 29028, 10475, 15000, 0, 0, 146602), total: 9119405, unit: 227.9851, sticker: 214 },
      variant('B', (q) => { q.incoterm = 'CIP'; q.freight = { destination: 650 }; q.intlFreightInsuranceInPrice = 1800; q.dutyRate = { mfn: 0.035, additional: 0 }; })) },
  { id: 'E1.13', set: 'E1', title: 'DAP quote with tooling: no freight or insurance, tooling in customs value', run: golden('B', { qty: 400,
      lines: LINES(8960000, 0, 0, 1116160, 30206, 10900, 15000, 50000, 0, 165636), total: 10347902, unit: 258.6976, sticker: 224 },
      variant('B', (q) => { q.incoterm = 'DAP'; q.priceBreaks = [{ minQty: 300, unitPrice: 224 }]; delete q.freight; q.intlFreightInsuranceInPrice = 2900;
        q.dutyRate = { mfn: 0.028, additional: 0.10 }; q.nre = 3000; q.nreAmortizationQty = 2400; })) },
  { id: 'E1.14', set: 'E1', title: 'Air quote: no HMF, short transit', run: golden('A', { qty: 500,
      lines: LINES(9507042, 1010000, 31551, 2642958, 32932, 0, 15000, 0, 58605, 36055), total: 13334143, unit: 266.6829, sticker: 190.1408, memo: 88894 },
      variant('A', (q) => { q.incoterm = 'FCA'; q.mode = 'air'; q.freight = { main: 9800, destination: 300 }; q.transitDays = 5; })) },
  { id: 'E1.15', set: 'E1', title: 'Every line shows its formula; quote A duty formula matches the hand calc', run: (e, s) => {
      const r = e.compare(s.rfq, s.quotes, s.assumptions);
      for (const id of ['A', 'B', 'C', 'D']) {
        assert.equal(r.results[id].lines.length, 10, `${id} has 10 lines`);
        for (const l of r.results[id].lines) assert.ok(typeof l.formula === 'string' && l.formula.length > 0, `${id} ${l.name} formula`);
      }
      assert.equal(r.results.A.lines.find((l) => l.name === 'Duty').formula, '95,070.42 x (2.8% + 25%)'); } },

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
      const decision = { reviewer: 'Test', reasonCode: 'LOWEST_LANDED', awardQuoteId: 'B', acknowledgedFlags: [] };
      refuses(() => e.approve(r, decision), 'UNACKNOWLEDGED_FLAG');
      // Differential (slice 2, Lakshya B2): acknowledging EXPIRED removes the refusal, so the flag is the only reason.
      try { e.approve(r, { ...decision, acknowledgedFlags: ['EXPIRED'] }); } catch (err) { assert.notEqual(err.name, 'Refusal', `refused for ${err.code}`); } } },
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
      const r = e.compare(s.rfq, s.quotes, s.assumptions); refuses(() => e.exportCsv(r), 'NOT_APPROVED');
      refuses(() => e.exportCsv({ ...r, approved: true }), 'NOT_APPROVED'); } },
  // E2.11 to E2.15 added at slice 2 (Lakshya, 2026-12-18). Each changes one thing from a clean quote.
  { id: 'E2.11', set: 'E2', title: 'Deduction above goods value: customs value below 0 abstains', run: (e, s) => {
      const q = quote(s, 'B'); q.intlFreightInsuranceInPrice = 90000;
      const r = e.compare(s.rfq, [q], s.assumptions);
      assert.ok(r.abstained.some((a) => a.id === 'B' && a.needs.includes('intlFreightInsuranceInPrice'))); assert.equal(r.results.B, undefined); } },
  { id: 'E2.12', set: 'E2', title: 'Values the Incoterm ignores (FOB deduction, DDP duty rate): INPUT CONFLICT, cost unchanged', run: (e, s) => {
      const q = quote(s, 'A'); q.intlFreightInsuranceInPrice = 2400; const base = quote(s, 'A'); base.id = 'A0';
      const r = e.compare(s.rfq, [q, base], s.assumptions);
      assert.equal(r.results.A.totalLanded, 12831451); assert.equal(r.results.A0.totalLanded, 12831451);
      assert.ok(flagsOf(r, 'A').includes('INPUT CONFLICT')); assert.ok(!flagsOf(r, 'A0').includes('INPUT CONFLICT'));
      // Second half (idea 1 ii): a duty rate on a DDP quote is not used and is flagged.
      const d = quote(s, 'D'); d.dutyRate = { mfn: 0.028, additional: 0 }; const d0 = quote(s, 'D'); d0.id = 'D0';
      const r2 = e.compare(s.rfq, [d, d0], s.assumptions);
      assert.equal(r2.results.D.totalLanded, 10585742); assert.ok(flagsOf(r2, 'D').includes('INPUT CONFLICT')); assert.ok(!flagsOf(r2, 'D0').includes('INPUT CONFLICT')); } },
  { id: 'E2.13', set: 'E2', title: 'Odd currency abstains and is never echoed', run: (e, s) => {
      const q = quote(s, 'B'); q.currency = '<img src=x>';
      const r = e.compare(s.rfq, [q], s.assumptions);
      assert.ok(r.abstained.some((a) => a.id === 'B' && a.needs.includes('currency'))); assert.ok(!JSON.stringify(r).includes('<img'));
      const q2 = quote(s, 'B'); q2.currency = 'EUR';
      assert.ok(e.compare(s.rfq, [q2], s.assumptions).abstained.some((a) => a.id === 'B' && a.needs.includes('currency'))); } },
  { id: 'E2.14', set: 'E2', title: 'Unknown freight key abstains and is never echoed', run: (e, s) => {
      const q = quote(s, 'B'); q.freight = { destination: 500, customsexam: 300 };
      const r = e.compare(s.rfq, [q], s.assumptions);
      assert.ok(r.abstained.some((a) => a.id === 'B' && a.needs.includes('freight'))); assert.ok(!JSON.stringify(r).includes('customsexam')); } },
  { id: 'E2.15', set: 'E2', title: 'USMCA ticked: USMCA CHECK flag, numbers unchanged', run: (e, s) => {
      const r = e.compare(s.rfq, [quote(s, 'B'), quote(s, 'C')], s.assumptions);
      assert.ok(flagsOf(r, 'C').includes('USMCA CHECK')); assert.equal(r.results.C.totalLanded, 9438673); assert.ok(!flagsOf(r, 'B').includes('USMCA CHECK'));
      const un = quote(s, 'C'); un.usmcaQualifies = false;
      assert.ok(e.compare(s.rfq, [un], s.assumptions).abstained.some((a) => a.id === 'C' && a.needs.includes('dutyRate'))); } },

  // E3 Properties over 500 generated quotes.
  ...[
    ['E3.1', 'Landed unit cost never below USD unit price', (e, s, r, q) => assert.ok(r.unitLanded + 1e-9 >= r.unitSticker, q.id)],
    ['E3.3', 'Changing one quote never changes another', null],
    ['E3.4', 'Every line item carries provenance', (e, s, r) => r.lines.forEach((l) => {
      assert.ok(ALLOWED_PROVENANCE.includes(l.provenance), l.name); // tightened at slice 2 (Lakshya Q4): one of the four values
      for (const i of l.inputs ?? []) assert.ok(ALLOWED_PROVENANCE.includes(i.provenance), `${l.name} input ${i.name}`); })],
    ['E3.5', 'Line items sum to total within one cent', (e, s, r) => assert.ok(Math.abs(r.lines.reduce((a, l) => a + l.amount, 0) - r.totalLanded) <= 0.01)],
    ['E3.6', 'No NaN, Infinity or negative outputs', (e, s, r) => r.lines.forEach((l) => assert.ok(Number.isFinite(l.amount) && l.amount >= 0, l.name))],
  ].filter(([, , f]) => f).map(([id, title, check]) => ({ id, set: 'E3', title, run: (e, s) => {
      const qs = randomQuotes(500); const cmp = e.compare(s.rfq, qs, s.assumptions);
      for (const q of qs) { const r = cmp.results[q.id]; assert.ok(r, `${q.id} is complete but abstained`); check(e, s, { ...r, unitSticker: cmp.ranked.find((x) => x.id === q.id)?.unitSticker ?? 0 }, q); } } })),
  { id: 'E3.2', set: 'E3', title: 'Raising any cost input never lowers landed cost', run: (e, s) => {
      // Exact cents. MPF test baseline (not real rates) so both clamps bind on many quotes (reliability slice-2 Q-b).
      const base = clone(s.assumptions); base.mpf = { rate: 0.001, min: 100, max: 200, provenance: 'default (illustrative)' };
      const qs = randomQuotes(60, 11);
      const totals = (quotes, a) => { const r = e.compare(s.rfq, quotes, a); for (const q of quotes) assert.ok(r.results[q.id], `${q.id} must rank`); return Object.fromEntries(quotes.map((q) => [q.id, r.results[q.id].totalLanded])); };
      const t0 = totals(qs, base);
      const qBump = (f) => { const c = clone(qs); c.forEach(f); return totals(c, base); };
      const aBump = (f) => { const a = clone(base); f(a); return totals(qs, a); };
      const up = [
        ['unit price', qBump((q) => q.priceBreaks.forEach((b) => { b.unitPrice = Math.round(b.unitPrice * 105) / 100; }))],
        ['freight origin', qBump((q) => { q.freight.origin += 100; })], ['freight main', qBump((q) => { q.freight.main += 100; })],
        ['freight destination', qBump((q) => { q.freight.destination += 100; })],
        ['duty mfn', qBump((q) => { q.dutyRate.mfn += 0.01; })], ['duty additional', qBump((q) => { q.dutyRate.additional += 0.05; })],
        ['nre', qBump((q) => { q.nre += 500; })], ['deposit', qBump((q) => { q.depositPct = Math.min(1, q.depositPct + 0.1); })],
        ['days paid early', qBump((q) => { q.daysPaidEarly += 10; })], ['transit days', qBump((q) => { q.transitDays += 5; })],
        ['carrying rate', aBump((a) => { a.carryingRateAnnual.value += 0.02; })], ['cost of capital', aBump((a) => { a.costOfCapitalAnnual.value += 0.02; })],
        ['insurance rate', aBump((a) => { a.insuranceRate.value += 0.001; })], ['HMF rate', aBump((a) => { a.hmfRate.value += 0.0005; })],
        ['broker fee', aBump((a) => { a.brokerFee.value += 50; })], ['MPF rate', aBump((a) => { a.mpf.rate += 0.0002; })],
        ['MPF min', aBump((a) => { a.mpf.min += 20; })], ['MPF max', aBump((a) => { a.mpf.max += 20; })],
      ];
      for (const [name, t] of up) {
        for (const id of Object.keys(t0)) assert.ok(t[id] >= t0[id], `${name} lowered ${id}`);
        assert.ok(Object.keys(t0).some((id) => t[id] > t0[id]), `${name} raised no quote (bump too weak to test)`);
      }
      const down = [
        ['freight and insurance in price', qBump((q) => { if (q.intlFreightInsuranceInPrice !== undefined) q.intlFreightInsuranceInPrice += 100; })],
        ['amortization qty', qBump((q) => { q.nreAmortizationQty += 100; })],
      ];
      for (const [name, t] of down) for (const id of Object.keys(t0)) assert.ok(t[id] <= t0[id], `${name} raised ${id}`);
      const same = [['lead time', qBump((q) => { q.leadTimeDays += 30; })], ['valid until', qBump((q) => { q.validUntil = '2026-01-01'; })]];
      for (const [name, t] of same) assert.deepEqual(t, t0, `${name} changed a total`); } },
  { id: 'E3.8', set: 'E3', title: 'Dates change flags only: totals and ranks equal for any decision date', run: (e, s) => {
      const src = readFileSync(new URL('../src/engine/index.mjs', import.meta.url), 'utf8');
      assert.ok(!/Date\.now\s*\(|new\s+Date\s*\(/.test(src), 'engine must not read the clock');
      const qs = [...s.quotes, ...randomQuotes(40, 5)];
      const run = (today) => { const rfq = { ...s.rfq }; if (today === undefined) delete rfq.today; else rfq.today = today; return e.compare(rfq, qs, s.assumptions); };
      const runs = [s.rfq.today, '2027-03-01', '2026-01-01', undefined, 'tomorrow'].map(run);
      for (const r of runs.slice(1)) {
        assert.deepEqual(JSON.parse(JSON.stringify(r.results)), JSON.parse(JSON.stringify(runs[0].results)));
        assert.deepEqual(r.ranked, runs[0].ranked); assert.deepEqual(r.abstained, runs[0].abstained);
      }
      assert.notDeepEqual(JSON.stringify(runs[0].flags), JSON.stringify(runs[1].flags), 'dates must change some flag');
      assert.ok(!runs[0].flags._rfq.includes('DATE CHECKS SKIPPED'));
      for (const r of runs.slice(3)) assert.ok(r.flags._rfq.includes('DATE CHECKS SKIPPED')); } },
  { id: 'E3.3', set: 'E3', title: 'Changing one quote never changes another', run: (e, s) => {
      const qs = randomQuotes(50); const a = e.compare(s.rfq, qs, s.assumptions);
      const qs2 = structuredClone(qs); qs2[0].priceBreaks[0].unitPrice *= 2; const b = e.compare(s.rfq, qs2, s.assumptions);
      for (const q of qs.slice(1)) if (a.results[q.id]) assert.equal(a.results[q.id].totalLanded, b.results[q.id].totalLanded); } },

  { id: 'E3.7', set: 'E3', title: 'Engine matches an independent exact calculator to the cent on 200 generated quotes', run: (e, s) => {
      const src = readFileSync(new URL('./exact.mjs', import.meta.url), 'utf8');
      assert.ok(!/from\s+['"][^'"]*src\//.test(src) && !/import\s*\(|require\s*\(/.test(src), 'evals/exact.mjs must not import src/');
      const qs = randomQuotes(200, 7); const cmp = e.compare(s.rfq, qs, s.assumptions);
      for (const q of qs) {
        const r = cmp.results[q.id]; assert.ok(r, `${q.id} must rank but abstained`);
        const x = exactLanded(s.rfq, q, s.assumptions);
        assert.equal(r.orderQty, x.orderQty, `${q.id} orderQty`);
        for (const [name, cents] of Object.entries(x.lines)) assert.equal(amt(r, name), Number(cents), `${q.id} ${name}`);
        assert.equal(r.totalLanded, Number(x.total), `${q.id} total`);
        assert.equal(r.unitLanded, Number(x.unitTenThousandths) / 10000, `${q.id} unit`);
        assert.equal(r.memo[0]?.amount ?? 0, x.memo === null ? null : Number(x.memo), `${q.id} memo`);
      } } },

  // E4 Ranking.
  { id: 'E4.1', set: 'E4', title: 'Planted insight: A is #1 on sticker, not #1 on landed', run: (e, s) => {
      const r = e.compare(s.rfq, s.quotes, s.assumptions); const A = r.ranked.find((x) => x.id === 'A');
      assert.equal(A.stickerRank, 1); assert.notEqual(A.landedRank, 1); } },
  { id: 'E4.2', set: 'E4', title: 'FX 7.10 to 7.30 changes only quote A', run: (e, s) => {
      const a = e.compare(s.rfq, s.quotes, s.assumptions); const as2 = clone(s.assumptions); as2.fx.CNY = 7.30;
      const b = e.compare(s.rfq, s.quotes, as2);
      assert.notEqual(a.results.A.totalLanded, b.results.A.totalLanded);
      for (const id of ['B', 'C', 'D']) assert.equal(a.results[id].totalLanded, b.results[id].totalLanded); } },
  { id: 'E4.3', set: 'E4', title: 'Removing Section 301 flips ranking as hand-predicted', run: (e, s) => {
      const qs = clone(s.quotes); qs.find((q) => q.id === 'A').dutyRate.additional = 0; // set to 0, not deleted (a deleted field abstains)
      const r = e.compare(s.rfq, qs, s.assumptions);
      assert.equal(r.results.A.totalLanded, 10413016); assert.equal(r.results.A.unitLanded, 208.2603);
      assert.deepEqual(r.ranked.map((x) => x.id), ['A', 'B', 'C', 'D']); } },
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
  // E6 Ledger (slice 3, Lakshya "5a"). Designs: reviews/reliability/slice-3.md section 7.
  { id: 'E6.1', set: 'E6', title: 'SHA-256 matches standard test values and node:crypto', run: (e) => {
      const V = [['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'], ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
        ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
        ['abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu', 'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1'],
        ['a'.repeat(1e6), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0'],
        ['The quick brown fox jumps over the lazy dog', 'd7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592']];
      for (const [t, h] of V) assert.equal(e.sha256Hex(t), h, `vector of length ${t.length}`);
      for (let n = 0; n <= 200; n++) assert.equal(e.sha256Hex('a'.repeat(n)), nodeSha('a'.repeat(n)), `a x ${n}`);
      for (const c of ['é', '€', '\u{1F600}']) for (let n = 0; n <= 70; n++) assert.equal(e.sha256Hex(c.repeat(n)), nodeSha(c.repeat(n)), `${c} x ${n}`);
      const r = rng(7); const pool = 'aZ09 "\\\n\té€\u{1F600}\u2028{}[]:,';
      for (let i = 0; i < 200; i++) { let t = ''; const len = Math.floor(r() * 300); for (let j = 0; j < len; j++) t += [...pool][Math.floor(r() * [...pool].length)]; assert.equal(e.sha256Hex(t), nodeSha(t), `random ${i}`); } } },
  { id: 'E6.2', set: 'E6', title: 'Chain verifies after 1, 2, 50 and 1,000 appends', run: (e) => {
      const empty = e.createLedger();
      assert.deepEqual(empty.verify(), { ok: true, length: 0, head: ZERO64 }); assert.equal(empty.head(), ZERO64); assert.deepEqual([...empty.entries()], []); assert.equal(empty.toJsonl(), '');
      for (const n of [1, 2, 50, 1000]) {
        const L = fill(e.createLedger(), n); const es = L.entries();
        assert.deepEqual(L.verify(), { ok: true, length: n, head: L.head() }); assert.equal(es.length, n);
        es.forEach((x, i) => {
          assert.equal(x.seq, i); assert.equal(x.v, 1); assert.match(x.hash, /^[0-9a-f]{64}$/);
          assert.equal(x.prev, i === 0 ? ZERO64 : es[i - 1].hash, `prev ${i}`);
          if (n === 50) { const { hash, ...rest } = x; assert.equal(hash, nodeSha(e.canonicalJson(rest)), `hash ${i}`); }
        });
        assert.equal(L.head(), es.at(-1).hash);
      } } },
  { id: 'E6.3', set: 'E6', title: 'Fixed log matches the independent golden head and text', run: (e) => {
      const g = ledgerGolden(); const AB = 'ab'.repeat(32);
      const evs = [['INPUT_EDITED', { field: 'fx.CNY', new: 7.3, old: 7.1, scope: 'assumption', target: null }, '2026-12-21T09:00:00Z'],
        ['INPUT_EDITED', { field: 'incoterm', new: 'CIF', old: 'FOB-ish "sea" a\\b', scope: 'quote', target: 'B' }, '2026-12-21T09:00:00Z'],
        ['APPROVAL', { acknowledgedFlags: [], awardQuoteId: 'B', outputHash: AB, reasonCode: 'LOWEST_LANDED', reviewer: 'Test Reviewer Zoë € \u{1F600}' }, '2026-12-21T09:05:00Z']];
      const L = e.createLedger(); for (const [t, p, a] of evs) L.append(t, p, a);
      assert.equal(L.head(), '2d309d3eee30f4d17f544f14c3d8e884568ba4362a2303fbde3065f6e8eec0f0'); assert.equal(L.head(), g.head); assert.equal(L.toJsonl(), g.jsonl);
      const R = e.createLedger(); for (const [t, p, a] of evs) R.append(t, Object.fromEntries(Object.entries(p).reverse()), a);
      assert.equal(R.head(), g.head, 'key order of the input must not matter');
      const nul = Object.create(null); nul.x = 1;
      const table = [[{ b: 1, a: 2 }, '{"a":2,"b":1}'], [{ B: 1, a: 2 }, '{"B":1,"a":2}'], [{ 10: 1, 9: 2, a: 3 }, '{"10":1,"9":2,"a":3}'],
        [{ '\uFFFF': 1, '\u{1F600}': 2 }, '{"\u{1F600}":2,"\uFFFF":1}'], [[1, [2, [3]], null], '[1,[2,[3]],null]'],
        [-0, '0'], [1e21, '1e+21'], [5e-324, '5e-324'], [0.1 + 0.2, '0.30000000000000004'], [nul, '{"x":1}'], ['a\u2028b', '"a\u2028b"']];
      for (const [x, t] of table) assert.equal(e.canonicalJson(x), t);
      assert.notEqual(e.canonicalJson({ e: 'é' }), e.canonicalJson({ e: 'é' }));
      for (const x of [{ a: undefined }, [undefined], NaN, Infinity, 1n, '\uD800', new Date(0), [, 1], () => 1]) assert.throws(() => e.canonicalJson(x)); } },
  { id: 'E6.4', set: 'E6', title: 'Tampering is caught at the right line with the right reason', run: (e) => {
      const L = fill(e.createLedger(), 5, 10); const text = L.toJsonl(); const head = L.head();
      const lines = text.slice(0, -1).split('\n'); const P = (i) => JSON.parse(lines[i]);
      const C = (o) => e.canonicalJson(o); const join = (ls) => ls.join('\n') + '\n';
      assert.deepEqual(e.verifyJsonl(text, head), { ok: true, length: 5, head });
      const at = (f) => { const ls = [...lines]; f(ls); return e.verifyJsonl(join(ls)); };
      assert.deepEqual(at((ls) => { const o = P(2); o.payload = { ...o.payload, new: 99 }; ls[2] = C(o); }), bad(2, 'BAD_HASH'));
      assert.deepEqual(at((ls) => { const o = P(2); o.hash = (o.hash[0] === 'a' ? 'b' : 'a') + o.hash.slice(1); ls[2] = C(o); }), bad(2, 'BAD_HASH'));
      assert.deepEqual(at((ls) => { const o = P(2); o.at = atS(21); ls[2] = C(o); }), bad(2, 'BAD_HASH'));
      assert.deepEqual(at((ls) => { [ls[1], ls[2]] = [ls[2], ls[1]]; }), bad(1, 'BAD_SEQ'));
      assert.deepEqual(at((ls) => { ls.splice(2, 1); }), bad(2, 'BAD_SEQ'));
      assert.deepEqual(at((ls) => { ls.splice(2, 0, ls[1]); }), bad(2, 'BAD_SEQ'));
      assert.deepEqual(at((ls) => { ls.splice(0, 1); }), bad(0, 'BAD_SEQ'));
      assert.deepEqual(at((ls) => { const o = P(2); o.payload = { ...o.payload, new: 99 }; ls[2] = C(rehash(e, o)); }), bad(3, 'BAD_PREV'));
      assert.deepEqual(L.verify(), { ok: true, length: 5, head }); } },
  { id: 'E6.5', set: 'E6', title: 'Entries are frozen; the ledger has no update or delete', run: (e) => {
      const L = e.createLedger();
      assert.deepEqual(Reflect.ownKeys(L).sort(), ['append', 'entries', 'head', 'toJsonl', 'verify']);
      assert.ok([Object.prototype, null].includes(Object.getPrototypeOf(L))); assert.ok(Object.isFrozen(L));
      const p = VALID.APPROVAL(); const got = L.append('APPROVAL', p, atS(0));
      p.reviewer = 'Changed'; p.acknowledgedFlags.push('LATE RISK');
      const x = L.entries()[0];
      assert.equal(got, x); assert.equal(x.payload.reviewer, 'Test Reviewer'); assert.deepEqual([...x.payload.acknowledgedFlags], ['EXPIRED']);
      for (const o of [x, x.payload, x.payload.acknowledgedFlags, L.entries()]) assert.ok(Object.isFrozen(o));
      assert.throws(() => L.entries().push(x)); assert.equal(L.entries().length, 1);
      assert.throws(() => { x.payload.reviewer = 'Z'; }); assert.equal(L.verify().ok, true); } },
  { id: 'E6.6', set: 'E6', title: 'Bad appends are refused with a code and leave the ledger unchanged', run: (e) => {
      const L = fill(e.createLedger(), 2); let calls = 0;
      const tryAll = (code, type, make, ...rest) => { const a = rest.length ? rest[0] : atS(5); const n = L.entries().length, h = L.head(); refuses(() => L.append(type, make(), a), code); assert.equal(L.entries().length, n); assert.equal(L.head(), h); };
      for (const t of ['NOPE', 'toString', '__proto__', 'input_edited', undefined]) tryAll('UNKNOWN_EVENT_TYPE', t, VALID.INPUT_EDITED);
      const ed = (f) => () => { const p = VALID.INPUT_EDITED(); f(p); return p; };
      const cr = (f) => () => { const p = VALID.COMPARE_RUN(); f(p); return p; };
      const badPayloads = [() => null, () => [], () => 'x', ed((p) => delete p.old), ed((p) => { p.note = 'x'; }), cr((p) => { p.flagCount = '6'; }), cr((p) => { p.flagCount = -0; }),
        ed((p) => { p.old = NaN; }), ed((p) => { p.old = Infinity; }), ed((p) => { p.old = -0; }), ed((p) => { p.old = undefined; }), ed((p) => { p.old = '\uD800'; }),
        () => JSON.parse('{"__proto__":1,"scope":"assumption","target":null,"field":"fx.CNY","old":7.1,"new":7.2}'), ed((p) => { p.constructor = 1; }),
        ed((p) => { p.old = 'x'.repeat(121); }), cr((p) => { p.rankedIds = ['A', , 'C']; }), cr((p) => { p.rankedIds.extra = 1; }), cr((p) => { p.rankedIds = ['A', 'A']; }),
        ed((p) => { Object.defineProperty(p, 'old', { get() { calls++; return 7.1; }, enumerable: true }); }),
        () => new Proxy(VALID.INPUT_EDITED(), { ownKeys() { throw new Error('trap'); }, getOwnPropertyDescriptor() { throw new Error('trap'); }, get() { throw new Error('trap'); }, getPrototypeOf() { throw new Error('trap'); } }),
        ed((p) => { p.old = new Date(0); }), ed((p) => { p.old = { a: 1 }; }), ed((p) => { p.scope = 'rfq'; p.target = 'B'; }), ed((p) => { p.scope = 'quote'; p.target = null; })];
      for (const mk of badPayloads) tryAll('BAD_PAYLOAD', [5, 6, 15, 16, 17].map((i) => badPayloads[i]).includes(mk) ? 'COMPARE_RUN' : 'INPUT_EDITED', mk);
      assert.equal(calls, 0, 'a getter was run');
      L.append('INPUT_EDITED', ed((p) => { p.old = 'x'.repeat(120); })(), atS(2));
      for (const a of ['2026-02-29T00:00:00Z', '2026-12-21T24:00:00Z', '2026-12-21T23:59:60Z', '2026-12-21T09:00:00.000Z', '2026-12-21 09:00:00Z', '2026-12-21T09:00:00+00:00', 0, new Date(0), undefined, atS(1)]) tryAll('BAD_TIME', 'INPUT_EDITED', VALID.INPUT_EDITED, a);
      for (const [t, mk] of Object.entries(VALID)) { const x = L.append(t, mk(), atS(2)); assert.equal(x.seq, L.entries().length - 1); }
      L.append('INPUT_EDITED', VALID.INPUT_EDITED(), '2028-02-29T00:00:00Z'); assert.equal(L.verify().ok, true);
      const F = fill(e.createLedger(), 10000, 0); const h = F.head();
      refuses(() => F.append('INPUT_EDITED', edit(1), atS(0)), 'LEDGER_FULL'); assert.equal(F.entries().length, 10000); assert.equal(F.head(), h); } },
  { id: 'E6.7', set: 'E6', title: 'Privacy: only the reviewer name, 1 to 80 characters, no extra fields', run: (e) => {
      const L = e.createLedger(); const ap = (f) => { const p = VALID.APPROVAL(); f(p); return p; };
      for (const k of ['email', 'note', 'comment', 'ip']) refuses(() => L.append('APPROVAL', ap((p) => { p[k] = 'x'; }), atS(0)), 'BAD_PAYLOAD');
      const long = 'Q'.repeat(81);
      assert.throws(() => L.append('APPROVAL', ap((p) => { p.reviewer = long; }), atS(0)), (err) => err.name === 'Refusal' && err.code === 'BAD_PAYLOAD' && !err.message.includes(long));
      for (const r of ['', '   ', 'a\nb', 'a\tb', 'a\u0000b', 'a\u007Fb', 'a\u0085b', 'a\u2028b', 'a\u2029b', 'a\u202Eb', 'a\u2066b', 7, null]) refuses(() => L.append('APPROVAL', ap((p) => { p.reviewer = r; }), atS(0)), 'BAD_PAYLOAD');
      for (const t of Object.keys(VALID).filter((t) => t !== 'APPROVAL')) refuses(() => L.append(t, { ...VALID[t](), reviewer: 'X' }, atS(0)), 'BAD_PAYLOAD');
      assert.equal(L.entries().length, 0);
      L.append('APPROVAL', ap((p) => { p.reviewer = 'R'.repeat(80); }), atS(0)); assert.equal(L.entries().length, 1); } },
  { id: 'E6.8', set: 'E6', title: 'Downloaded text reads back; reformatted lines fail; bad input never throws', run: (e) => {
      const L = e.createLedger();
      for (const [i, v] of [1e21, 5e-324, 0.1 + 0.2, 'café', 7.1].entries()) L.append('INPUT_EDITED', { scope: 'quote', target: 'A', field: 'note' + i, old: v, new: 1 }, atS(i));
      const t = L.toJsonl(); const head = L.head(); const ls = t.slice(0, -1).split('\n');
      assert.deepEqual(e.verifyJsonl(t, head), { ok: true, length: 5, head });
      [1e21, 5e-324, 0.1 + 0.2].forEach((v, i) => assert.ok(Object.is(JSON.parse(ls[i]).payload.old, v)));
      const sub = (i, f) => { const c = [...ls]; c[i] = f(c[i]); return c.join('\n') + '\n'; };
      const cases = [[sub(1, (l) => l.replace('":', '": ')), 1, 'NOT_CANONICAL'], [sub(1, (l) => { const o = JSON.parse(l); const { v, ...r } = o; return JSON.stringify({ v, ...r }); }), 1, 'NOT_CANONICAL'],
        [t.replace(/\n/g, '\r\n'), 0, 'NOT_CANONICAL'], [t + '\n', 5, 'BAD_LINE'], [t.slice(0, -1), 4, 'BAD_LINE'], ['\uFEFF' + t, 0, 'BAD_LINE'],
        [sub(2, (l) => l.replace('{"at"', '{"v":1,"at"')), 2, 'NOT_CANONICAL'], [sub(4, (l) => l.replace('"old":7.1', '"old":7.10')), 4, 'NOT_CANONICAL'],
        [sub(0, (l) => l.replace('"seq":0', '"seq":-0')), 0, 'NOT_CANONICAL'], [sub(3, (l) => l.replace('café', 'caf\\u00e9')), 3, 'NOT_CANONICAL']];
      for (const [txt, at, why] of cases) assert.deepEqual(e.verifyJsonl(txt), bad(at, why), `${why} at ${at}`);
      for (const x of [null, 42, {}, undefined]) assert.deepEqual(e.verifyJsonl(x), bad(null, 'BAD_INPUT'));
      const t0 = performance.now(); const r = e.verifyJsonl('x'.repeat(5e6)); assert.equal(r.ok, false); assert.ok(performance.now() - t0 < 1000, 'slow on a large line');
      assert.deepEqual(e.verifyJsonl(''), { ok: true, length: 0, head: ZERO64 }); } },
  { id: 'E6.9', set: 'E6', title: 'Known limit: truncation passes without the head, fails with it', run: (e) => {
      const L = fill(e.createLedger(), 5, 10); const t = L.toJsonl(); const head = L.head(); const ls = t.slice(0, -1).split('\n');
      const cut = ls.slice(0, 4).join('\n') + '\n';
      assert.equal(e.verifyJsonl(cut).ok, true); assert.equal(e.verifyJsonl(cut).length, 4); assert.deepEqual(e.verifyJsonl(cut, head), bad(4, 'HEAD_MISMATCH'));
      const os = ls.map((l) => JSON.parse(l)); os[2].payload = { ...os[2].payload, new: 99 };
      for (let i = 2; i < 5; i++) { if (i > 2) os[i].prev = os[i - 1].hash; os[i] = rehash(e, os[i]); }
      const rw = os.map((o) => e.canonicalJson(o)).join('\n') + '\n';
      assert.equal(e.verifyJsonl(rw).ok, true); assert.deepEqual(e.verifyJsonl(rw, head), bad(5, 'HEAD_MISMATCH'));
      for (const h of ['abc', head.toUpperCase(), 5]) assert.deepEqual(e.verifyJsonl(t, h), bad(null, 'BAD_EXPECTED_HEAD')); } },
  { id: 'E6.10', set: 'E6', title: 'Ledger is independent of compare() and of other ledgers; no clock', run: (e, s) => {
      const out1 = e.compare(s.rfq, s.quotes, s.assumptions); const h1 = e.sha256Hex(e.canonicalJson(out1));
      const L1 = fill(e.createLedger(), 1000); const L2 = fill(e.createLedger(), 10); const L2head = L2.head();
      const out2 = e.compare(s.rfq, s.quotes, s.assumptions);
      assert.deepEqual(JSON.parse(JSON.stringify(out2)), JSON.parse(JSON.stringify(out1))); assert.equal(e.sha256Hex(e.canonicalJson(out2)), h1);
      L1.append('INPUT_EDITED', edit(1), atS(2000)); assert.equal(L2.entries().length, 10); assert.equal(L2.head(), L2head);
      const src = readFileSync(new URL('../src/engine/index.mjs', import.meta.url), 'utf8');
      assert.ok(!/Date\.now\s*\(|new\s+Date\s*\(|performance\.now|Math\.random|crypto\./.test(src), 'engine reads a clock or random source');
      for (const m of src.matchAll(/from\s+['"]([^'"]+)['"]|import\s*\(/g)) assert.ok(m[1]?.startsWith('./'), `engine imports ${m[1] ?? 'dynamically'}`); } },
];
