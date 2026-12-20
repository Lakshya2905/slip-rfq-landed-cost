# Reliability review: slice 8 plan (model: claude-opus-5-5)

Model: claude-opus-5-5 (Opus 5.5)

Written by reliability-architect, 2026-12-19, before any slice 8 code. Reviewed: CLAUDE.md, reviews/checkpoints/slice-8.md (answers verbatim "1a 2try to fix max 3b 4a 5a"), specs/landed-cost-comparator-v1.md (section 9 line 85, section 11 lines 90-229 including the "Slice 8 rules" at 215-219), specs/evals-and-harness.md, evals/cases.mjs, evals/gen.mjs, evals/run.mjs, evals/floors.json, src/engine/index.mjs, public/session.mjs (limits lines), public/view.mjs (line 7), .github/workflows/gate.yml, data/seed.json, reviews/reliability/slice-4.md (8.5 P1 to P4, 1.4 M1), reviews/reliability/slice-7.md, and by grep every line naming LIMITS.md in reviews/, specs/, evals/CASES.md and PROJECT_MEMORY.md, plus security slice-0 M4, slice-4 LOW-1 to LOW-6, slice-6 LOW-8, slice-7 LOW-1 and LOW-3, audit slice-6 N3 and slice-7 N6 and N9. I did not open PRIVATE_NOTES.md. I did not edit src/ or specs/.

Honest limit of this review: this session had no shell, so I could not run Node. Every "today" result for P1 to P4 below is read from the code at HEAD (line numbers given) and the dollar values are my own arithmetic on the E1 key (evals/cases.mjs:175). The builder's red run of E2.21 to E2.24 is the confirmation; section 1.6 gives the exact script. Nothing here is a tariff or fee value.

## Verdict: BLOCKED (two short calls for Lakshya, L1 and L2; everything else the builder can do alone)

All four old bugs can be fixed safely, each with an engine change that is provably output-identical for every current input (section 1). The two blocks are about approved test text that cannot be built as written:

- L1. Approved E8.1 says "no PRIVATE_NOTES terms (the same sweep terms the harness already uses)" (reviews/checkpoints/slice-8.md:15). The harness has no such terms (grep of evals/ for PRIVATE or sweep finds only E6.1's "length sweep", evals/CASES.md:200). PRIVATE_NOTES.md is git-ignored, so it does not exist in CI, and typing the terms into a tracked test would publish them. As approved, E8.1 cannot run in CI.
- L2. Approved Q5 says "E5.12 as a non-gating red case with baseline 0" (reviews/checkpoints/slice-8.md:54). E5 gates as a set (evals/floors.json:31-37, gating true, floor 11, baseline 11), and the harness has no per-case "non-gating" inside a gating set (evals/run.mjs:104-108; gatingCases only works on a set with gating false, run.mjs:22-26). E5.12 can be red without failing the gate, but not in the way the text says, and its case freezes future names.

Required changes for the builder (R1 to R16), short list:
- R1: P1 fix, `[...quote.priceBreaks]` is not used in validation; read indices (1.2).
- R2: P2 fix, re-check the clone that will be priced (1.3).
- R3: P3 fix, code-unit tie order (1.4).
- R4: P4 fix, incoterm must be a string before any lookup; provenance read only if a string (1.5).
- R5: fingerprints before and after every engine edit; zero differences on current inputs (1.6).
- R6: re-stage public/engine/index.js after each engine edit (evals/run.mjs:21).
- R7: E2.21 to E2.24 committed and seen red before the fixes, each failing for its own reason; E2 floor 20 to 24 after the audit (section 2).
- R8: E8.1 to E8.4 exactly as in section 3; E8 floor 4, baseline 0, gating false until audit PASS.
- R9: LIMITS.md numbers live only in one fenced `numbers` block; prose holds no digit except listed token kinds (3.3).
- R10: the tag list in section 4 goes into evals/cases.mjs as `LIMIT_TAGS`, grows only; every tag cites a tracked source that exists.
- R11: E5.12 exactly as in section 5, kept red by a missing function, never by a crash or a TODO.
- R12: CASES.md E5.12 text says "the commit that makes E5.12 pass raises the E5 floor to 12".
- R13: SHA pins looked up at edit time as in section 6, never typed from memory.
- R14: production check compares 7 characters, not `git rev-parse main` in full (gate.yml:33 writes `${GITHUB_SHA::7}`).
- R15: specs/evals-and-harness.md floor tables are stale (lines 12, 15, 16, 36, 39, 40 say E2 18, E5 9, E6 10; floors.json says 20, 11, 11). Correct them with the E8 row (Q5 a covers the floor tables), or LIMITS.md and the spec of record disagree.
- R16: a footer link to LIMITS.md must not put "Slip" in visible text; E5.1 counts "slip" in tag-stripped page text and expects exactly 2 (evals/cases.mjs:453-454).

## 1. P1 to P4 (old bugs, reliability slice-4 8.5)

### 1.1 Summary
| Bug | Still at HEAD | Reachable from the page | Today, by reading | Fix safe | New case |
| --- | --- | --- | --- | --- | --- |
| P1 hole in priceBreaks | yes, src/engine/index.mjs:89-90 (`every` skips holes) then :112 calls compute, :131 `BigInt(b.minQty)` on undefined | no: parseQuoteForm builds rows with push (index.mjs:403-409) | compare() throws TypeError | yes | E2.21 |
| P2 inherited or hidden field | yes, validation reads through the prototype (:71-110), structuredClone copies own enumerable data only (:118), costStage prices the clone (:293-294) | no: the page passes plain parsed data | crash, or a silently wrong number (1.3) | yes | E2.22 |
| P3 tie order by localeCompare | yes, :317; the committed page copy too (public/engine/index.js:317) | yes in principle, but no current id pair orders differently (1.4) | locale-dependent order inside a hashed ledger field (rankedIds, :959) | yes | E2.23 |
| P4 caller code in validation | yes, `Object.hasOwn(FREIGHT_NEEDED, incoterm ?? '')` (:86) converts an object key with its toString; `String(a?.provenance ?? '')` (:46-47) | no | user toString runs; and a non-string incoterm is priced with a wrong insurance line (1.5) | yes | E2.24 |

### 1.2 P1 (R1)
Repro: seed quote B with `priceBreaks: [, { minQty: 300, unitPrice: 214 }]`. Line 89: `Array.isArray` true, `length > 0` true, `every` skips index 0 and checks the real row, so breaksOk is true. Line 112: compute. Line 131: the spread turns the hole into `undefined`, `filter` calls `BigInt(b.minQty)` with b undefined: TypeError "Cannot read properties of undefined". `new Array(1)` is worse: `every` on an all-hole array is vacuously true.

Fix (line 90, one line): read every index, so a hole is `undefined` and fails `isInt(b?.minQty)`:
```js
const breaksOk = Array.isArray(quote.priceBreaks) && quote.priceBreaks.length > 0
  && Array.from({ length: quote.priceBreaks.length }, (_, i) => quote.priceBreaks[i]).every((b) => isInt(b?.minQty) && pos(b?.unitPrice));
```
Why not `[...quote.priceBreaks]`: spread calls the array's iterator, which a caller can define as an own property (more caller code, P4's class). Index reads are what `every` already did. For a dense array the two give the same elements in the same order, so the boolean is unchanged for every current input (no harness input has a sparse priceBreaks: grep of evals/ for `priceBreaks: [` shows dense literals only, evals/exact.mjs:141-151, evals/gen.mjs:14, evals/cases.mjs:97, 195-264, 1020).

