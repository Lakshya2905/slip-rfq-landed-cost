# Reliability review: slice 4 (pipeline plan, before code) (model: opus)

Reviewer: reliability-architect, 2026-12-18. I read CLAUDE.md, reviews/checkpoints/slice-4.md (answered "1a 2a 3a 4a", line 128), specs/landed-cost-comparator-v1.md section 11 (slice 3 rules lines 163 to 171, slice 4 rules lines 173 to 178), specs/evals-and-harness.md, evals/CASES.md, evals/floors.json, evals/run.mjs, evals/cases.mjs, evals/gen.mjs, evals/ledger-golden.mjs and src/engine/index.mjs. I had no shell, so I ran no code, timed nothing and computed no hash. Every claim about behavior below comes from reading the code at the cited line. I edited only this file.

## Verdict: BLOCKED (one item)

- **B1. A halt function can change the inputs between stages, so cost and rank run on values validate never checked.** This is wrong behavior that the approved rules allow. Details and the proposed one-line rule are in item 5.4. The fix reuses the HALTED event that is already approved; it needs Lakshya's OK because it adds two engine reason codes and one sentence to spec section 11.

Decisions to take in the same answer. They do not block, because they only name codes or limits for behavior the rules already require:
- **D1.** The refusal code for a missing or fake ledger. The rules say "ledger must be a real ledger" (checkpoint line 54) but name no code. Proposal: `NOT_A_LEDGER`.
- **D2.** `INPUT_NOT_HASHABLE`: the pipeline refuses, before any append, when the input view cannot be built (a Proxy trap throws, or the input is over a node cap). Item 2.
- **D3.** `NOT_RECORDABLE`: the pipeline refuses when a stage view is not canonical JSON (a quote id with a lone surrogate). Also add "an id with a control, line separator or direction character" to the known divergence list in spec line 177. Item 3.4.
- **D4.** State in LIMITS.md (slice 7) that a stage can throw on odd input, which also leaves an incomplete run. Checkpoint line 47 says a stage "cannot crash halfway". That is not true today (item 5.6).

MUST items for the builder. These need no approval because they sit inside the approved design:
- **M1.** The proof that nothing changed must be key-order and prototype aware. outputHash alone cannot see the most likely refactor slip (item 1.4).
- **M2.** The direct path never hashes. Hashing belongs to the pipeline driver only, so compare() cannot start throwing or slow down (item 1.2).
- **M3.** The harness count is 43 E1 to E4 cases, not 52 (checkpoint line 66). The count printed must be measured, not typed (item 6.2).
- **M4.** Do not add a method to the ledger object. E6.5 asserts exactly five keys (cases.mjs:337). Read the last time as `ledger.entries().at(-1)?.at`.

---

## 1. Refactoring compare() into ingest, validate, cost, rank

### 1.1 Exact boundaries in today's code (index.mjs:271 to 307)

| Stage | Today's lines | Takes | Returns (internal state passed on) | Public view (what gets hashed, pipeline only) |
| --- | --- | --- | --- | --- |
| ingest | none (new) | rfq, quotes, assumptions as given | the same three references, untouched | see item 2 (inputsHash) |
| validate | 272 to 285, plus the `today` and `needBy` reads at 274 | ingest state | `entries`: one per input quote, in input order, each `{ kind: 'reject' }` (bad id, line 277), `{ kind: 'abstain', id, needs }` (line 280 to 284) or `{ kind: 'valid', id, quote }` where `quote` is the RankableQuote from validateQuote; plus `abstained` (the output array), `today`, `needBy` | `{ abstained, valid }` (item 3.2) |
| cost | 286 to 287 | validate state | for each valid entry: `c = compute(quote, rfq, assumptions)` and `results[id] = landedCost(quote, rfq, assumptions)`; `results` is the `Object.create(null)` map from line 272 | `results` |
| rank | 288 to 306 | cost state | `quoteFlags` per valid quote (line 288 to 290), NEEDS INPUT flags for abstained quotes (line 282 to 283), `rankBy` twice (293 to 294), `ranked` (295 to 297), RFQ flags (298 to 303), `deepFreeze` and `COMPARISONS.add` (304 to 305) | the whole output |

Notes on the boundaries:
1. Read order of rfq getters must not change. compare() reads `rfq.today` and `rfq.needBy` once, before the loop (line 274). Keep both reads as the first thing validate does, once, and pass the day numbers along. Do not move them into rank.
2. The checkpoint table (line 20) says validate sets the NEEDS INPUT flag. Build it in rank instead, while walking `entries` in input order (item 1.4). Validate's hashed view does not include flags, so this changes no approved hash.
3. Validate must keep `compute()` inside validateQuote (line 115) and the `structuredClone` at line 121 exactly where they are. Cost must use `v.quote` (the frozen clone) for `compute` and `landedCost`, as line 286 to 287 do today. Never re-clone or "normalize" (checkpoint line 21 says "normalized quote"; nothing may be normalized, the clone is a copy).
4. Branding happens only at the end of rank (line 304 to 305). No other stage creates a branded or frozen object that a caller can reach.
5. compare() becomes `rank(cost(validate(ingest(rfq, quotes, assumptions))))` with no ledger, no halt and no hashing. Its signature and its thrown errors stay the same.

