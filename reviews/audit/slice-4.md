# Activity audit: slice 4 (model: opus)

Auditor: activity-auditor, 2026-12-18. Branch slice-4, uncommitted against main c373257. I changed no file except this one. Scratch work (old and new engine copies, a repo copy for mutations, probe scripts) is in my session scratchpad. The scratch repo copy has no .git, no PDF and no private notes. After all runs, `shasum` of the repo engine and of my scratch copy of it both read 97bb2b1e1449e9a5a19756a5cb63607aa6c83f92.

## Verdict: FAIL

One-line reason: a spec section 11 rule written into the ledger ("flagCount counts every flag entry including NEEDS INPUT and RFQ flags") has no case that catches a break. My mutation that drops the RFQ flags from flagCount leaves E7 at 8/8. Three security fixes and one builder choice also survive mutation. Everything else checks out and the fix is small. Redo: the builder (see note N1).

## 1. Attendance

| Agent due at slice 4 (docs/PROJECT_STRUCTURE.md) | File | Present |
| --- | --- | --- |
| tools-researcher, skills-advisor | research/ (kickoff only, slice 0) | yes, not due again |
| build-interviewer | reviews/checkpoints/slice-4.md | yes; Answers filled ("1a 2a 3a 4a"); Build notes 1 to 9 |
| reliability-architect | reviews/reliability/slice-4.md | yes; BLOCKED on B1, with a builder response |
| security-reviewer | reviews/security/slice-4.md | yes; PASS (0 HIGH, 0 MEDIUM, 7 LOW), with a builder response |
| builder harness evidence | reviews/audit/slice-4-evals-red.txt, slice-4-evals.txt | yes, both end with EXIT lines (1 and 0) |
| activity-auditor | this file | yes |

## 2. Evidence check

| File | Findings with evidence | Without | Slack marks |
| --- | --- | --- | --- |
| checkpoints/slice-4.md (build-interviewer, sonnet) | Every question names the code it read (1,000 cap, SCHEMAS, approve refusal). It says plainly that it ran no code. | 2 claims later proved wrong by reliability: "52 cases" (measured 43, M3) and "a stage cannot crash halfway" (D4). | None for missing evidence. The two errors were caught and corrected before code, which is how the process should work. |
| reliability/slice-4.md (reliability-architect, opus) | All of B1, D1 to D4, M1 to M4 and items 1 to 8 cite file and line. It says it had no shell. | 0 | None. Credit: B1 (a halt function changing the inputs between validate and cost) was a real hole in the approved text. It is now fixed and tested (E7.3, insurance -0.5 before cost). |
| security/slice-4.md (security-reviewer, sonnet) | Every check gives its command and result. Attack and fuzz tables list counts (8,057 hostile inputs). The harness table is pasted. | 1: the seed head "d2dbb2d4..." is given without its `at`, so it cannot be reproduced. | Minor: the attack scripts stay in its scratchpad and were not kept. I reproduced its inputsHash ad91a548 and outputHash 71843156 exactly (seed without rfq.today). |
| Builder (responses in reliability and security, Build notes) | M1 proof, 13 mutations, run time 3.6 s, harness files with exit codes. | 3: "checked in this session" for LOW-3, LOW-4 and LOW-5, with no output pasted. | Slack mark for the builder: these LOW fixes were claimed and not pinned by a case (see 3d). I demonstrated them myself, and they work. |

## 3. Re-verify by mechanism

### 3a. npm run evals (run by me, bash, exit captured)

```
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
evals EXIT=0
```
Run time 3.6 s (limit 10).

### 3b. npm run evals:strict

Same table, every set gating. E5 0/6 RED, everything else GREEN. `Gate: FAIL (1 gating set(s) below floor)`, `strict EXIT=1`. It fails on E5 only, which is expected.

- Floors: E1 15, E2 15, E3 8, E4 5, E5 6, E6 10 are identical to main. floors.json was only reformatted (one key per line). E7 was added at floor 8, baseline 0, gating false, which flips after PASS as spec section 11 says. No floor was lowered.
- history.csv: header line 60 gained E7. My two runs added the lines at 23:00:02 (strict false) and 23:00:06 (strict true). The file went from 70 lines to 73.
- Red: reviews/audit/slice-4-evals-red.txt shows the slice 4 cases run against the main c373257 engine. E7 is 0/8, E1 to E4 Pipeline is 0/x, and the file ends `EXIT=1`. Note: history.csv shows E7 at 7/8 at 22:48:18, before the red file (22:51:15). So E7 was not literally seen red before code. It was seen red against an engine without the feature, and it was red once in development. That counts as mechanism evidence, and the red file states honestly what it ran. Not a FAIL.