### 1.3 P2 (R2)
Repro, crash: seed A with `moq` moved to the prototype (`Object.assign(Object.create({ moq: 500 }), restOfA)`). Validation reads 500 through the prototype; compute at :112 works on the original; the clone at :118 has no moq; costStage at :293 runs `BigInt(q.moq)` (:129) with undefined: TypeError.

Repro, silent wrong number (worse than the crash slice 4 named): seed A with `Object.defineProperty(q, 'mode', { value: 'ocean', enumerable: false })`. Validation sees 'ocean' (:88). The clone drops the hidden key. compute on the clone: HMF needs `q.mode === 'ocean'` (:155), so HMF is 0; quoteFlags adds MODE MISMATCH ("FOB is a sea term but mode is undefined", :244). Hand value: A's E1 total 12,831,451 minus HMF 11,884 = 12,819,567 cents, unit 1,281,956,700 / 500 = 2,563,913.4, half-up 2,563,913, so $256.3913 instead of $256.6290. It ranks, with no abstention. Same class: an inherited `leadTimeDays` gives `today + undefined`, NaN, so LATE RISK silently never fires (:254); an inherited `usmcaQualifies: true` on C crashes at `q.dutyRate.mfn` (:148).

Fix: check the copy that will be priced. Move lines 72-115 into an internal `quoteNeeds(quote, rfq, a)` that returns the needs list, unchanged, then:
```js
export function validateQuote(quote, rfq, assumptions) {
  if (quote === null || typeof quote !== 'object') return { ok: false, needs: ['quote'], flags: [] };
  const a = assumptions ?? {};
  let needs = quoteNeeds(quote, rfq, a);
  if (needs.length) return { ok: false, needs, flags: [] };
  let rankable;
  try { rankable = structuredClone(quote); } catch { return { ok: false, needs: ['quote'], flags: [] }; } // e.g. a function-valued field
  needs = quoteNeeds(rankable, rfq, a); // P2: an inherited or hidden field is not in the copy that is priced
  if (needs.length) return { ok: false, needs, flags: [] };
  Object.freeze(rankable); RANKABLE.add(rankable);
  return { ok: true, quote: rankable };
}
```
Why this keeps every current output identical: the first pass is today's code, so every quote that abstains today abstains with the same needs before the clone is tried (same order, same list). For a quote that passes today, the second pass runs on its clone; for own enumerable plain data the clone is deep-equal, `quoteNeeds` reads only values, so it passes again and the same frozen clone reaches costStage as today. Getter-counted inputs (evals/cases.mjs:66, used in E7.3, E7.4, E7.5, E7.6): the clone holds plain values, so the second pass reads no getter; E7.6's "same count on both paths" (cases.mjs:893-895) still holds because both paths call validateQuote once. Freezing stays shallow, as today (:118).

Cost: one extra compute per valid quote in validation. E3 runs 500 quotes several times; compute is integer math on a dozen BigInts, so the 10-second budget (specs/evals-and-harness.md:25) should hold; the builder pastes the run time.

Residual, published (not fixed here): rfq and assumptions are not cloned. An inherited `rfq.needQty` is read the same by validation and compute, so no crash and no inconsistency, but inputsHashOf reads own keys only (:865-873), so a change to an inherited rfq or assumption value is invisible to the fingerprint and to approve()'s INPUTS_CHANGED check (:517-518). Tag LIM-FP-INHERITED.

### 1.4 P3 (R3)
Fix (line 317 and the page copy):
```js
.sort((x, y) => x.landedRank - y.landedRank || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
```
Ids are distinct by then (validateStage `seen`, :281), so 0 never happens; the order is total and the same in every runtime.

Proof that no current output, golden or hash changes. The tie-break runs only for two ranked quotes with equal landedRank, so only tied pairs matter. Every id any current input can rank:
- seed and all three scenarios: A, B, C, D (data/seed.json:22-37; SCEN, evals/cases.mjs:85-92);
- generated: G1 to G500 (evals/gen.mjs:28);
- hand-made in cases: A0, D0 (cases.mjs:278, 283), B2 (:334, :442), U1 to U10 (:987-1028), H and U1 and D (:951-963), O5 and O6 rank in E7.6 (O1 to O4 abstain, :878-883), F abstains and `_rfq` is rejected in E7.1 (:769-770), 'X' x 41, 'X\nY' and '\uD800' each rank alone (:919-925), G in E7.3 and E7.4 (:809, :839).
- the page: A to D and U followed by digits (USER_ID, :445).

Tied pairs that actually occur: A with A0, D with D0 (E2.12), B with B2 (E2.17, E4.5), A with U1 (E2.19 compares U1 alone; E5.10 step 1), and A with U2, U5 to U8, U10 (E5.10 steps 4 to 7, all copies of FORM_A). Possibly some G ids in E3 if two random quotes tie. Every such id uses only A to Z and 0 to 9. For those characters both comparisons agree: localeCompare without options compares first characters at primary strength, digits before letters and letters in A to Z order, shorter prefix first, and no locale tailoring touches a single A, B, D, G, O or U (the known tailorings that reorder Latin letters work on Y, Z, W, or on digraphs such as AA, CH, CS, LL, which no id holds); code units also put 0 to 9 (0x30 to 0x39) before A to Z (0x41 to 0x5A) and shorter prefixes first. Worked: "U10" vs "U2": second character '1' before '2' in both, so U10 first; "A" vs "A0": prefix, A first in both; "A" vs "U1": A first in both. So every current ranked list, rankedIds, outputHash, the E7.1 pinned hash (cases.mjs:782), the E7.2 literals (:795-796), the E6 and CSV goldens and E1 to E7 results are unchanged. Old downloaded run records stay valid: verifyJsonl never recomputes a ranking (:785-812).

