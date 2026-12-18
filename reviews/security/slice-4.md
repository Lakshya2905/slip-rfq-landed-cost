# Security review, slice 4 (model: sonnet)

Reviewer: security-reviewer, 2026-12-18. Scope: `git diff main` on branch slice-4 (uncommitted): src/engine/index.mjs (stages, STAGES, inputsHashOf, stageHash, runPipeline, two new ledger schemas), evals/cases.mjs, evals/run.mjs, evals/floors.json, evals/CASES.md, specs, PROJECT_MEMORY.md, evals/results/*, plus untracked evals/pipeline-golden.mjs and reviews/*/slice-4*. I read PROJECT_MEMORY.md, CLAUDE.md, spec section 11 (slice 4 rules), reviews/reliability/slice-4.md and reviews/checkpoints/slice-4.md. No code edited. Attack scripts are in the session scratchpad, not committed. Running `npm run evals` rewrote evals/results/latest.json and history.csv (one more history line), as the harness always does.

## Verdict: PASS (0 HIGH, 0 MEDIUM, 7 LOW)

Nothing blocks the slice. Export stays structurally unreachable, no input made runPipeline return output without a stored COMPARE_RUN, and inputsHashOf never threw a raw error in 8,057 hostile inputs. LOW-1 and LOW-2 should be settled before slice 6 approval is built on top of this.

## Findings

LOW-1. A Proxy `get` trap breaks the "hash matches what was computed" claim, beyond the stated getter limit. inputsHashOf reads values through `getOwnPropertyDescriptor`, but validate and cost read through `[[Get]]` (structuredClone and plain reads). I wrapped a price-break object in a Proxy whose `get` returns double the price. The run completed with 5 events, the COMPARE_RUN `inputsHash` equalled the honest run's hash, and `outputHash` differed from the honest run. So the ledger names inputs that were not the inputs computed on. Same class as the stated getter limit (an accessor on rfq that mutated quotes mid-run changed the hash only because the view tags accessors, and with no `halt` there is no recheck at all). Only code that builds the input can do this (the UI's own plain JSON cannot). Fix: have ingest take a frozen plain-data snapshot from the same view and run all stages on it, or add Proxy to the stated limit in spec section 11 and LIMITS.md.

LOW-2. `compare()` still brands output with no ledger record, and a ledger accepts a hand-made COMPARE_RUN. `approve()` accepts any compare() output (COMPARISONS is added to inside rankStage), so a stored COMPARE_RUN is not required for approval. Separately, `ledger.append('COMPARE_RUN', ...)` from caller code (I did it inside a halt function) is accepted with arbitrary hashes; it verifies, because entries are unsigned (slice 3 LOW-3). Both are by design in slice 4 (compare writes no events). runPipeline itself cannot return output without storing COMPARE_RUN (see check 7). Fix for slice 6: approve() should require a comparison tied to its own COMPARE_RUN seq and recompute outputHash against the ledger.

LOW-3. Option reads outside the try can throw raw errors. `runPipeline(1,1,1, revokedProxy)` throws a raw TypeError, and `{ get ledger(){ throw new Error('z') } }` rethrows that Error. Nothing is appended. The code reads `opts?.ledger, opts?.at, opts?.halt` bare. Fix: wrap the three reads in try/catch and throw Refusal NOT_A_LEDGER.

LOW-4. INPUT_NOT_HASHABLE can come mid-run with no HALTED. The recheck inside `check()` calls inputsHashOf again. If a halt function revokes a Proxy or otherwise makes the view fail (I revoked the rfq Proxy during halt('cost')), the Refusal propagates after two checkpoints and no HALTED is written. The spec only places INPUT_NOT_HASHABLE after halt('ingest'). Result is a named Refusal and an incomplete run (the stated "incomplete run" reading rule covers it). Fix: catch it inside `check()` and return 'INPUTS_CHANGED'.

LOW-5. Proxy `get` traps do run during hashing. Accessor getters never ran (0 runs in the view-only mode, including accessor array elements), but `x.length` on a Proxy array fires its `get` trap (4 trap runs in my probe). Not a getter in the spec sense; a throwing trap becomes INPUT_NOT_HASHABLE. Fix: read length from `Object.getOwnPropertyDescriptor(x, 'length').value`.

LOW-6. The input view is lossy in a few places, so different inputs can share a hash. Confirmed same inputsHash for: -0 vs 0; two different Dates; two different functions; an own symbol key vs none; data nested deeper than 30 levels that differs; shared (non-cyclic) references vs equal copies. compare() does not read these (structuredClone copies Dates and drops functions and symbol keys), so no number changes. Different (good): `{"~":1}` vs tag, key `~~` vs `~`, `~u:d800` real key vs a lone surrogate key, a string tagged `~` vs real tag objects, NaN vs the string "NaN", hole vs undefined vs accessor, hidden vs absent vs enumerable, Map vs plain object, cycle vs tag, own `__proto__` key vs absent, boxed String vs string (26 pairs, 5 collisions, none in the key-collision class the "~" rule was built to stop). Fix: none needed now; list in LIMITS.md.