### 1.2 M2: the direct path never hashes
If ingest computed inputsHash on the direct path, compare() would start throwing on input it accepts today (a revoked Proxy, a huge shared-reference graph, item 2), and E3 would pay for a hash of 500 quotes on every call. So the stage functions take and return only internal state. The pipeline driver hashes the views between stages. Ingest on the direct path is the identity.

### 1.3 Risks, one by one
- **structuredClone in validate (line 121).** It runs getters and copies own enumerable properties only. Leave it alone. Two existing crashes come from it (item 8.5, P2). Both paths must crash the same way.
- **Null-prototype maps.** `results`, `flags`, `flagNotes` are `Object.create(null)` (line 272); each `flagNotes[id]` is a normal object from `Object.fromEntries` (line 290); `flagNotes._rfq` is a normal `{}` (line 298). Keep each exactly. canonicalJson accepts both prototypes (line 371), so outputHash cannot see a change here. assert.deepStrictEqual does see it.
- **Freezing.** deepFreeze (line 65) walks the output only. The output holds only engine-made objects and primitive values (lines 188 to 230 copy numbers and strings), so no caller object is frozen. Keep it that way: never put a caller object into the output.
- **Branding only on the final output.** If rank brands and COMPARE_RUN then refuses, the branded object is a local that is dropped. That is safe only if runPipeline never returns it from a `catch` or `finally`. Write no `catch` around the pipeline body except around the halt call and the hash calls.
- **Error paths for null or odd input.** compare(rfq, null, a) throws a TypeError from `for (const q of quotes)` (line 275). A non-array iterable (a Set) is accepted today. Keep both. On the pipeline the same TypeError comes out of validate, after the ingest checkpoint (item 5.6).

### 1.4 M1: proving byte-identical output
outputHash sorts keys and treats null and Object prototypes the same, so it is blind to the most likely slip: today `flags` and `flagNotes` get keys in input order across valid and abstained quotes (lines 282 and 289 run inside one loop). A staged version that adds NEEDS INPUT keys in validate and the other keys in rank changes the key order of `flags` (abstained first). outputHash stays the same, `JSON.stringify` changes, and the slice 5 page that lists `Object.keys(flags)` changes.

Proof procedure (record before editing, compare after, put both lists in the build review):
1. For each input below, record four values: `sha256Hex(canonicalJson(out))`; `nodeSha(JSON.stringify(out))` (order-sensitive); a prototype signature (sorted list of paths whose prototype is null); and the results of `Object.isFrozen` on every object reached, plus `approve(out, {})` refusing with MISSING_REVIEWER (the first check after the brand, line 317), not NOT_A_COMPARISON (still branded).
2. Inputs: the seed; `randomQuotes(500)`; `randomQuotes(200, 7)`; `randomQuotes(60, 11)` with the E3.2 base assumptions (cases.mjs:190); one mixed list in this order: A, `null`, B without currency, a second A (duplicate), a quote with id `_rfq`, C, a quote with a function field, D. The mixed list is the one that catches the insertion-order slip.
3. Every compare() call that the 43 E1 to E4 cases make: wrap `compare` in a recording engine during one harness run and store the four values per call.
4. Error parity: `compare(seed.rfq, null, a)` and a quote with a hole in `priceBreaks` (item 8.5, P1) throw the same error name and message before and after.

If any value differs, revert the refactor (checkpoint line 29). Do not patch it.

---

## 2. inputsHash data view

### 2.1 Is "never throws" achievable?
Almost. Reading every value through `Object.getOwnPropertyDescriptor` (as `readData` does, line 427) never runs a getter. Two things can still throw: a Proxy trap (`ownKeys`, `getOwnPropertyDescriptor`, `getPrototypeOf`) and a revoked Proxy (even `Array.isArray` throws on it). Plain JavaScript cannot detect a Proxy in the browser. So the rule is: build the view inside one `try`; any throw, or going over the node cap, gives `Refusal('INPUT_NOT_HASHABLE')` (D2). It is thrown in ingest, after `halt('ingest')` and before the ingest checkpoint, so the ledger is unchanged. This is a stated divergence: compare() may run on a Proxy whose `get` works while its `ownKeys` throws.

Proxy traps do run during hashing. That is extra user code compared with compare(). It cannot be avoided and goes in LIMITS.md.

### 2.2 Rules (view `V(x)`; the result is fed to the existing canonicalJson)