What would change: tied ids that mix case or use punctuation or non-ASCII, which the page cannot produce. Example, Node in an English locale today: ids 'a' and 'B' tie, localeCompare puts 'a' first, code units put 'B' (0x42) before 'a' (0x61); ids '_1' and 'Z': ICU puts punctuation first ('_1' first), code units put 'Z' (0x5A) before '_' (0x5F).

### 1.5 P4 (R4)
Repro, caller code: `incoterm = { toString() { n++; return 'FOB'; } }` on seed A. :86 converts the key, so n becomes 1 or more, then the clone fails on the function and A abstains with `quote`. Code ran that should not.

Repro, silent wrong number (plain data, no function): `incoterm = ['FOB']`. :86 converts the array to 'FOB', so `known` is true; :98 looks up the freight lines the same way; the clone keeps the array; in compute `BUYER_INSURES.has(inc)` is false for an array (:139), so insurance is 0 and the Insurance line says "0 (FOB includes insurance)" with the note "FOB: seller carries transit risk" (:202-203), which is false. Hand value: 12,831,451 minus insurance 29,466 = 12,801,985 cents, $256.0397 per unit, ranked with no flag. approve() later refuses it (BAD_INPUTS, :530) but compare() and the page-free engine API show the number. `new String('DDP')` also passes :86 and is then not `=== 'DDP'` (:125), so it is priced as an import.

Fix:
```js
const known = typeof incoterm === 'string' && Object.hasOwn(FREIGHT_NEEDED, incoterm); // line 86: never convert a caller object
const label = (a) => (typeof a?.provenance === 'string' ? a.provenance : null);          // lines 46-47 read the label only if it is text
const defaultLabel = (a) => (ALLOWED.has(label(a)) ? label(a) : (label(a) ?? '').startsWith('default') || a?.provenance == null ? PROVENANCE.DEFAULT : PROVENANCE.USER);
const adviceNote = (a) => (/verify with broker/.test(label(a) ?? '') ? 'verify with broker' : null);
```
Output identity: every current incoterm is a string, null or missing (E2.7 'FOB-ish', E2.19 null at cases.mjs:947, `without` deletes), and `typeof` keeps the same truth value for all of them; every current provenance is a string or missing (data/seed.json:14-19, cases.mjs:363). A non-string label now reads as "user assumption" with no advice note, the existing fallback for an unknown label, and still one of the four values E3.4 checks. Other conversion sites checked and safe: currency is typeof-guarded before its regex (:83), mode uses Set.has (no conversion, :88), dates go through dayNumber's typeof (:52), loose `!= null` on rfq.annualQty (:81) never calls toString.

Residual, published: getters and Proxy traps on caller inputs still run during validate and cost (the getter limit, spec line 178; reliability slice-4 2.4). Tag LIM-GETTERS-RUN.

### 1.6 Proving byte-identical output (R5, the slice 4 M1 pattern)
Before the first engine edit, at HEAD, run a scratch script (scratchpad only, never committed) that wraps the engine and records every call:
```js
// fp.mjs: node fp.mjs before|after, run from the repo root
import { writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as engine from './src/engine/index.mjs';
import { cases } from './evals/cases.mjs';
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const seed = JSON.parse(readFileSync('data/seed.json')); seed.rfq.today = seed.today;
const log = []; let id = '';
const rec = (fn, name) => (...a) => { try { const o = fn(...a); log.push([id, name, engine.sha256Hex(engine.canonicalJson(o)), sha(JSON.stringify(o))]); return o; }
  catch (err) { log.push([id, name, 'THROW', `${err.name}|${err.code ?? ''}|${err.message}`]); throw err; } };
const e = Object.freeze({ ...engine, compare: rec(engine.compare, 'compare'), runPipeline: rec(engine.runPipeline, 'pipeline'), validateQuote: rec(engine.validateQuote, 'validate') });
for (const c of cases.filter((c) => !/^E2\.2[1-4]$|^E8\.|^E5\.12$/.test(c.id))) { id = c.id; try { c.run(e, structuredClone(seed)); } catch {} }
writeFileSync(`/private/tmp/claude-501/s/023414247870/scratchpad/fp-${process.argv[2]}.json`, JSON.stringify(log));
```
After all four fixes, run `node fp.mjs after` and diff the two files: the diff must be empty, and the call count equal. Also keep every in-harness pin green: E7.1 mixed-list hash (cases.mjs:782), E7.2 literals (:795-796), E6.3, E5.4 and E5.11 goldens. Paste the call count, "0 differences" and both file SHA-256 values into the builder response. Any recorded THROW line before the fix means a current case already reaches a crash: stop and report it.

Order: write E2.21 to E2.24, commit, run the harness and paste the four red lines (E2 shows 20/24, still at floor 20, gate PASS); run `fp.mjs before`; fix P1, P2, P3, P4 one at a time, each followed by the harness and `stage-public.mjs` (R6); then `fp.mjs after`.

## 2. New E2 cases (R7)
Each runs on both paths (E2 is two-path, evals/run.mjs:61). Each changes one thing from a clean seed quote. Each fails today for the reason named and passes after its own fix only.

### E2.21 A hole in the price breaks abstains, never crashes (P1)
```js
const q = quote(s, 'B'); q.priceBreaks = [, { minQty: 300, unitPrice: 214 }];
const r = e.compare(s.rfq, [q, quote(s, 'C')], s.assumptions);
assert.ok(r.abstained.some((a) => a.id === 'B' && a.needs.includes('priceBreaks'))); assert.equal(r.results.B, undefined);
assert.deepEqual(r.ranked.map((x) => x.id), ['C']);
const q2 = quote(s, 'B'); q2.priceBreaks = new Array(1); // only a hole: every() is vacuously true
assert.ok(e.compare(s.rfq, [q2], s.assumptions).abstained.some((a) => a.id === 'B' && a.needs.includes('priceBreaks')));
assert.equal(e.compare(s.rfq, [quote(s, 'B')], s.assumptions).results.B.totalLanded, 9042544); // control: E1 key for B
```
Red today: TypeError from compute. Mutation that must fail it: putting `.every` straight on the array back.