### 3c. Byte-identical compare() (slice 3 engine from `git show main:src/engine/index.mjs` vs the new engine, JSON.stringify text)

```
seed     IDENTICAL e8e2a977efcc7e2f e8e2a977efcc7e2f 13248
r500     IDENTICAL 27545067104341c4 27545067104341c4 1842847
r60s9    IDENTICAL 9737bb6e63d1cb66 9737bb6e63d1cb66 221821
mixed    IDENTICAL bbba87f82d1fb410 bbba87f82d1fb410 10593   (null, dup, _rfq, no currency, function field, negative price, id-only quote)
nodate   IDENTICAL 9e0c113d2056ae2c 9e0c113d2056ae2c 13368
baddate  IDENTICAL 9e0c113d2056ae2c 9e0c113d2056ae2c 13368
pipeline seed vs old compare IDENTICAL
```
The E7.1 pinned hash 926c46ca...0c comes out of the main engine on E7.1's mixed list, recomputed by me independently. Build note 5 holds.

### 3d. My own mutations (scratch repo copy, full harness each)

| # | Mutation | E7 | Caught |
| --- | --- | --- | --- |
| M1 | the halt's returned code wins over LEDGER_CHANGED and INPUTS_CHANGED (Build note 1) | 8/8 | NO |
| M2 | flagCount skips `_rfq` (spec section 11 rule) | 8/8 | NO |
| M3 | an equal `at` is refused (`<=`) | 5/8 | yes |
| M4 | LOW-4 catch removed (an unhashable recheck throws raw) | 8/8 | NO |
| M5 | LOW-5 reverted (`x.length`) | 8/8 | NO |
| M6 | LOW-3 reverted (option reads outside try) | 8/8 | NO |

M2 survives because E7.2 checks flagCount only on the seed, where `_rfq` is empty and no quote abstains. A golden that derives flagCount from the same output cannot catch it either.

### 3e. Golden (evals/pipeline-golden.mjs)

Its only import is `import { createHash } from 'node:crypto'`. It has no dynamic import, which E7.2 also asserts. A seed run at 2026-12-21T09:00:00Z gives engine head 9af92d4b...c7 and golden head 9af92d4b...c7, a match. The literals match too: inputsHash c7cc99f9..., validate 91d7aae6.... The events are 4 STAGE_CHECKPOINT (ingest, validate, cost, rank) then COMPARE_RUN.

### 3f. Re-runs of agent commands

- Security's src grep for network, clock and random calls: rc 1 (no hits), same as theirs.
- Security's chain hashes: reproduced exactly (see 2).
- Builder's harness table: identical to slice-4-evals.txt.
- LOW-3, LOW-4, LOW-5 demonstrated by me on the repo engine. A revoked-Proxy options object and a throwing `ledger` getter each give Refusal NOT_A_LEDGER. A Proxy revoked before cost gives `{halted:true, stage:"cost", reasonCode:"INPUTS_CHANGED", completed:["ingest","validate"]}`, with the ledger reading STAGE_CHECKPOINT, STAGE_CHECKPOINT, HALTED. The length get-trap ran 0 times. The code is correct; only the tests are missing.
- flagCount on the real engine with one quote and no date: 3 (2 RFQ flags and 1 quote flag). Correct, but untested.

## 4. Builder follow-through

- Reliability B1: approved ("Yes, add them", decisions log line 56, spec section 11) and built: `check()` in runPipeline, index.mjs about lines 633 to 641. Tested in E7.3 (INPUTS_CHANGED and LEDGER_CHANGED).
- D1 to D4: built. D4 is queued for LIMITS.md in the spec.
- M1 to M4: answered with evidence. M4 is respected: the ledger still has 5 keys and the last time is read through `entries().at(-1)?.at`.
- P1 to P4: logged for later.
- Security LOW-3, LOW-4, LOW-5: fixed in code (verified above), not pinned by a case.
- LOW-1: spec "Fingerprint limit" sentence added (see 7).
- LOW-2: carried to slice 6.
- LOW-6: queued for LIMITS.md.
- LOW-7: Lakshya's recorded decision ("Don't add resume").
- No HIGH or BLOCKED item is left without a response.