| Input | View | Lossless? |
| --- | --- | --- |
| null, true, false, well-formed string, finite number | itself (canonicalJson writes -0 as 0) | yes (compare treats -0 like 0, reliability slice-3 1.2) |
| string with a lone surrogate | `{"~":"string","units":[code units as numbers]}` | yes |
| NaN, Infinity, -Infinity | `{"~":"number","value":"NaN"}` (or `"Infinity"`, `"-Infinity"`) | yes |
| undefined (as an own property value or array item) | `{"~":"undefined"}`; the key is kept, never dropped | yes (an own key holding undefined is not the same as a missing key: `Object.keys(quote.freight)` at line 98 sees it) |
| BigInt | `{"~":"bigint","value": x.toString()}` | yes |
| symbol value | `{"~":"symbol"}` | no |
| function | `{"~":"function"}` | no |
| accessor property (getter or setter) | `{"~":"accessor"}`; the getter is never called | no |
| array hole | `{"~":"hole"}` | yes |
| array with prototype Array.prototype | JSON array of `V(item)` for indexes 0 to length-1, read by descriptor; other own keys on the array are ignored (compare never reads them) | yes for indexes |
| object with prototype Object.prototype or null | object of escaped key to `V(value)` over own string keys; symbol keys are dropped (compare never reads them) | yes |
| own non-enumerable data property | `{"~":"hidden","value":V(value)}` (compare reads it through `quote.x`, so it matters) | yes |
| any other object (Date, Map, Set, RegExp, typed array, class instance, array subclass, boxed value) | `{"~":"object","own": V(own properties as if plain)}`; the prototype is not called | own data yes, hidden state (Date time, Map and Set entries, iterator state) no |
| an object already on the current path (cycle) | `{"~":"cycle"}` | no |
| an object that would push the view past depth 32 as canonicalJson counts it (line 373, counting tag wrappers) | `{"~":"too-deep"}` | no (compare reads nothing deeper than about 4 levels) |

Key escaping makes the object tag safe (answers checkpoint question 1, line 116). A real key that starts with `~` gets one more `~` in front (`~` becomes `~~`, `~x` becomes `~~x`). So no real object can produce the key `~`, and an object with key `~` in the view is always a tag. A key that is not well-formed becomes `~u:` plus its code units in hex joined by `.` (for example `~u:d800`), which no escaped real key can match. Build every view object with `Object.create(null)` so a real `__proto__` key is an own key. A plain string tag such as `"~undefined"` is not safe: the real string `"~undefined"` would collide, and escaping every string value is more code.

Shared references that are not cycles are expanded each time they appear. A crafted graph can double at each level (2 to the power 30 nodes). So cap the view at 1,000,000 values visited (holes count). Over the cap gives INPUT_NOT_HASHABLE (D2). The largest case in the harness (500 generated quotes) is about 25,000 values.

Root: `V({ rfq, quotes, assumptions })`. The three wrapper keys are written as they are. A missing argument becomes `{"~":"undefined"}`.

### 2.3 Getters
Ingest and every re-hash (item 5.4) read through descriptors, so they call no getter. The stages are compare()'s own code, so a pipeline run calls each getter exactly as often as compare() does. E7.6 measures this (item 7).

### 2.4 Limit, stated plainly (for LIMITS.md)
The inputsHash is a fingerprint of the input data. It is exact for JSON-like data and for every "lossless" row above. For a lossy row, two inputs can share an inputsHash and still give different outputs, but only where compare() runs user code: getters, `toString` reached through `Object.hasOwn(FREIGHT_NEEDED, incoterm)` (line 89) and `String(a.provenance)` (line 49), a non-array iterable passed as `quotes`, an own `Symbol.iterator` on the quotes array, and Proxy traps. In every such case the outputHash still differs, so the log never misstates the output. Only the input fingerprint is ambiguous.

---

## 3. Stage hashes

### 3.1 Rule
Every stage hash is `sha256Hex(canonicalJson(view))`, using the engine's existing functions. Views hold only public values (strings, Numbers, null, booleans). No BigInt: canonicalJson throws on a BigInt (line 377), so a slip shows up as a crash in E7, never as a silent pass.

### 3.2 Per stage

| Stage | inHash | outHash |
| --- | --- | --- |
| ingest | inputsHash (item 2) | inputsHash (ingest returns the same inputs, so its output hash is its input hash) |
| validate | ingest outHash | hash of `{ abstained, valid }`: `abstained` is the exact array that becomes output.abstained (input order, `{ id: null, needs: ['id'] }` for rejected ids); `valid` is the list of valid ids in input order |
| cost | validate outHash | hash of `results` (the map that becomes output.results) |
| rank | cost outHash | outputHash = `sha256Hex(canonicalJson(output))` |

For the seed, the validate view text is exactly `{"abstained":[],"valid":["A","B","C","D"]}`. The golden script types that text by hand (item 7, E7.2).

This answers checkpoint question 1 (line 116): the public views are enough for a reader to follow one run. The ranks themselves are in the rank view, so the BigInt values used to rank do not need to be hashed. The cost view fixes every line amount, so a changed number changes the hash.

### 3.3 Identity
rank outHash === COMPARE_RUN `outputHash` === `sha256Hex(canonicalJson(output))` === the value E6.10 computes (cases.mjs:401). Compute it once in the driver and use the same string in both payloads.