### E2.22 A required field that is inherited or hidden abstains, never crashes or prices without it (P2)
```js
const { moq, ...restA } = quote(s, 'A');
const inh = Object.assign(Object.create({ moq }), restA);
const r1 = e.compare(s.rfq, [inh], s.assumptions);
assert.ok(r1.abstained.some((a) => a.id === 'A' && a.needs.includes('moq'))); assert.equal(r1.results.A, undefined);
const hid = quote(s, 'A'); Object.defineProperty(hid, 'mode', { value: 'ocean', enumerable: false, configurable: true, writable: true });
const r2 = e.compare(s.rfq, [hid], s.assumptions);
assert.ok(r2.abstained.some((a) => a.id === 'A' && a.needs.includes('mode'))); assert.equal(r2.results.A, undefined); // today: ranks at 12,819,567 with HMF 0
const { usmcaQualifies, ...restC } = quote(s, 'C');
const r3 = e.compare(s.rfq, [Object.assign(Object.create({ usmcaQualifies }), restC)], s.assumptions);
assert.ok(r3.abstained.some((a) => a.id === 'C' && a.needs.includes('dutyRate')));
assert.equal(e.compare(s.rfq, [{ ...restA, moq }], s.assumptions).results.A.totalLanded, 12831451); // control: own copy ranks with the E1 key
```
Red today: TypeError on the first compare. Mutation that must fail it: re-checking the original instead of the clone in the second pass.

### E2.23 Tied quotes are ordered by id in code-unit order, the same in Node and every browser (P3)
```js
const lower = quote(s, 'B'); lower.id = 'a';
for (const qs of [[lower, quote(s, 'B')], [quote(s, 'B'), lower]]) assert.deepEqual(e.compare(s.rfq, qs, s.assumptions).ranked.map((x) => x.id), ['B', 'a']); // U+0042 before U+0061
const z = quote(s, 'B'); z.id = 'Z'; const u = quote(s, 'B'); u.id = '_1';
assert.deepEqual(e.compare(s.rfq, [u, z], s.assumptions).ranked.map((x) => x.id), ['Z', '_1']); // U+005A before U+005F
const t = pipe(e, s, {}, [lower, quote(s, 'B')]); assert.deepEqual([...t.L.entries().at(-1).payload.rankedIds], ['B', 'a']);
const ids = ['U2', 'A', 'U10'].map((id) => ({ ...quote(s, 'A'), id }));
assert.deepEqual(e.compare(s.rfq, ids, s.assumptions).ranked.map((x) => x.id), ['A', 'U10', 'U2']); // guard: unchanged today
const src = readFileSync(new URL('../src/engine/index.mjs', import.meta.url), 'utf8');
assert.ok(!/localeCompare\s*\(/.test(src), 'engine still calls localeCompare'); // the comment at line 707 has no parenthesis
```
Red today in Node with full ICU (the official Node 22 build used in CI): ['a', 'B']. If the builder's red run shows ['B', 'a'] today, the local Node lacks ICU: stop and report. Mutation: `localeCompare` back.

### E2.24 Validation runs no caller toString; an incoterm or label that is not text is never used (P4)
```js
let n = 0; const q = quote(s, 'A'); q.incoterm = { toString() { n++; return 'FOB'; } };
const r = e.compare(s.rfq, [q], s.assumptions);
assert.equal(n, 0, 'caller toString ran'); assert.ok(r.abstained.some((a) => a.id === 'A' && a.needs.includes('incoterm')));
for (const inc of [['FOB'], new String('DDP')]) {
  const q2 = quote(s, inc instanceof String ? 'D' : 'A'); q2.incoterm = inc;
  const r2 = e.compare(s.rfq, [q2], s.assumptions); assert.equal(Object.keys(r2.results).length, 0); assert.ok(r2.abstained[0].needs.includes('incoterm'));
} // today ['FOB'] ranks A at 12,801,985 with insurance 0
let m = 0; const a = clone(s.assumptions); a.brokerFee.provenance = { toString() { m++; return 'default (illustrative)'; } };
const bf = e.compare(s.rfq, [quote(s, 'B')], a).results.B.lines.find((l) => l.name === 'Broker fee');
assert.equal(m, 0, 'caller toString ran on a label'); assert.equal(bf.amount, 15000);
assert.equal(bf.inputs[0].provenance, 'user assumption'); assert.equal(bf.inputs[0].note, undefined);
```
Red today: n is above 0. Mutations: dropping the typeof on line 86 (n and the array fail); `String(...)` back in defaultLabel (m fails).

Floor: E2 rises from 20 to 24 after the audit PASS (spec line 217 and checkpoint Q2 "E2 floor rises"). While red, E2 shows 20/24 and still meets floor 20, so the red commit does not break CI.

## 3. E8 "Limits" (Q1 a; R8 to R10)

### 3.1 LIMITS.md shape the cases enforce
Path docs/LIMITS.md. Headings, exactly these `##` lines in this order: "## Numbers checked by CI", "## Built and green", "## Fixed in slice 8", "## Known limits", "## Not tested", "## Next red metric". Known limits uses `###` groups as in section 4. One limit per bullet: plain sentence, why it matters to a reader, then the tag and the source, ending like `[LIM-MPF-INFORMAL] Source: specs/landed-cost-comparator-v1.md:113`.

The numbers block (answers checkpoint question 4.1: a regex over prose is not strict enough, because "E2 20 of 20" in prose can drift to a value that happens to exist elsewhere):
````
```numbers
E1 floor: 15
E1 cases: 15
... one floor line and one cases line for every set in evals/floors.json, E8 included ...
seed quotes: 4
csv columns: 33
ledger max events: 10000
note max characters: 200
added quotes at once: 8
mpf rate: 0.003464
mpf min usd: 34.58
mpf max usd: 670.86
stranger seconds: 52
stranger date: <as in reviews/audit/stranger-loop.json>
cite: Chrome 111 | reviews/audit/slice-6.md
cite: Safari 16.4 | reviews/audit/slice-6.md
cite: Firefox 119 | reviews/audit/slice-6.md
```
````
The values above are what the sources hold today; the test reads them and never stores them.

### 3.2 Cases (each reads docs/LIMITS.md first; before the file exists every one fails with ENOENT naming docs/LIMITS.md)
E8.1 The file exists and follows the plain-text rules (per L1):
- read as UTF-8, `isWellFormed()`, ends with "\n";
- no U+2014 and no `&mdash;`;
- no e-mail address (`/[^\s@<>]+@[^\s@<>]+\.[A-Za-z]{2,}/`), no `@` handle;
- every `https://` URL starts with the repo's GitHub URL or equals the `url` in reviews/audit/stranger-loop.json (read, not typed);
- no line names PRIVATE_NOTES.md or DRAFTS_PRIVATE.md as a source.
The private-term sweep stays the manual pre-commit check (L1 option a).

