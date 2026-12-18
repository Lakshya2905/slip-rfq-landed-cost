# Activity audit: slice 1

Auditor: activity-auditor, 2026-12-18. Branch slice-1, uncommitted, HEAD 3408994. Every claim below comes from a command I ran in this session or a file and line I read. I did not edit src/, specs/, evals/ or data/. Scratch scripts are in /private/tmp/claude-501/s/023414247870/scratchpad/ (repro.mjs, mycalc.py, mut_HMF/, mut_GOODS/).

## Verdict: FAIL

One-line reason: the engine math, evals and security fixes check out by mechanism, but three builder items do not match what Lakshya approved or are missing from the record: unrecorded spec deviations, a generator guard that cannot fail, and a missing decisions-log line.

Redo: the builder (main session) fixes F1 to F3 below. No agent needs to redo its file. After the fixes, rerun `npm run evals` and ask for a re-audit.

## Blocking findings

F1. Spec drift not recorded in spec section 11 (builder).
- (a) The memo is `[]` when order qty equals need (src/engine/index.mjs:196, JSDoc line 154; my run: quote B `memo []`). Approved Q1 (a), point 4 says the memo holds the "Excess MOQ carrying" line, "always present" (reviews/checkpoints/slice-1.md:21). Section 11 (specs/landed-cost-comparator-v1.md:103) does not record this change.
- (b) The security fixes added new validation rules: whole numbers for moq, pack, minQty, transit days, days paid early, amortization qty, need qty and annual qty; any number above 1e9 abstains (src/engine/index.mjs:35-36); a function-valued field or a null quote abstains with "quote" (lines 52, 95). None of these rules is in section 11 (the "Engine details" line, specs/landed-cost-comparator-v1.md:117, names only missing, not a number, and zero divisors). The 1e9 limit was the builder's own choice (security suggested "for example below 1e12"), and no question to Lakshya is recorded.
- (c) Approved Q4 (a) says "data/generate.mjs writes seed.json (byte-identical)" (reviews/checkpoints/slice-1.md:138). The generator does not write seed.json. It deep-compares the parsed seed with PLANTED (data/generate.mjs:11, 53-55). This follows reliability 1.3, which is the better design, but it changes an approved answer. It is recorded only in the reliability Builder response, not in section 11, and has no OK from Lakshya.
Fix: write one section 11 line each, and get Lakshya's OK on (a), (b) and (c). For (a), the alternative is to make the memo always present.

F2. The "key before messiness" guard is a no-op (builder, data/generate.mjs).
- In code order, MESSY is built at lines 44-46, before the key is computed at line 48. Approved Q4 (a) says "plant, key, then mess" (reviews/checkpoints/slice-1.md:138), and spec section 11 line 118 says the same.
- `keyBefore = structuredClone(key)` (line 49) is compared at line 51 with nothing in between that could change `key`, so the check can never fail. The checkpoint promised "A test fails if the key file changes after step 3 runs" (reviews/checkpoints/slice-1.md:50). Reliability 1.3 asked for a hash after step 2 and after step 3.
- The substance holds: the key depends only on PLANTED, and `without` clones before it deletes. But the claimed mechanism does not exist. Fix: compute the key, take the snapshot, then build MESSY, then compare.

F3. A decision is missing from the decisions log (builder, PROJECT_MEMORY.md). Lakshya's "Don't add resume" decision (the resume PDF is never committed and .gitignore stays unchanged), which is also the accepted exception to security HIGH-1, appears only in reviews/security/slice-1.md:200. PROJECT_MEMORY.md says "A decision not in this file was not made" (`grep -n "resume" PROJECT_MEMORY.md` returns nothing). The slice 0 H1 exception was logged there, so this one must be too.