### 3.4 D3: views that are not canonical
compare() accepts any non-empty string id (line 277). A lone-surrogate id reaches `abstained` or `ranked` and the map keys, so canonicalJson throws ("lone surrogate" or "bad key", lines 376 and 390) when the validate view is hashed. Without a rule the pipeline throws a raw TypeError where compare() returns. Proposal: catch only that call and throw `Refusal('NOT_RECORDABLE')`. Nothing is appended for that stage; earlier checkpoints stay. Add it to the known divergence list in spec line 177. The same list should also say that an id with a control, line separator or direction character makes COMPARE_RUN refuse with BAD_PAYLOAD (`T.id` uses FORBIDDEN_CHARS, lines 400 to 404). Today that line names only "over 40 characters" and "more than 1,000".

---

## 4. Payload schemas

### 4.1 Additions (index.mjs:415 to 422)
```js
export const STAGES = Object.freeze(['ingest', 'validate', 'cost', 'rank']); // defined above SCHEMAS
STAGE_CHECKPOINT: { stage: oneOf(...STAGES), inHash: T.hash64, outHash: T.hash64 },
HALTED: { stage: oneOf(...STAGES), reasonCode: T.reasonCode },
```
- Closed fields, all required, no others. cleanPayload (line 429) already enforces the key set, data-only properties, no getters run, and a fresh frozen copy.
- `stage`: exactly one of the four lowercase names. `review` and `export` are refused until slices 5 and 6 add them. Adding one later is an additive format change: v stays 1, as the slice 3 format detail says (spec line 171).
- `inHash`, `outHash`: 64 lowercase hex characters (`T.hash64`, line 407). `inHash === outHash` is allowed (ingest).
- `reasonCode`: `/^[A-Z_]{1,40}$/` (`T.reasonCode`, line 409), the same format approve() uses (line 318). Caller codes and engine codes share this format. Engine codes: `HALT_CHECK_FAILED` (approved), plus `INPUTS_CHANGED` and `LEDGER_CHANGED` if B1 is approved.
- Keep `SCHEMAS` as `Object.assign(Object.create(null), {...})`, so E6.6's `toString` and `__proto__` checks still give UNKNOWN_EVENT_TYPE (cases.mjs:349).
- HALTED before ingest has `stage: 'ingest'` and comes with `completed: []`.
- No earlier hash changes: E6.3's literal head (cases.mjs:310) has no new types in it.

Example line (shape only): `{"at":"2026-12-21T09:00:00Z","hash":"<64 hex>","payload":{"inHash":"<64 hex>","outHash":"<64 hex>","stage":"ingest"},"prev":"<64 hex>","seq":0,"type":"STAGE_CHECKPOINT","v":1}`.

### 4.2 Return shapes (frozen)
- Completed: `Object.freeze({ halted: false, output })`, where `output` is the branded compare() output.
- Halted: `Object.freeze({ halted: true, stage, reasonCode, completed: Object.freeze([...names]) })`, exactly these four keys.
- `completed` lists the stages whose checkpoint was appended, in order.

---

## 5. Halt semantics and ledger refusal, exact sequences

### 5.1 Preflight (before any halt call or append, in this order)
1. Read `options.ledger`, `options.at` and `options.halt` once each into locals. A getter on options cannot swap the ledger mid-run.
2. `options` is not an object, or the ledger is not in `LEDGERS` (line 502): throw `Refusal('NOT_A_LEDGER')` (D1).
3. `at` fails `validAt` (line 452) or is earlier than `ledger.entries().at(-1)?.at`: throw `Refusal('BAD_TIME')`. This reuses the ledger's own code.
4. `halt` is undefined: no checks run. `halt` is anything else that is not a function: it counts as a failing halt check at the first boundary (HALT_CHECK_FAILED at ingest, under the approved fail-closed rule).

Ledger after any preflight refusal: unchanged. The halt function is never called and no input getter runs.

### 5.2 Completed run (5 appends)
`h = head; halt('ingest'); check; I = inputsHash` (INPUT_NOT_HASHABLE possible, no append) then
1. `SC{ingest, I, I}`, then `halt('validate'); check; validate; Hv` (NOT_RECORDABLE possible)
2. `SC{validate, I, Hv}`, then `halt('cost'); check; cost; Hc`
3. `SC{cost, Hv, Hc}`, then `halt('rank'); check; rank (brands); Ho`
4. `SC{rank, Hc, Ho}`
5. `COMPARE_RUN{inputsHash: I, outputHash: Ho, rankedIds: output.ranked.map(r => r.id), flagCount}`, then return.

`flagCount` = the sum of `flags[k].length` over every key of `output.flags`, including `_rfq`. A quote rejected for its id has no flags key and adds 0. The halt function is called 4 times; it is not called before COMPARE_RUN.

### 5.3 Halt at stage k (k = 0 to 3)
Checkpoints for `STAGES.slice(0, k)`, then `HALTED{stage: STAGES[k], reasonCode}`, then return the halted result. If the HALTED append itself is refused (LEDGER_FULL, or BAD_TIME after a foreign append), the Refusal propagates and nothing is returned. A halt function that throws, or returns anything except `null` or a string matching the code format (including `undefined`, `''`, `'stop'`, 41 letters, `42`, `new String('X')`), halts with HALT_CHECK_FAILED. The error it threw is never echoed.