E8.2 Every carried limit is listed by tag with a source that exists:
- `LIMIT_TAGS` (section 4) is a frozen array in evals/cases.mjs that only grows;
- the set of `/\[LIM-[A-Z0-9-]+\]/g` matches equals LIMIT_TAGS exactly (none missing, none unknown), each tag once;
- each tagged line sits under "## Known limits" or "## Not tested";
- each tagged line has `Source:` followed by one or more repo paths (optional `:line` or `:a-b`); each path exists (`existsSync`) and is not PRIVATE_NOTES.md or DRAFTS_PRIVATE.md;
- when a `:line` is given, the file has at least that many lines.
This answers checkpoint question 4.4: reading tags out of spec section 11 is not possible (the spec lines carry no tags and many limits live only in reviews), so the test holds the list and the file must match it both ways.

E8.3 Every number in docs/LIMITS.md is read from its source:
- exactly one fenced block opening with "```numbers";
- each block line is `key: value` or `cite: text | path`; an unknown key fails;
- required keys, each compared as exact text:
  - for every set in floors.json (keys not starting with `_`): `<set> floor` equals `String(floors[set].floor)` and `<set> cases` equals the count of cases with that set;
  - `seed quotes` equals `seed.quotes.length`;
  - `csv columns` equals `e.EXPORT_COLUMNS.length`;
  - `ledger max events` equals `e.LEDGER_MAX`;
  - `note max characters` equals `e.NOTE_MAX`;
  - `added quotes at once` equals `SESSION.createSession(e, inputsOf(s)).state().limits.added` (public/session.mjs:41);
  - `mpf rate`, `mpf min usd`, `mpf max usd` equal `String(seed.assumptions.mpf.rate | min | max)`;
  - `stranger seconds` and `stranger date` equal reviews/audit/stranger-loop.json;
- each `cite` path exists and contains its text verbatim;
- outside the block, after deleting these token kinds, no digit remains: tags; case ids `E\d+(\.\d+)?`; repo paths with optional `:\d+(-\d+)?`; dates `\d{4}-\d{2}-\d{2}`; `slice[- ]\d+`; finding ids `\b(P|LOW-|N|R|L|M|H|F|D|B|C)\d+\b`; `FY\d{4}`; `SHA-256`; `UTF-8`; `RFC 8785`; `U\+[0-9A-F]{4,6}`; and the exact text of each cite line.
So "E2 floor 20" in prose fails, and a floor raise forces a block update.

E8.4 Required sections and lines:
- the six `##` headings in the order of 3.1, each once;
- the banner constant (evals/cases.mjs:78, reused, not retyped) appears once;
- the CLAUDE.md honesty line "Lakshya designs the logic and uses Claude Code to build it." appears once;
- each `###` group under Known limits has at least one tagged bullet;
- "## Next red metric" names E5.12 and the words "break-even";
- "## Fixed in slice 8" names each of E2.21 to E2.24 whose fix landed (the builder adds a P tag to LIMIT_TAGS for any bug left unfixed).

### 3.3 Seeing each case red for its own reason
1. Commit E8 with no docs/LIMITS.md: all four fail with ENOENT; E8 shows 0/4, gating false, gate PASS. Paste it.
2. After the file is written, four local mutations, not committed, each pasted:
   - an em dash added: only E8.1 fails;
   - one tagged bullet deleted: only E8.2 fails;
   - `E2 floor: 19` in the block, or "floor 20" added to prose: only E8.3 fails;
   - "## Not tested" removed: only E8.4 fails.
3. Floor 4, baseline 0, gating false in floors.json; gating true only after the audit PASS.

## 4. Carried-limit list (LIMIT_TAGS) with sources
Rates and fees
| Tag | Limit | Source |
| --- | --- | --- |
| LIM-RATES-ILLUSTRATIVE | duty rates are illustrative inputs, not current law; real tariff, fee and freight values are not tested | specs/landed-cost-comparator-v1.md:95; specs/evals-and-harness.md:51 |
| LIM-MPF-VALUES | MPF uses FY2027 values (numbers block), illustrative, verify with broker | specs/landed-cost-comparator-v1.md:94 |
| LIM-MPF-INFORMAL | MPF informal entry not modeled | specs/landed-cost-comparator-v1.md:113 |
| LIM-DOMESTIC-NON-DDP | a domestic non-DDP quote is charged MPF, HMF and broker fee (no origin field) | reviews/reliability/slice-1.md:27 |
| LIM-CV-BASIS | customs value is the price less the typed freight and insurance in price on CIF, CIP, DAP; verify with broker | specs/landed-cost-comparator-v1.md:93, 112 |
| LIM-NRE-APPORTION | tooling in customs value apportioned by the amortization quantity, one method of several; verify with broker | reviews/reliability/slice-1.md:21; specs/landed-cost-comparator-v1.md:108 |
| LIM-FX-NOT-CBP | FX is the user's rate, not CBP's certified rate | reviews/reliability/slice-0.md:41 |
| LIM-FX-INVERSE | FX is units per USD; a typed inverse gives wrong but visible numbers | reviews/reliability/slice-7.md:129, 239 |
| LIM-FX-SHARED | a rate is per currency: a scenario moves added quotes in that currency too, and a rate brought by a removed quote stays | reviews/reliability/slice-7.md:60, 240 |
| LIM-LATE-NO-BUFFER | LATE RISK counts calendar days from the decision date, no customs clearance buffer | reviews/checkpoints/slice-2.md:45; specs/landed-cost-comparator-v1.md:105 |
| LIM-MOQ-MEMO | excess MOQ memo assumes steady demand and uses a unit cost that includes per-shipment fees | specs/landed-cost-comparator-v1.md:99 |

Carrying
| Tag | Limit | Source |
| --- | --- | --- |
| LIM-CARRY-BASE | in-transit carrying on goods plus freight plus duty slightly overstates (duty is paid around arrival) | specs/landed-cost-comparator-v1.md:114 |
| LIM-PAY-OVERLAP | days paid early and transit periods overlap | specs/landed-cost-comparator-v1.md:114 |

