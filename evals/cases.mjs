// Frozen eval cases (evals/CASES.md). Each case: { id, set, title, run(engine, seed) } where run throws on failure.
// TODO cases fail on purpose until their answer key or check is written. They are RED, never skipped.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { randomQuotes, rng } from './gen.mjs';
import { golden as ledgerGolden } from './ledger-golden.mjs';
import { golden as pipelineGolden, write as canonWrite } from './pipeline-golden.mjs';
import { cells as csvCells, GOLDEN_SEED_CSV, goldenHead, sha as csvSha } from './csv-check.mjs';
import { exactLanded } from './exact.mjs';
import { readdirSync, existsSync } from 'node:fs';
// Page modules (slice 5). Missing modules make E5.2 fail, never the whole harness.
const SESSION = await import('../public/session.mjs').catch(() => null);
const PAGE = await Promise.all(['view', 'scenarios', 'format', 'quote-form'].map((n) => import(`../public/${n}.mjs`))).then((ms) => Object.assign({}, ...ms)).catch(() => null);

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
  APPROVAL: () => ({ reviewer: 'Test Reviewer', reasonCodes: ['LOWEST_LANDED'], note: '', awardQuoteId: 'B', acknowledgedFlags: ['EXPIRED'], outputHash: 'ab'.repeat(32) }),
  EXPORT: () => ({ format: 'csv', approvalSeq: 0, rowCount: 4, fileHash: '12'.repeat(32) }),
  OVERRIDE: () => ({ quoteId: 'A', field: 'freight.main', old: 3150, new: 3300, reasonCodes: ['SUPPLIER_CONFIRMED'] }),
  QUOTE_ADDED: () => ({ quoteId: 'U1', quoteHash: 'cd'.repeat(32) }),
  QUOTE_REMOVED: () => ({ quoteId: 'U1', quoteHash: 'cd'.repeat(32) }),
};
// E7 pipeline helpers (slice 4). One fixed run time, never the clock.
const AT = '2026-12-21T09:00:00Z';
const types = (L) => L.entries().map((x) => x.type);
const pipe = (e, s, opts = {}, quotes = s.quotes, L = e.createLedger()) => ({ L, r: e.runPipeline(s.rfq, quotes, s.assumptions, { ledger: L, at: AT, ...opts }) });
// Replace a field with a getter that counts its reads, so a case can prove a stage never ran.
const counted = (q, field) => { const v = q[field]; const c = { n: 0 }; Object.defineProperty(q, field, { get() { c.n++; return v; }, enumerable: true, configurable: true }); return c; };
const deepFrozen = (o) => o === null || typeof o !== 'object' || (Object.isFrozen(o) && Object.values(o).every(deepFrozen));
const DECISION = { reviewer: 'Test Reviewer', reasonCodes: ['LOWEST_LANDED'], note: '', awardQuoteId: 'B', acknowledgedFlags: [] };
// Slice 6 helpers (reviews/reliability/slice-6.md section 6). Fixed times, never the clock.
const AT2 = '2026-12-21T09:05:00Z';
const inputsOf = (s, quotes = s.quotes) => ({ rfq: s.rfq, quotes, assumptions: s.assumptions });
const expiredB = (s) => { const q = quote(s, 'B'); q.validUntil = '2026-12-01'; return [q, quote(s, 'C'), quote(s, 'A'), quote(s, 'D')]; };
const unchanged = (L, fn, code) => { const n = L.entries().length, h = L.head(); refuses(fn, code); assert.equal(L.entries().length, n, `${code}: ledger grew`); assert.equal(L.head(), h); };
const elems = (node, out = []) => { if (node?.tag) { out.push(node); (node.children ?? []).forEach((c) => elems(c, out)); } return out; };
const action = (tree, a) => elems(tree).filter((n) => n.attrs?.['data-action'] === a);
const textOf = (node) => walk(node).map((n) => n.text).join('');
// E5 page helpers (slice 5; reviews/reliability/slice-5.md items 2, 3 and 5).
const BANNER = 'Concept prototype by Lakshya Jain. Synthetic data. Not built by or for Slip Robotics. Rates illustrative, verify with your customs broker.';
const pub = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
// "$1,234.56" or "$256.6290" back to an integer of cents or ten-thousandths. Only one token per node.
const parseBack = (t) => { const m = /^\$(\d{1,3}(?:,\d{3})*)\.(\d{2}|\d{4})$/.exec(t); assert.ok(m, `not one money token: ${t}`); return BigInt(m[1].replaceAll(',', '') + m[2]); };
const tenK = (x) => { const [w, f = ''] = String(x).split('.'); return BigInt(w + f.padEnd(4, '0')); };
const atPath = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
// Literals for the three scenarios (reliability slice-5 item 1, checked against the engine and exact.mjs in this session).
const SCEN = {
  seed: { ranked: ['B', 'C', 'A', 'D'], abstained: [], events: 5, flags: { A: ['FX EXPOSURE'], B: [], C: ['USMCA CHECK'], D: ['DDP CHECK'], _rfq: [] } },
  S1: { ranked: ['B', 'C', 'D'], abstained: [{ id: 'A', needs: ['dutyRate.mfn', 'dutyRate.additional'] }], events: 7, flags: { A: ['NEEDS INPUT'], B: [], C: ['USMCA CHECK'], D: ['DDP CHECK'], _rfq: [] } },
  S2: { ranked: ['B', 'C', 'A', 'D'], abstained: [], events: 6, flags: { A: ['FX EXPOSURE'], B: [], C: ['USMCA CHECK'], D: ['DDP CHECK'], _rfq: [] } },
  S3: { ranked: ['B', 'C', 'A', 'D'], abstained: [], events: 6, flags: { A: ['FX EXPOSURE', 'LATE RISK'], B: ['EXPIRED', 'LATE RISK'], C: ['USMCA CHECK'], D: ['DDP CHECK'], _rfq: [] } },
};
// Slice 7 fixtures (reviews/reliability/slice-7.md section 8). Every value hand-typed from seed quote A or D; never from the engine.
SCEN.U1 = { ranked: ['B', 'C', 'A', 'U1', 'D'], abstained: [], events: 11, flags: { A: ['FX EXPOSURE'], B: [], C: ['USMCA CHECK'], D: ['DDP CHECK'], U1: ['FX EXPOSURE'], _rfq: [] } };
const FORM_A = { supplier: 'Typed Copy of A', currency: 'CNY', incoterm: 'FOB', mode: 'ocean', minQty1: '500', unitPrice1: '1350', minQty2: '1000', unitPrice2: '1290',
  minQty3: '', unitPrice3: '', minQty4: '', unitPrice4: '', moq: '500', packMultiple: '50', leadTimeDays: '45', transitDays: '32', freightOrigin: '', freightMain: '2600',
  freightDestination: '550', dutyMfnPct: '2.8', dutyAdditionalPct: '25', usmcaQualifies: false, intlFreightInsuranceInPrice: '', nre: '0', nreAmortizationQty: '',
  depositPct: '30', daysPaidEarly: '75', validUntil: '2027-01-31', fxRate: '' };
const PARSED_A = { supplier: 'Typed Copy of A', currency: 'CNY', incoterm: 'FOB', mode: 'ocean', priceBreaks: [{ minQty: 500, unitPrice: 1350 }, { minQty: 1000, unitPrice: 1290 }],
  moq: 500, packMultiple: 50, leadTimeDays: 45, transitDays: 32, freight: { origin: null, main: 2600, destination: 550 }, dutyRate: { mfn: 0.028, additional: 0.25 },
  usmcaQualifies: false, intlFreightInsuranceInPrice: null, nre: 0, nreAmortizationQty: null, depositPct: 0.3, daysPaidEarly: 75, validUntil: '2027-01-31' };
const FORM_D = { ...FORM_A, supplier: 'Typed Copy of D', currency: 'USD', incoterm: 'DDP', mode: 'truck', minQty1: '100', unitPrice1: '262', minQty2: '', unitPrice2: '', moq: '100',
  packMultiple: '1', leadTimeDays: '20', transitDays: '1', freightMain: '', freightDestination: '', dutyMfnPct: '', dutyAdditionalPct: '', nre: '6000', nreAmortizationQty: '2400',
  depositPct: '0', daysPaidEarly: '0', validUntil: '2027-03-31' };
// A refusal from the form names the field and a rule, and never repeats the typed text.
const badForm = (e, fields, opts, field, code = 'BAD_FORM') => assert.throws(() => e.parseQuoteForm(fields, opts), (err) => err.name === 'Refusal' && err.code === code
  && (field === undefined || err.field === field) && typeof err.rule === 'string' && !Object.values(fields ?? {}).some((v) => typeof v === 'string' && v.length > 2 && err.message.includes(v)), `${field}: expected ${code}`);