Fail closed (checkpoint question 4, line 119) is right everywhere I can see. The one surprise to document: `() => {}` returns undefined and so halts every run. E7.3 should show that on purpose.

### 5.4 B1: a halt function that changes the inputs or the ledger
The halt function is caller code that runs between stages, and rfq and assumptions are not copied (ingest returns the same references, rule 1a). validate checks `assumptions.insuranceRate.value` (line 111), and cost reads it again (line 141). A halt check before cost that sets it to -0.5 makes compute produce a negative insurance line (`divR` assumes n >= 0, line 44). The pipeline then records a clean 5-event run, with a valid hash chain, of a number validation would have refused. compare() has no such window. This is wrong behavior allowed by the approved rules.

The same window lets a halt function append to the ledger (or start a nested runPipeline on it). Then the run is no longer 5 events in a row (spec line 175 says "exactly 5 events"), or the next checkpoint is refused with BAD_TIME.

Proposed rule (one sentence for spec section 11, needs Lakshya's OK): "After each halt call, the pipeline checks that the ledger head is the one it last saw and, from validate on, that the inputs hash is unchanged. If not, it appends HALTED with reasonCode LEDGER_CHANGED or INPUTS_CHANGED and returns the halted result." Cost: three extra input hashes per run (no getters run, item 2.3). It catches every change the halt function makes to hashable data. It does not catch changes hidden behind a lossy tag (a getter). Those stages run compare()'s own code, so the direct path has the same exposure.

Smaller alternative if Lakshya prefers no new codes: use HALT_CHECK_FAILED for both. That fits the approved fail-closed rule, but the log then cannot say what went wrong.

### 5.5 Ledger refusal mid-run (approved default, checkpoint line 83)

| Refused append | Ledger after | Returned |
| --- | --- | --- |
| 1, SC ingest | unchanged | throws the Refusal |
| 2, SC validate | SC ingest | throws |
| 3, SC cost | SC ingest, validate | throws |
| 4, SC rank | 3 checkpoints | throws |
| 5, COMPARE_RUN | 4 checkpoints | throws; the branded output is dropped |
| HALTED | the checkpoints written so far | throws |

No HALTED is written after a refusal. No further stage runs. The ledger verifies after every row.

### 5.6 D4: stage exceptions
A stage can throw on odd input today: non-iterable `quotes` (line 275), a hole in `priceBreaks` (P1), an inherited required field (P2), Proxy traps. The pipeline must let the same error out unchanged, append nothing more, and leave the earlier checkpoints. That gives an incomplete run whose cause the log cannot name, the same as a ledger refusal. I agree with not adding ACT_FAILED now (checkpoint question 2, line 117). Reader rule for LIMITS.md: a run starts at `SC{ingest}` or `HALTED{ingest}`. A run with no COMPARE_RUN and no HALTED before the next run starts (or before the end of the log) is incomplete. B1 keeps runs contiguous, which makes this rule reliable.

### 5.7 Can a halted or partial result reach approve()?
No, if item 1.3 holds. The halted result is not in COMPARISONS, so approve() gives NOT_A_COMPARISON (line 314). The `{ halted: false, output }` wrapper is not in COMPARISONS either. Only `output` is branded, and it is returned only after COMPARE_RUN is stored. Carry to slice 6: compare() still brands outputs that no ledger recorded, and approve() accepts them. At slice 6 approve() should require a ledger with a COMPARE_RUN whose outputHash matches. This is the same decision as reliability slice-3 W1 (E2.4).

---

## 6. Two-path harness (evals/run.mjs)

### 6.1 Adapter
```js
const AT = '2026-12-21T09:00:00Z'; // fixed text, never the clock
let calls = 0;
const piped = Object.freeze({ ...engine, compare: (rfq, quotes, assumptions) => {
  calls++;
  const r = engine.runPipeline(rfq, quotes, assumptions, { ledger: engine.createLedger(), at: AT });
  if (r.halted) throw new Error(`pipeline halted at ${r.stage}: ${r.reasonCode}`);
  return r.output;
} });
```
Spreading the module namespace keeps `approve`, `exportCsv` and `Refusal` from the same module instance, so E2.4 and E2.10 see the same COMPARISONS brand (cases.mjs:120 to 145). Each case gets a fresh `structuredClone(seed)` per path, as run.mjs:31 does today. Use a fresh ledger for every compare call (E3.2 makes 21 calls, cases.mjs:192 to 216).

### 6.2 Counting (M3)
E1 to E4 is 15 + 15 + 8 + 5 = 43 cases (cases.mjs:62 to 270), not 52 (checkpoint line 66). Every one of the 43 calls `e.compare`. None calls `landedCost` or `validateQuote` directly, none passes an odd id (ids are A to D, A0, D0, B2, G1 to G500), none passes non-data values (only `delete`, never undefined), and none passes more than 500 quotes. So I expect "cases that reached the pipeline: 43 of 43". The harness must measure it: reset `calls` before each pipeline-path case and record `calls > 0`. Print the ids of any case with 0 calls.

### 6.3 Gate
- A harness check fails the gate if any E1 to E4 case passes on one path and fails on the other, and lists the case ids.
- SHOULD (cheap, catches divergence that does not flip a case): inside the adapter, also run `engine.compare` on a `structuredClone` of the same arguments, taken before the pipeline call. Compare outputHash and `JSON.stringify` of both, and fail the gate on any mismatch. If the direct call throws, the pipeline must throw the same error name and code.
- Floors apply to both paths. E5, E6 and E7 run once on the direct engine (E7 calls runPipeline itself).

### 6.4 Output files
- history.csv keeps one column per set and writes `min(direct, pipeline)` passed out of total. Adding E7 changes the header, and run.mjs:64 already writes a new header line.
- latest.json gets `directPass`, `pipelinePass` and each path's `why` per case.

### 6.5 Run time
The evals spec says under 10 seconds (specs/evals-and-harness.md:24). New cost: E1 to E4 twice, plus about 3 hashes of each output and 4 input hashes per pipeline call, plus E7.1's runs, plus E7.4's five ledgers of nearly 10,000 events (about 50,000 appends; E6.6 already does 10,000, cases.mjs:365). Print elapsed milliseconds per path and per set. Before writing E7.4, time E6.6's 10,000-event fill in this session. If 50,000 appends would push the total past 10 seconds, stop and ask Lakshya. Do not make the cap injectable (createLedger's signature is frozen, checkpoint question 3, line 118), and do not drop positions silently.