LOW-7. Untracked Lakshya_Jain_Resume_Base_Dec2026.pdf is still in the repo folder and not git-ignored (`git check-ignore -v` returned nothing, `git status --short` shows `??`). Not staged (`git diff --cached --name-only` empty). Carried from slice 3 LOW-4 and the accepted slice 1 exception. I did not open it. Fix: add `*.pdf` to .gitignore.

Info. Slow but bounded: 200,000 quotes took 2.9 s, the only run over 2 s (the 1,000,000-value cap holds; 1,000,001 values, a 2^32-1 sparse array, a 1e7 sparse array, 1.1M keys and a 2^22 shared DAG each gave INPUT_NOT_HASHABLE). Direct `compare()` on a 2^32-1 sparse `quotes` array runs out of memory (pre-existing; the pipeline refuses it first). Global tampering (a halt function replacing `String.prototype.isWellFormed` or similar) is out of scope: same-realm code is trusted.

## Checks, with evidence

1. Secrets. Command: `grep -nIiE "(api[_-]?key|secret|token|passw(or)?d|bearer|BEGIN [A-Z ]*PRIVATE|sk-[A-Za-z0-9]{10,}|ghp_|AKIA)"` over every changed or new file (list in the sweep script). Result: prose only (PROJECT_MEMORY.md lines 20, 76, 80, 84, 85 and spec lines 88, 161: "design tokens", "no secrets in the repo", the names VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID). No values. `git ls-files | grep -iE "\.env|\.pem|\.key"` returned nothing. `.gitignore` has `.env*`, `.vercel`, PRIVATE_NOTES.md. PASS.
2. Data. The new files use the seed (quotes A to D, supplier labels from data/seed.json) and made-up ids. Email and phone regex over all changed and new files: no hits. The golden file evals/pipeline-golden.mjs holds only hashes and seed-derived values. PASS.
3. Runtime. Command: `grep -rnE "https?://|eval\(|new Function|import\(|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|innerHTML|document\.write|Math\.random|Date\.now|new Date|Date\(|crypto|process\.env|localStorage|require\(|from 'node:" src` returned nothing (rc 1). E6.10 (evals/cases.mjs:409 to 417) scans the engine for `Date.now`, `new Date`, `performance.now`, `Math.random`, `crypto.` and any non-relative import, and it passes in the harness below. External URLs in changed files: `grep -noE "https?://..."` returned none. `git diff main --stat -- public data scripts .github vercel.json .gitignore` is empty. `at` is caller text checked by `validAt`; the engine reads no clock. evals/pipeline-golden.mjs imports `node:crypto` and evals/run.mjs imports `node:child_process` (git hash); both are harness-only and not shipped. PASS.
4. Input handling. Nothing in this diff touches the DOM or writes CSV (carried duties: slice 5 textContent for ids, slice 6 CSV formula escape, from slice 2 LOW-3 and slice 3 LOW-2). New ledger payloads are closed: STAGE_CHECKPOINT `{stage, inHash, outHash}` with stage in STAGES and 64-hex hashes, HALTED `{stage, reasonCode}` with `[A-Z_]{1,40}`. A halt returning `bad code`, a String object, a Promise, undefined or a non-function halt all became HALT_CHECK_FAILED, never a stored free string. PASS.
5. Dependencies. `git diff main --stat -- package.json` is empty; package.json has no dependencies or devDependencies; no lockfile and no node_modules. Nothing to audit (`npm audit` not applicable). PASS.
6. Trademark and honesty. No image, logo or ico file in `git diff main --name-only`; public/ untouched, so the banner is unchanged from the earlier slices. package.json still says "Concept prototype by Lakshya Jain. Synthetic data." No claim of use by Slip was added. PASS.
7. Human gate (attack results below). No new path into APPROVED: `git diff main -- src/engine/index.mjs` leaves approve() and exportCsv() untouched, and approve still ends in NotImplemented. A halted result and the `{halted:false, output}` wrapper both give NOT_A_COMPARISON from approve(). `exportCsv(output)` gives NOT_APPROVED. PASS.

## Halt function attacks (caller code between stages)

Script: scratchpad t.mjs.

