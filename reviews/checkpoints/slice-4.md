# Checkpoint: slice 4

Written by build-interviewer (model: sonnet, as set by the builder), 2026-12-18. Status: answered 2026-12-18 (section 5). The builder does not start any MUST ANSWER item until the Answers section at the bottom is filled in.

Read for this checkpoint: CLAUDE.md, PROJECT_MEMORY.md, spec sections 9, 11 (slice 0 to 3 rules and the ledger format detail), 11b and 12, specs/evals-and-harness.md, evals/CASES.md (headings and E6), evals/floors.json, evals/run.mjs, src/engine/index.mjs (compare, quoteFlags, ranking, approve and exportCsv refusals, SCHEMAS, canonicalJson, sha256Hex, createLedger, verifyJsonl), reviews/checkpoints/slice-3.md, reviews/reliability/slice-3.md (5.2 notes, section 6) and reviews/audit/slice-3.md, research/. I did not run the harness or any code. Where I name a number from the code (for example the 1,000 cap) I read it in the files above.

## 1. What this slice will build (confirm this is what you want)
Slice 4 splits compare() into four named steps (ingest, validate, cost, rank) and adds `runPipeline(rfq, quotes, assumptions, options)`, which runs the same four steps while writing one STAGE_CHECKPOINT event per step into the ledger, then one COMPARE_RUN event, and hands back the same compare() output only after the last event is recorded. Before each step the pipeline asks a caller-supplied halt check; if it says stop, the pipeline records a HALTED event and returns a "halted" result that has no ranking and cannot be approved, and a halted run is not resumed, it is started again from the first step. The test harness then runs every existing case (E1 to E4) twice, once through compare() directly and once through the pipeline, prints both scores in the table, and fails the gate if they differ, and a new eval set E7 (pipeline) covers the events, the halt switch and the case where the ledger refuses an append. No number, rank or flag changes, compare() keeps its three-argument signature, and approve() and exportCsv() stay as they are.

## 2. Questions for Lakshya (4 MUST ANSWER, most important first)

### Q1. MUST ANSWER: the four stages, and how compare() and the pipeline relate
- Question: Do the stages become the real building blocks (compare() is the four steps in a row, the pipeline is the same four steps with checkpoints), or is the pipeline a wrapper that calls compare() and records around it?
- Why it matters: "Identical scores on both paths" means little if the pipeline calls compare() as one block; the stages would be labels, not steps, and a halt between validate and cost would be fake. Making the steps real edits the body of compare(), which every E1 to E4 case exercises. The exported names are public.
- What each stage takes and returns (public view is what gets hashed; the next step also gets the internal exact-integer values it needs, which are never put in the ledger):

| Stage | Takes | Returns |
| --- | --- | --- |
| ingest | rfq, quotes, assumptions as given | the same three objects (not copied, not changed) plus `inputsHash`, the hash of their canonical form (see Q2) |
| validate | ingest output | per quote: valid (with the normalized quote) or abstained with `needs`; the id checks (missing, duplicate, `_rfq`) happen here; abstained quotes get their NEEDS INPUT flag here |
| cost | valid quotes | per valid quote: the full landed cost output (10 lines, formulas, provenance) plus the exact values ranking needs |
| rank | cost output | landed rank, sticker rank, `ranked` order, the per-quote and RFQ-level flags and notes, then the frozen, branded compare() output |

  Flags are built in the rank stage (they read the cost numbers and change none). Review and export are slices 5 and 6 and are not stages yet.
- Options:
  - (a) Stages are real: four internal functions, `compare()` is `rank(cost(validate(ingest(...))))` with no ledger, and `runPipeline()` calls the same four functions with a checkpoint after each. Exports added: `runPipeline` and a `STAGES` list. The four stage functions stay internal.
  - (b) Pipeline wraps compare(): compare() untouched. Smallest change, but the stage hashes would have to be rebuilt afterwards from compare()'s output, so a halt before "cost" could not actually stop anything.
  - (c) Real stages and also export each stage function so the page can step through them. More public surface now, and slice 5 has not asked for it.