---

## 7. E7 cases: assertions, golden and mutations

Shared helpers: `AT` as above; `refuses` (cases.mjs:33); `atS` and `fill` (cases.mjs:39 to 41); `types = L.entries().map(e => e.type)`.

**E7.1 Same output.** Inputs: the seed; `randomQuotes(500)`; the 500 E3-style random RFQs (checkpoint line 68), measured for time; and the mixed abstain list from item 1.4. For each: `p = runPipeline(...)` on a fresh ledger; `p.halted === false`; `assert.deepStrictEqual(p.output, compare(...))`; equal `JSON.stringify`; equal `sha256Hex(canonicalJson(...))`; `Object.getPrototypeOf(p.output.results) === null` (same for flags and flagNotes); deep frozen; `approve(p.output, {})` refuses MISSING_REVIEWER (branded).
Mutation it must catch: rank adds NEEDS INPUT keys after the valid keys (only the stringify check catches this); the pipeline drops branding; the validate stage skips the `_rfq` id check.

**E7.2 Normal run events.** Seed, fresh ledger. `types` equals 4 STAGE_CHECKPOINT then COMPARE_RUN; `stage` values equal `STAGES` in order; `e.STAGES` deep-equals `['ingest','validate','cost','rank']` and is frozen; chain: `p[0].inHash === p[0].outHash === p[4].inputsHash`, `p[i].outHash === p[i+1].inHash` for i = 0 to 2, `p[3].outHash === p[4].outputHash === sha256Hex(canonicalJson(output))`; `rankedIds` deep-equals `output.ranked.map(x => x.id)`; `flagCount` equals the flag sum; every `at === AT`; `L.verify().ok`; `verifyJsonl(L.toJsonl(), L.head()).ok`.
Golden, `evals/pipeline-golden.mjs`, imports only `node:crypto`, like ledger-golden.mjs. It exports `golden(seed, output, at)`, where `seed` is the case's seed object (it already has `rfq.today`, set by run.mjs:14). It returns:
- `inputsHash`: its own sorted-key writer (`Object.keys(o).sort()`, `JSON.stringify` for primitives) over `{ assumptions, quotes, rfq }`. The seed is plain JSON, so no tags are needed. Also pin this value as a literal in the case, because it depends only on the frozen seed.
- `validateHash`: sha256 of the hand-typed text `{"abstained":[],"valid":["A","B","C","D"]}`, also pinned as a literal.
- `outputHash` and `costHash`: its own writer over `output` and `output.results`. This checks hashing and canonical form independently. The content is checked by E1 and E4, not here.
- `head`: the five entry hashes rebuilt with hand-ordered keys (`at, payload, prev, seq, type, v`) from these hashes and the computed `rankedIds` and `flagCount`.

To stay independent, the case reads the golden's source and asserts that every import specifier is `node:crypto` and that there is no `import(` and no `require(`, as E3.7 does (cases.mjs:238 to 239). The engine's head must equal the golden head.
Mutation: the rank inHash is the inputsHash; COMPARE_RUN comes before the rank checkpoint; validate hashes the BigInt internals (crash); a key-sort bug in canonicalJson.