Run record (ledger)
| Tag | Limit | Source |
| --- | --- | --- |
| LIM-LEDGER-UNSIGNED | entries are not signed; a whole rewritten file with recomputed hashes cannot be told from the file alone | specs/landed-cost-comparator-v1.md:169; reviews/checkpoints/slice-3.md:24 |
| LIM-LEDGER-TRUNCATION | entries cut off the end are caught only with the head hash | specs/landed-cost-comparator-v1.md:169 |
| LIM-TIME-BROWSER | time is what the browser reports | specs/landed-cost-comparator-v1.md:167, 169 |
| LIM-NO-LEAP-SECOND | a leap second cannot be recorded | reviews/reliability/slice-3.md:112 |
| LIM-NAMES-AS-TYPED | names are stored as typed; look-alike characters are not merged | reviews/reliability/slice-3.md:33 |
| LIM-NAME-CLAIM | a reviewer name is a claim; one letter passes | reviews/reliability/slice-6.md:115 |
| LIM-NAME-CHARS-REFUSED | some names and notes needing ZWNJ, ZWJ or U+FE0F are refused | reviews/reliability/slice-6.md:117; reviews/reliability/slice-7.md:98 |
| LIM-PERSONAL-DATA-KEPT | the reviewer name and note stay in the chained record and the downloaded file as typed and cannot be removed | specs/landed-cost-comparator-v1.md:165, 212; reviews/security/slice-7.md:65 |
| LIM-OLD-RUN-RECORDS | run records saved before slice 7 that hold an APPROVAL fail the check | reviews/reliability/slice-7.md:194; reviews/checkpoints/slice-7.md:104 |
| LIM-ADDED-HASH-ONLY | the run record holds an added quote's hash, not its values; a hash is not anonymity | reviews/reliability/slice-7.md:70 |

Fingerprints and halts
| Tag | Limit | Source |
| --- | --- | --- |
| LIM-FP-UNREAD | inputs compare() never reads share one fingerprint (minus zero, dates, functions, symbol keys, very deep data) | reviews/security/slice-4.md:21, 151 |
| LIM-FP-CHANGING-READ | an input that shows different data on each read (getter, Proxy) can make the fingerprint differ from what was computed | specs/landed-cost-comparator-v1.md:178; reviews/security/slice-4.md:11 |
| LIM-FP-INHERITED | an inherited rfq or assumption value is used but not fingerprinted (new, this review 1.3) | reviews/reliability/slice-8.md |
| LIM-GETTERS-RUN | caller getters and Proxy traps run during validation, costing and hashing | reviews/reliability/slice-4.md:69; reviews/security/slice-4.md:19 |
| LIM-STAGE-THROW | a stage can still throw on odd input (for example a throwing getter), leaving a run seen only as a missing COMPARE_RUN | specs/landed-cost-comparator-v1.md:178; reviews/reliability/slice-4.md:13 |
| LIM-NO-RESUME | a halted run cannot be resumed | specs/landed-cost-comparator-v1.md:176 |
| LIM-PIPELINE-DIVERGENCE | ids over 40 characters, with control or direction characters, or more than 1,000 ranked quotes are refused by the pipeline but ranked by compare() | specs/landed-cost-comparator-v1.md:177-178 |

Code level
| Tag | Limit | Source |
| --- | --- | --- |
| LIM-APPROVE-GETTER | approve() runs a getter if the decision object has one | reviews/security/slice-7.md:63 |
| LIM-VIEW-AT-OWNKEY | the page path walker reads without an own-key check (public/view.mjs:7); not reachable today | reviews/audit/slice-7.md:213 |
| LIM-ENGINE-DUP-MINQTY | the engine takes the later of two price rows with the same minimum quantity; only the form refuses it | reviews/reliability/slice-7.md:29, 237 |

Not tested
| Tag | Limit | Source |
| --- | --- | --- |
| LIM-BROWSER-FLOOR | needs Chrome 111, Safari 16.4 or Firefox 119 or newer (numbers block), else UNKNOWN_ERROR at approval | reviews/audit/slice-6.md:215 |
| LIM-BROWSERS-UNTESTED | Safari, Firefox and screen readers not tested | reviews/audit/slice-6-qa.md:33 |
| LIM-CSV-NO-BOM | no BOM, so Excel may garble non-ASCII names | reviews/checkpoints/slice-6.md:57; specs/landed-cost-comparator-v1.md:190 |
| LIM-NETSUITE-UNVERIFIED | NetSuite import format unverified | specs/landed-cost-comparator-v1.md:190 |
| LIM-SELF-REPORTED | the stranger time and the hand passes are self-reported | evals/CASES.md:192; reviews/audit/slice-6.md:299 |
| LIM-HARNESS-NODE-ONLY | the harness tests engine and session in Node, not the browser wiring; layout, contrast and print are by hand | reviews/checkpoints/slice-6.md:68; reviews/checkpoints/slice-5.md:35 |
| LIM-N9-SELFCHECK | the percent self-check compares rounded values; the exact 0.028 assertion is what catches float division | reviews/audit/slice-7.md:280, 379 |
| LIM-SINGLE-RATER | answer keys by Lakshya, reviewed by an agent, not by a customs broker | specs/evals-and-harness.md:53 |
| LIM-COST-ELEMENTS-ASKED | whether these are the sourcing lead's cost elements is asked, not tested | specs/evals-and-harness.md:52 |
| LIM-PDF-NOT-BUILT | reading a PDF quote is roadmap F2, not built | specs/landed-cost-comparator-v1.md:209 |
| LIM-PINS-MANUAL | action SHA pins and the Node major are updated by hand; no Dependabot | reviews/checkpoints/slice-8.md:66 |

Checked against the checkpoint list (reviews/checkpoints/slice-8.md:23-29), nothing softened. Seven primary-source items the checkpoint did not list are added: whole-file rewrite (slice-3 checkpoint :24), name is a claim, personal data kept, no clearance buffer, MOQ memo basis, pipeline divergence, view `at`. Two lines in the checkpoint cite a secondary source; above they cite the primary: browsers untested comes from reviews/audit/slice-6-qa.md:33, and N9 from reviews/audit/slice-7.md:280. P1 to P4 get no tag if fixed (section 1); any not fixed gets LIM-P1 and so on with the reason. The builder confirms each `:line` when writing (E8.2 checks that the file exists and is long enough, not the meaning).

## 5. E5.12, the next red metric (Q3 b; R11, R12)
Case text for CASES.md: "E5.12 Check before add (next red metric, not built in slice 8): before a quote is added, the form shows the engine's sticker USD per unit for the typed price row at the order quantity and the typed or stored FX; nothing is logged or added; an inverted FX shows its large number before the add. Red on purpose until built. The commit that makes it pass raises the E5 floor to 12."