## 1. Attendance (docs/PROJECT_STRUCTURE.md agent table)
| Agent | Due at slice 1 | File | Present |
| --- | --- | --- | --- |
| tools-researcher | no (kickoff only) | research/existing-tools.md | n/a |
| skills-advisor | no (kickoff only) | research/skills-and-libraries.md | n/a |
| build-interviewer | yes | reviews/checkpoints/slice-1.md (145 lines) | yes |
| reliability-architect | yes | reviews/reliability/slice-1.md (243 lines, with Builder response) | yes |
| security-reviewer | yes | reviews/security/slice-1.md (61 lines, with Builder response) | yes |
| activity-auditor | yes | this file | yes |
Harness output file: reviews/audit/slice-1-evals.txt (25 lines). Attendance: PASS.

## 2. Evidence check
| File | Findings with evidence | Without | Slack marks |
| --- | --- | --- | --- |
| checkpoints/slice-1.md (build-interviewer) | 5 questions, 16 default rows and 3 ideas, each tied to a file or line or to its own arithmetic. I re-ran the Q5 arithmetic: 1,722.2211 and 250.0482, which match | 6 customs-practice statements (DAP insurance, NRE dutiable, informal-entry threshold, duty timing, lead time from PO, EXW origin), all labeled UNVERIFIED, "verify with a customs broker" | 0. Honest labels, but no agent ever sourced these claims |
| reliability/slice-1.md (reliability-architect) | About 40 findings, almost all with file:line refs or long-hand arithmetic. I re-ran all four new hand calcs and they match | Incoterms 2020 "who pays what" (1.1) has no URL; customs items are labeled UNVERIFIED | 0. One wrong prediction: E2.8 "stays RED" (1.4), but it now passes because the builder rejects a price of 0. Not slack, the code changed |
| security/slice-1.md (security-reviewer) | 6 findings and 10 checks, each with a command, a grep or a reproduced input | none | 0 |
| Builder responses (in the reliability and security files) | 3 BLOCKED and 6 security items answered; claims checked in section 4 | see the non-blocking notes N1 and N2 | 2 overstatements: "exact.mjs self-tests against every E1 hand calc" (the function exists, but nothing in the harness runs it) and the generator order claim (F2) |

Credit: reliability-architect corrected its own slice 0 figure (1,722.25 to 1,722.22), found three real gaps (B1 currency, B2 missing memos, B3 provenance), and wrote a concrete recipe for keeping E3.7 independent. security-reviewer reproduced every crash instead of guessing, and caught the PDF before any commit. build-interviewer gave clear one-way-door options with recommendations. The builder made every MEDIUM fix hold under my re-run, and the BigInt engine matches my own calculator on every case.

## 3. Re-verify by mechanism