## 5. Spec drift (section 9 item 4 and section 11 slice 4 rules)

- Section 9 item 4 (stages, a checkpoint per stage, a halt switch, identical scores on both paths): built, and the table shows both paths with 43 of 43 measured.
- The code matches section 11 and reliability items 4 and 5:
  - Preflight order: NOT_A_LEDGER, then BAD_TIME, before any halt call or append.
  - Halt is checked before each of the 4 stages, and a non-function halt fails closed.
  - The B1 recheck applies from validate on.
  - INPUT_NOT_HASHABLE comes after halt('ingest') and before the first append. NOT_RECORDABLE comes from stageHash.
  - The chain is ingest in = out = inputsHash, then each later in equals the previous out, and the rank out equals the outputHash.
  - COMPARE_RUN is the last append before return.
  - A refused append propagates with no HALTED.
  - Halted and completed results are frozen with the stated keys.
- Exports added: runPipeline and STAGES only. approve(), exportCsv() and createLedger() are unchanged (the diff hunks touch only compare, T or STAGES, SCHEMAS and code after createLedger). In cases.mjs no line was removed from E1 to E6; it only adds.
- Builder choices beyond the text are all recorded in Build notes 1 to 9.
- Frozen-file edits are the approved ones and nothing else: the CASES.md E7 list, the floors.json E7 entry, the two evals spec rows and the two-path sentence, and the spec section 11 blocks. The spec diff removes 0 lines.
- No unrecorded deviation.

## 6. House rules

- Em-dash (U+2014): 0 in all 16 changed or new files, and 0 anywhere in the repo outside .git and the PDF.
- src/ui does not exist yet, so there are no display numbers to check.
- No clock or random source in src (grep rc 1, and E6.10 passes).
- The contact is only "the sourcing lead". A grep of every changed or new file and the added diff lines for the private name, the send date and the call terms found 0 hits.
- PRIVATE_NOTES.md is git-ignored (.gitignore:6). The resume PDF is untracked, not staged and not in `git diff main`.

## 7. Questions and ideas

- The checkpoint exists. All 4 MUST ANSWER items carry Lakshya's "1a 2a 3a 4a" before the code (decisions log line 57).
- The B1 and D1 to D4 approval is recorded before the B1 code.
- Ideas 1 to 3 are not built. The 8.6 idea is not built.
- Late change: the coordinator reported that Lakshya approved the LOW-1 "Fingerprint limit" sentence in chat ("Yes, add it"). The spec section 11 text is present and the decisions log has it (line 55). No code changed: the engine shasum is unchanged since my copy. I have only the coordinator's report of the chat approval, so Lakshya should confirm that line himself.

## 7b. Memory

- The decisions log has slice 4 (lines 55 to 57).
- "Current state" still reads "slice 3 done", and Next steps item 1 still says "Slice 4 ... build-interviewer checkpoint first". The 60-case count is stale; there are now 68 cases. By the project pattern this is updated at close, after PASS (step 8). It must be done then.

## 8. Notes and who redoes what