**E7.3 Halt before each stage.** For k = 0 to 3, the halt check returns `'TEST_STOP'` at `STAGES[k]` and records its calls. Assert: `r` is frozen with exactly the keys `completed, halted, reasonCode, stage`; `r.halted === true`, `r.stage === STAGES[k]`, `r.completed` deep-equals `STAGES.slice(0, k)`; the calls deep-equal `STAGES.slice(0, k + 1)`; `types` equals k checkpoints then HALTED with the right payload, with no COMPARE_RUN; `refuses(() => approve(r, goodDecision), 'NOT_A_COMPARISON')`; the ledger verifies. To prove nothing ran after the halt: add a quote with a getter on `currency` that counts reads; halting at validate leaves the count at 0. Fail-closed sub-checks: a throwing halt check, `() => {}`, `() => 'stop'`, `() => 'A'.repeat(41)`, `() => 42` and `halt: 'x'` each give HALT_CHECK_FAILED at ingest. With B1: a halt check that changes `assumptions.brokerFee.value` before cost gives INPUTS_CHANGED at cost, and one that appends an INPUT_EDITED gives LEDGER_CHANGED.
Mutation: the halt is checked after its stage (completed would include it); a partial `ranked` is returned; HALTED is not appended; a halt that returns undefined is treated as "go on".

**E7.4 Ledger refuses mid-pipeline.** For p = 1 to 5: `L = fill(createLedger(), 10001 - p, 0)` (times are all `atS(0)`, and `AT` is later). Then `refuses(() => runPipeline(..., { ledger: L, at: AT }), 'LEDGER_FULL')`; `L.entries().length === 10000`; the last `p - 1` entries are checkpoints for `STAGES.slice(0, p - 1)`; there is no HALTED and no COMPARE_RUN; the hash of entry `10000 - p` equals the head taken before the run; `L.verify().ok`. At p = 1, the currency-getter counter from E7.3 is 0 (validate never ran after the refused ingest checkpoint).
Mutation: the pipeline catches the Refusal and returns the output; the pipeline appends COMPARE_RUN first; the pipeline runs validate before the ingest checkpoint is stored (the p = 1 counter catches it).

**E7.5 Time.** The same inputs and `AT` on two fresh ledgers give equal `head()` and `toJsonl()`. A different `at` gives a different head. These `at` values each refuse BAD_TIME with the ledger unchanged, the halt check never called (counter 0) and no getter read: `'2026-02-29T00:00:00Z'`, `'2026-12-21T24:00:00Z'`, `'2026-12-21T09:00:00.000Z'`, `undefined`, `0`, a `Date`, and a time earlier than the last event. An equal time is accepted. Also: a missing ledger, `{}`, and a plain object with an `append` method each refuse NOT_A_LEDGER (D1) before any halt call. Source check: the same regex as E6.10 (cases.mjs:407).
Mutation: `at` is left to the first append to check (the ledger would also say BAD_TIME, but only the halt counter shows the check came too late).

**E7.6 Inputs are not touched.** A `structuredClone` of the inputs deep-equals the inputs after a full run, a halted run (each k) and a refused run. `Object.isFrozen(quotes[0]) === false`. Odd inputs (a function field, an own `dutyRate: undefined`, a NaN price, a BigInt moq, a lone-surrogate supplier name, a real key `~`) give the same `abstained` on both paths. The inputsHash for a small fixed odd input equals a value from the golden's own tag writer, which pins the tag format. Two inputs that differ only in a function body share an inputsHash (the stated limit). `NaN` and `Infinity`, `{ a: undefined }` and `{}`, and a real key `~` and the undefined tag each give different hashes (no collision). Getter count: a quote whose `moq` is a counting getter is read k times by compare() and exactly k times by the pipeline.
Mutation: the view drops undefined keys; the view uses JSON.stringify; the view calls getters; ingest freezes or copies the caller's objects.

**E7.7 Closed schemas.** Valid STAGE_CHECKPOINT and HALTED payloads append. Each of these refuses BAD_PAYLOAD with length and head unchanged: stage `'review'`, `'Ingest'`, `''`; a missing `inHash`; an extra `note`; `inHash` in upper case, 63 characters, or `5`; HALTED `reasonCode` `'stop'`, `''`, 41 letters, `'A-B'`; HALTED with an extra field. E6.3's golden head (cases.mjs:310) is unchanged.
Mutation: the schema allows extra keys; STAGES includes review.

**E7.8 Tamper and known divergences.** Pipeline log (5 lines): flip one hex character of the validate checkpoint's `outHash` in the text, then `verifyJsonl` gives `bad(1, 'BAD_HASH')`; rehash that line and it gives `bad(2, 'BAD_PREV')`. Cut the COMPARE_RUN line: it passes without the head (length 4) and gives `bad(4, 'HEAD_MISMATCH')` with it. A 41-character id, and an id holding `\n`: compare() ranks the quote, and the pipeline refuses BAD_PAYLOAD with 4 checkpoints and no COMPARE_RUN. A lone-surrogate id: the pipeline refuses NOT_RECORDABLE (D3) after the ingest checkpoint only.
Mutation: the pipeline shortens long ids to fit; the pipeline writes HALTED on a refusal.

The verifier checks the chain of entries, not the chain of stage hashes. A full rewrite that keeps every entry hash consistent but breaks `inHash === previous outHash` passes `verifyJsonl`. The stage-hash chain is checked only by E7.2. That is fine for v1; note it for Idea 3 (re-check a run) if it is ever chosen.

---

## 8. Frozen cases and earlier slice rules

8.1 **E6.10 and E3.8 source scans** (cases.mjs:221, 407 to 408): src must not contain the text `crypto.`, `performance.now`, `Math.random`, `Date.now(` or `new Date(`, even in a comment, and may import only `./` paths. The data view must spot Dates by prototype, never by building one.