// Expected numbers keyed by quote and field, from sources that are not the engine: E1_KEY for the seed, exact.mjs for the scenarios.
function expectedKeys(scId, input) {
  const m = new Map(); const L = SCEN[scId].ranked;
  const brk = (q, Q) => q.priceBreaks.filter((b) => b.minQty <= Q).sort((a, b) => b.minQty - a.minQty)[0].unitPrice;
  const fxOf = (q) => (q.currency === 'USD' ? 1 : input.assumptions.fx[q.currency]);
  const facts = L.map((id) => {
    const q = input.quotes.find((x) => x.id === id);
    if (scId === 'seed') { const k = E1_KEY[id]; return { id, q, Q: k.qty, lines: Object.fromEntries(Object.entries(k.lines).map(([n, v]) => [n, BigInt(v)])), total: BigInt(k.total), unit: tenK(k.unit), memo: BigInt(k.memo ?? 0), stickerKey: tenK(k.sticker) }; }
    const x = exactLanded(input.rfq, q, input.assumptions); return { id, q, Q: x.orderQty, lines: x.lines, total: x.total, unit: x.unitTenThousandths, memo: x.memo };
  });
  // Sticker: unit price / FX in ten-thousandths, half-up, from millionths (exact).
  for (const f of facts) { const p = BigInt(Math.round(brk(f.q, f.Q) * 1e6)), fx = BigInt(Math.round(fxOf(f.q) * 1e6)); f.sticker = (2n * p * 10000n + fx) / (2n * fx); f.pM = p; f.fxM = fx; if (f.stickerKey !== undefined) assert.equal(f.sticker, f.stickerKey, `harness sticker differs from E1_KEY for ${f.id}`); }
  const rank = (cmp) => new Map(facts.map((a) => [a.id, 1 + facts.filter((b) => cmp(b, a) < 0).length]));
  const lr = rank((a, b) => (a.total * BigInt(b.Q) < b.total * BigInt(a.Q) ? -1 : a.total * BigInt(b.Q) > b.total * BigInt(a.Q) ? 1 : 0));
  const sr = rank((a, b) => (a.pM * b.fxM < b.pM * a.fxM ? -1 : a.pM * b.fxM > b.pM * a.fxM ? 1 : 0));
  for (const f of facts) {
    for (const [n, v] of Object.entries(f.lines)) m.set(`${f.id}|line:${n}`, v);
    m.set(`${f.id}|total`, f.total); m.set(`${f.id}|unit`, f.unit); m.set(`${f.id}|sticker`, f.sticker); m.set(`${f.id}|memo`, f.memo);
    m.set(`${f.id}|landedRank`, BigInt(lr.get(f.id))); m.set(`${f.id}|stickerRank`, BigInt(sr.get(f.id)));
  }
  return m;
}
// Walk the view tree (no browser library). Text nodes carry { text, from, fmt }; element attrs carry the context.
function walk(node, ctx = {}, out = []) {
  if (node.text !== undefined) { out.push({ ...node, ctx }); return out; }
  assert.ok(node && typeof node.tag === 'string', `view node is neither text nor an element: ${JSON.stringify(node).slice(0, 60)}`);
  const next = { ...ctx }; for (const [k, v] of Object.entries(node.attrs ?? {})) if (k.startsWith('data-')) next[k.slice(5)] = v;
  for (const c of node.children ?? []) walk(c, next, out);
  return out;
}
const MONEY = new Set(['cents', 'unit']);
function checkTree(tree, data, expected, scId) {
  const nodes = walk(tree); const hits = new Map();
  for (const n of nodes) {
    if (n.from == null) { assert.ok(!/\d/.test(n.text), `static text with a digit: "${n.text}"`); continue; }
    assert.ok(!/(^|\.)length$/.test(n.from), `page shows a count it computed: ${n.from}`);
    if (n.fmt === 'int') assert.match(n.from, /\.(landedRank|stickerRank|seq)$/, `integer node is not a rank or a ledger seq: ${n.from}`);
    const v = atPath(data, n.from);
    if (n.fmt === 'raw' || n.fmt === 'date' || n.fmt === 'time' || n.fmt === 'int') assert.equal(n.text, String(v), `${n.from} not shown as written`);
    else if (n.fmt === 'hash') assert.equal(n.text, v.slice(0, 8));
    else if (n.fmt === 'cents') assert.equal(parseBack(n.text), BigInt(v), `${n.from} does not parse back`);
    else if (n.fmt === 'unit') assert.equal(parseBack(n.text), tenK(v), `${n.from} does not parse back`);
    else assert.fail(`unknown fmt ${n.fmt}`);
    if (MONEY.has(n.fmt) || (n.fmt === 'int' && n.ctx.field?.endsWith('Rank'))) {
      assert.ok(n.ctx.quote && n.ctx.field, `number with no quote or field context: ${n.from}`);
      assert.ok(!SCEN[scId].abstained.some((a) => a.id === n.ctx.quote), `abstained quote ${n.ctx.quote} shows a number`);
      const key = `${n.ctx.quote}|${n.ctx.field === 'amount' ? `line:${n.ctx.line}` : n.ctx.field}`;
      assert.ok(expected.has(key), `keyed check: unexpected number at ${key}`);
      assert.equal(MONEY.has(n.fmt) ? parseBack(n.text) : BigInt(n.text), expected.get(key), `keyed check: ${scId} ${key}`);
      hits.set(key, (hits.get(key) ?? 0) + 1);
    }
  }
  for (const [k, v] of expected) if (v !== null) assert.equal(hits.get(k), 1, `completeness: ${scId} ${k} shown ${hits.get(k) ?? 0} times`);
  const order = []; for (const n of nodes) if (n.ctx.field === 'landedRank' && !order.includes(n.ctx.quote)) order.push(n.ctx.quote);
  assert.deepEqual(order, SCEN[scId].ranked, 'comparison table order');
  // Rank change words must follow from the expected ranks (audit slice-5 N5).
  for (const n of nodes.filter((x) => x.ctx.field === 'rankChange')) {
    const l = expected.get(`${n.ctx.quote}|landedRank`), st = expected.get(`${n.ctx.quote}|stickerRank`);
    assert.equal(n.text, l < st ? 'better landed than sticker' : l > st ? 'worse landed than sticker' : 'same as sticker', `rank change words for ${n.ctx.quote}`);
  }
  assert.equal(nodes.filter((x) => x.ctx.field === 'rankChange').length, SCEN[scId].ranked.length, 'rank change words missing');
  // Review order (spec section 11): needs input first, then most flags, ties by landed rank.
  const fc = (id) => SCEN[scId].flags[id].length;
  const want = [...SCEN[scId].abstained.map((a) => a.id), ...SCEN[scId].ranked.map((id, i) => ({ id, i })).sort((a, b) => fc(b.id) - fc(a.id) || a.i - b.i).map((x) => x.id)];
  assert.deepEqual(nodes.filter((n) => n.ctx.field === 'heading').map((n) => n.ctx.quote), want, 'review order');
  for (const [id, fl] of Object.entries(SCEN[scId].flags)) assert.deepEqual(nodes.filter((n) => n.ctx.field === 'flag' && n.ctx.quote === id).map((n) => n.text), fl, `${scId} flags of ${id}`);
  return nodes;
}
// Slice 8 E8 helpers (reviews/reliability/slice-8.md sections 3 and 4). LIMIT_TAGS only grows.
const limitsText = () => readFileSync(new URL('../docs/LIMITS.md', import.meta.url), 'utf8');
const REPO_URL = 'https://github.com/Lakshya2905/slip-rfq-landed-cost';
const STRANGER = () => JSON.parse(readFileSync(new URL('../reviews/audit/stranger-loop.json', import.meta.url), 'utf8'));
const PRIVATE_FILES = /PRIVATE_NOTES\.md|DRAFTS_PRIVATE\.md/;
const LIMITS_HEADINGS = ['## Numbers checked by CI', '## Built and green', '## Fixed in slice 8', '## Known limits', '## Not tested', '## Next red metric'];
const LIMIT_TAGS = Object.freeze(['LIM-RATES-ILLUSTRATIVE', 'LIM-MPF-VALUES', 'LIM-MPF-INFORMAL', 'LIM-DOMESTIC-NON-DDP', 'LIM-CV-BASIS', 'LIM-NRE-APPORTION', 'LIM-FX-NOT-CBP',
  'LIM-FX-INVERSE', 'LIM-FX-SHARED', 'LIM-LATE-NO-BUFFER', 'LIM-MOQ-MEMO', 'LIM-CARRY-BASE', 'LIM-PAY-OVERLAP', 'LIM-LEDGER-UNSIGNED', 'LIM-LEDGER-TRUNCATION', 'LIM-TIME-BROWSER',
  'LIM-NO-LEAP-SECOND', 'LIM-NAMES-AS-TYPED', 'LIM-NAME-CLAIM', 'LIM-NAME-CHARS-REFUSED', 'LIM-PERSONAL-DATA-KEPT', 'LIM-OLD-RUN-RECORDS', 'LIM-ADDED-HASH-ONLY', 'LIM-FP-UNREAD',
  'LIM-FP-CHANGING-READ', 'LIM-FP-INHERITED', 'LIM-GETTERS-RUN', 'LIM-STAGE-THROW', 'LIM-NO-RESUME', 'LIM-PIPELINE-DIVERGENCE', 'LIM-APPROVE-GETTER', 'LIM-VIEW-AT-OWNKEY',
  'LIM-ENGINE-DUP-MINQTY', 'LIM-BROWSER-FLOOR', 'LIM-BROWSERS-UNTESTED', 'LIM-CSV-NO-BOM', 'LIM-NETSUITE-UNVERIFIED', 'LIM-SELF-REPORTED', 'LIM-HARNESS-NODE-ONLY', 'LIM-N9-SELFCHECK',
  'LIM-SINGLE-RATER', 'LIM-COST-ELEMENTS-ASKED', 'LIM-PDF-NOT-BUILT', 'LIM-PINS-MANUAL']);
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
      const decision = { reviewer: 'Test', reasonCodes: ['LOWEST_LANDED'], note: '', awardQuoteId: 'B', acknowledgedFlags: [] };
      refuses(() => e.approve(r, decision), 'UNACKNOWLEDGED_FLAG');
      // Differential (slice 2, Lakshya B2): acknowledging EXPIRED removes the refusal, so the flag is the only reason.
      // Slice 6 (Lakshya "1a"): approval needs the recorded run, so the acknowledged case runs the pipeline and must succeed and export.
      const qs = [q, quote(s, 'C')], L = e.createLedger();
      const p = e.runPipeline(s.rfq, qs, s.assumptions, { ledger: L, at: AT });
      const ok = e.approve(p.output, { ...decision, acknowledgedFlags: ['EXPIRED'] }, { ledger: L, at: AT2, inputs: inputsOf(s, qs) });
      assert.deepEqual(types(L).slice(-2), ['FLAG_ACKNOWLEDGED', 'APPROVAL']); assert.deepEqual(ok.acknowledgedFlags, ['EXPIRED']);
      assert.match(e.exportCsv(ok, { ledger: L, at: AT2, format: 'csv' }).text, /"EXPIRED"/); } },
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

  // E2.16 to E2.18 added at slice 6 (Lakshya "5a"). Designs: reviews/reliability/slice-6.md section 6.
  { id: 'E2.16', set: 'E2', title: 'Approval decision checks: acknowledged list shape, name rule, override reason, skipped date checks', run: (e, s) => {
      const qs = expiredB(s), L = e.createLedger(); const p = e.runPipeline(s.rfq, qs, s.assumptions, { ledger: L, at: AT });
      const go = (list) => () => e.approve(p.output, { ...DECISION, acknowledgedFlags: list }, { ledger: L, at: AT2, inputs: inputsOf(s, qs) });
      let reads = 0; const getter = []; Object.defineProperty(getter, 0, { get() { reads++; return 'EXPIRED'; }, enumerable: true, configurable: true });
      for (const list of [['EXPIRED', , ], new Array(1), ['EXPIRED', 'EXPIRED'], ['NOPE'], ['EXPIRED', 'LATE RISK'], Object.assign(['EXPIRED'], { x: 1 }), getter, new Proxy(['EXPIRED'], {})]) unchanged(L, go(list), 'BAD_DECISION');
      assert.equal(reads, 0, 'a getter in the acknowledged list ran');
      // Name rule, override reason and skipped date checks, all refused before any append.
      const opts = { ledger: L, at: AT2, inputs: inputsOf(s, qs) };
      for (const r of ['Test\u200BReviewer', ' Test', 'Test ', '\u0301Test', 'Test\u00A0Reviewer', 'Test\u{E0041}', 'Test\u{13430}', '\u0600Test', 'Test\uFDD0', 'Test\u{1FFFE}', 'R'.repeat(81)]) unchanged(L, () => e.approve(p.output, { ...DECISION, reviewer: r, acknowledgedFlags: ['EXPIRED'] }, opts), 'BAD_REVIEWER');
      unchanged(L, () => e.approve(p.output, { ...DECISION, awardQuoteId: 'C' }, opts), 'OVERRIDE_REASON');
      const nd = clone(s); nd.rfq.today = null; const pd = pipe(e, nd);
      unchanged(pd.L, () => e.approve(pd.r.output, DECISION, { ledger: pd.L, at: AT2, inputs: inputsOf(nd) }), 'DATE_CHECKS_SKIPPED');
      go(['EXPIRED'])(); assert.deepEqual(types(L).slice(-2), ['FLAG_ACKNOWLEDGED', 'APPROVAL']);
      unchanged(L, go(['EXPIRED']), 'ALREADY_APPROVED'); } }, // Lakshya "Yes, refuse it", 2026-12-19
  { id: 'E2.17', set: 'E2', title: 'Approval needs the latest recorded run of these exact inputs', run: (e, s) => {
      const cmp = e.compare(s.rfq, s.quotes, s.assumptions);
      unchanged(e.createLedger(), () => e.approve(cmp, DECISION, { ledger: e.createLedger(), at: AT2, inputs: inputsOf(s) }), 'NOT_RECORDED');
      const { L, r } = pipe(e, s); const L2 = e.createLedger();
      unchanged(L2, () => e.approve(r.output, DECISION, { ledger: L2, at: AT2, inputs: inputsOf(s) }), 'NOT_RECORDED');
      // A newer run on the same ledger makes the older output stale.
      const s2 = clone(s); s2.assumptions.fx.CNY = 7.3;
      { const { L: L3, r: r3 } = pipe(e, s); L3.append('INPUT_EDITED', { scope: 'assumption', target: null, field: 'fx.CNY', old: 7.1, new: 7.3 }, AT);
        e.runPipeline(s2.rfq, s2.quotes, s2.assumptions, { ledger: L3, at: AT });
        unchanged(L3, () => e.approve(r3.output, DECISION, { ledger: L3, at: AT2, inputs: inputsOf(s) }), 'STALE_COMPARISON'); }
      { const { L: L4, r: r4 } = pipe(e, s); L4.append('INPUT_EDITED', { scope: 'assumption', target: null, field: 'fx.CNY', old: 7.1, new: 7.3 }, AT);
        unchanged(L4, () => e.approve(r4.output, DECISION, { ledger: L4, at: AT2, inputs: inputsOf(s) }), 'STALE_COMPARISON'); }
      { const inp = clone(inputsOf(s)); const { L: L5, r: r5 } = pipe(e, inp, {}, inp.quotes); inp.quotes[1].moq += 1;
        unchanged(L5, () => e.approve(r5.output, DECISION, { ledger: L5, at: AT2, inputs: inp }), 'INPUTS_CHANGED'); }
      unchanged(L, () => e.approve(r.output, DECISION, { ledger: { entries: () => [], head: () => '0'.repeat(64), append() {} }, at: AT2, inputs: inputsOf(s) }), 'NOT_A_LEDGER');
      // Positive controls: a structurally equal copy of the inputs is the same data; a tie at rank 1 awarded to either quote is no override.
      e.approve(r.output, DECISION, { ledger: L, at: AT2, inputs: clone(inputsOf(s)) }); assert.deepEqual(types(L).slice(-1), ['APPROVAL']);
      const b2 = { ...quote(s, 'B'), id: 'B2' }; const tie = pipe(e, s, {}, [quote(s, 'B'), b2]);
      e.approve(tie.r.output, { ...DECISION, awardQuoteId: 'B2' }, { ledger: tie.L, at: AT2, inputs: inputsOf(s, [quote(s, 'B'), b2]) }).override === false || assert.fail('a tie at rank 1 is not an override');
      assert.ok(!types(tie.L).includes('OVERRIDE')); } },
  { id: 'E2.18', set: 'E2', title: 'A refused append writes nothing and returns nothing', run: (e, s) => {
      const { L, r } = pipe(e, s);
      unchanged(L, () => e.approve(r.output, DECISION, { ledger: L, at: '2026-12-21T08:59:59Z', inputs: inputsOf(s) }), 'BAD_TIME');
      const ap = e.approve(r.output, DECISION, { ledger: L, at: AT2, inputs: inputsOf(s) });
      unchanged(L, () => e.exportCsv(ap, { ledger: L, at: '2026-12-21T09:04:59Z', format: 'csv' }), 'BAD_TIME');
      // 9,994 edits plus a 5-event run leave one free slot of 10,000.
      const late = '2026-12-21T12:00:00Z', later = '2026-12-21T12:05:00Z';
      const qs = expiredB(s); const F1 = fill(e.createLedger(), 9994); const p1 = e.runPipeline(s.rfq, qs, s.assumptions, { ledger: F1, at: late });
      unchanged(F1, () => e.approve(p1.output, { ...DECISION, acknowledgedFlags: ['EXPIRED'] }, { ledger: F1, at: later, inputs: inputsOf(s, qs) }), 'LEDGER_FULL');
      const F2 = fill(e.createLedger(), 9994); const p2 = e.runPipeline(s.rfq, s.quotes, s.assumptions, { ledger: F2, at: late });
      const ap2 = e.approve(p2.output, DECISION, { ledger: F2, at: later, inputs: inputsOf(s) }); assert.equal(F2.entries().length, 10000);
      unchanged(F2, () => e.exportCsv(ap2, { ledger: F2, at: later, format: 'csv' }), 'LEDGER_FULL'); } },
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
  { id: 'E5.1', set: 'E5', title: 'Banner visible on load', run: () => {
      const html = pub('index.html');
      const m = /<body[^>]*>\s*<div\b([^>]*)>([^<]*)<\/div>/.exec(html);
      assert.ok(m, 'the first element in body is not a div'); assert.match(m[1], /\bid="banner"/, 'the first element is not the banner');
      assert.equal(m[2], BANNER, 'banner text differs from spec 3.9');
      assert.ok(!/\b(hidden|style|class)\b/.test(m[1]), 'banner has hidden, style or class');
      assert.equal(html.split(BANNER).length, 2, 'banner text appears more than once');
      const text = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
      assert.equal((text.match(/slip/gi) ?? []).length, 2, '"Slip" outside the banner and the footer line');
      assert.ok(/Concept built by Lakshya Jain, not by Slip Robotics\./.test(text), 'footer line missing');
      const css = ['tokens.css', 'style.css'].map(pub).join('\n');
      assert.ok(!/#banner[^{]*\{[^}]*(display:\s*none|visibility:\s*hidden|opacity:\s*0(?![.\d])|font-size:\s*0(?![.\d]))/.test(css), 'CSS hides the banner');
      const files = readdirSync(new URL('../public/', import.meta.url), { recursive: true });
      assert.ok(!files.some((f) => /\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf)$/i.test(f)), 'image or font file in public/ (no logo rule)'); } },
  { id: 'E5.2', set: 'E5', title: 'Every page number matches engine output', run: (e, s) => {
      assert.ok(PAGE, 'public/view.mjs, scenarios.mjs or format.mjs is missing');
      const { buildView, SCENARIOS, runScenario, cents, unitDollars } = PAGE;
      for (const c of [0, 1, 99, 100, 101, 9507042, Number.MAX_SAFE_INTEGER]) assert.equal(parseBack(cents(c)), BigInt(c), `cents(${c})`);
      for (const b of [null, -1, 1.5, NaN, '100', 1e21, undefined]) assert.throws(() => cents(b), `cents(${b}) must throw`);
      assert.equal(unitDollars(256.629), '$256.6290'); assert.equal(unitDollars(0), '$0.0000');
      for (const b of [null, -1, 1.23456, 1e21, NaN, '2']) assert.throws(() => unitDollars(b), `unitDollars(${b}) must throw`);
      assert.deepEqual(SCENARIOS.map((x) => x.id), ['seed', 'S1', 'S2', 'S3']);
      for (const sc of SCENARIOS) assert.ok(!/\d/.test(sc.label), `scenario label holds a hand-typed number: ${sc.label}`);
      const base = { rfq: s.rfq, quotes: s.quotes, assumptions: s.assumptions };
      for (const sc of SCENARIOS) {
        const data = runScenario(e, base, sc, AT);
        const replay = clone(base);
        for (const ent of data.entries.filter((x) => x.type === 'INPUT_EDITED')) {
          const p = ent.payload; const root = p.scope === 'quote' ? replay.quotes.find((q) => q.id === p.target) : p.scope === 'rfq' ? replay.rfq : replay.assumptions;
          const ks = p.field.split('.'); const o = ks.slice(0, -1).reduce((x, k) => x[k], root); assert.deepEqual(o[ks.at(-1)], p.old, `old value of ${p.field}`); o[ks.at(-1)] = p.new;
        }
        assert.deepStrictEqual(replay, data.input, `${sc.id}: replaying the ledger edits does not give the input that ran`);
        assert.equal(data.entries.length, SCEN[sc.id].events, `${sc.id} event count`); assert.equal(data.ledger.verify().ok, true);
        assert.deepEqual(JSON.parse(JSON.stringify(data.output.abstained)), SCEN[sc.id].abstained);
        if (sc.id === 'seed') assert.equal(data.head, pipelineGolden(s, data.output, AT).head, 'seed head differs from the golden');
        const expected = expectedKeys(sc.id, data.input);
        checkTree(buildView(data), data, expected, sc.id);
        if (sc.id === 'seed') {
          const mut = (f) => { const o = clone(data.output); f(o); return () => checkTree(buildView({ ...data, output: o }), { ...data, output: o }, expected, sc.id); };
          assert.throws(mut((o) => { o.results.A.lines[0].amount += 1; }), /keyed check/, 'one cent added must fail');
          assert.throws(mut((o) => { const l = o.results.A.lines; [l[1].amount, l[2].amount] = [l[2].amount, l[1].amount]; }), /keyed check/, 'swapped lines must fail');
          assert.throws(mut((o) => { o.results.B.lines.splice(3, 1); }), /completeness/, 'dropped line must fail');
        }
      }
      // RFQ-level flags are shown, never dropped (audit slice-5 N3). No scenario makes one, so add one to a copy.
      const s0 = runScenario(e, base, SCENARIOS[0], AT); const o = clone(s0.output);
      o.flags._rfq = ['DATE CHECKS SKIPPED']; o.flagNotes._rfq = { 'DATE CHECKS SKIPPED': 'test note' };
      const rf = walk(buildView({ ...s0, output: o }));
      assert.ok(rf.some((n) => n.ctx.quote === '_rfq' && n.text === 'test note'), 'RFQ-level flags are not shown');
      const err = walk(buildView({ scenario: SCENARIOS[0], at: AT, error: { code: 'TEST_HALT', stage: 'cost' } }));
      assert.ok(err.some((n) => n.text === 'TEST_HALT') && !err.some((n) => MONEY.has(n.fmt)), 'error panel');
      const noDigits = (f) => pub(f).replace(/'h[123]'/g, '');
      for (const f of ['view.mjs', 'dom.mjs']) {
        assert.ok(!/\d/.test(noDigits(f)), `${f} has a digit (numbers must come from the engine)`);
        assert.ok(!/Math\.|toFixed|toPrecision|toLocaleString|Intl|parseFloat|parseInt|Number\(|Date|performance|\*|%|innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval|Function\(/.test(pub(f).replace(/\/\*[\s\S]*?\*\//g, '')), `${f} uses a forbidden construct`);
      }
      assert.equal(pub('app.js').split('new Date(').length, 2, 'app.js must read the clock exactly once');
      assert.ok(/replaceChildren/.test(pub('dom.mjs')), 'dom.mjs must replace, not append');
      assert.ok(!/['"`]\s*\+|\+\s*['"`]/.test(pub('dom.mjs')), 'dom.mjs builds a string by concatenation');
      // Security slice-5 LOW-3: pin the allow-lists, so adding href, src, style or a script tag fails here.
      assert.match(pub('dom.mjs'), /const TAGS = new Set\(\['div', 'section', 'nav', 'button', 'h2', 'h3', 'p', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'ul', 'ol', 'li', 'strong', 'small', 'code', 'caption', 'details', 'summary', 'input', 'label', 'select', 'option', 'textarea', 'pre', 'fieldset', 'legend'\]\);/, 'dom.mjs tag list changed');
      assert.match(pub('dom.mjs'), /const ATTRS = new Set\(\['class', 'role', 'scope', 'type', 'aria-label', 'aria-pressed', 'data-quote', 'data-field', 'data-line', 'data-scenario', 'disabled', 'id', 'for', 'name', 'value', 'readonly', 'autocomplete', 'spellcheck', 'data-action', 'aria-live', 'aria-describedby'\]\);/, 'dom.mjs attribute list changed (Lakshya L1a, slice 6)');
      for (const f of readdirSync(new URL('../public/', import.meta.url), { recursive: true }).filter((f) => /\.(m?js|html|css)$/.test(f) && !f.startsWith('engine'))) {
        const t = pub(f);
        assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|javascript:|\son[a-z]+=/.test(t), `${f} uses an unsafe HTML API`);
        assert.ok(!/https?:\/\/|from\s+['"]\/\//.test(t), `${f} names an external URL`);
        if (f.endsWith('.css')) assert.ok(!/url\(|@import|@font-face|content:[^;]*\d/.test(t), `${f} loads a resource or prints a number`);
      } } },
  // E5.3 to E5.9 (slice 6, Lakshya "1a 2a 3a 4a 5a" and ideas one to three). Designs: reviews/reliability/slice-6.md section 6.
  { id: 'E5.3', set: 'E5', title: 'Export disabled before approval, enabled after', run: (e, s) => {
      assert.ok(SESSION && PAGE, 'public/session.mjs or the page modules are missing');
      const base = inputsOf(s); const S = SESSION.createSession(e, base); S.select('seed', AT);
      const exits = ['csv', 'dry-run', 'summary'];
      const disabled = () => { const tree = PAGE.buildView(S.state()); return exits.map((a) => { const b = action(tree, a); assert.equal(b.length, 1, `${a} button count`); return 'disabled' in (b[0].attrs ?? {}); }); };
      assert.deepEqual(disabled(), [true, true, true], 'exits must start disabled');
      const L = S.state().ledger; unchanged(L, () => S.exportCsv(AT, 'csv'), 'NOT_APPROVED');
      for (const [d, code] of [[{ ...DECISION, reviewer: '' }, 'MISSING_REVIEWER'], [{ ...DECISION, reasonCodes: [] }, 'BAD_REASON_CODE'], [{ ...DECISION, awardQuoteId: undefined }, 'AWARD_NOT_RANKED']]) {
        unchanged(L, () => S.approve(d, AT2), code); assert.deepEqual(disabled(), [true, true, true], `${code}: exits must stay disabled`); }
      S.approve(DECISION, AT2); assert.deepEqual(disabled(), [false, false, false], 'exits must be enabled after approval');
      assert.equal(L.entries().at(-1).type, 'APPROVAL');
      checkTree(PAGE.buildView(S.state()), S.state(), expectedKeys('seed', S.state().input), 'seed');
      const old = S.state().approved; S.select('S2', AT2);
      assert.deepEqual(disabled(), [true, true, true], 'a scenario switch must clear the approval');
      refuses(() => S.exportCsv(AT2, 'csv')); refuses(() => e.exportCsv(old, { ledger: S.state().ledger, at: AT2, format: 'csv' }), 'STALE_APPROVAL'); } },
  { id: 'E5.4', set: 'E5', title: 'CSV escapes = + - @ cells', run: (e, s) => {
      // Golden: the seed export equals the hand-typed file; its HEAD cell is computed with node:crypto only.
      const { L, r } = pipe(e, s); const ap = e.approve(r.output, DECISION, { ledger: L, at: AT2, inputs: inputsOf(s) });
      const x = e.exportCsv(ap, { ledger: L, at: AT2, format: 'csv' }); const g = pipelineGolden(s, r.output, AT);
      const golden = GOLDEN_SEED_CSV.replaceAll('<HEAD>', goldenHead(g.outputHash, g.head)); assert.equal(x.text, golden, 'seed export differs from the golden CSV');
      assert.equal(L.entries().at(-1).payload.fileHash, csvSha(x.text)); assert.equal(x.fileHash, csvSha(x.text));
      csvCells(x.text);
      assert.throws(() => assert.equal(x.text.replace('85600.00,500.00', '500.00,85600.00'), golden), 'a money swap must fail the golden');
      // Formula characters in supplier names and the reviewer name.
      const names = { B: '=HYPERLINK("http://x","y")', C: '+1', A: '-2', D: '@x' };
      const qs = s.quotes.map((q) => ({ ...clone(q), supplier: names[q.id] }));
      const p = pipe(e, s, {}, qs); const ap2 = e.approve(p.r.output, { ...DECISION, reviewer: '=SUM(A1)' }, { ledger: p.L, at: AT2, inputs: inputsOf(s, qs) });
      const t2 = e.exportCsv(ap2, { ledger: p.L, at: AT2, format: 'csv' }).text;
      const rows = csvCells(t2, { supplier_name: names, approved_by: { A: '=SUM(A1)', B: '=SUM(A1)', C: '=SUM(A1)', D: '=SUM(A1)' } });
      for (const row of rows) { assert.equal(row.supplier_name, "'" + names[row.quote_id]); assert.equal(row.approved_by, "'=SUM(A1)"); }
      assert.throws(() => csvCells(t2.replaceAll(`"'`, '"')), /formula character/, 'removing the apostrophes must fail the reader');
      // Quotes and commas round-trip; tab, CR or LF in a supplier name are refused at approval.
      const quoted = s.quotes.map((q) => ({ ...clone(q), supplier: q.id === 'B' ? 'He said "hi", ok' : q.supplier }));
      const p3 = pipe(e, s, {}, quoted); const ap3 = e.approve(p3.r.output, DECISION, { ledger: p3.L, at: AT2, inputs: inputsOf(s, quoted) });
      assert.equal(csvCells(e.exportCsv(ap3, { ledger: p3.L, at: AT2, format: 'csv' }).text).find((row) => row.quote_id === 'B').supplier_name, 'He said "hi", ok');
      for (const bad of ['\tTab Co', '\rCR Co', 'Line\nBreak Co']) {
        const qb = s.quotes.map((q) => ({ ...clone(q), supplier: q.id === 'C' ? bad : q.supplier })); const pb = pipe(e, s, {}, qb);
        unchanged(pb.L, () => e.approve(pb.r.output, DECISION, { ledger: pb.L, at: AT2, inputs: inputsOf(s, qb) }), 'BAD_INPUTS'); }
      // A memo that cannot be computed is the text NEEDS INPUT, never 0.00.
      const sn = clone(s); sn.rfq.annualQty = null; const pn = pipe(e, sn);
      const apn = e.approve(pn.r.output, DECISION, { ledger: pn.L, at: AT2, inputs: inputsOf(sn) });
      const tn = e.exportCsv(apn, { ledger: pn.L, at: AT2, format: 'csv' }).text;
      assert.equal(csvCells(tn).find((row) => row.quote_id === 'A').excess_moq_memo_usd, 'NEEDS INPUT'); assert.match(tn, /,"NEEDS INPUT",/); } },
  { id: 'E5.5', set: 'E5', title: 'Audit log shows edits with old and new value, and the approval', run: (e, s) => {
      assert.ok(SESSION && PAGE, 'public/session.mjs or the page modules are missing');
      const base = inputsOf(s); const S = SESSION.createSession(e, base);
      S.select('S1', AT); S.select('S2', AT);
      S.approve({ ...DECISION, awardQuoteId: 'C', reasonCodes: ['LEAD_TIME'] }, AT2);
      const dry = S.exportCsv(AT2, 'dry-run'), csv = S.exportCsv(AT2, 'csv'); const dl = S.downloadLedger();
      const st = S.state(); const ents = st.ledger.entries(); const tree = PAGE.buildView(st);
      const rows = elems(tree).filter((n) => n.attrs?.['data-field'] === 'audit');
      assert.equal(rows.length, ents.length, 'one audit row per ledger entry');
      rows.forEach((row, i) => { const ns = walk(row); assert.ok(ns.some((n) => n.from === `entries.${i}.seq` && n.text === String(i)), `audit row ${i} is out of seq order`);
        const ent = ents[i];
        if (ent.type === 'INPUT_EDITED') for (const k of ['old', 'new']) {
          const val = ent.payload[k];
          assert.ok(val == null ? ns.some((n) => n.from == null && n.text === 'blank') : ns.some((n) => n.from === `entries.${i}.payload.${k}` && n.text === String(val)), `audit row ${i} ${k} is not the entry's value`); }
        if (ent.type === 'OVERRIDE') assert.deepEqual(['old', 'new'].map((k) => ns.find((n) => n.from === `entries.${i}.payload.${k}`)?.text), ['B', 'C'], 'override row must show B then C'); });
      const tps = ents.map((x) => x.type);
      assert.ok(tps.includes('OVERRIDE') && tps.includes('APPROVAL') && tps.filter((t) => t === 'EXPORT').length === 2, 'override, approval and both exports must be logged');
      const ex = ents.filter((x) => x.type === 'EXPORT');
      assert.deepEqual(ex.map((x) => x.payload.format), ['dry-run', 'csv']); assert.equal(ex[0].payload.fileHash, ex[1].payload.fileHash); assert.equal(dry.text, csv.text);
      assert.equal(dl.text, st.ledger.toJsonl()); assert.equal(e.verifyJsonl(dl.text, st.ledger.head()).ok, true);
      // Whole-log replay from the seed, with each run's input fingerprint rebuilt by node:crypto (no engine).
      const replay = clone(base);
      for (const ent of ents) {
        if (ent.type === 'INPUT_EDITED') { const pl = ent.payload; const root = pl.scope === 'quote' ? replay.quotes.find((q) => q.id === pl.target) : pl.scope === 'rfq' ? replay.rfq : replay.assumptions;
          const ks = pl.field.split('.'); const o = ks.slice(0, -1).reduce((x, k) => x[k], root); assert.deepEqual(o[ks.at(-1)], pl.old, `replay: old value of ${pl.field} at seq ${ent.seq}`); o[ks.at(-1)] = pl.new; }
        if (ent.type === 'COMPARE_RUN') assert.equal(ent.payload.inputsHash, nodeSha(canonWrite({ assumptions: replay.assumptions, quotes: replay.quotes, rfq: replay.rfq })), `replay: inputs of the run at seq ${ent.seq}`);
      }
      assert.deepStrictEqual(replay, st.input, 'replaying the whole log does not give the session input');
      checkTree(tree, st, expectedKeys('S2', st.input), 'S2'); } },
  { id: 'E5.6', set: 'E5', title: 'Stranger loop under 2 minutes (manual, timed once by Lakshya)', run: () => {
      const r = JSON.parse(readFileSync(new URL('../reviews/audit/stranger-loop.json', import.meta.url), 'utf8'));
      assert.deepEqual(Object.keys(r).sort(), ['browser', 'by', 'date', 'seconds', 'url']);
      assert.ok(Number.isInteger(r.seconds) && r.seconds >= 1 && r.seconds <= 120, 'seconds must be a whole number from 1 to 120');
      assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(r.date) && !Number.isNaN(Date.parse(r.date + 'T00:00:00Z')), 'date must be a real YYYY-MM-DD');
      assert.ok(typeof r.browser === 'string' && r.browser && typeof r.url === 'string' && r.url, 'browser and url are required');
      assert.equal(r.by, 'Lakshya', 'the timed run is self-reported by Lakshya'); } },
  { id: 'E5.7', set: 'E5', title: 'Ledger download and check panel', run: (e, s) => {
      assert.ok(SESSION && PAGE, 'public/session.mjs or the page modules are missing');
      const S = SESSION.createSession(e, inputsOf(s)); S.select('S2', AT); const L = S.state().ledger;
      const d = S.downloadLedger(); assert.equal(d.text, L.toJsonl()); assert.match(d.fileName, /^synthetic-ledger-[0-9a-f]{8}\.jsonl$/); assert.equal(d.fileName.slice(17, 25), L.head().slice(0, 8));
      const shown = () => walk(PAGE.buildView(S.state()));
      S.checkLedger(d.text, L.head()); let ns = shown();
      assert.ok(ns.some((n) => n.from === 'check.ok' && n.text === 'true') && ns.some((n) => n.from === 'check.head' && n.text === L.head().slice(0, 8)), 'intact file');
      assert.ok(ns.some((n) => n.from === 'check.eventCount' && n.text === String(L.entries().length)), 'event count from the engine result');
      const lines = d.text.split('\n'); lines[3] = lines[3].replace(/"inHash":"(.)/, (m, c) => `"inHash":"${c === 'a' ? 'b' : 'a'}`);
      S.checkLedger(lines.join('\n')); ns = shown();
      assert.ok(ns.some((n) => n.from === 'check.badSeq' && n.text === '3') && ns.some((n) => n.from === 'check.reason' && n.text === 'BAD_HASH'), 'tampered entry three must be named by the engine result');
      const cut = d.text.split('\n').slice(0, -2).join('\n') + '\n';
      S.checkLedger(cut); ns = shown();
      assert.ok(ns.some((n) => n.from === 'check.ok' && n.text === 'true') && ns.some((n) => n.text === 'Head not checked; paste the head shown at download to catch cut-off entries.'), 'truncated file without a head');
      S.checkLedger(cut, L.head()); assert.ok(shown().some((n) => n.from === 'check.reason' && n.text === 'HEAD_MISMATCH'), 'truncated file with the head');
      S.checkLedger(d.text.replace('"fx.CNY"', '"MARKERZZ"')); assert.ok(!shown().some((n) => n.text.includes('MARKERZZ')), 'the panel must never echo the pasted text');
      assert.match(pub('app.js'), /\.size\s*>/, 'app.js must cap the file size before reading'); } },
  { id: 'E5.8', set: 'E5', title: 'Phone card layout reuses the comparison cells', run: (e, s) => {
      assert.ok(PAGE, 'page modules are missing');
      const data = PAGE.runScenario(e, inputsOf(s), PAGE.SCENARIOS[0], AT); const tree = PAGE.buildView(data);
      const table = elems(tree).find((n) => n.tag === 'table' && n.attrs?.class === 'cards'); assert.ok(table, 'the comparison table has class cards');
      const heads = elems(table).filter((n) => n.tag === 'th').map((h) => textOf(h));
      const body = elems(table).filter((n) => n.tag === 'tr' && n.attrs?.['data-quote']);
      assert.equal(body.length, SCEN.seed.ranked.length);
      for (const tr of body) tr.children.forEach((td, i) => {
        const labels = elems(td).filter((n) => n.attrs?.class === 'cell-label');
        assert.equal(labels.length, 1, `cell ${i} needs exactly one label`); assert.equal(textOf(labels[0]), heads[i], `cell ${i} label differs from its header`);
        assert.ok(walk(labels[0]).every((n) => n.from == null), 'labels are static text'); });
      const css = pub('style.css'); const m = /@media \(max-width: 600px\) \{([\s\S]*?)\n\}/.exec(css); assert.ok(m, 'style.css needs the phone media block');
      assert.match(m[1], /table\.cards[^{]*\{[^}]*display: block/); assert.match(m[1], /\.cell-label \{[^}]*display: block/); assert.match(css, /\.cell-label \{ display: none; \}/);
      checkTree(tree, data, expectedKeys('seed', data.input), 'seed'); } },
  { id: 'E5.9', set: 'E5', title: 'One plain summary sentence per run, from the engine', run: (e, s) => {
      assert.ok(PAGE, 'page modules are missing');
      const LIT = { seed: '4 quotes in: 4 ranked, 0 need input. 3 flags.', S1: '4 quotes in: 3 ranked, 1 needs input. 3 flags, counting NEEDS INPUT.',
        S2: '4 quotes in: 4 ranked, 0 need input. 3 flags.', S3: '4 quotes in: 4 ranked, 0 need input. 6 flags.' };
      for (const sc of PAGE.SCENARIOS) {
        const data = PAGE.runScenario(e, inputsOf(s), sc, AT); const sm = e.summarizeRun(data.output);
        assert.equal(sm.sentence, LIT[sc.id], `${sc.id} sentence`);
        assert.equal(sm.quotesIn, SCEN[sc.id].ranked.length + SCEN[sc.id].abstained.length); assert.equal(sm.ranked, SCEN[sc.id].ranked.length); assert.equal(sm.needsInput, SCEN[sc.id].abstained.length);
        assert.equal(sm.flagCount, data.entries.findLast((x) => x.type === 'COMPARE_RUN').payload.flagCount, `${sc.id} flag count`);
        const ns = walk(PAGE.buildView(data)).filter((n) => n.ctx.field === 'runSummary');
        assert.equal(ns.length, 1); assert.equal(ns[0].from, 'summary.sentence'); assert.equal(ns[0].text, LIT[sc.id]); }
      refuses(() => e.summarizeRun({ ...e.compare(s.rfq, s.quotes, s.assumptions) }), 'NOT_A_COMPARISON'); } },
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
        ['APPROVAL', { acknowledgedFlags: [], awardQuoteId: 'B', note: 'He said "ok" a\\b', outputHash: AB, reasonCodes: ['LOWEST_LANDED'], reviewer: 'Test Reviewer Zoë € \u{1F600}' }, '2026-12-21T09:05:00Z']];
      const L = e.createLedger(); for (const [t, p, a] of evs) L.append(t, p, a);
      assert.equal(L.head(), '89758b11b8e60053a51f3850042b91396b586a97a89653d70c58ed795745ff46'); assert.equal(L.head(), g.head); assert.equal(L.toJsonl(), g.jsonl); // slice 7 payload, head printed by node evals/ledger-golden.mjs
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
  { id: 'E6.7', set: 'E6', title: 'Privacy: only the reviewer name and the note as free text, no extra fields', run: (e) => {
      const L = e.createLedger(); const ap = (f) => { const p = VALID.APPROVAL(); f(p); return p; };
      for (const k of ['email', 'remark', 'comment', 'ip', 'reasonCode']) refuses(() => L.append('APPROVAL', ap((p) => { p[k] = 'x'; }), atS(0)), 'BAD_PAYLOAD');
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
  // ---------- E7 Pipeline (slice 4; reviews/reliability/slice-4.md item 7) ----------
  { id: 'E7.1', set: 'E7', title: 'Pipeline output is identical to compare(), byte for byte', run: (e, s) => {
      const noCur = quote(s, 'B'); delete noCur.currency; const fn = quote(s, 'C'); fn.id = 'F'; fn.extra = () => 1;
      const mixed = [quote(s, 'A'), null, noCur, quote(s, 'A'), { ...quote(s, 'C'), id: '_rfq' }, quote(s, 'C'), fn, quote(s, 'D')];
      for (const [rfq, qs] of [[s.rfq, s.quotes], [s.rfq, randomQuotes(500)], [s.rfq, randomQuotes(200, 7)], [s.rfq, mixed], [{ ...s.rfq, today: undefined }, s.quotes]]) {
        const p = e.runPipeline(rfq, qs, s.assumptions, { ledger: e.createLedger(), at: AT }); const d = e.compare(rfq, qs, s.assumptions);
        assert.ok(Object.isFrozen(p)); assert.deepEqual(Object.keys(p).sort(), ['halted', 'output']); assert.equal(p.halted, false);
        assert.deepStrictEqual(p.output, d);
        assert.equal(JSON.stringify(p.output), JSON.stringify(d), 'key order differs');
        assert.equal(e.sha256Hex(e.canonicalJson(p.output)), e.sha256Hex(e.canonicalJson(d)));
        for (const k of ['results', 'flags', 'flagNotes']) assert.equal(Object.getPrototypeOf(p.output[k]), null, k);
        assert.ok(deepFrozen(p.output), 'output not deep frozen');
        refuses(() => e.approve(p.output, {}), 'MISSING_REVIEWER'); // branded: gets past the comparison check
      }
      // Both paths share the stages, so pin the pre-refactor compare() output for the mixed list (key order included).
      assert.equal(nodeSha(JSON.stringify(e.compare(s.rfq, mixed, s.assumptions))), '926c46caa723ad4ea15c3ceb07e222da75c93a477a6b569d494db10434ddeb0c', 'compare() output changed from slice 3'); } },
  { id: 'E7.2', set: 'E7', title: 'A normal run writes 4 chained stage checkpoints then COMPARE_RUN, matching an independent golden', run: (e, s) => {
      const { L, r } = pipe(e, s); const es = L.entries(); const p = es.map((x) => x.payload);
      assert.deepEqual(e.STAGES, ['ingest', 'validate', 'cost', 'rank']); assert.ok(Object.isFrozen(e.STAGES));
      assert.deepEqual(types(L), ['STAGE_CHECKPOINT', 'STAGE_CHECKPOINT', 'STAGE_CHECKPOINT', 'STAGE_CHECKPOINT', 'COMPARE_RUN']);
      assert.deepEqual(p.slice(0, 4).map((x) => x.stage), e.STAGES);
      assert.equal(p[0].inHash, p[0].outHash); assert.equal(p[0].inHash, p[4].inputsHash);
      for (let i = 0; i < 3; i++) assert.equal(p[i].outHash, p[i + 1].inHash, `chain ${i}`);
      const oh = e.sha256Hex(e.canonicalJson(r.output)); assert.equal(p[3].outHash, oh); assert.equal(p[4].outputHash, oh);
      assert.deepEqual(p[4].rankedIds, r.output.ranked.map((x) => x.id));
      assert.equal(p[4].flagCount, Object.keys(r.output.flags).reduce((n, k) => n + r.output.flags[k].length, 0));
      assert.ok(es.every((x) => x.at === AT)); assert.equal(L.verify().ok, true); assert.equal(e.verifyJsonl(L.toJsonl(), L.head()).ok, true);
      const g = pipelineGolden(s, r.output, AT);
      assert.equal(g.inputsHash, 'c7cc99f926a650bbfde2f02b460abc95e3b50e7d887343e03c5be988ccab67c0', 'seed inputsHash literal');
      assert.equal(g.validateHash, '91d7aae63c7d1468a1be00cf739bdfe3a24c6413f37623e66b7399eede2673e2', 'seed validate hash literal');
      assert.equal(p[0].inHash, g.inputsHash); assert.equal(p[1].outHash, g.validateHash); assert.equal(p[2].outHash, g.costHash); assert.equal(oh, g.outputHash);
      assert.deepEqual(es.map((x) => x.hash), g.hashes); assert.equal(L.head(), g.head);
      const src = readFileSync(new URL('./pipeline-golden.mjs', import.meta.url), 'utf8');
      for (const m of src.matchAll(/from\s+['"]([^'"]+)['"]/g)) assert.equal(m[1], 'node:crypto', 'golden imports only node:crypto');
      assert.ok(!/import\s*\(|require\s*\(/.test(src), 'golden must not import dynamically');
      // flagCount counts NEEDS INPUT and RFQ flags too (audit slice-4 N1a): one ranked quote plus one abstaining quote.
      const noCur = quote(s, 'A'); delete noCur.currency;
      const f = pipe(e, s, {}, [quote(s, 'B'), noCur]); const fo = f.r.output;
      assert.ok(fo.flags._rfq.includes('SINGLE VALID QUOTE') && fo.flags.A.includes('NEEDS INPUT'));
      assert.equal(f.L.entries().at(-1).payload.flagCount, Object.keys(fo.flags).reduce((n, k) => n + fo.flags[k].length, 0)); } },
  { id: 'E7.3', set: 'E7', title: 'Halt before each stage: HALTED recorded, no ranking returned, fail closed, B1 change checks', run: (e, s) => {
      for (let k = 0; k < 4; k++) {
        const calls = []; const g = quote(s, 'A'); g.id = 'G'; const c = counted(g, 'currency');
        const { L, r } = pipe(e, s, { halt: (st) => { calls.push(st); return st === e.STAGES[k] ? 'TEST_STOP' : null; } }, [...s.quotes, g]);
        assert.ok(Object.isFrozen(r) && Object.isFrozen(r.completed)); assert.deepEqual(Object.keys(r).sort(), ['completed', 'halted', 'reasonCode', 'stage']);
        assert.deepEqual({ ...r, completed: [...r.completed] }, { halted: true, stage: e.STAGES[k], reasonCode: 'TEST_STOP', completed: e.STAGES.slice(0, k) });
        assert.deepEqual(calls, e.STAGES.slice(0, k + 1));
        assert.deepEqual(types(L), [...Array(k).fill('STAGE_CHECKPOINT'), 'HALTED']);
        assert.deepEqual({ ...L.entries().at(-1).payload }, { stage: e.STAGES[k], reasonCode: 'TEST_STOP' });
        refuses(() => e.approve(r, DECISION), 'NOT_A_COMPARISON'); assert.equal(L.verify().ok, true);
        if (k <= 1) assert.equal(c.n, 0, `validate ran after a halt at ${e.STAGES[k]}`);
      }
      for (const halt of [() => { throw new Error('boom'); }, () => {}, () => 'stop', () => 'A'.repeat(41), () => 42, () => new String('X'), 'x', null]) {
        const { L, r } = pipe(e, s, { halt });
        assert.equal(r.stage, 'ingest'); assert.equal(r.reasonCode, 'HALT_CHECK_FAILED'); assert.deepEqual(types(L), ['HALTED']);
      }
      const a = clone(s.assumptions); const L1 = e.createLedger();
      const r1 = e.runPipeline(s.rfq, s.quotes, a, { ledger: L1, at: AT, halt: (st) => { if (st === 'cost') a.insuranceRate.value = -0.5; return null; } });
      assert.equal(r1.stage, 'cost'); assert.equal(r1.reasonCode, 'INPUTS_CHANGED'); assert.deepEqual(types(L1), ['STAGE_CHECKPOINT', 'STAGE_CHECKPOINT', 'HALTED']);
      const L2 = e.createLedger();
      const r2 = e.runPipeline(s.rfq, s.quotes, s.assumptions, { ledger: L2, at: AT, halt: (st) => { if (st === 'validate') L2.append('INPUT_EDITED', edit(0), AT); return null; } });
      assert.equal(r2.stage, 'validate'); assert.equal(r2.reasonCode, 'LEDGER_CHANGED'); assert.deepEqual(types(L2), ['STAGE_CHECKPOINT', 'INPUT_EDITED', 'HALTED']);
      // A change wins over the halt's own code; inputs that turn unhashable count as changed (audit slice-4 N1b).
      const a3 = clone(s.assumptions);
      assert.equal(e.runPipeline(s.rfq, s.quotes, a3, { ledger: e.createLedger(), at: AT, halt: (st) => { if (st === 'cost') { a3.brokerFee.value = 1; return 'TEST_STOP'; } return null; } }).reasonCode, 'INPUTS_CHANGED');
      const L4 = e.createLedger();
      assert.equal(e.runPipeline(s.rfq, s.quotes, s.assumptions, { ledger: L4, at: AT, halt: (st) => { if (st === 'cost') { L4.append('INPUT_EDITED', edit(0), AT); return 'TEST_STOP'; } return null; } }).reasonCode, 'LEDGER_CHANGED');
      const { proxy, revoke } = Proxy.revocable(clone(s.assumptions), {});
      const r5 = e.runPipeline(s.rfq, s.quotes, proxy, { ledger: e.createLedger(), at: AT, halt: (st) => { if (st === 'cost') revoke(); return null; } });
      assert.equal(r5.stage, 'cost'); assert.equal(r5.reasonCode, 'INPUTS_CHANGED'); } },
  { id: 'E7.4', set: 'E7', title: 'A ledger refusal at each of the 5 appends stops the run with nothing returned', run: (e, s) => {
      for (let p = 1; p <= 5; p++) {
        const g = quote(s, 'A'); g.id = 'G'; const c = counted(g, 'currency');
        const L = fill(e.createLedger(), 10001 - p, 0); const before = L.head();
        refuses(() => e.runPipeline(s.rfq, [...s.quotes, g], s.assumptions, { ledger: L, at: AT }), 'LEDGER_FULL');
        const es = L.entries(); assert.equal(es.length, 10000);
        const tail = es.slice(10001 - p);
        assert.ok(tail.every((x) => x.type === 'STAGE_CHECKPOINT')); assert.deepEqual(tail.map((x) => x.payload.stage), e.STAGES.slice(0, p - 1));
        assert.ok(!es.some((x) => x.type === 'HALTED' || x.type === 'COMPARE_RUN'));
        assert.equal(es[10000 - p].hash, before); assert.equal(L.verify().ok, true);
        if (p === 1) assert.equal(c.n, 0, 'validate ran before the ingest checkpoint was stored');
      } } },
  { id: 'E7.5', set: 'E7', title: 'Time is one caller-supplied value, checked before any halt call or append', run: (e, s) => {
      const a = pipe(e, s), b = pipe(e, s);
      assert.equal(a.L.head(), b.L.head()); assert.equal(a.L.toJsonl(), b.L.toJsonl());
      const L3 = e.createLedger(); e.runPipeline(s.rfq, s.quotes, s.assumptions, { ledger: L3, at: '2026-12-21T09:00:01Z' }); assert.notEqual(L3.head(), a.L.head());
      for (const at of ['2026-02-29T00:00:00Z', '2026-12-21T24:00:00Z', '2026-12-21T09:00:00.000Z', undefined, 0, new Date(0)]) {
        const L = e.createLedger(); let n = 0; const q = quote(s, 'A'); const c = counted(q, 'currency');
        refuses(() => e.runPipeline(s.rfq, [q], s.assumptions, { ledger: L, at, halt: () => { n++; return null; } }), 'BAD_TIME');
        assert.equal(L.entries().length, 0); assert.equal(n, 0, 'halt called before the time check'); assert.equal(c.n, 0);
      }
      const L4 = e.createLedger(); L4.append('INPUT_EDITED', edit(0), '2026-12-21T10:00:00Z');
      refuses(() => e.runPipeline(s.rfq, s.quotes, s.assumptions, { ledger: L4, at: AT }), 'BAD_TIME'); assert.equal(L4.entries().length, 1);
      const L5 = e.createLedger(); L5.append('INPUT_EDITED', edit(0), AT);
      assert.equal(e.runPipeline(s.rfq, s.quotes, s.assumptions, { ledger: L5, at: AT }).halted, false); assert.equal(L5.entries().length, 6);
      const fake = { append() {}, entries: () => [], head: () => ZERO64, toJsonl: () => '', verify: () => ({ ok: true }) };
      for (const opts of [undefined, null, 'x', {}, { ledger: {} }, { ledger: fake }]) {
        let n = 0; const o = opts && typeof opts === 'object' ? { ...opts, at: AT, halt: () => { n++; return null; } } : opts;
        refuses(() => e.runPipeline(s.rfq, s.quotes, s.assumptions, o), 'NOT_A_LEDGER'); assert.equal(n, 0);
      }
      // Options that cannot be read refuse with a code, not a raw error (audit slice-4 N1c).
      refuses(() => e.runPipeline(s.rfq, s.quotes, s.assumptions, { get ledger() { throw new Error('boom'); } }), 'NOT_A_LEDGER');
      const ro = Proxy.revocable({}, {}); ro.revoke();
      refuses(() => e.runPipeline(s.rfq, s.quotes, s.assumptions, ro.proxy), 'NOT_A_LEDGER'); } },
  { id: 'E7.6', set: 'E7', title: 'Inputs are never changed; odd inputs give the same result on both paths; fingerprint tags pinned', run: (e, s) => {
      const fresh = () => ({ rfq: clone(s.rfq), qs: clone(s.quotes), a: clone(s.assumptions) });
      const same = (x, why) => assert.deepStrictEqual(x, { rfq: clone(s.rfq), qs: clone(s.quotes), a: clone(s.assumptions) }, why);
      { const x = fresh(); e.runPipeline(x.rfq, x.qs, x.a, { ledger: e.createLedger(), at: AT }); same(x, 'full run'); assert.equal(Object.isFrozen(x.qs[0]), false); }
      for (const st of e.STAGES) { const x = fresh(); e.runPipeline(x.rfq, x.qs, x.a, { ledger: e.createLedger(), at: AT, halt: (n) => (n === st ? 'TEST_STOP' : null) }); same(x, `halt at ${st}`); }
      { const x = fresh(); refuses(() => e.runPipeline(x.rfq, x.qs, x.a, { ledger: fill(e.createLedger(), 9998, 0), at: AT }), 'LEDGER_FULL'); same(x, 'refused run'); }
      const odd = [];
      const q1 = quote(s, 'A'); q1.id = 'O1'; q1.extra = () => 1; odd.push(q1);
      const q2 = quote(s, 'B'); q2.id = 'O2'; q2.dutyRate = undefined; odd.push(q2);
      const q3 = quote(s, 'C'); q3.id = 'O3'; q3.priceBreaks[0].unitPrice = NaN; odd.push(q3);
      const q4 = quote(s, 'D'); q4.id = 'O4'; q4.moq = 10n; odd.push(q4);
      const q5 = quote(s, 'A'); q5.id = 'O5'; q5.supplier = 'Sup\uD800plier'; odd.push(q5);
      const q6 = quote(s, 'B'); q6.id = 'O6'; q6['~'] = 'x'; odd.push(q6);
      const po = e.runPipeline(s.rfq, odd, s.assumptions, { ledger: e.createLedger(), at: AT }).output;
      assert.deepStrictEqual(po, e.compare(s.rfq, odd, s.assumptions));
      const ih = (rfq, quotes, assumptions) => { const L = e.createLedger(); e.runPipeline(rfq, quotes, assumptions, { ledger: L, at: AT, halt: (st) => (st === 'validate' ? 'TEST_STOP' : null) }); return L.entries()[0].payload.inHash; };
      // Tag format, typed by hand: keys sorted by code unit ("value" before "~"); undefined, NaN tags; a real "~" key becomes "~~".
      assert.equal(ih({ a: undefined, '~': 1, n: NaN }, [], undefined), nodeSha('{"assumptions":{"~":"undefined"},"quotes":[],"rfq":{"a":{"~":"undefined"},"n":{"value":"NaN","~":"number"},"~~":1}}'));
      assert.equal(ih({ f: () => 1 }, [], {}), ih({ f: () => 2 }, [], {}), 'functions are a lossy tag (stated limit)');
      assert.notEqual(ih({ x: NaN }, [], {}), ih({ x: Infinity }, [], {}));
      assert.notEqual(ih({ a: undefined }, [], {}), ih({}, [], {}));
      assert.notEqual(ih({ x: { '~': 'undefined' } }, [], {}), ih({ x: undefined }, [], {}));
      const g1 = quote(s, 'A'), g2 = quote(s, 'A'); const c1 = counted(g1, 'moq'), c2 = counted(g2, 'moq');
      e.compare(s.rfq, [g1], s.assumptions); e.runPipeline(s.rfq, [g2], s.assumptions, { ledger: e.createLedger(), at: AT });
      assert.ok(c1.n > 0); assert.equal(c2.n, c1.n, 'the pipeline runs a getter a different number of times than compare()');
      // Fingerprinting reads array length by descriptor: a Proxy get trap never runs (audit slice-4 N1d).
      let traps = 0; const arr = new Proxy(clone(s.quotes), { get(o, k, r) { if (k === 'length') traps++; return Reflect.get(o, k, r); } });
      e.runPipeline(s.rfq, arr, s.assumptions, { ledger: e.createLedger(), at: AT, halt: (st) => (st === 'validate' ? 'TEST_STOP' : null) });
      assert.equal(traps, 0, 'the input fingerprint ran a length trap'); } },
  { id: 'E7.7', set: 'E7', title: 'STAGE_CHECKPOINT and HALTED payloads are closed', run: (e, s) => {
      const L = e.createLedger(); const H = 'ab'.repeat(32);
      L.append('STAGE_CHECKPOINT', { stage: 'cost', inHash: H, outHash: H }, AT); L.append('HALTED', { stage: 'ingest', reasonCode: 'TEST_STOP' }, AT);
      const n = L.entries().length, head = L.head();
      const badCp = [{ stage: 'review', inHash: H, outHash: H }, { stage: 'Ingest', inHash: H, outHash: H }, { stage: '', inHash: H, outHash: H }, { stage: 'cost', outHash: H },
        { stage: 'cost', inHash: H, outHash: H, note: 'x' }, { stage: 'cost', inHash: H.toUpperCase(), outHash: H }, { stage: 'cost', inHash: H.slice(1), outHash: H }, { stage: 'cost', inHash: 5, outHash: H }];
      const badHalt = [{ stage: 'cost', reasonCode: 'stop' }, { stage: 'cost', reasonCode: '' }, { stage: 'cost', reasonCode: 'A'.repeat(41) }, { stage: 'cost', reasonCode: 'A-B' },
        { stage: 'export', reasonCode: 'TEST_STOP' }, { stage: 'cost', reasonCode: 'TEST_STOP', extra: 1 }];
      for (const pl of badCp) refuses(() => L.append('STAGE_CHECKPOINT', pl, AT), 'BAD_PAYLOAD');
      for (const pl of badHalt) refuses(() => L.append('HALTED', pl, AT), 'BAD_PAYLOAD');
      assert.equal(L.entries().length, n); assert.equal(L.head(), head); assert.equal(L.verify().ok, true); } },
  { id: 'E7.8', set: 'E7', title: 'Tampered pipeline logs are caught; known divergences refuse instead of ranking', run: (e, s) => {
      const { L } = pipe(e, s); const ls = L.toJsonl().split('\n').slice(0, -1);
      const o1 = JSON.parse(ls[1]); const h = o1.payload.outHash; const flipped = (h[0] === '0' ? '1' : '0') + h.slice(1);
      assert.deepEqual(e.verifyJsonl(ls.map((l, i) => (i === 1 ? l.replace(h, flipped) : l)).join('\n') + '\n'), bad(1, 'BAD_HASH'));
      const os = ls.map((l) => JSON.parse(l)); os[1].payload.outHash = flipped; os[1] = rehash(e, os[1]);
      assert.deepEqual(e.verifyJsonl(os.map((o) => e.canonicalJson(o)).join('\n') + '\n'), bad(2, 'BAD_PREV'));
      const cut = ls.slice(0, 4).join('\n') + '\n';
      assert.equal(e.verifyJsonl(cut).ok, true); assert.deepEqual(e.verifyJsonl(cut, L.head()), bad(4, 'HEAD_MISMATCH'));
      for (const id of ['X'.repeat(41), 'X\nY']) {
        const q = quote(s, 'B'); q.id = id; assert.ok(e.compare(s.rfq, [q], s.assumptions).ranked.some((x) => x.id === id), 'compare ranks it');
        const L2 = e.createLedger(); refuses(() => e.runPipeline(s.rfq, [q], s.assumptions, { ledger: L2, at: AT }), 'BAD_PAYLOAD');
        assert.deepEqual(types(L2), Array(4).fill('STAGE_CHECKPOINT'));
      }
      const q = quote(s, 'B'); q.id = '\uD800'; const L3 = e.createLedger();
      refuses(() => e.runPipeline(s.rfq, [q], s.assumptions, { ledger: L3, at: AT }), 'NOT_RECORDABLE');
      assert.deepEqual(L3.entries().map((x) => x.payload.stage), ['ingest']); } },
  // Slice 7 (Lakshya "1a 2a 3a 4a 5a, Other needs note yes", "L1a L2a L3 yes"). Designs: reviews/reliability/slice-7.md section 8.
  { id: 'E2.19', set: 'E2', title: 'Quote form: blank is blank, strict numbers, refusals name the field and never echo', run: (e, s) => {
      const fx = { fx: s.assumptions.fx }; const p = e.parseQuoteForm(FORM_A, fx);
      assert.ok(Object.isFrozen(p) && deepFrozen(p.quote)); assert.equal(p.fx, null); assert.deepStrictEqual(clone(p.quote), PARSED_A);
      assert.notEqual(2.8 / 100, 0.028); assert.ok(Object.is(p.quote.dutyRate.mfn, 0.028), 'percent shifted as text, not divided');
      assert.deepEqual(e.FORM_FIELDS, Object.keys(FORM_A)); assert.ok(Object.isFrozen(e.FORM_FIELDS));
      assert.deepEqual(e.CURRENCIES, ['USD', 'CNY', 'EUR', 'MXN', 'TWD', 'JPY', 'KRW', 'CAD']);
      for (const [k, v] of [['unitPrice1', 'abc'], ['unitPrice1', '1e3'], ['unitPrice1', '-5'], ['unitPrice1', '0'], ['unitPrice1', '1,000'], ['unitPrice1', '$5'], ['unitPrice1', ' 5'],
        ['unitPrice1', '5 '], ['unitPrice1', '.5'], ['unitPrice1', '5.'], ['unitPrice1', '007'], ['unitPrice1', '1000000001'], ['unitPrice1', '1.0000001'], ['freightMain', '1.005'],
        ['dutyMfnPct', '2.80001'], ['dutyMfnPct', '-1'], ['depositPct', '100.0001'], ['moq', '0'], ['moq', '1.5'], ['leadTimeDays', '4.5'], ['minQty2', '500'], ['currency', 'usd'],
        ['currency', 'XYZ'], ['incoterm', 'FOB-ish'], ['mode', 'boat'], ['validUntil', '2027-02-30'], ['validUntil', '31/01/2027'], ['supplier', ''], ['supplier', '\tX'],
        ['supplier', 'A\u200BB'], ['supplier', 'Q'.repeat(121)], ['usmcaQualifies', 'yes'], ['nre', 5]]) badForm(e, { ...FORM_A, [k]: v }, fx, k);
      const { supplier, ...noSupplier } = FORM_A; badForm(e, noSupplier, fx);
      badForm(e, { ...FORM_A, minQty5: '10' }, fx); badForm(e, { ...FORM_A, extra: 'x' }, fx); badForm(e, null, fx); badForm(e, [], fx);
      badForm(e, { ...FORM_A, currency: 'EUR', fxRate: '0' }, fx, 'fxRate'); badForm(e, { ...FORM_A, currency: 'EUR', fxRate: '-1' }, fx, 'fxRate');
      badForm(e, { ...FORM_A, currency: 'USD', fxRate: '7' }, fx, 'fxRate', 'FX_NOT_ASKED'); badForm(e, { ...FORM_A, fxRate: '7.3' }, fx, 'fxRate', 'FX_NOT_ASKED');
      badForm(e, { ...FORM_A, currency: 'EUR' }, fx, 'fxRate', 'FX_REQUIRED');
      assert.deepEqual({ ...e.parseQuoteForm({ ...FORM_A, currency: 'EUR', fxRate: '0.92' }, fx).fx }, { code: 'EUR', rate: 0.92 });
      // Blank means blank: every blank text is null, never 0; a half-filled price row is kept so the quote abstains.
      const blank = Object.fromEntries(Object.keys(FORM_A).map((k) => [k, k === 'usmcaQualifies' ? false : k === 'supplier' ? 'Blank Co' : '']));
      assert.deepStrictEqual(clone(e.parseQuoteForm(blank, fx).quote), { supplier: 'Blank Co', currency: null, incoterm: null, mode: null, priceBreaks: [], moq: null, packMultiple: null,
        leadTimeDays: null, transitDays: null, freight: { origin: null, main: null, destination: null }, dutyRate: null, usmcaQualifies: false, intlFreightInsuranceInPrice: null,
        nre: null, nreAmortizationQty: null, depositPct: null, daysPaidEarly: null, validUntil: null });
      const half = e.parseQuoteForm({ ...FORM_A, unitPrice2: '' }, fx).quote; assert.deepStrictEqual(clone(half.priceBreaks), [{ minQty: 500, unitPrice: 1350 }, { minQty: 1000, unitPrice: null }]);
      const rh = e.compare(s.rfq, [{ id: 'H', ...clone(half) }], s.assumptions); assert.ok(rh.abstained.some((a) => a.id === 'H' && a.needs.includes('priceBreaks'))); assert.equal(rh.results.H, undefined);
      // R11 self-check: the text shift gives the exact millionths for every percent to two decimals and for random four-decimal ones.
      const millionths = (txt) => { const [w, f = ''] = txt.split('.'); return BigInt(w + f.padEnd(4, '0')); };
      const pctTexts = Array.from({ length: 10001 }, (x, i) => `${Math.floor(i / 100)}.${String(i % 100).padStart(2, '0')}`);
      let seedR = 7; const rnd = () => (seedR = (seedR * 48271) % 2147483647);
      for (let i = 0; i < 2000; i++) pctTexts.push(`${rnd() % 1000000000}.${String(rnd() % 10000).padStart(4, '0')}`);
      for (const txt of pctTexts) { const got = e.parseQuoteForm({ ...FORM_A, dutyMfnPct: txt }, fx).quote.dutyRate.mfn;
        assert.equal(BigInt(Math.round(got * 1e6)), millionths(txt), `percent ${txt}`); }
      const oneDuty = e.parseQuoteForm({ ...FORM_A, dutyAdditionalPct: '' }, fx).quote; assert.deepStrictEqual(clone(oneDuty.dutyRate), { mfn: 0.028, additional: null });
      // A copy of A typed through the form costs exactly what A costs (E1.1), and DDP typed with duty blank gets no false INPUT CONFLICT.
      const ra = e.compare(s.rfq, [{ id: 'U1', ...clone(p.quote) }], s.assumptions); assert.equal(ra.results.U1.totalLanded, 12831451); assert.equal(ra.results.U1.unitLanded, 256.629);
      const d = e.parseQuoteForm(FORM_D, fx).quote; assert.equal(d.dutyRate, null);
      const rd = e.compare(s.rfq, [{ id: 'D', ...clone(d) }], s.assumptions); assert.equal(rd.results.D.totalLanded, 10585742); assert.deepEqual([...rd.flags.D], ['DDP CHECK']); } },
  { id: 'E2.20', set: 'E2', title: 'Approval with several reasons and a note: list shape, note rule, OTHER needs a note', run: (e, s) => {
      const { L, r } = pipe(e, s); const opts = { ledger: L, at: AT2, inputs: inputsOf(s) };
      const go = (d) => () => e.approve(r.output, { ...DECISION, ...d }, opts);
      let reads = 0; const getter = []; Object.defineProperty(getter, 0, { get() { reads++; return 'LEAD_TIME'; }, enumerable: true, configurable: true });
      for (const rc of [[], [...e.REASON_CODES, 'LEAD_TIME'], ['LEAD_TIME', 'LEAD_TIME'], ['NOPE'], 'LOWEST_LANDED', ['LOWEST_LANDED', , ], getter, new Proxy(['LEAD_TIME'], {}), undefined])
        unchanged(L, go({ reasonCodes: rc }), 'BAD_REASON_CODE');
      assert.equal(reads, 0, 'a getter in the reason list ran');
      unchanged(L, go({ reasonCode: 'LOWEST_LANDED' }), 'BAD_DECISION'); unchanged(L, () => e.approve(r.output, {}, opts), 'MISSING_REVIEWER');
      for (const n of [undefined, 5, 'N'.repeat(201), 'a\nb', 'a\tb', 'a\u200Bb', ' a', 'a ', 'a\u00A0b']) unchanged(L, go({ note: n }), 'BAD_NOTE');
      unchanged(L, go({ reasonCodes: ['OTHER'] }), 'NOTE_REQUIRED');
      unchanged(L, go({ awardQuoteId: 'C', reasonCodes: ['LEAD_TIME', 'LOWEST_LANDED'] }), 'OVERRIDE_REASON');
      const ok = e.approve(r.output, { ...DECISION, reasonCodes: [...e.REASON_CODES].reverse(), note: 'N'.repeat(200) }, opts);
      assert.deepEqual([...ok.reasonCodes], e.REASON_CODES); assert.equal(ok.note, 'N'.repeat(200)); assert.equal(ok.reasonCode, undefined);
      assert.deepEqual([...L.entries().at(-1).payload.reasonCodes], e.REASON_CODES); assert.equal(L.entries().at(-1).payload.note, 'N'.repeat(200));
      const f = pipe(e, s); e.approve(f.r.output, { ...DECISION, note: '=SUM(A1)' }, { ledger: f.L, at: AT2, inputs: inputsOf(s) }); assert.equal(f.L.entries().at(-1).payload.note, '=SUM(A1)');
      const o = pipe(e, s); e.approve(o.r.output, { ...DECISION, awardQuoteId: 'C', reasonCodes: ['LEAD_TIME', 'SUPPLIER_RELIABILITY'] }, { ledger: o.L, at: AT2, inputs: inputsOf(s) });
      const [ov, ap] = o.L.entries().slice(-2); assert.deepEqual([ov.type, ap.type], ['OVERRIDE', 'APPROVAL']);
      assert.deepEqual([...ov.payload.reasonCodes], ['SUPPLIER_RELIABILITY', 'LEAD_TIME']); assert.deepEqual([...ap.payload.reasonCodes], ['SUPPLIER_RELIABILITY', 'LEAD_TIME']); } },
  { id: 'E5.10', set: 'E5', title: 'Add and remove a quote on the page: logged, atomic, ids never reused, approval cleared', run: (e, s) => {
      assert.ok(SESSION && PAGE, 'public/session.mjs or the page modules are missing');
      const base = inputsOf(s); const S = SESSION.createSession(e, base); S.select('seed', AT);
      const lit = new Map(); const L = S.state().ledger; const typesOf = () => L.entries().map((x) => x.type);
      // 1. Add a typed copy of A: QUOTE_ADDED then a run, hash from node:crypto over the hand-typed literal.
      S.addQuote(FORM_A, AT); lit.set('U1', { id: 'U1', ...PARSED_A });
      assert.deepEqual(typesOf().slice(-6), ['QUOTE_ADDED', 'STAGE_CHECKPOINT', 'STAGE_CHECKPOINT', 'STAGE_CHECKPOINT', 'STAGE_CHECKPOINT', 'COMPARE_RUN']);
      const added = L.entries().at(-6); assert.deepEqual({ ...added.payload }, { quoteId: 'U1', quoteHash: nodeSha(canonWrite(lit.get('U1'))) });
      let st = S.state(); assert.equal(st.output.results.U1.totalLanded, 12831451); assert.equal(st.output.results.U1.unitLanded, 256.629);
      assert.deepEqual(st.output.ranked.map((x) => [x.id, x.landedRank, x.stickerRank]), [['B', 1, 3], ['C', 2, 4], ['A', 3, 1], ['U1', 3, 1], ['D', 5, 5]]);
      assert.equal(st.summary.sentence, '5 quotes in: 5 ranked, 0 need input. 4 flags.');
      let tree = PAGE.buildView(st); checkTree(tree, st, expectedKeys('U1', st.input), 'U1');
      // 2. The hero names a tie: A and U1 share the lowest sticker price.
      const heroText = walk(elems(tree).find((n) => n.attrs?.class === 'hero')).map((n) => n.from);
      for (const id of ['A', 'U1']) assert.ok(heroText.includes(`input.quotes.${st.input.quotes.findIndex((q) => q.id === id)}.supplier`), `hero must name ${id}`);
      assert.ok(!walk(elems(tree).find((n) => n.attrs?.class === 'pane pane-add')).some((n) => MONEY.has(n.fmt)), 'the add pane shows no money');
      // R3: a run that did not finish still shows the remove button for every added quote.
      const errTree = PAGE.buildView({ ...st, output: undefined, error: { code: 'TEST_HALT', stage: 'cost' } });
      assert.deepEqual(action(errTree, 'remove-quote').map((n) => n.attrs.value), ['U1'], 'error view must keep the remove buttons');
      const seedRun = L.entries()[4].payload;
      // 3. Remove U1: QUOTE_REMOVED with the same hash, and the new run equals the seed run.
      S.removeQuote('U1', AT); const rm = L.entries().at(-6); assert.equal(rm.type, 'QUOTE_REMOVED'); assert.deepEqual({ ...rm.payload }, { ...added.payload });
      assert.deepEqual([L.entries().at(-1).payload.inputsHash, L.entries().at(-1).payload.outputHash], [seedRun.inputsHash, seedRun.outputHash]);
      // 4. Ids are never reused; seed quotes and unknown ids are refused before any append.
      S.addQuote(FORM_A, AT); lit.set('U2', { id: 'U2', ...PARSED_A }); assert.equal(L.entries().at(-6).payload.quoteId, 'U2');
      const before = clone(S.state().input);
      unchanged(L, () => S.removeQuote('A', AT), 'NOT_REMOVABLE'); unchanged(L, () => S.removeQuote('U1', AT), 'UNKNOWN_QUOTE');
      assert.deepStrictEqual(S.state().input, before);
      // 5. An add clears the approval; a new currency writes its FX edit with old null first; FX is never asked twice or guessed.
      S.approve(DECISION, AT2); const old = S.state().approved;
      S.addQuote({ ...FORM_A, currency: 'EUR', fxRate: '0.92' }, AT2); lit.set('U3', { id: 'U3', ...PARSED_A, currency: 'EUR' });
      assert.deepEqual(typesOf().slice(-7, -5), ['INPUT_EDITED', 'QUOTE_ADDED']);
      assert.deepEqual({ ...L.entries().at(-7).payload }, { scope: 'assumption', target: null, field: 'fx.EUR', old: null, new: 0.92 });
      assert.equal(S.state().approved, null); refuses(() => S.exportCsv(AT2, 'csv')); refuses(() => e.exportCsv(old, { ledger: L, at: AT2, format: 'csv' }), 'STALE_APPROVAL');
      const b5 = clone(S.state().input);
      unchanged(L, () => S.addQuote({ ...FORM_A, currency: 'EUR', fxRate: '0.92' }, AT2), 'FX_NOT_ASKED'); unchanged(L, () => S.addQuote({ ...FORM_A, currency: 'KRW' }, AT2), 'FX_REQUIRED');
      unchanged(L, () => S.addQuote({ ...FORM_A, unitPrice1: '1e3' }, AT2), 'BAD_FORM'); assert.deepStrictEqual(S.state().input, b5);
      // 6. A half-filled price row: added, abstains, shows no number.
      S.addQuote({ ...FORM_A, unitPrice2: '' }, AT2); lit.set('U4', { id: 'U4', ...PARSED_A, priceBreaks: [{ minQty: 500, unitPrice: 1350 }, { minQty: 1000, unitPrice: null }] });
      st = S.state(); assert.ok(st.output.abstained.some((a) => a.id === 'U4' && a.needs.includes('priceBreaks')));
      assert.match(st.summary.sentence, /1 needs input\. .*counting NEEDS INPUT\.$/);
      assert.ok(!walk(PAGE.buildView(st)).some((n) => n.ctx.quote === 'U4' && MONEY.has(n.fmt)), 'an abstained added quote shows a number');
      // 7. At most eight added at once (L2a); the next add is refused with nothing written.
      for (let i = 5; i <= 9; i++) { S.addQuote(FORM_A, AT2); lit.set(`U${i}`, { id: `U${i}`, ...PARSED_A }); }
      assert.equal(S.state().input.quotes.filter((q) => q.id.startsWith('U')).length, 8);
      unchanged(L, () => S.addQuote(FORM_A, AT2), 'ADD_LIMIT');
      S.removeQuote('U9', AT2); S.addQuote(FORM_A, AT2); lit.set('U10', { id: 'U10', ...PARSED_A }); assert.equal(L.entries().at(-6).payload.quoteId, 'U10');
      // 8. Not enough free ledger slots: refused, ledger and input unchanged.
      const F = fill(e.createLedger(), 9994); const S2 = SESSION.createSession(e, base, undefined, { ledger: F }); S2.select('seed', '2026-12-21T12:00:00Z');
      const b8 = clone(S2.state().input); unchanged(F, () => S2.addQuote(FORM_A, '2026-12-21T12:00:01Z'), 'LEDGER_FULL'); assert.deepStrictEqual(S2.state().input, b8);
      // 9. Replay the whole log from the seed with node:crypto: every add, remove and run input matches.
      const replay = clone(base);
      for (const ent of L.entries()) {
        const pl = ent.payload;
        if (ent.type === 'INPUT_EDITED') { const root = pl.scope === 'quote' ? replay.quotes.find((q) => q.id === pl.target) : pl.scope === 'rfq' ? replay.rfq : replay.assumptions;
          const ks = pl.field.split('.'); const o = ks.slice(0, -1).reduce((x, k) => x[k], root);
          if (pl.old === null && /^fx\.[A-Z]{3}$/.test(pl.field)) assert.ok(!Object.hasOwn(o, ks.at(-1)), 'old null only for a currency with no rate'); else assert.deepEqual(o[ks.at(-1)], pl.old);
          o[ks.at(-1)] = pl.new; }
        if (ent.type === 'QUOTE_ADDED') { const q = lit.get(pl.quoteId); assert.equal(pl.quoteHash, nodeSha(canonWrite(q)), `replay: hash of ${pl.quoteId}`); replay.quotes.push(clone(q)); }
        if (ent.type === 'QUOTE_REMOVED') { const i = replay.quotes.findIndex((q) => q.id === pl.quoteId); assert.equal(pl.quoteHash, nodeSha(canonWrite(replay.quotes[i]))); replay.quotes.splice(i, 1); }
        if (ent.type === 'COMPARE_RUN') assert.equal(pl.inputsHash, nodeSha(canonWrite({ assumptions: replay.assumptions, quotes: replay.quotes, rfq: replay.rfq })), `replay: run at seq ${ent.seq}`);
      }
      assert.deepStrictEqual(replay, S.state().input, 'replaying the log does not give the session input');
      // 10. Audit rows for adds and removes show the id and the short hash, never the typed supplier name.
      st = S.state(); const rows = elems(PAGE.buildView(st)).filter((n) => n.attrs?.['data-field'] === 'audit');
      st.entries.forEach((ent, i) => { if (!ent.type.startsWith('QUOTE_')) return; const ns = walk(rows[i]);
        assert.ok(ns.some((n) => n.from === `entries.${i}.payload.quoteId` && n.text === ent.payload.quoteId) && ns.some((n) => n.from === `entries.${i}.payload.quoteHash` && n.text === ent.payload.quoteHash.slice(0, 8)), `audit row ${i}`);
        assert.ok(!ns.some((n) => n.text.includes('Typed Copy')), 'an audit row shows typed text'); });
      // 11. The page never parses numbers itself, and the form fields come from the engine's closed list.
      for (const f of ['app.js', 'session.mjs']) assert.ok(!/Number\(|parseFloat|parseInt|\/ 100/.test(pub(f)), `${f} parses numbers`);
      assert.deepEqual(PAGE.FORM_LAYOUT.flatMap(([, fields]) => fields.map(([k]) => k)), e.FORM_FIELDS, 'the form layout must list exactly FORM_FIELDS'); } },
  { id: 'E5.11', set: 'E5', title: 'Several reasons and a note reach the page, the CSV and the summary', run: (e, s) => {
      assert.ok(SESSION && PAGE, 'public/session.mjs or the page modules are missing');
      const S = SESSION.createSession(e, inputsOf(s)); S.select('seed', AT); const L = S.state().ledger;
      unchanged(L, () => S.approve({ ...DECISION, reasonCodes: [] }, AT2), 'BAD_REASON_CODE');
      const NOTE = '=Ask for "best" price';
      S.approve({ ...DECISION, reasonCodes: ['LEAD_TIME', 'SUPPLIER_RELIABILITY', 'LOWEST_LANDED'], note: NOTE }, AT2);
      const x = S.exportCsv(AT2, 'csv'); const g = pipelineGolden(s, S.state().output, AT);
      const head = csvSha(`{"at":"2026-12-21T09:05:00Z","payload":{"acknowledgedFlags":[],"awardQuoteId":"B","note":"=Ask for \\"best\\" price","outputHash":"${g.outputHash}","reasonCodes":["LOWEST_LANDED","SUPPLIER_RELIABILITY","LEAD_TIME"],"reviewer":"Test Reviewer"},"prev":"${g.head}","seq":5,"type":"APPROVAL","v":1}`);
      const want = GOLDEN_SEED_CSV.replaceAll('"Test Reviewer","LOWEST_LANDED","",', `"Test Reviewer","LOWEST_LANDED; SUPPLIER_RELIABILITY; LEAD_TIME","'=Ask for ""best"" price",`).replaceAll('<HEAD>', head);
      assert.equal(x.text, want, 'CSV differs from the hand-typed golden');
      const rows = csvCells(x.text, { approval_note: Object.fromEntries(['A', 'B', 'C', 'D'].map((id) => [id, NOTE])) });
      for (const row of rows) { assert.equal(row.reason_codes, 'LOWEST_LANDED; SUPPLIER_RELIABILITY; LEAD_TIME'); assert.equal(row.approval_note, "'" + NOTE); assert.equal(row.data_label, 'SYNTHETIC'); }
      const sm = S.exportSummary(AT2).lines;
      assert.ok(sm.includes('Awarded: B. Override of landed rank: no. Reasons: LOWEST_LANDED; SUPPLIER_RELIABILITY; LEAD_TIME. Acknowledged flags: none.'), 'summary reasons line');
      assert.ok(sm.includes(`Note: ${NOTE}`), 'summary note line');
      const st = S.state(); const ns = walk(PAGE.buildView(st));
      st.approved.reasonCodes.forEach((c, i) => assert.ok(ns.some((n) => n.from === `approved.reasonCodes.${i}` && n.text === c), `approved reason ${i}`));
      assert.ok(ns.some((n) => n.from === 'approved.note' && n.text === NOTE), 'approved note from the record');
      const apSeq = st.entries.findLast((x) => x.type === 'APPROVAL').seq;
      assert.ok(ns.some((n) => n.from === `entries.${apSeq}.payload.reasonCodes.2` && n.text === 'LEAD_TIME') && ns.some((n) => n.from === `entries.${apSeq}.payload.note`), 'audit approval row');
      const reasonTicks = elems(PAGE.buildView(st)).filter((n) => n.tag === 'input' && n.attrs?.name === 'reason');
      assert.deepEqual(reasonTicks.map((n) => n.attrs.value), e.REASON_CODES); assert.ok(reasonTicks.every((n) => n.attrs.type === 'checkbox'));
      // A user-entered row is labeled so (L1a); an empty note prints no Note line.
      const S2 = SESSION.createSession(e, inputsOf(s)); S2.select('seed', AT); S2.addQuote(FORM_A, AT); S2.approve(DECISION, AT2);
      const r2 = csvCells(S2.exportCsv(AT2, 'csv').text); assert.equal(r2.find((r) => r.quote_id === 'U1').data_label, 'USER ENTERED'); assert.equal(r2.find((r) => r.quote_id === 'A').data_label, 'SYNTHETIC');
      assert.ok(!S2.exportSummary(AT2).lines.some((l) => l.startsWith('Note:')), 'an empty note printed a Note line'); } },
  { id: 'E6.11', set: 'E6', title: 'QUOTE_ADDED, QUOTE_REMOVED and the new APPROVAL and OVERRIDE payloads are closed', run: (e) => {
      const L = e.createLedger(); const H = 'cd'.repeat(32);
      const mk = (t, f) => { const p = VALID[t](); f(p); return p; };
      const bads = [['QUOTE_ADDED', (p) => delete p.quoteHash], ['QUOTE_ADDED', (p) => { p.supplier = 'X'; }], ['QUOTE_ADDED', (p) => { p.quoteHash = H.toUpperCase(); }],
        ['QUOTE_ADDED', (p) => { p.quoteHash = H.slice(1); }], ['QUOTE_ADDED', (p) => { p.quoteId = 'A'; }], ['QUOTE_ADDED', (p) => { p.quoteId = 'U0'; }], ['QUOTE_REMOVED', (p) => { p.quoteId = 'U01'; }],
        ['APPROVAL', (p) => { p.reasonCodes = []; }], ['APPROVAL', (p) => { p.reasonCodes = ['LEAD_TIME', 'LEAD_TIME']; }], ['APPROVAL', (p) => { p.reasonCodes = ['NOPE']; }],
        ['APPROVAL', (p) => { p.reasonCodes = ['LEAD_TIME', 'LOWEST_LANDED']; }], ['APPROVAL', (p) => { p.reasonCodes = 'LEAD_TIME'; }], ['APPROVAL', (p) => { p.reasonCodes = [...e.REASON_CODES, 'X']; }],
        ['APPROVAL', (p) => { p.note = 'N'.repeat(201); }], ['APPROVAL', (p) => { p.note = 'a\nb'; }], ['APPROVAL', (p) => { p.note = ' a'; }], ['APPROVAL', (p) => delete p.note],
        ['APPROVAL', (p) => { p.reasonCodes = ['OTHER']; }], ['APPROVAL', (p) => { p.reasonCode = 'LEAD_TIME'; }], ['OVERRIDE', (p) => { p.reasonCodes = []; }],
        ['OVERRIDE', (p) => { p.reasonCodes = ['stop']; }], ['OVERRIDE', (p) => { p.reasonCodes = ['A', 'A']; }], ['OVERRIDE', (p) => { delete p.reasonCodes; p.reasonCode = 'A'; }]];
      for (const [t, f] of bads) unchanged(L, () => L.append(t, mk(t, f), AT), 'BAD_PAYLOAD');
      let reads = 0; const g = VALID.APPROVAL(); Object.defineProperty(g, 'note', { get() { reads++; return ''; }, enumerable: true, configurable: true });
      unchanged(L, () => L.append('APPROVAL', g, AT), 'BAD_PAYLOAD'); assert.equal(reads, 0, 'a getter on note ran');
      const p = { ...VALID.APPROVAL(), reasonCodes: ['LEAD_TIME', 'OTHER'], note: 'Second source' }; const x = L.append('APPROVAL', p, AT); p.reasonCodes.push('DUAL_SOURCE');
      assert.deepEqual([...x.payload.reasonCodes], ['LEAD_TIME', 'OTHER']); assert.ok(Object.isFrozen(x.payload.reasonCodes));
      L.append('QUOTE_ADDED', { quoteId: 'U12', quoteHash: H }, AT); L.append('QUOTE_REMOVED', { quoteId: 'U12', quoteHash: H }, AT);
      // Tamper: change one note character, then rehash it; the chain names the line.
      const ls = L.toJsonl().slice(0, -1).split('\n'); const j = (a) => a.join('\n') + '\n';
      assert.deepEqual(e.verifyJsonl(j(ls.map((l, i) => (i === 0 ? l.replace('Second source', 'Second sourcf') : l)))), bad(0, 'BAD_HASH'));
      const o = JSON.parse(ls[0]); o.payload.note = 'Second sourcf'; assert.deepEqual(e.verifyJsonl(j([e.canonicalJson(rehash(e, o)), ...ls.slice(1)])), bad(1, 'BAD_PREV'));
      // One-way door: a slice 6 shaped APPROVAL line, chained and hashed by node:crypto, is refused.
      const old = `{"acknowledgedFlags":[],"awardQuoteId":"B","outputHash":"${'ab'.repeat(32)}","reasonCode":"LOWEST_LANDED","reviewer":"Test Reviewer"}`;
      const tail = `"payload":${old},"prev":"${ZERO64}","seq":0,"type":"APPROVAL","v":1}`; const hh = nodeSha(`{"at":"${AT}",${tail}`);
      assert.deepEqual(e.verifyJsonl(`{"at":"${AT}","hash":"${hh}",${tail}\n`), bad(0, 'BAD_PAYLOAD')); } },
  // Slice 8 (reviews/reliability/slice-8.md section 2): old bugs P1 to P4, each changes one thing from a clean seed quote.
  { id: 'E2.21', set: 'E2', title: 'A hole in the price breaks abstains, never crashes (P1)', run: (e, s) => {
      const q = quote(s, 'B'); q.priceBreaks = [, { minQty: 300, unitPrice: 214 }]; // eslint-disable-line no-sparse-arrays
      const r = e.compare(s.rfq, [q, quote(s, 'C')], s.assumptions);
      assert.ok(r.abstained.some((a) => a.id === 'B' && a.needs.includes('priceBreaks'))); assert.equal(r.results.B, undefined);
      assert.deepEqual(r.ranked.map((x) => x.id), ['C']);
      const q2 = quote(s, 'B'); q2.priceBreaks = new Array(1); // only a hole: every() is vacuously true
      assert.ok(e.compare(s.rfq, [q2], s.assumptions).abstained.some((a) => a.id === 'B' && a.needs.includes('priceBreaks')));
      assert.equal(e.compare(s.rfq, [quote(s, 'B')], s.assumptions).results.B.totalLanded, 9042544); // control: E1 key for B
    } },
  { id: 'E2.22', set: 'E2', title: 'A required field that is inherited or hidden abstains, never crashes or prices without it (P2)', run: (e, s) => {
      const { moq, ...restA } = quote(s, 'A');
      const r1 = e.compare(s.rfq, [Object.assign(Object.create({ moq }), restA)], s.assumptions);
      assert.ok(r1.abstained.some((a) => a.id === 'A' && a.needs.includes('moq'))); assert.equal(r1.results.A, undefined);
      const hid = quote(s, 'A'); Object.defineProperty(hid, 'mode', { value: 'ocean', enumerable: false, configurable: true, writable: true });
      const r2 = e.compare(s.rfq, [hid], s.assumptions);
      assert.ok(r2.abstained.some((a) => a.id === 'A' && a.needs.includes('mode'))); assert.equal(r2.results.A, undefined); // before the fix: ranks at 12,819,567 with HMF 0
      const { usmcaQualifies, ...restC } = quote(s, 'C');
      const r3 = e.compare(s.rfq, [Object.assign(Object.create({ usmcaQualifies }), restC)], s.assumptions);
      assert.ok(r3.abstained.some((a) => a.id === 'C' && a.needs.includes('dutyRate')));
      assert.equal(e.compare(s.rfq, [{ ...restA, moq }], s.assumptions).results.A.totalLanded, 12831451); // control: own copy ranks with the E1 key
    } },
  { id: 'E2.23', set: 'E2', title: 'Tied quotes are ordered by id in code-unit order, the same in Node and every browser (P3)', run: (e, s) => {
      const lower = quote(s, 'B'); lower.id = 'a';
      for (const qs of [[lower, quote(s, 'B')], [quote(s, 'B'), lower]]) assert.deepEqual(e.compare(s.rfq, qs, s.assumptions).ranked.map((x) => x.id), ['B', 'a']); // U+0042 before U+0061
      const z = quote(s, 'B'); z.id = 'Z'; const u = quote(s, 'B'); u.id = '_1';
      assert.deepEqual(e.compare(s.rfq, [u, z], s.assumptions).ranked.map((x) => x.id), ['Z', '_1']); // U+005A before U+005F
      const t = pipe(e, s, {}, [lower, quote(s, 'B')]); assert.deepEqual([...t.L.entries().at(-1).payload.rankedIds], ['B', 'a']);
      const ids = ['U2', 'A', 'U10'].map((id) => ({ ...quote(s, 'A'), id }));
      assert.deepEqual(e.compare(s.rfq, ids, s.assumptions).ranked.map((x) => x.id), ['A', 'U10', 'U2']); // guard: the same before and after
      const src = readFileSync(new URL('../src/engine/index.mjs', import.meta.url), 'utf8');
      assert.ok(!/localeCompare\s*\(/.test(src), 'engine still calls localeCompare');
    } },
  { id: 'E2.24', set: 'E2', title: 'Validation runs no caller toString; an incoterm or label that is not text is never used (P4)', run: (e, s) => {
      let n = 0; const q = quote(s, 'A'); q.incoterm = { toString() { n++; return 'FOB'; } };
      const r = e.compare(s.rfq, [q], s.assumptions);
      assert.equal(n, 0, 'caller toString ran'); assert.ok(r.abstained.some((a) => a.id === 'A' && a.needs.includes('incoterm')));
      for (const inc of [['FOB'], new String('DDP')]) { // eslint-disable-line no-new-wrappers
        const q2 = quote(s, inc instanceof String ? 'D' : 'A'); q2.incoterm = inc;
        const r2 = e.compare(s.rfq, [q2], s.assumptions); assert.equal(Object.keys(r2.results).length, 0); assert.ok(r2.abstained[0].needs.includes('incoterm'));
      } // before the fix ['FOB'] ranks A at 12,801,985 with insurance 0
      let m = 0; const a = clone(s.assumptions); a.brokerFee.provenance = { toString() { m++; return 'default (illustrative)'; } };
      const bf = e.compare(s.rfq, [quote(s, 'B')], a).results.B.lines.find((l) => l.name === 'Broker fee');
      assert.equal(m, 0, 'caller toString ran on a label'); assert.equal(bf.amount, 15000);
      assert.equal(bf.inputs[0].provenance, 'user assumption'); assert.equal(bf.inputs[0].note, undefined);
    } },
  // Slice 8 next red metric (reliability slice-8 section 5; spec section 11, L2). Red on purpose until built; the commit that makes it pass raises the E5 floor to 12.
  { id: 'E5.12', set: 'E5', title: 'Check before add: the form shows the engine sticker per unit before the quote is added (red until built)', run: (e, s) => {
      assert.ok(SESSION && PAGE, 'page modules are missing');
      const S = SESSION.createSession(e, inputsOf(s)); S.select('seed', AT);
      assert.equal(typeof S.previewQuote, 'function', 'not built: session previewQuote (next red metric)');
      const L = S.state().ledger, n = L.entries().length, h = L.head(), before = clone(S.state().input);
      const shown = () => walk(PAGE.buildView(S.state())).filter((x) => x.ctx.field === 'previewSticker');
      S.previewQuote(FORM_A); // CNY at the stored 7.10, row 500 at order qty 500
      const ns = shown(); assert.equal(ns.length, 1); assert.equal(ns[0].from, 'preview.unitSticker'); assert.equal(parseBack(ns[0].text), tenK(E1_KEY.A.sticker));
      const jpy = { ...FORM_A, currency: 'JPY', unitPrice1: '30000', minQty2: '', unitPrice2: '' };
      S.previewQuote({ ...jpy, fxRate: '150' }); assert.equal(shown()[0].text, '$200.0000'); // 30000 / 150, by hand
      S.previewQuote({ ...jpy, fxRate: '0.006667' }); assert.equal(shown()[0].text, '$4,499,775.0112'); // inverted rate, by hand (reliability slice-8 section 5)
      S.previewQuote({ ...FORM_A, unitPrice1: '' }); assert.equal(shown().length, 0, 'a blank price shows no number');
      S.previewQuote({ ...FORM_A, unitPrice1: '1e3' }); assert.equal(shown().length, 0, 'a refused form shows no number');
      assert.equal(L.entries().length, n); assert.equal(L.head(), h); assert.deepStrictEqual(S.state().input, before);
    } },
  // Slice 8 E8 "Limits" (reliability slice-8 section 3; spec section 11, L1). Each case reads docs/LIMITS.md first.
  { id: 'E8.1', set: 'E8', title: 'docs/LIMITS.md exists and follows the plain-text rules (no em-dash, no address, only the repo URL)', run: () => {
      const t = limitsText();
      assert.ok(t.isWellFormed() && t.endsWith('\n'), 'not well-formed text ending in a newline');
      assert.ok(!t.includes('\u2014') && !t.includes('&mdash;'), 'em-dash');
      assert.ok(!/[^\s@<>]+@[^\s@<>]+\.[A-Za-z]{2,}/.test(t) && !/(^|\s)@\w/m.test(t), 'an e-mail address or a handle');
      for (const u of t.match(/https?:\/\/\S+/g) ?? []) assert.ok(u.startsWith(REPO_URL) || u === STRANGER().url, `URL not allowed: ${u}`);
      assert.ok(!PRIVATE_FILES.test(t), 'names a private file');
    } },
  { id: 'E8.2', set: 'E8', title: 'Every carried limit is listed once by tag, under Known limits or Not tested, with a source that exists', run: () => {
      const t = limitsText(), lines = t.split('\n');
      const found = [...t.matchAll(/\[(LIM-[A-Z0-9-]+)\]/g)].map((m) => m[1]);
      assert.deepEqual([...found].sort(), [...LIMIT_TAGS].sort(), 'tags differ from LIMIT_TAGS');
      let section = '';
      for (const l of lines) {
        if (l.startsWith('## ')) section = l;
        const tag = /\[(LIM-[A-Z0-9-]+)\]/.exec(l); if (!tag) continue;
        assert.ok(section === '## Known limits' || section === '## Not tested', `${tag[1]} is under ${section}`);
        const src = /Source: (.+)$/.exec(l); assert.ok(src, `${tag[1]} has no Source:`);
        for (const part of src[1].split(';').map((x) => x.trim())) {
          const m = /^([\w./-]+?)(?::(\d+)(?:-(\d+))?)?$/.exec(part); assert.ok(m, `${tag[1]}: bad source ${part}`);
          assert.ok(!PRIVATE_FILES.test(m[1]) && existsSync(new URL(`../${m[1]}`, import.meta.url)), `${tag[1]}: no such file ${m[1]}`);
          if (m[2]) assert.ok(readFileSync(new URL(`../${m[1]}`, import.meta.url), 'utf8').split('\n').length >= Number(m[3] ?? m[2]), `${tag[1]}: ${part} is past the end`);
        }
      }
    } },
  { id: 'E8.3', set: 'E8', title: 'Every number in docs/LIMITS.md is read from its source; prose holds no other digit', run: (e, s) => {
      const t = limitsText();
      const blocks = [...t.matchAll(/^```numbers\n([\s\S]*?)^```$/gm)]; assert.equal(blocks.length, 1, 'needs exactly one numbers block');
      const floors = JSON.parse(readFileSync(new URL('./floors.json', import.meta.url), 'utf8'));
      const want = {};
      for (const set of Object.keys(floors).filter((k) => !k.startsWith('_'))) { want[`${set} floor`] = String(floors[set].floor); want[`${set} cases`] = String(cases.filter((c) => c.set === set).length); }
      const st = STRANGER();
      Object.assign(want, { 'seed quotes': String(s.quotes.length), 'csv columns': String(e.EXPORT_COLUMNS.length), 'ledger max events': String(e.LEDGER_MAX),
        'note max characters': String(e.NOTE_MAX), 'added quotes at once': String(SESSION.createSession(e, inputsOf(s)).state().limits.added),
        'mpf rate': String(s.assumptions.mpf.rate), 'mpf min usd': String(s.assumptions.mpf.min), 'mpf max usd': String(s.assumptions.mpf.max),
        'stranger seconds': String(st.seconds), 'stranger date': st.date });
      const got = {}, cites = [];
      for (const l of blocks[0][1].split('\n').filter(Boolean)) {
        const c = /^cite: (.+) \| ([\w./-]+)$/.exec(l);
        if (c) { assert.ok(readFileSync(new URL(`../${c[2]}`, import.meta.url), 'utf8').includes(c[1]), `cite not in ${c[2]}: ${c[1]}`); cites.push(c[1]); continue; }
        const kv = /^([^:]+): (.+)$/.exec(l); assert.ok(kv && Object.hasOwn(want, kv[1]), `unknown line: ${l}`); got[kv[1]] = kv[2];
      }
      assert.deepEqual(got, want);
      let prose = t.replace(blocks[0][0], '');
      for (const c of cites) prose = prose.replaceAll(c, '');
      for (const re of [/\[LIM-[A-Z0-9-]+\]/g, /\bE\d+(?:\.\d+)?\b/g, /[\w.-]+(?:\/[\w.-]+)*\.(?:md|mjs|js|json|yml|html|css)(?::\d+(?:-\d+)?)?/g, /\d{4}-\d{2}-\d{2}/g, /slice[- ]\d+/gi,
        /\b(?:P|LOW-|N|R|L|M|H|F|D|B|C)\d+\b/g, /FY\d{4}/g, /SHA-256/g, /UTF-8/g, /RFC 8785/g, /U\+[0-9A-F]{4,6}/g]) prose = prose.replace(re, '');
      const left = /.*\d.*/.exec(prose); assert.equal(left, null, `a digit in prose: ${left?.[0]}`);
    } },
  { id: 'E8.4', set: 'E8', title: 'docs/LIMITS.md has the required sections, banner, honesty line and next red metric', run: () => {
      const t = limitsText(), heads = t.split('\n').filter((l) => l.startsWith('## '));
      assert.deepEqual(heads, LIMITS_HEADINGS);
      const once = (x) => assert.equal(t.split(x).length - 1, 1, `not exactly once: ${x}`);
      once(BANNER); once('Lakshya designs the logic and uses Claude Code to build it.');
      const section = (h) => t.split(`${h}\n`)[1].split('\n## ')[0];
      const known = section('## Known limits'), groups = known.split('\n### ').slice(1);
      assert.ok(groups.length > 0, 'Known limits has no ### groups');
      for (const g of groups) assert.ok(/\[LIM-[A-Z0-9-]+\]/.test(g), `group without a limit: ${g.split('\n')[0]}`);
      const next = section('## Next red metric'); assert.ok(next.includes('E5.12') && next.includes('break-even'), 'Next red metric must name E5.12 and break-even');
      const fixed = section('## Fixed in slice 8'); for (const id of ['E2.21', 'E2.22', 'E2.23', 'E2.24']) assert.ok(fixed.includes(id), `Fixed in slice 8 does not name ${id}`);
    } },
  { id: 'E8.5', set: 'E8', title: 'The page footer links to a same-site copy of docs/LIMITS.md that equals the file (Lakshya, audit F4, 2026-12-20)', run: () => {
      const foot = /<footer>([\s\S]*?)<\/footer>/.exec(pub('index.html')); assert.ok(foot, 'no footer');
      const links = [...foot[1].matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)];
      assert.deepEqual(links.map((m) => [m[1], m[2]]), [['./limits.txt', 'Known limits']]);
      assert.equal(pub('limits.txt'), limitsText(), 'public/limits.txt differs from docs/LIMITS.md (run node scripts/stage-public.mjs)');
    } },
];