- Recommendation: (a). Proof that nothing moved: before editing, the builder records the `outputHash` of compare() on the seed and on the 500 E3 random quotes, and after the refactor the same hashes must come out. That hash list goes in the build review. If one differs, the refactor is reverted, not patched.

### Q2. MUST ANSWER: what the new ledger events contain, when they are written, and what the hashes cover
- Question: Do we freeze these payloads and this timing?
- Why it matters: Event type names and payload fields are exported and downloaded, and slice 3 froze the rule that a log cannot be rewritten. This is the one-way door of slice 4.
- Proposal (option a):

| Type | Fields (closed, all required) | Meaning |
| --- | --- | --- |
| STAGE_CHECKPOINT | `stage` (one of ingest, validate, cost, rank), `inHash` (hash64), `outHash` (hash64) | the stage finished; `inHash` is the hash of what it took, `outHash` of what it returned |
| HALTED | `stage` (the stage that was about to run, one of the same four), `reasonCode` (1 to 40 capital letters or underscores) | the run stopped before that stage and ran nothing from it on |
| COMPARE_RUN | unchanged from slice 3: `inputsHash`, `outputHash`, `rankedIds`, `flagCount` | the run completed and the output was released |

  - Chain of hashes: ingest `inHash` = `inputsHash`; each later `inHash` equals the previous `outHash`; rank `outHash` = COMPARE_RUN `outputHash`. A reader can follow one run from inputs to output with no gap.
  - Timing: one STAGE_CHECKPOINT per stage, written after the stage has computed its result in a local variable and before that result is passed on. That is record before act: the next stage and the caller get nothing until the event is in the ledger. COMPARE_RUN is the last append of a completed run, written before the output is returned. A completed run is exactly 5 events (4 checkpoints and COMPARE_RUN). A halted run is its completed checkpoints plus one HALTED, and never a COMPARE_RUN.
  - COMPARE_RUN fields: `rankedIds` in rank order (landed rank, then id), cap 1,000 (confirmed here; the code already has 1,000, and no run in this project has more than a handful of quotes). `flagCount` = the total number of flag entries across every quote and the RFQ-level list, including NEEDS INPUT. `inputsHash` and `outputHash` are `sha256Hex(canonicalJson(...))`.
  - What `inputsHash` covers: `{ rfq, quotes, assumptions }`. The direct path accepts input the canonical form refuses (a missing value held as `undefined`, a function, NaN, a cyclic object; spec section 11 says such a quote abstains with "quote"). If the pipeline refused them the two paths would disagree. So the hash is taken over a data view where a non-data value is replaced by a fixed tag naming its kind (for example `{"~":"undefined"}`), only for hashing, never for computing. Limit stated plainly: the hash is a fingerprint of the input, and two inputs that differ only in a non-data value of the same kind hash the same.
  - Ledger format change: SCHEMAS gets two entries (additive). Spec section 11 gets one block with the table above, replacing the slice 3 sentence "slice 4 adds STAGE_CHECKPOINT and HALTED". `v` stays 1 and no earlier hash changes (E6.3's golden head still holds). Plain consequence: a slice 4 log contains types that a slice 3 verifier rejects with BAD_TYPE, so use the current verifier.
- Other options: (b) two events per stage (one "starting", one "done"): shows a stage that crashed, but doubles the log (9 events per run) and a stage here is pure code that cannot crash halfway. (c) one event for the whole run only: loses the per-stage hashes the spec asks for.
- Recommendation: (a).

### Q3. MUST ANSWER: the halt switch and the shape of `runPipeline`
- Question: Who can stop a run, when is it checked, what comes back, and can it resume?
- Why it matters: `runPipeline`'s arguments and return value are public; slice 5 (page) and slice 6 (approve) are written against them.
- Proposal (option a):
  - Signature: `runPipeline(rfq, quotes, assumptions, { ledger, at, halt })`. `ledger` must be a real ledger from createLedger(). `at` is one caller-supplied UTC time (`YYYY-MM-DDTHH:MM:SSZ`) used for every event of the run (equal times are allowed by slice 3, and a run takes milliseconds). The engine never reads the clock. `halt` is optional, a function `(nextStage) => null or a reasonCode string`, called before each of the four stages. The page's future Stop button, or a rule, supplies it.
  - Checked before every stage, including the first. If it returns a code, the pipeline appends HALTED (stage, reasonCode) and returns `{ halted: true, stage, reasonCode, completed: [stage names] }`, frozen. There is no `ranked`, no `results`, nothing partial. It is not a compare() output, so `approve()` refuses it with NOT_A_COMPARISON (a case proves this).
  - A halt function that throws, or returns anything other than null or a valid code, counts as a halt with reasonCode HALT_CHECK_FAILED (fail closed, never run on).
  - A completed run returns `{ halted: false, output }` where `output` is the same frozen, branded compare() output.
  - Resume: no. A halted run is over. To continue, call `runPipeline` again from the start with a fresh halt check; it records a new run (new checkpoints). Stages are pure and take milliseconds, so resuming would add state and a new way to be wrong for no gain. The log shows the halted run and the later run side by side.
  - Honest limit: the engine is synchronous, so a person clicking Stop cannot interrupt a running pipeline between stages; the function is read at stage boundaries, and a flag set by a click before the run is seen at the first boundary. A stepwise run (the page asks for one stage at a time) is possible later without changing the events.
- Other options: (b) a switch object with `trip()` and a one-way latch: nicer to hand to the page, but one more exported object with hidden state, and no better at stopping a synchronous run. (c) a stepper object (`step()`, `halt()`): only needed if the page must show stages one at a time; more API now, and slice 5 has not asked for it.
- Recommendation: (a).

### Q4. MUST ANSWER: new eval set E7, the two-path harness table, and edits to frozen files
- Question: Approve a new set E7 "Pipeline" with 8 cases, floor 8, seen red first, gating only after the activity-auditor passes; and approve that the harness runs E1 to E4 through both paths and prints both scores?
- Why it matters: evals/CASES.md, floors.json and specs/evals-and-harness.md are frozen. Spec section 9 and phase 8 say "identical scores on both paths"; this is how it is measured.
- How the dual path works: run.mjs builds a second engine for the cases: the real engine with only `compare` replaced by a version that makes a fresh ledger, calls `runPipeline` with a fixed time and returns `output` (it throws if the run halted or was refused, so the case fails visibly). Each of the 52 E1 to E4 cases runs once on each engine. Two additions to the printed table: a `Direct` and a `Pipeline` score per set, and a line "cases that reached the pipeline: N of 52". That second line matters: cases that call landedCost or validateQuote directly do not go through compare(), so they score the same on both paths trivially, and the table must not let a reader think all 52 were piped. A harness check fails the gate if any case passes on one path and fails on the other. Floors apply to both paths. E6 (ledger only) and later E5 (page) run once.
- Proposed E7 cases:
  1. E7.1 Same output: `compare()` and the pipeline output are deep-equal and have the same `outputHash` on the seed and on the 500 E3-style random RFQs, including the abstain cases.
  2. E7.2 Normal run events: exactly 5 events in order (4 checkpoints, COMPARE_RUN); the hash chain of section Q2 holds; `rankedIds` equals the ranked ids; `flagCount` matches; the ledger verifies; the three hashes for the seed run equal values from an independent script (`evals/pipeline-golden.mjs`, node:crypto only, its own sorted-key writer, no import from src/).
  3. E7.3 Halt before each stage (4 sub-checks): a code from the halt check at ingest, validate, cost and rank gives no ranking in the result, `approve()` refuses it, the log has the completed checkpoints plus one HALTED with the right stage and code and no COMPARE_RUN, and a throwing halt check halts with HALT_CHECK_FAILED.
  4. E7.4 Ledger refuses mid-pipeline: for each of the 5 append positions, a ledger pre-filled so that append fails there (LEDGER_FULL) gives a Refusal, no output, no new event after the refusal, and the earlier events still verify.
  5. E7.5 Time: the same inputs and the same `at` on two fresh ledgers give the same head; a bad `at`, or one earlier than the last event, is refused before any stage runs and the ledger is unchanged; the source has no clock call.
  6. E7.6 Inputs are not touched: a deep copy of the inputs equals the inputs after a run, a halted run and a refused run; an input the direct path abstains on (a function value, `undefined`) gives the same abstention through the pipeline and a fixed `inputsHash`.
  7. E7.7 Closed schemas: STAGE_CHECKPOINT and HALTED refuse an unknown stage, a missing or extra field, a bad hash and a bad reason code with the named Refusal and leave the ledger unchanged; the slice 3 golden head (E6.3) is unchanged.
  8. E7.8 Tamper: change one hash in a checkpoint of a pipeline log and `verifyJsonl` names that line (BAD_HASH); delete the COMPARE_RUN line from the end and it passes without the head and fails with it (the known limit, shown by test). A 41-character quote id (the ledger accepts 40) gives a direct result but a pipeline refusal, because COMPARE_RUN cannot record it, and the case documents that on purpose.
- Floors: `floors.json` gets `"E7": { "name": "Pipeline", "floor": 8, "baseline": 0, "gating": false, "slice": 4 }`, set to gating after PASS. E1 floor 15, E2 15, E3 8, E4 5 stay, now measured on both paths. Rows for E7 go into both set tables of specs/evals-and-harness.md and the E7 list into evals/CASES.md. The line in section 4 of the evals spec ("prints a table: set, passed / total, floor...") gains the two-path scores; that is an edit of frozen text and needs your OK here.
- Recommendation: approve as listed. The builder writes none of this into CASES.md, cases.mjs, floors.json or the evals spec until you answer. history.csv keeps one column per set and records the lower of the two paths; latest.json holds both.

## Reversible defaults (proceeding with these unless you say otherwise)

| Item | Default | Real practice (UNVERIFIED unless noted) | Why reversible |
| --- | --- | --- | --- |
| Ledger refuses an append mid-run | The stage result stays in a local variable until its checkpoint is appended. If the append throws its Refusal (LEDGER_FULL, BAD_TIME, BAD_PAYLOAD), `runPipeline` lets it propagate: no output, no further stage, no HALTED event (the ledger just refused to write, so a HALTED could not be written either). The checkpoints already written stay, because those stages did finish. A run with checkpoints and neither COMPARE_RUN nor HALTED is therefore an incomplete run; the log cannot name the cause, and the caller sees the Refusal. | Write-ahead logs act only after the record is durable. | Error handling only |
| Time per run | One `at` for the whole run, checked before the first stage. | Batch jobs stamp one run time. | Argument only |
| Where hashes come from | `outHash` of validate and cost cover the public data (ids, needs, line items), not the internal exact integers (BigInt is refused by canonicalJson). Ingest, rank and COMPARE_RUN hashes cover the full inputs and the full output. | A checkpoint hash points at what a reviewer can see. | Hash content only |
| Ids the ledger cannot record | A ranked id over 40 characters, or more than 1,000 ranked quotes, makes COMPARE_RUN refuse (BAD_PAYLOAD) and the pipeline returns nothing, though compare() would. Documented by E7.8. | Reject at the boundary what the record cannot hold. | Constants |
| compare() writes no ledger events | The direct path has no ledger argument and records nothing. Only the pipeline writes. | Pure function stays pure. | Wiring |
| E6 and E5 run once | E6 (ledger) and E5 (page, later) run on one path. | Not applicable | Harness detail |
| history.csv and latest.json | history.csv keeps its per-set columns and gets E7 through the slice 3 header fix; latest.json lists both path results per case. | Not applicable | Output detail |
| Carried items | Slice 6: E2.4 needs a ledger (reliability slice-3 W1), reviewer invisible characters (security slice-3 LOW-1). Slice 5: textContent for every engine string, try/catch around compare(). Not touched here. | Not applicable | Already planned |
| Docs edits (after your answers) | Spec section 11 gets one block (Q1 to Q3); CASES.md gets the E7 list; floors.json gets E7; specs/evals-and-harness.md gets the E7 rows and the two-path wording (Q4); PROJECT_MEMORY.md gets the decisions. LIMITS.md notes for slice 7: an incomplete run is visible only as a missing COMPARE_RUN, a halted run cannot be resumed, input hashes are fingerprints for non-data values. | Not applicable | Text only |

## 3. Ideas (3 maximum, none built unless you say so; a new case in a frozen set needs your OK)

### Idea 1. Opt-in halt rule: stop before ranking when fewer than two quotes are rankable
- The idea: a ready-made halt check the page can switch on. After the validate stage, if no quote or only one quote can be ranked, the run stops with reasonCode `TOO_FEW_QUOTES` instead of showing a "ranking" of one. Off by default so the two paths stay identical.
- Evidence it fits his flow: spec section 6 already flags SINGLE VALID QUOTE and NO VALID QUOTE, and the autonomy table says a quote with a missing input is "informs only" (abstention beats a defended guess). I have no call quote for it and will not invent one.
- Cost: about 2 hours (one function and its test, no change to compare()).
- Eval case it needs: E7.9: the seed with three of four quotes missing a required input halts at validate with TOO_FEW_QUOTES, gives no ranking and logs HALTED; the default (no rule) still returns the single-quote output with its flag. E7 floor 8 rises to 9.

### Idea 2. Run summary line built from the stage events
- The idea: the engine builds one plain sentence per run from the checkpoint data, for the page and the printable summary: "4 quotes in, 1 needs input, 3 ranked, 5 flags, ledger event 12 to 16". The sourcing lead sees how many quotes were dropped before ranking without opening the ledger.
- Evidence: spec section 12 phases 9 and 10 (flags grouped by cause, nothing changes without an event); research/existing-tools.md line 180 notes that NetSuite shows these elements as text, so a visible stage count is something it does not give. No call quote used.
- Cost: about 1.5 hours now (text builder and its case), the display is slice 5.
- Eval case it needs: E7.10: the summary for the seed run reads exactly the expected text, built from engine numbers only, and changes when one quote is made to abstain.

### Idea 3. Re-check a run: recompute and compare against the log
- The idea: `recheckRun(rfq, quotes, assumptions, entries)` reruns the four stages on the given inputs and says whether every hash in the logged checkpoints and COMPARE_RUN matches. A reader who holds a downloaded log and the inputs can confirm the numbers were not changed after the run. It is the slice 3 replay idea (Idea 3) cut to what slice 4 can support, with no new event type.
- Evidence: spec section 12 phase 10 (nothing changes without an event) and phase 11 (rows re-verified against the approved record); the autonomy table says the sourcing lead owns the award, so a check he can run himself fits.
- Cost: about 3 hours.
- Eval case it needs: E7.11: the seed run re-checks ok; change one quote price by one cent and the re-check names the first stage whose hash differs (ingest).

## 4. Questions for the other agents

For reliability-architect (before code):
1. Hash views: confirm that hashing the public data of validate and cost (not the BigInt internals) is enough for "a reader can follow one run", and that tagging non-data values for the input hash (Q2) does not let two different inputs collide in a way that matters. Is a tag object such as `{"~":"undefined"}` safe, or should the tag be a string that cannot appear in data?
2. Incomplete runs: with the default for a refused append, a run that stops between checkpoints leaves no HALTED. Is that acceptable for v1, or does the additive ACT_FAILED type from your slice 3 item 6.4 belong in slice 4? I lean no (a refused ledger cannot record it anyway).
3. The 5-position LEDGER_FULL test needs five ledgers filled to 9,995 to 9,999 events. Is that inside the 10-second harness budget, or should the cap be injectable for tests? Injecting it changes createLedger's frozen signature, so I did not propose it.
4. A halt function that throws counts as HALT_CHECK_FAILED. Any case where fail closed is wrong?
5. Does the refactor in Q1 (a) change anything in output key order or prototype (`Object.create(null)` maps) that canonicalJson or deepFreeze would see differently?

For security-reviewer (at the diff review): inputs with getters, Proxies or prototype keys reaching the input hash (they are read once for hashing and again by the stages; can a getter return different values and make `inputsHash` describe other data than was computed?); a halt function that mutates the inputs or the ledger; reason codes; that no stage or hash step reads the clock or randomness.

For activity-auditor: please check that the `outputHash` list of compare() before and after the refactor is in the review and identical, that E7 is shown red before code and green after, that E7.2's golden script has no import from src/, that the table shows Direct and Pipeline columns and the "reached the pipeline" count, that E7 is reported gating only after PASS, and that approve(), exportCsv(), createLedger() and the frozen cases in evals/cases.mjs are unchanged in the diff.

## 5. Answers (Lakshya fills in)

Date: 2026-12-18. Lakshya: "1a 2a 3a 4a".

- Q1 stages and compare() relation (a / b / c): (a).
- Q2 STAGE_CHECKPOINT, HALTED and COMPARE_RUN, timing, input hash view (a / b / c, anything to add or drop): (a), as listed.
- Q3 `runPipeline` signature, halt check, halted result, no resume (a / b / c): (a).
- Q4 E7 set with 8 cases, floor 8, two-path table, frozen-file edits (approve as listed, change, or no): (a), approved as listed.
- Reversible defaults: any to change? none raised; accepted as listed.
- Ideas 1 to 3: later, no, or build at slice __: not chosen; not built.

## Build notes (builder choices beyond the approved text, 2026-12-18)

None of these changes a number or a frozen case. Each is listed so the audit can check it.
1. If a halt check returns a code and also changed the ledger or the inputs, LEDGER_CHANGED or INPUTS_CHANGED is recorded instead of the returned code (the change is the more serious fact).
2. Only a missing halt (undefined) means "no halt checks". halt: null, or any other non-function, halts at ingest with HALT_CHECK_FAILED (fail closed, reliability 5.1 item 4).
3. The B1 ledger-head and inputs-hash checks run only after a halt call, so a run without a halt function hashes the inputs once.
4. Input view: an object at view depth 30 or more becomes the too-deep tag, which keeps every view inside canonicalJson's depth cap of 32. Holes and accessors count toward the 1,000,000-value cap.
5. E7.1 also pins the order-sensitive hash of compare() output on the mixed list, taken from the slice 3 engine before the refactor (926c46ca...). Both paths now share the stages, so without it a key-order slip in the rank stage changes both paths at once and nothing catches it (mutation M1 in the build review).
6. E7.7 does not repeat E6.3's golden head check; E6.3 still gates it.
7. The harness adapter calls compare() and then runPipeline() on the same arguments (no copy); E7.6 shows neither changes its inputs.
8. Proof of byte-identical output (reliability M1): four values per input (canonical hash, JSON text hash, null-prototype paths, frozen and branded) on the seed, 500, 200 and 60 generated quotes, the mixed list and a missing date, plus two error messages, were equal before and after the refactor.
9. After the security review: option reads are wrapped (NOT_A_LEDGER on a throwing options object), an input that becomes unhashable during a halt check counts as INPUTS_CHANGED, and array length is read by descriptor (security slice-4 LOW-3, LOW-4, LOW-5).

## Ideas logged during the build (not built)

- Carried: E2.12 USMCA half (checkpoint slice-2), slice 3 ideas 1 to 3 (not chosen), E2.4 ledger change at slice 6 (reliability slice-3 W1), reviewer invisible characters (security slice-3 LOW-1).