8.2 **E6.5** (cases.mjs:337): the ledger keeps exactly `append, entries, head, toJsonl, verify` (M4).

8.3 **E6.6** (cases.mjs:349 to 366): SCHEMAS stays null-prototype; the index list `[5, 6, 15, 16, 17]` is about the VALID fixtures and is not affected.

8.4 **Frozen-file edits**: CASES.md E7 list, floors.json `"E7": { "name": "Pipeline", "floor": 8, "baseline": 0, "gating": false, "slice": 4 }`, the E7 rows in both tables of specs/evals-and-harness.md, and the two-path wording in its section 4 are approved (checkpoint lines 76 and 133). The spec section 11 block is already in (lines 173 to 178). B1, D1, D2 and D3 add sentences to it, which need Lakshya's OK. Nothing in evals/cases.mjs E1 to E6 changes. approve(), exportCsv(), createLedger() and `v` stay as they are.

8.5 **Existing defects found while reading (not slice 4; both paths must behave the same; carry to the backlog, each fix needs a new E2 case and Lakshya's OK):**
- P1. A hole in `priceBreaks` passes validation (`every` skips holes, line 92 to 93), then compute throws a TypeError at `b.minQty` (line 134). compare() crashes instead of abstaining.
- P2. A required field that is inherited or non-enumerable passes validateQuote (it reads through the prototype, lines 85 to 112), structuredClone drops it (line 121), and compute on the clone throws a RangeError from `BigInt(NaN)` (lines 42 and 130). compare() crashes instead of abstaining.
- P3. Tie order uses `localeCompare` (line 297), which depends on the runtime locale. Tied ids such as `a` and `B` can order differently in Node and the browser, and that order is now inside a hashed ledger field. Slice 3 requires the same hashes in Node and the browser (spec line 164). Changing it changes compare() output, so not in slice 4.
- P4. compare() runs user `toString` code through `Object.hasOwn(FREIGHT_NEEDED, incoterm)` (line 89) and `String(a.provenance)` (lines 49 to 50). This belongs to the limit in item 2.4.

8.6 **Idea for later (not built, not a new case):** a preflight that refuses when the ledger has fewer than 5 free slots would make LEDGER_FULL incomplete runs impossible. It changes approved E7.4, so it is only for Lakshya to consider later.

---

## Builder response (2026-12-18, slice-4 branch, uncommitted)

- B1: approved by Lakshya ("Yes, add them") and built. After each halt call the pipeline checks the ledger head and, from validate on, the inputs hash; E7.3 shows INPUTS_CHANGED (insurance rate set to -0.5 before cost) and LEDGER_CHANGED (an INPUT_EDITED appended before validate).
- D1 to D4: approved and built. NOT_A_LEDGER, INPUT_NOT_HASHABLE and NOT_RECORDABLE are named refusals (E7.5, E7.8); the divergence list in spec section 11 now covers control, line separator and direction characters; the LIMITS.md sentence is queued for slice 7 in spec section 11.
- M1: done. Four values per input (canonical hash, JSON text hash, null-prototype paths, frozen and branded) plus the two error messages were equal before and after the refactor, on the seed, 500, 200 and 60 generated quotes, the mixed list and a missing date. The mixed list's order-sensitive hash is also pinned in E7.1 (see checkpoint build note 5).
- M2: done. compare() is rankStage(costStage(validateStage(ingestStage(...)))) and never hashes.
- M3: done. The harness measures the count: "Cases that reached the pipeline: 43 of 43".
- M4: done. The ledger still has exactly five methods; the pipeline reads the last time as entries().at(-1)?.at.
- Item 2 view rules, item 3 stage hashes, item 4 schemas, item 5 sequences: built as written. Builder choices beyond the text are in reviews/checkpoints/slice-4.md "Build notes".
- Item 6.3 SHOULD (output-level equality on every call): built as the harness check "pipeline output equals compare() output byte for byte".
- Item 6.5 run time: E6.6's 10,000-event fill took 110 ms in this session, so E7.4's 50,000 appends fit. The full harness took 3.6 seconds (limit 10).
- Item 7: E7.1 to E7.8 built from these designs. 13 mutations on a scratch copy were each caught: NEEDS INPUT flags dropped and NEEDS INPUT keys moved after valid keys (E7.1), rank inHash is the inputsHash (E7.2), halt checked after its stage, no B1 check, halt returning undefined treated as go on, HALTED not appended (E7.3), a refused COMPARE_RUN swallowed (E7.4, E7.8), time not checked first (E7.5), the view drops undefined keys (E7.6), the view runs getters (E7.3, E7.4, E7.6), STAGE_CHECKPOINT allows extra keys (E7.7), long ids shortened (E7.8).
- Item 8.5 P1 to P4: not fixed in slice 4. Logged in PROJECT_MEMORY.md for later; each fix needs a new E2 case and Lakshya's OK.
- Item 8.6 idea (preflight for 5 free slots): not built; listed for Lakshya.