| Attack | Result |
| --- | --- |
| halt receives what | one string argument (stage), `this` undefined; no engine object reachable |
| mutate quote price in halt('cost') | halted at cost, INPUTS_CHANGED, 2 checkpoints then HALTED |
| mutate rfq.needBy in halt('rank') | halted at rank, INPUTS_CHANGED |
| mutate in halt('ingest') (before the hash) | accepted; the hash is taken after, so it covers the mutated data |
| mutate then restore in one call | accepted, same data (harmless) |
| halt appends HALTED itself | LEDGER_CHANGED, then the engine's own HALTED |
| halt appends a forged COMPARE_RUN | LEDGER_CHANGED; the forged event stays in the ledger (LOW-2) |
| halt calls runPipeline on the same ledger | inner run halts ingest HALT_CHECK_FAILED (no function), outer gets LEDGER_CHANGED |
| halt calls runPipeline on another ledger | allowed; that run is separate and complete |
| halt throws, returns lowercase, undefined, String object, async function, object as halt, null as halt | HALT_CHECK_FAILED each, at ingest |
| halt returns LEDGER_CHANGED itself | recorded as a normal reason (not an engine claim) |
| halt stops each of the four stages | HALTED with the stage name; completed lists earlier stages only |
| `halted.output` | undefined; result and `completed` are frozen |
| revoke Proxy in halt('cost') | Refusal INPUT_NOT_HASHABLE, no HALTED (LOW-4) |
| `at` as String object, as object with toString, earlier than last event | BAD_TIME before any append |
| `at` getter | read once |
| fake ledger object, options array, string, undefined | NOT_A_LEDGER |
| ledger full mid-run (9,998 events then a run) | Refusal LEDGER_FULL, ledger stayed at 10,000, nothing returned |
| two runs on one ledger | 10 events, equal inputsHash, ledger verifies |

Could runPipeline return output without a stored COMPARE_RUN? No. The only `return` of an output follows `ledger.append('COMPARE_RUN', ...)`, and append throws on refusal. One note: `COMPARISONS.add(out)` runs in rankStage before the rank checkpoint, so when an append refuses, a branded output exists but nothing returns it, so no caller can hold it.

## inputsHashOf fuzz

Hand cases (scripts fz.mjs, h.mjs, e.mjs): 57 inputs through runPipeline. Returned 37, Refusal 15 (14 INPUT_NOT_HASHABLE and 1 NOT_RECORDABLE for a lone-surrogate quote id), raw errors 5. All 5 raw errors are `TypeError: quotes is not iterable` (null, undefined, number, `{length:2}`, `{}`), thrown by validate after the ingest checkpoint: the stated stage crash. Zero RangeError, zero hang.

Covered: Proxies with throwing `ownKeys`, `getOwnPropertyDescriptor`, `getPrototypeOf` and `get` traps; revoked Proxies (object, array, quote); empty-handler Proxies; nesting of 100,000 levels (object and array, returned via the "too-deep" tag); cycles in object and array; `new Array(2**32-1)`, an array with index 1e9, `new Array(1e7)`; getters on rfq, quote, assumptions and array elements; symbol keys; JSON-parsed `__proto__` keys; keys `~`, `~~`, `~u:d800` and a real lone-surrogate key; lone surrogates in key, value and id; BigInt, Symbol, function values; Date, Map, Set, class instance, typed array of 1e6, boxed String, null-prototype object, Array subclass, frozen inputs.

Random fuzz (script rf.mjs, seeded, 4,000 inputs per mode, a hostile value injected into rfq, quotes, assumptions or one quote):

| Mode | Returned or halted | INPUT_NOT_HASHABLE | Raw error | Over 2 s |
| --- | --- | --- | --- | --- |
| View only (halt at validate, so only the fingerprint runs) | 3,485 | 515 | 0 | 0 |
| Full run | 3,082 | 517 | 401 (397 non-iterable quotes, 4 getter throws) | 0 |

Accessor getter runs inside the fingerprint: 0 (accessor on an rfq key and on an array element, halted at validate). Getters run only in the stage code after that (stated limit): 1 run in a full run. Proxy trap runs: LOW-5.

## Non-Refusal errors that escape runPipeline

Checked with e.mjs, comparing direct `compare()` against the pipeline on the same bad input.

| Input | compare() | runPipeline | Events left |
| --- | --- | --- | --- |
| hole in priceBreaks (P1) | TypeError | same TypeError | 1 |
| inherited required field (P2) | RangeError | same RangeError | 2 |
| required field getter that throws | RangeError | same error | 1 |
| non-iterable quotes | TypeError | same TypeError (random fuzz, 397) | 1 |
| revoked quote Proxy | TypeError | Refusal INPUT_NOT_HASHABLE (earlier, named) | 0 |
| function, Symbol, BigInt, cycle, 100,000-deep value inside a quote | ok | ok | 5 |
| null rfq, string rfq, null or array assumptions | ok | ok | 5 |