```js
{ id: 'E5.12', set: 'E5', title: 'Check before add: the form shows the engine sticker per unit before the quote is added (red until built)', run: (e, s) => {
    assert.ok(SESSION && PAGE, 'page modules are missing');
    const S = SESSION.createSession(e, inputsOf(s)); S.select('seed', AT);
    assert.equal(typeof S.previewQuote, 'function', 'not built: session previewQuote (next red metric)');
    const L = S.state().ledger, n = L.entries().length, h = L.head(), before = clone(S.state().input);
    const shown = () => walk(PAGE.buildView(S.state())).filter((x) => x.ctx.field === 'previewSticker');
    S.previewQuote(FORM_A); // CNY at the stored 7.10, row 500 at order qty 500
    let ns = shown(); assert.equal(ns.length, 1); assert.equal(ns[0].from, 'preview.unitSticker'); assert.equal(parseBack(ns[0].text), tenK(E1_KEY.A.sticker)); // 190.1408
    const jpy = { ...FORM_A, currency: 'JPY', unitPrice1: '30000', minQty2: '', unitPrice2: '' };
    S.previewQuote({ ...jpy, fxRate: '150' }); assert.equal(shown()[0].text, '$200.0000'); // 30000 / 150, by hand
    S.previewQuote({ ...jpy, fxRate: '0.006667' }); assert.equal(shown()[0].text, '$4,499,775.0112'); // inverted rate, by hand below
    S.previewQuote({ ...FORM_A, unitPrice1: '' }); assert.equal(shown().length, 0, 'a blank price shows no number');
    S.previewQuote({ ...FORM_A, unitPrice1: '1e3' }); assert.equal(shown().length, 0, 'a refused form shows no number');
    assert.equal(L.entries().length, n); assert.equal(L.head(), h); assert.deepStrictEqual(S.state().input, before); } },
```
Hand value for the inverted rate: price 30000 in millionths is 30,000,000,000; FX 0.006667 in millionths is 6,667; sticker in ten-thousandths is round half-up of 30,000,000,000 x 10,000 / 6,667 = 300,000,000,000,000 / 6,667. 6,667 x 44,997,750,112 = 299,999,999,996,704, remainder 3,296, and 3,296 / 6,667 is below one half, so 44,997,750,112, which is $4,499,775.0112. For 150: 30,000,000,000 x 10,000 / 150,000,000 = 2,000,000, so $200.0000.

Red: the third assertion fails with "not built: session previewQuote" (paste that exact line). It must never fail by a crash or a TODO helper; a missing module fails the first assertion, which is also a fair red. It cannot pass by accident: nothing in the code is named previewQuote (grep before the commit).

Gate arithmetic, confirmed from evals/run.mjs:100-105: E5 counts passed cases against the floor; 11 of 12 is at or above floor 11, so E5 prints GREEN and the gate passes, and E5.12 appears under "Failing cases". Every existing E5 case is still protected: any one of them failing gives 10 of 12, below 11, gate FAIL. The only masking risk is later: when E5.12 first passes, one other E5 case could fail and still give 11 of 12. R12 closes it (same commit raises the floor to 12, which is a rise).

Own non-gating set or a new mechanism: not recommended. A set such as "E9 Next" renames the case the spec names (spec line 218, "E5.12") and adds a set whose floor would be 0; a `redOnPurpose` field means new harness code for one case. See L2.

## 6. Action SHA pins (R13)
gate.yml uses `actions/checkout@v4` (lines 13 and 28) and `actions/setup-node@v4` (lines 14 and 29); `vercel@69.5.0` is already exact (line 40). Security slice-6 LOW-8 cites lines 15, 16, 28, 29; the current lines are 13, 14, 28, 29.

Lookup at edit time, never from memory:
1. `git ls-remote --tags https://github.com/actions/checkout 'v4*'` and the same for actions/setup-node.
2. For an annotated tag, ls-remote lists the tag object and a `^{}` line; the `^{}` value is the commit. Use the commit, never the tag object.
3. Pick the `v4.x.y` whose commit equals the commit of `v4^{}`, so the pin is exactly what the tag runs today.
4. Write `uses: actions/checkout@<40 hex> # v4.x.y` in both places, the same for setup-node.
5. Paste the ls-remote lines into reviews/security/slice-8.md.