`npm run evals` (run by me, exit 0):
```
generator check: seed matches planted data, answer key is current

Eval harness

Set  Name            Passed  Floor  Baseline  Gating  Status
E1   Golden math     15/15   10     0         no      GREEN
E2   Traps           4/10    10     0         no      RED
E3   Properties      6/7     6      0         no      GREEN
E4   Ranking         5/5     5      0         no      GREEN
E5   UI and exits    0/6     6      0         no      RED

Failing cases (13): E2.2, E2.3, E2.4, E2.5, E2.9, E2.10, E3.2 (TODO), E5.1 to E5.6 (TODO)

Gate: PASS (0 gating set(s) below floor)

EXIT=0
```
`npm run evals:strict` (run by me, exit 1):
```
Eval harness (strict: every set gating)

Set  Name            Passed  Floor  Baseline  Gating  Status
E1   Golden math     15/15   10     0         yes     GREEN
E2   Traps           4/10    10     0         yes     RED
E3   Properties      6/7     6      0         yes     GREEN
E4   Ranking         5/5     5      0         yes     GREEN
E5   UI and exits    0/6     6      0         yes     RED

Gate: FAIL (2 gating set(s) below floor)
EXIT=1
```
Both match the expected results and reviews/audit/slice-1-evals.txt.
- Floors: `git diff main -- evals/floors.json` is empty. No floor was lowered, and none was raised yet (that is correct, since raises come after PASS). history.csv went from 12 to 14 lines across my two runs (rows 2026-12-18T19:25:54 normal and 19:26:00 strict). Note: running the harness rewrites evals/results/latest.json and history.csv, which are tracked files.
- Early E2 passes (E2.1, E2.6, E2.7, E2.8) are stated as not counted in the reliability Builder response. E2 is non-gating. Correct.
- My own exact arithmetic (Python Fraction, half-up, mycalc.py, not the repo's calculator) gave:
  - E1.11: lines [9507042, 355000, 29586, 2642958, 32932, 11884, 15000, 0, 58605, 219266], total 12872273, unit 257.4455, memo 85815.
  - E1.13: lines [8960000, 0, 0, 1116160, 30206, 10900, 15000, 50000, 0, 165636], total 10347902, unit 258.6976.
  - E1.12 and E1.14 also match (totals 9119405 and 13334143, memo 88894). Every value equals evals/CASES.md and evals/cases.mjs.
- `exact.mjs` independence: its only import is `node:fs` (evals/exact.mjs:6). `selfTest()` returned `true`.
- Mutation (engine copies in the scratchpad, src/ not touched):
  - HMF +1 cent: E1.1, E1.2, E1.9, E1.11, E1.12, E1.13, E3.7 ("G1 HMF") and E4.3 fail.
  - Goods +1 cent: E1.1 to E1.5, E1.11 to E1.15, E3.7 ("G1 Goods") and E4.3 fail.
  - This matches the builder's mutation claim.
- `node data/generate.mjs --check`: exit 0. `git diff main --quiet -- data/seed.json`: no difference.
- Security repro (repro.mjs, against src/engine/index.mjs). Each of these abstains, none throws, and the needs path is shown:
  - moq 0.5 (moq), minQty 0.5 (priceBreaks), transitDays 1.5 (transitDays), daysPaidEarly 1.5 (daysPaidEarly), annualQty 0.5 (rfq.annualQty)
  - fx 1e-300 (fx.CNY), unitPrice 1e305 (priceBreaks), function field (quote)
  - null quote: id "(no id)", needs quote, and B still ranks
  - CIF deduction above goods (intlFreightInsuranceInPrice)
  - The three messy key variants abstain with exactly the needs that answer-key.json lists.

## 4. Builder follow-through
| Item | Response | Matches code |
| --- | --- | --- |
| B1 currency of intl and NRE | quote currency, one FX | yes: `ded` and `nreTotal` divide by `fxM` (src/engine/index.mjs:118, 122); section 11 line 115 |
| B2 memos E1.11, E1.14 | 858.15, 888.94 added | yes: evals/cases.mjs E1.11 memo 85815, E1.14 memo 88894; my calc agrees |
| B3 provenance inputs | inputs list per line | yes: every line has `inputs` of { name, value, provenance } (lines 170-194). The wording "Lakshya chose option (a)" is loose, since B3 had no options; the memory says "Take both" |
| Security HIGH-1 PDF | Lakshya: never commit, no .gitignore change | recorded with a reason, but see F3. `git check-ignore` rc=1, so nothing mechanical stops `git add -A` |
| MEDIUM-1 | whole numbers required | yes, re-run above |
| MEDIUM-2 | bounds, fx above 0 after conversion, function and null quote | yes, re-run above. There is no per-quote try/catch, but every reproduced input abstains |
| LOW-1 to LOW-3 | carried to slices 2, 5, 6; ideas logged in the checkpoint | yes (reviews/checkpoints/slice-1.md:143-145) |

## 5. Spec drift (section 9, slice 1: generator with key before messiness; engine math with provenance; E1 and E4 green)
- Built as scoped: the engine math, provenance, the generator and key, E1 15/15 and E4 5/5.
- Extras approved by Lakshya: E1.11 to E1.15 and E3.7 (decisions log, CASES.md lines 13-14 and 166), presence-only validation (Q3 a), and the E3 abstain-is-failure coverage fix (Q4 a).
- Unrecorded deviations: F1 (a), (b), (c) and F2. FAIL.

## 6. House rules
- Em-dash (U+2014): 0 hits in all 16 changed or new files and 0 in the whole tree (`grep -rl` rc=1, PDF excluded).
- src/ui does not exist yet, so there are no display numbers to check. The engine builds every formula string from the computed integers.

## 7. Questions and ideas
- The checkpoint exists. Q1 to Q5 are answered in section 5 of it ("1a 2a 3a 4a 5 keep"), and the ideas are answered ("build these as well").
- Each answer is reflected in section 11 lines 102-118 and in the code, except the parts named in F1 (a) and (c) and F2.
- The reliability blocks ("Take both") are in section 11 lines 115-117. The resume decision is in the security file only (F3).
- No idea was built without his yes. The two ideas logged during the build (an allow-list, a CIF case with customs value below 0) were not built.

## 7b. Memory
- The decisions log has the slice 1 checkpoint and reliability lines (PROJECT_MEMORY.md, decisions log) but is missing the resume decision (F3).
- Current state still reads "slice 0 done". Per CLAUDE_CODE_PROMPTS.md step 8 it is updated after PASS, so this does not block now.

## 8. Privacy and models
- Privacy sweep: 14 terms taken from PRIVATE_NOTES.md (names, role title, product name, call phrases, dates, posting site) checked case-insensitively over the 16 changed and new files: 0 hits for each term. Over all tracked files: 0 files hit. PRIVATE_NOTES.md is ignored (.gitignore:6).
- The resume PDF was not opened. It is not ignored (rc=1). It is safe only while commits stage files by name, as the builder's procedure says.
- Models: unverifiable from the records. The .claude/agents/*.md files have no `model:` line, and no review file records the model it ran on. I ran on Opus (claude-opus-5-5). Recommendation: put the model in each review header.

## Non-blocking notes (fix when convenient)
- N1. `selfTest()` in evals/exact.mjs is never called by the harness (grep shows no caller). Wire it into `npm run evals` so the "self-tests" claim holds by mechanism.
- N2. Reliability 1.3 asked for a check that answer-key.json E1 entries equal the literals in evals/cases.mjs. There is none. The current values do match (A 12831451, B 9042544, C 9438673, D 10585742). `GENERATED_EXPECT` (evals/gen.mjs:26) is unused, and the messy key entries are never asserted against the engine (I checked them by hand above).
- N3. MPF and HMF inputs carry provenance "default (illustrative, verify with broker)", which is outside the 4 PROVENANCE values. That is consistent with the Q2 (a) text ("assumptions keep their own labels") and section 11 line 116, but it conflicts with the checkpoint recommendation and reliability 1.5. E3.4 only checks that `l.provenance` is truthy, which always holds ("computed"). Decide this at slice 2.
- N4. Reliability classed usmcaQualifies as "user assumption". Section 11 lists it as "from quote", and no line shows it as an input.
- N5. The E3.7 independence regex matches only static `from '...src/'` imports, so a dynamic import would slip past it.
- N6. After PASS: raise the E1 floor to 15 and set E1 and E4 gating. The E3 floor goes to 7 but stays non-gating (6/7 today, E3.2 TODO), so E3 will print RED. The stale lines in specs/evals-and-harness.md (11, 13, 32, 34) still wait for Lakshya's OK.

## Builder response (2026-12-18)
- F1 (a): fixed. The Excess MOQ memo is always present, amount 0 when order qty equals need (src/engine/index.mjs), matching Q1 (a). Section 11 line added.
- F1 (b) and (c): Lakshya approved both in chat ("ok") after the builder asked: whole-number quantity and day fields with a 1,000,000,000 upper limit, and the generator checking seed.json instead of rewriting it. Both are in spec section 11 and the decisions log.
- F2: fixed. data/generate.mjs now computes the key, snapshots it, builds the messy variants, then recomputes the key from the planted data and fails if it changed.
- F3: fixed. The resume decision is in the PROJECT_MEMORY.md decisions log.
- After the fixes: `node data/generate.mjs --check` passes; `npm run evals` E1 15/15, E3 6/7, E4 5/5, Gate PASS.

## Re-audit (activity-auditor, 2026-12-18)

### Verdict: PASS
One-line reason: F1 to F3 are fixed in the code, spec section 11 and the decisions log, and each fix holds when I re-run it by mechanism. Harness: normal exit 0, strict exit 1.

### F1 (spec drift): fixed
- (a) The memo is always present.
  - Code: src/engine/index.mjs:142 sets the amount to 0n when Q equals need; lines 196-201 always build one memo entry; the JSDoc at line 154 says so.
  - My run: B memo `[["Excess MOQ carrying", 0, "order qty equals need, no excess units"]]`, A memo 85543. With annual qty blank: A null, B 0. That is correct, because B has no excess units.
  - Spec: section 11 has the line "Excess MOQ memo is always present; its amount is 0 when order qty equals need."
- (b) Section 11 has an "Input limits" line (approved by Lakshya 2026-12-18, "ok"): whole numbers for the listed fields, anything above 1,000,000,000 abstains, a missing quote or a non-data value abstains with "quote". The code matches (lines 35-36, 52, 95). My re-run: moq 0.5 and moq 1,000,000,001 both abstain with `moq`.
- (c) Section 11 has a "Generator and seed" line ("changes Q4 option a", approved "ok"). The code matches (data/generate.mjs:54-56). `git diff main -- data/seed.json` is empty.
- The approvals rest on the coordinator's report of Lakshya's "ok" in chat. The same text appears in the PROJECT_MEMORY.md decisions log ("Slice 1 audit F1 deviations approved (Lakshya, "ok")"). I cannot see the chat itself.

### F2 (key before messiness): fixed and shown to fail
- data/generate.mjs now runs in this order: key at line 42, snapshot at line 43, the messy variants at lines 46-49, then line 51 recomputes `answerKey(PLANTED)` and throws if it differs from the snapshot.
- Mutation in a scratch copy (/private/tmp/claude-501/s/023414247870/scratchpad/genmut/data/generate.mjs; the repo was not touched). I changed `without` to also run `q.priceBreaks[0].unitPrice += 1` on the planted quote:
  - Mutated copy: `Error: messiness changed the planted data or the key`, exit 1.
  - Unmutated copy: "generator check: seed matches planted data, answer key is current", exit 0.

### F3 (decisions log): fixed
PROJECT_MEMORY.md decisions log: "2026-12-18: Resume PDF in the repo root (Lakshya, "Don't add resume"): never committed, .gitignore not changed. Accepted exception to security slice-1 HIGH-1. ..." The PDF is still not git-ignored (`git check-ignore` rc=1). It stays out by staging files by name, as recorded.

### Harness, re-run by me
`npm run evals`, exit 0:
```
generator check: seed matches planted data, answer key is current
Set  Name            Passed  Floor  Baseline  Gating  Status
E1   Golden math     15/15   10     0         no      GREEN
E2   Traps           4/10    10     0         no      RED
E3   Properties      6/7     6      0         no      GREEN
E4   Ranking         5/5     5      0         no      GREEN
E5   UI and exits    0/6     6      0         no      RED
Gate: PASS (0 gating set(s) below floor)
```
`npm run evals:strict`, exit 1:
```
Set  Name            Passed  Floor  Baseline  Gating  Status
E1   Golden math     15/15   10     0         yes     GREEN
E2   Traps           4/10    10     0         yes     RED
E3   Properties      6/7     6      0         yes     GREEN
E4   Ranking         5/5     5      0         yes     GREEN
E5   UI and exits    0/6     6      0         yes     RED
Gate: FAIL (2 gating set(s) below floor)
```
- history.csv gained rows with each run (latest: 2026-12-18T19:38:23 normal and 19:38:23 strict).
- `git diff main -- evals/floors.json` is empty, so no floor was lowered.

### House rules and privacy
- Em-dash (U+2014): 0 lines across the 17 changed and new files (PDF excluded), and 0 in the whole tree.
- Privacy: the same 14 PRIVATE_NOTES.md terms gave 0 hits each across the same 17 files.

### Still open (non-blocking, from the first audit)
N1 to N6 stand. The most useful next steps:
- Wire `selfTest()` into `npm run evals`.
- Add a check that answer-key.json matches the cases.mjs literals.
- Decide the "verify with broker" provenance label at slice 2.
- After this PASS: raise the E1 floor to 15 and set E1 and E4 gating. The E3 floor goes to 7 but stays non-gating.
- Models used per agent remain unverifiable from the records.