So the only escapes are the stated P1, P2, non-iterable quotes and a throwing getter in stage code, each leaving an incomplete run with the same error as compare(), plus LOW-3 (hostile `options`).

## Ledger format

Command: run on the seed, `L.toJsonl()`. Full run is exactly 5 lines: STAGE_CHECKPOINT ingest, validate, cost, rank, then COMPARE_RUN, all `"v":1`, hash chain intact, `verifyJsonl` returned `{"ok":true,"length":5,"head":"d2dbb2d4..."}`. Chain links hold: ingest inHash equals outHash equals COMPARE_RUN inputsHash (`ad91a548...`), each later inHash equals the previous outHash, rank outHash equals COMPARE_RUN outputHash (`71843156...`). Halted run (halt at cost with `NEEDS_HUMAN`): last line is `HALTED {reasonCode, stage}`, `verifyJsonl(text, head)` ok with length 3. Payload keys are only the closed sets; `rankedIds` are quote ids already in the output; `flagCount` is a count. Nothing private or free-text is recorded. `ENTRY_KEYS` unchanged. PASS.

## Privacy sweep

Terms taken from PRIVATE_NOTES.md (names of the sourcing lead, the planned send date, call phrases and the posting source); the pattern lives in the scratchpad script sweep.sh and is not repeated here. The only match was a false positive: a private time-like term occurring inside ISO timestamps in evals/results/history.csv (checked over all 15 changed or new files and every other non-ignored file except the PDF). No private term in any added line of `git diff main`. PROJECT_MEMORY.md line 63 refers to an earlier leak only as "an internal product term" without repeating it. The resume PDF is not staged and not tracked (`git ls-files | grep -i pdf` empty); see LOW-7. The contact is "the sourcing lead" everywhere I looked. PASS.

## Em-dashes

Perl check for U+2014, U+2013, `&mdash;`, `&ndash;` in all 15 changed or new files: 0 in each. PASS.

## Frozen paths

specs/ changes are the approved slice 4 rules (spec section 11, "1a 2a 3a 4a" and "Yes, add them"). data/seed.json untouched. evals/floors.json: E1 to E6 floor, baseline and gating values identical to main (only reformatted); E7 added at floor 8, baseline 0, gating false (flips after the audit, as the spec says). No floor lowered. PASS.

## Harness (run by me this session, `npm run evals`)

```
generator check: seed matches planted data, answer key is current

Eval harness

Decision date: 2026-12-21 (from data/seed.json)
Harness check: ok every case belongs to a set in evals/floors.json
Harness check: ok evals/exact.mjs selfTest against the E1 hand calcs
Harness check: ok data/answer-key.json matches the E1 literals in evals/cases.mjs
Harness check: ok every E1 to E4 case gives the same result on both paths
Harness check: ok pipeline output equals compare() output byte for byte

Set  Name            Direct  Pipeline  Floor  Baseline  Gating  Status
E1   Golden math     15/15   15/15     15     15        yes     GREEN
E2   Traps           15/15   15/15     15     15        yes     GREEN
E3   Properties      8/8     8/8       8      8         yes     GREEN
E4   Ranking         5/5     5/5       5      5         yes     GREEN
E5   UI and exits    0/6     -         6      0         no      RED
E6   Ledger          10/10   -         10     10        yes     GREEN
E7   Pipeline        8/8     -         8      0         no      GREEN

Cases that reached the pipeline: 43 of 43

Failing cases (6): E5.1 to E5.6 (TODO, UI slices 5 and 6)

Gate: PASS (0 gating set(s) below floor)
```

E5 red is expected (UI not built).

---

## Builder response (2026-12-18)

- LOW-3: fixed. The three option reads are in one try; a throwing getter or revoked Proxy on options refuses NOT_A_LEDGER before any append (checked in this session).
- LOW-4: fixed. Inside the B1 check, inputs that can no longer be fingerprinted count as changed: HALTED with INPUTS_CHANGED is written (checked with a Proxy revoked before cost).
- LOW-5: fixed. Array length in the input view is read through its descriptor, so a Proxy get trap is not run for length (0 trap runs in this session's check).
- LOW-1 and LOW-6: not changed in code. Both are fingerprint limits (Proxy get traps, and inputs compare() never reads mapping to one hash). They are queued for LIMITS.md at slice 7; Lakshya approved adding it to the stated limit ("Yes, add it", 2026-12-18); it is now in spec section 11.
- LOW-2: by design until slice 6; carried with reliability slice-3 W1 (approve() must require a ledger COMPARE_RUN whose outputHash matches).
- LOW-7: not changed. Lakshya decided on 2026-12-18 ("Don't add resume") that .gitignore stays as it is; the PDF is never staged and the staged list is checked for any .pdf before each commit.
- Harness after the fixes: reviews/audit/slice-4-evals.txt (gate PASS, exit 0).