Proof: the gate run on branch slice-8 shows both jobs green (evals, and deploy as a preview: it runs on every push, gate.yml:21); its log line "Download action repository 'actions/checkout@<sha>'" shows the 40-hex value; `permissions: contents: read` is unchanged (gate.yml:7-8). The harness check at evals/run.mjs:40 reads the `cp vercel.json` line and `vercel@69.5.0 deploy`; do not touch either line. Optional (builder's call, about 15 minutes): one harness self-check that every `uses:` line in gate.yml matches `@[0-9a-f]{40} # v\d+\.\d+\.\d+`, so a later edit cannot fall back to a tag.

Production check (R14): `curl -sI <prod>/` and `curl -s <prod>/version.json`. Compare the served value to the first 7 characters of `git rev-parse main` (gate.yml:33 writes 7). Diff the five header values against vercel.json, the same five the harness types at evals/run.mjs:30-31.

## 7. Conflicts with frozen tests, the spec or CLAUDE.md
1. L1: approved E8.1 text cannot run in CI without publishing private terms.
2. L2: approved "E5.12 non-gating, baseline 0" does not match E5's set-level gate. Lowering the E5 baseline or floor to fit it would break "floors rise, never lower" (evals/floors.json:2).
3. specs/evals-and-harness.md floor and case tables are stale (R15).
4. Spec section 9 line 85 and section 12 row 13 (line 154) still say slice 7, and line 169 says "(slice 8)" while lines 95, 113, 114 name no slice. Q5 a approved these edits; the builder makes them and records them in section 11.
5. Every engine fix changes src/engine/index.mjs and needs the committed page copy re-staged (evals/run.mjs:21), or the harness self-check fails.
6. CLAUDE.md honesty line and banner: required by E8.4, as above.
7. No conflict: the new E2 cases and E5.12 add to frozen sets, no existing case changes, and all floors only rise (E2 20 to 24, E8 new at 4).

## 8. Role checklist

### 8.1 Correctness of the math
No formula changes. compute() (src/engine/index.mjs:124-169) is untouched. The Incoterm table, customs value deduction, MPF clamp, HMF ocean only, duty stacking, FX direction (quote currency per USD, :134), half-up rounding, price breaks and pack multiples are as reviewed in slices 0 to 2, and E1, E3 and E7 keep checking them. The P2 and P4 fixes remove two silent wrong numbers found here, with hand values in 1.3 and 1.5: HMF dropped for a hidden mode ($256.3913 instead of $256.6290) and insurance dropped for an array incoterm ($256.0397). Rates stay illustrative, verify with broker.

### 8.2 Edge cases the asserted examples miss
| Input | Expected | New assertion? |
| --- | --- | --- |
| All-hole priceBreaks `new Array(1)` | abstain priceBreaks | yes, E2.21 |
| Hidden or inherited mode, moq, usmcaQualifies | abstain naming the field | yes, E2.22 |
| Inherited leadTimeDays | abstain (today LATE RISK silently skipped) | covered by the E2.22 mechanism; no extra line |
| Inherited rfq.needQty | priced, not fingerprinted | no; LIM-FP-INHERITED |
| Mixed-case or punctuation ids tied | code-unit order | yes, E2.23 |
| Array or boxed-string incoterm | abstain incoterm | yes, E2.24 |
| Non-string provenance label | "user assumption", no code run | yes, E2.24 |
| Own Symbol.iterator on priceBreaks | not run by validation (index reads) | no; the R1 design avoids it |
| Inverted FX before add | big number visible before the add | yes, E5.12 (red) |
| A prose number in LIMITS.md that drifts | E8.3 fails | yes, E8.3 |

### 8.3 Abstention
Each silent guess named here becomes NEEDS INPUT: an inherited or hidden field (R2), a hole read as "no row" by `every` (R1), a non-string incoterm converted to a known one (R4). Unchanged: a non-string label falls back to "user assumption", which is a provenance label and not a number. E5.12 must show no number for a blank or refused form.

### 8.4 Provenance
No new values. LIMITS.md numbers each have a read source (E8.3), and every limit has a source path (E8.2). The preview sticker in E5.12 must come from an engine value by a `from` path (preview.unitSticker), like every other page number (spec line 226).

## 9. Ideas (at most two)
None is built; Lakshya chose no ideas. For later:
1. Break-even FX and duty rate per quote (already the question for the sourcing lead, spec line 218). About 4 to 6 hours.
2. The SHA-pin self-check in section 6. About 15 minutes; fits this slice only if the builder takes it as part of R13.

## Summary for Lakshya

Verdict: BLOCKED on two short calls. The builder can start everything else now. All four old bugs, P1 to P4, can be fixed safely, and each fix provably leaves every current output and hash the same.

L1. What E8.1 checks for private terms.
- (a) In CI, E8.1 checks generic patterns only: no e-mail address, no unknown links, and PRIVATE_NOTES.md never used as a source. The private-term sweep stays the manual check before each commit, as today. Recommended.
- (b) E8.1 reads PRIVATE_NOTES.md when it exists and skips that part when it does not (always skipped in CI). Not recommended: a check that silently skips in CI is a guess.
- (c) Put hashed terms in the test. Not recommended: a short name is easy to guess from its hash, so the terms are not really private.

L2. How E5.12 stays red.
- (a) E5.12 is the twelfth E5 case and E5 keeps gating at floor 11. The harness shows 11 of 12, GREEN, with E5.12 in the failing list, and any other E5 failure still fails the gate. The case fixes the names previewQuote, preview.unitSticker and previewSticker for the future build, and the commit that makes E5.12 pass raises the floor to 12. Recommended.
- (b) A separate set, "E9 Next", not gating, holding only this case, renamed E9.1. This needs a spec edit (line 218 says E5.12).
- (c) New harness code: a "red on purpose" list that fails the gate if a listed case passes.

The builder can fix alone: R1 to R16, E2.21 to E2.24 and E8.1 to E8.4 committed red first, the fingerprint proof, the pins and the production checks.

## Builder response (2026-12-20)

| Item | What was done | Evidence |
| --- | --- | --- |
| L1 | Lakshya "L1a": E8.1 checks generic patterns only; manual pre-commit private-term sweep kept. | spec section 11 slice 8 rules; evals/cases.mjs E8.1 |
| L2 | Lakshya "L2a": E5.12 is the twelfth E5 case at floor 11. | evals/floors.json; harness E5 11/12 |
| R1 | P1 fixed as designed (index reads with Array.from, no spread). | a90acc9; mutation "every on the array" fails only E2.21 |
| R2 | P2 fixed: quoteNeeds runs on the original, then on the structuredClone that is priced. | a90acc9; mutation "second pass on the original" fails only E2.22 |
| R3 | P3 fixed: code-unit tie order at the rank sort; no localeCompare call left. | a90acc9; mutation fails only E2.23 |
| R4 | P4 fixed: typeof check before the FREIGHT_NEEDED lookup; labels read only if strings. | a90acc9; two mutations each fail only E2.24 |
| R5 | fp.mjs (scratchpad, not committed) run before and after: 216 calls each, 24 THROW lines (all named E7 refusals, no crash), files identical (cmp), SHA-256 of both 0e7c7014af6cdf247fdc... (same value), "0 differences". The audit reran it against main and HEAD with the same result. | reviews/audit/slice-8.md |
| R6 | public/engine/index.js restaged after the fixes; the harness copy check is ok. | harness check line |
| R7 | E2.21 to E2.24 committed and seen red first (44c6f4c, reviews/audit/slice-8-evals-red.txt). E2 floor rises to 24 in the close commit. | red file |
| R8 | E8.1 to E8.4 as designed; floor 4, baseline 0, gating false until the audit PASS. | evals/cases.mjs; floors.json |
| R9 | One numbers block; prose digit-free. One deviation from the plan: the repo URL was removed from the prose instead of adding a URL exception to E8.3 (the URL holds digits). | docs/LIMITS.md |
| R10 | LIMIT_TAGS (44 tags, section 4 list exactly) in evals/cases.mjs. | E8.2 |
| R11 | E5.12 exactly as designed; red by the missing function, no previewQuote anywhere in src/ or public/. | harness failing line |
| R12 | CASES.md E5.12 text says the commit that makes it pass raises the E5 floor to 12. | evals/CASES.md |
| R13 | Pins looked up with git ls-remote this session (v4 and v4.4.0 the same commit, lightweight tags): checkout 11d5960a326750d5838078e36cf38b85af677262, setup-node 49933ea5288caeca8642d1e84afbd3f7d6820020. CI for a90acc9 shows both downloaded by SHA; both jobs green. The optional uses-line self-check was not added. | gate.yml; CI log |
| R14 | Production check compares 7 characters; done after merge and pasted into reviews/audit/slice-8.md. | pending merge |
| R15 | specs/evals-and-harness.md case and floor tables corrected, with E8 rows. | 44c6f4c |
| R16 | Footer link built after Lakshya's "Add the link" and "Same-site copy": text Known limits, href ./limits.txt; no "Slip" text added (E5.1 count still 2). | f7a059c; E8.5 |
| Mutations on LIMITS.md | em-dash fails only E8.1; deleted tag only E8.2; block floor 19 and a prose "floor 20" only E8.3; removed Not tested heading only E8.4. | this session |
| Audit F1 | All spec, evals-spec and CASES.md source lines were one off after this branch's own edits; shifted and each cited line printed and read. | docs/LIMITS.md |