- N1 (FAIL, builder): add assertions inside the existing E7 cases. No new case, no CASES.md or floor change, all within the approved checkpoint text.
  - (a) E7.2: on a run with abstaining quotes and RFQ flags (for example E7.1's mixed list, or one quote with no date), flagCount equals the count of every flag entry including NEEDS INPUT and `_rfq`. This catches my M2.
  - (b) E7.3: a halt that changes the inputs and also returns a code records INPUTS_CHANGED, and the same holds for LEDGER_CHANGED (Build note 1). A Proxy revoked during a halt gives INPUTS_CHANGED (LOW-4). This catches M1 and M4.
  - (c) E7.5: a throwing options getter and a revoked options Proxy refuse NOT_A_LEDGER (LOW-3). This catches M6.
  - (d) E7.6: a Proxy array's length trap runs 0 times during the fingerprint (LOW-5). This catches M5.
  Then rerun my 6 mutations (or equivalents), paste the results, and rerun `npm run evals` and `evals:strict`.
- N2 (security-reviewer, minor): state the `at` behind any head you quote.
- N3 (builder, at close): update PROJECT_MEMORY.md Current state and Next steps for slice 4, and flip E7 gating to true after PASS.
- N4 (Lakshya): confirm the LOW-1 "Fingerprint limit" line, which reached me only through the coordinator.
- Credit:
  - The reliability-architect's B1 and M1 were sharp.
  - The builder's byte-identity proof holds on everything I threw at it, and the pinned pre-refactor hash is a good guard.
  - The security-reviewer's halt-attack table and fuzz were thorough, and its hashes reproduce.

---

## Builder response (2026-12-18)

- N1: fixed with assertions inside existing cases only (no new case, CASES.md and floors unchanged): (a) E7.2 flagCount on a run with NEEDS INPUT and SINGLE VALID QUOTE; (b) E7.3 a halt that changes inputs or the ledger and also returns a code records INPUTS_CHANGED or LEDGER_CHANGED, and a Proxy revoked during a halt gives INPUTS_CHANGED; (c) E7.5 a throwing options getter and a revoked options Proxy refuse NOT_A_LEDGER; (d) E7.6 a Proxy array length trap runs 0 times during fingerprinting.
- Your mutations re-run on a scratch copy:

```
A-M1 halt code wins over a change caught by ['E7.3']
A-M2 flagCount skips RFQ flags caught by ['E7.2']
A-M4 LOW-4 undone caught by ['E7.3']
A-M5 LOW-5 undone caught by ['E7.6']
A-M6 LOW-3 undone caught by ['E7.5']
```

- Harness after the fix (both modes, exit codes): reviews/audit/slice-4-evals.txt.
- N2: passed on to security-reviewer for future reports; not a code change.
- N3: PROJECT_MEMORY.md current state and next steps are updated after PASS, with E7 gating.
- N4: Lakshya typed "Yes, add it" in this chat on 2026-12-18 in reply to the question naming the fingerprint limit line; the builder relayed it.

---

## Re-check after N1 (activity-auditor, model: opus, 2026-12-18)

### Final verdict: PASS

One-line reason: the four N1 assertions are inside E7.2, E7.3, E7.5 and E7.6. Each of my six mutations, plus a new one, is now caught. Both harness modes give the expected exit codes. Nothing else moved.

What I checked, by mechanism:
- **Scope of the fix:**
  - Only evals/cases.mjs changed since my first pass. My diff against my earlier scratch copy shows 4 hunks, at E7.2, E7.3, E7.5 and E7.6, and they only add lines.
  - The engine shasum is still 97bb2b1e1449e9a5a19756a5cb63607aa6c83f92.
  - `git diff main --numstat` for CASES.md (10/0), floors.json (49/6, reformat only), specs/evals-and-harness.md (3/0) and the spec (8/0) is unchanged from my first pass.
  - No floor changed. No case was added or renamed.
- **`npm run evals`:** EXIT=0.
  - All five harness checks are ok.
  - E1 to E4 are 15/15, 15/15, 8/8 and 5/5 on both Direct and Pipeline. E6 is 10/10 and E7 is 8/8, both GREEN. E5 is 0/6 RED and not gating.
  - "Cases that reached the pipeline: 43 of 43". Gate: PASS.
- **`npm run evals:strict`:** EXIT=1. Every set is gating, and only E5 is RED. Gate: FAIL (1 gating set below floor), as expected.
- **history.csv:** two new lines, 23:05:59 (strict false) and 23:06:02 (strict true), both with E7 8/8.
- **My mutations, re-run** on a scratch copy with the new cases.mjs and a full harness run each:

```
M1 halt code wins over a change         E7 7/8  fails E7.3
M2 flagCount skips _rfq                 E7 7/8  fails E7.2
M4 LOW-4 catch removed                  E7 7/8  fails E7.3
M5 LOW-5 length via get                 E7 7/8  fails E7.6
M6 LOW-3 option reads outside try       E7 7/8  fails E7.5
M7 (new) rank outHash hashes results only  E7 7/8  fails E7.2
```

  This matches the builder response above.
- **House rules:** em-dash count is 0 in cases.mjs, slice-4-evals.txt and this file.

Notes carried to close:
- **N3 (builder):** once this PASS is in, update the PROJECT_MEMORY.md Current state and Next steps for slice 4, and set E7 to `"gating": true` in floors.json. That is a floor-rule change already approved in spec section 11 ("gating after the slice 4 audit").
- **N2 (security-reviewer):** state the run time behind any quoted head. This is advice for future reports and does not block.
- **N4 (Lakshya):** the builder reports that he typed "Yes, add it" for the LOW-1 fingerprint limit line. Only he can confirm that. The line is text only, and no code depends on it.

Credit: the builder fixed N1 tightly, with assertions only and no scope creep, and reported the mutation results the way I asked.
