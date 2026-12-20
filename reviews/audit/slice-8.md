# Activity audit: slice 8 (model: opus, Opus 5.5, claude-opus-5-5)

Auditor: activity-auditor, 2026-12-20. Scope: branch slice-8 against main f2fd4da (`git log main..slice-8`: 44c6f4c tests first, a90acc9 build, 523f6b6 security PASS and LIMITS wording fixes). In the repo I changed only this file. My three harness runs rewrote evals/results/history.csv and evals/results/latest.json, as every run does; I did not restore them. Every mutation ran in a scratch copy made by `git archive` under /private/tmp/claude-501/s/023414247870/scratchpad/a8 (no .git, PDF, PRIVATE_NOTES.md, DRAFTS_PRIVATE.md or .claude). I did not open PRIVATE_NOTES.md or DRAFTS_PRIVATE.md. The privacy sweep script I ran (scratchpad sweep.py, the same one used in slice 7) reads PRIVATE_NOTES.md itself to build its term list; I did not view that file or the term list.

## Verdict: FAIL

One-line reason: the engine work is excellent. All four fixes are proven by my own mutations, the 216-call fingerprint is byte-identical and I reproduced it, the red run reproduces at its commit, and the pins are real. But docs/LIMITS.md, the one file the sourcing lead is meant to trust, has two things that are not true today. (a) 22 of its Source line numbers into specs/ and evals/CASES.md point one line off, because this branch's own spec edits shifted them. That contradicts the builder's LOW-3 response ("checked the cited spec lines by hand"). (b) It says break-even "is listed on the roadmap"; docs/ROADMAP.md does not list it. There is also no builder response for R1 to R16 in the reliability file (the same gap as slice 7 F3), and one accepted default (the footer link) was dropped without a record. Redo: builder (F1 to F4), with Lakshya's one-line pick for F4.

## 1. Attendance

| Agent due at slice 8 (docs/PROJECT_STRUCTURE.md) | File | Present |
| --- | --- | --- |
| tools-researcher, skills-advisor | research/ (kickoff only) | not due again |
| build-interviewer | reviews/checkpoints/slice-8.md | yes. 5 MUST ANSWER items; answers at lines 103-112, verbatim "1a 2try to fix max 3b 4a 5a", committed in 44c6f4c, before the engine commit a90acc9. The file does not name its model (slice 7's did) |
| reliability-architect | reviews/reliability/slice-8.md | yes (claude-opus-5-5). BLOCKED on L1 and L2; answered "L1a L2a" (spec section 11 line 221, PROJECT_MEMORY.md:61). R1 to R16 listed. **No builder response section** (F3) |
| security-reviewer | reviews/security/slice-8.md | yes (Sonnet 5.5). PASS, 0 HIGH, 1 MEDIUM, 3 LOW, with a builder response table. Scope 44c6f4c and a90acc9; 523f6b6 only changes LIMITS.md wording in answer to it (3 lines changed, checked below) |
| builder harness evidence | reviews/audit/slice-8-evals-red.txt, slice-8-evals-green.txt | yes, both present |
| production checks, stranger check on production | post-merge by design (checkpoint Q5 a) | not due before PASS; listed as merge conditions |

## 2. Evidence check

| File | Findings with evidence | Without | Slack marks |
| --- | --- | --- | --- |
| checkpoints/slice-8.md (build-interviewer) | Every question cites files and lines; UNVERIFIED is marked where the author did not read (harness sweep terms, SHAs, history.csv in CI) | 0 | Minor: the model is not named. Credit: Q2 listed every carried limit with its source review, and the section 4 questions to reliability (regex versus a parsed block; a tag list that cannot drift) shaped E8.3 and E8.2 |
| reliability/slice-8.md (reliability-architect, opus) | Every R-item and P-item cites file:line, with hand arithmetic for P2, P4 and E5.12 | 0 | None. The review says plainly that it had no shell. Credit: P2 and P4 found two silent wrong numbers, worse than the crashes slice 4 named. I reproduced both on main's engine: hidden `mode` gives `[12819567, 256.3913]` and `incoterm: ['FOB']` gives `[12801985, 256.0397]`; at HEAD both abstain (`needs: ['mode']`, `['incoterm']`). The E5.12 inverted-rate value also holds: `300000000000000n / 6667n` = 44997750112, remainder 3296, below half. L1 kept private terms out of a tracked test. Its line numbers were correct against main (section 5, F1) |
| security/slice-8.md (security-reviewer, sonnet) | 11 checks, each with a command, probe or file:line; the ls-remote lines; a mutation that proves MEDIUM-1 | 0 | One: LOW-3 said Source lines are checked only for range and "a source could drift to the wrong line". That was exactly right, and 22 had drifted. The review did not spot check any. Credit: MEDIUM-1 (I reproduced it: deleting a tag gives E8 3/4 RED and Gate PASS) and the trap-object probe across 12 fields |
| Builder (commits, evidence files, responses) | Red file reproduced at 44c6f4c; green file; security response table; commit messages | 3 | (a) No R1 to R16 response; the R5 proof (call count, "0 differences", both SHA-256 values) was to be pasted "into the builder response" (reliability 1.6) and is only a count in the a90acc9 message (F3). (b) The four E8 mutations of reliability 3.3 step 2 ("each pasted") and the P mutations are visible only as history.csv lines (E2 23/24 x5, E8 3/4 x6 at 05:00:55Z to 05:03:54Z), never pasted with what was broken (repeat of slice 7 N5). (c) LOW-3 response claim contradicted (F1) |

## 3. Re-verify by mechanism

### 3a. npm run evals and npm run evals:strict (run by me, HEAD 523f6b6)

`npm run evals`: exit 0, 5.3 s wall. All eight harness checks print ok, including "public/engine/index.js and public/seed.js equal src/engine and data/seed.json".

```
Set  Name            Direct  Pipeline  Floor  Baseline  Gating  Status
E1   Golden math     15/15   15/15     15     15        yes     GREEN
E2   Traps           24/24   24/24     20     20        yes     GREEN
E3   Properties      8/8     8/8       8      8         yes     GREEN
E4   Ranking         5/5     5/5       5      5         yes     GREEN
E5   UI and exits    11/12   -         11     11        yes     GREEN
E6   Ledger          11/11   -         11     11        yes     GREEN
E7   Pipeline        8/8     -         8      8         yes     GREEN
E8   Limits          4/4     -         4      0         no      GREEN

Cases that reached the pipeline: 49 of 52 (not reached: E2.16, E2.18, E2.20)

Failing cases (1):
  x E5.12 Check before add: the form shows the engine sticker per unit before the quote is added (red until built) not built: session previewQuote (next red metric)

Gate: PASS (0 gating set(s) or case(s) below floor)
```

`npm run evals:strict`: exit 0. It prints the same table, except that strict mode shows E8 Gating "yes". It has the same single failing case and `Gate: PASS`. That matches reviews/audit/slice-8-evals-green.txt (EXIT=0, STRICT_EXIT=0).

- history.csv went from 222 to 225 lines during my runs. The last line is `2026-12-20T05:09:20.905Z,523f6b6,true,15/15,24/24,8/8,5/5,11/12,11/11,8/8,4/4`. A new header row with the E8 column sits at line 202. This is by design: evals/run.mjs:128-130 writes a new header when the sets change.
- Floors: `git diff main -- evals/floors.json` adds only the E8 block (floor 4, baseline 0, gating false). No floor or baseline was lowered. E2 stays at 20 until the approved raise to 24 after PASS.
- No existing assertion changed: `git diff main...HEAD -- evals/cases.mjs evals/CASES.md` removes one line, the `import { readdirSync }` that became `import { readdirSync, existsSync }`.

### 3b. Tests first (44c6f4c before a90acc9)

- `git show 44c6f4c --stat` has cases, CASES.md, floors, specs, checkpoint, reliability and the red file. It has nothing under src/, public/ or docs/. The engine and docs/LIMITS.md arrive in a90acc9.
- I extracted 44c6f4c with `git archive` and ran `node evals/run.mjs`. Exit 0 (E2 20/24 still meets floor 20; E8 0/4 is not gating). Nine failing cases, each for its own reason, line for line the same as the red file (only the ENOENT path differs):
  - E2.21 `Cannot read properties of undefined (reading 'minQty')`;
  - E2.22 `Cannot convert undefined to a BigInt`;
  - E2.23 strict deep-equal (locale order);
  - E2.24 `caller toString ran`;
  - E5.12 `not built: session previewQuote (next red metric)`;
  - E8.1 to E8.4 `ENOENT ... docs/LIMITS.md`.
- Better than slice 7 (N4 asked for this): history.csv line 203 is a red run before the tests commit (`04:59:23Z,f2fd4da,...,20/24,...,11/12,...,0/4`). But the first run at 44c6f4c (05:00:35Z, 42 s after the commit) already shows E2 24/24, so the fixes were written in the working tree before the tests were committed. Git proves the commit order, not the order of the writing. I accept the red because it reproduces at the commit (N1).

### 3c. P1 to P4 by my own mutation (scratch copies of HEAD, fix undone in src and public engine)

| # | Fix undone | Failing cases | Gate today |
| --- | --- | --- | --- |
| P1 | `Array.from({length}, ...).every(` back to `quote.priceBreaks.every(` | E2.21 only (`reading 'minQty'`) | PASS, exit 0 |
| P2 | second pass `needs = quoteNeeds(rankable, rfq, a)` replaced by `needs = []` | E2.22 only (`Cannot convert undefined to a BigInt`) | PASS, exit 0 |
| P3 | code-unit compare back to `x.id.localeCompare(y.id)` | E2.23 only | PASS, exit 0 |
| P4a | `typeof incoterm === 'string' &&` dropped (`incoterm ?? ''` back) | E2.24 only (`caller toString ran`) | PASS, exit 0 |
| P4b | `label()` back to `String(a.provenance)` | E2.24 only (`caller toString ran on a label`) | PASS, exit 0 |

E5.12 stays failing in every row (expected). Each fix is caught by exactly its own case. On today's E2 floor of 20, any one of them would still pass CI and deploy. That is merge condition C1.

`cmp src/engine/index.mjs public/engine/index.js` is silent (byte-equal), and the harness check agrees.

### 3d. The 216-call fingerprint (R5)

- Setup: I copied the builder's scratch fp.mjs (/private/tmp/claude-501/s/023414247870/scratchpad/fp.mjs) to a8/fp2.mjs. The only change is that the repo root is read from an environment variable. I ran it on two trees: HEAD with main's engine swapped into src and public, and HEAD as is. Both trees use HEAD's cases, with the new cases filtered out as in reliability 1.6.
- Result: `calls 216 throws 24` on both trees. Both files hash to `0e7c7014af6cdf247fdcad9fa7d7cc1fc3207afaa7f3c01b85ebb9ede6c25a61`, and `cmp` prints nothing. The builder's fp-before.json and fp-after.json have the same SHA-256. The claim holds.
- The 24 THROW lines: reliability 1.6 says "any recorded THROW line before the fix means a current case already reaches a crash: stop and report it". I grouped them. All 24 are designed Refusals in the E7 cases: LEDGER_FULL x6 (E7.4, E7.6), BAD_TIME x7 and NOT_A_LEDGER x8 (E7.5), BAD_PAYLOAD x2 and NOT_RECORDABLE x1 (E7.8). None is a TypeError, so no current case crashes. The builder recorded neither the 24 nor this explanation (F3).

### 3e. E8 and docs/LIMITS.md

My mutations of docs/LIMITS.md, in scratch copies of HEAD:

| # | Break | Failing E8 case | Gate |
| --- | --- | --- | --- |
| L1 | LIM-NO-LEAP-SECOND bullet deleted | E8.2 `tags differ from LIMIT_TAGS` | PASS (E8 not gating) |
| L2 | "can overlap by 3 days" added to prose | E8.3 `a digit in prose` | PASS |
| L3 | `E2 floor: 19` in the block | E8.3 deep-equal | PASS |
| L4 | em-dash in the banner line | E8.1 `em-dash` (and E8.4, since the banner text changed) | PASS |
| L5 | `## Not tested` renamed | E8.2 (tag under unknown heading) and E8.4 | PASS |
| L6 | cite `Chrome 112` | E8.3 `cite not in reviews/audit/slice-6.md` | PASS |
| L7 | `slice-3.md:99999` | E8.2 `is past the end` | PASS |

Every break is caught by the right case. Every one still lets CI deploy until E8 gates, which is merge condition C2 and the security reviewer's MEDIUM-1.

Tags: the 44 `[LIM-...]` tags in docs/LIMITS.md equal the 44 rows of reliability section 4 (`diff` of the sorted lists is empty, none repeated). E8.2 checks the same list against LIMIT_TAGS at evals/cases.mjs:180.

The numbers block matches its sources:
- E8.3 passes;
- stranger-loop.json holds 52 and 2026-12-19;
- the E5 and E8 case counts agree with the table above.

Claims true today:
- Line 7, the E8 sentence: true as worded after 523f6b6. "Makes the check fail" is true (E8 goes RED). "Blocks the build and the deploy once it gates, which starts when the slice 8 audit passes" is a future statement that becomes true only in the close commit (C2).
- Line 54: production serves main. `curl -s https://slip-rfq-landed-cost.vercel.app/version.json` returned `{"commit":"f2fd4da"}`, which is `git rev-parse --short=7 main`. The 2026-12-19 curl is recorded at PROJECT_MEMORY.md:105. I did not re-request the headers.
- Lines 58-61, Fixed in slice 8: true by 3c.
- Line 129, "It is listed on the roadmap and waits for that answer": **false** (F2). `grep -niE "break-?even|flip" docs/ROADMAP.md` finds nothing, and docs/ROADMAP.md was last changed in slice 0 (9d2c838).

Source line spot check. I read 37 pointers.
- Correct: the 15 pointers into review and checkpoint files. These include reliability slice-1.md:27 (domestic non-DDP), slice-0.md:41 (CBP rate), slice-3.md:112 (no leap second), slice-6.md:115 (name is a claim), security slice-7.md:63 (LOW-1 accessors), audit slice-7.md:213 (N6), audit slice-6.md:215 (browser floor), slice-6-qa.md:33 (Safari, Firefox) and checkpoint slice-8.md:66 (pins manual).
- Wrong: **all 22 distinct pointers into specs/landed-cost-comparator-v1.md, specs/evals-and-harness.md and evals/CASES.md** (F1). Each one matches main and is off by one at HEAD, because this branch inserted a line above each of them:
  - the spec at line 85 (item 7 became 7 and 8);
  - specs/evals-and-harness.md at the E8 table row;
  - evals/CASES.md at line 165.

  Examples at HEAD:
  - LIM-MPF-VALUES cites spec :94, which is the customs value rule (MPF is :95).
  - LIM-MPF-INFORMAL cites :113, which is the intlFreightInsuranceInPrice rule (informal entry is :114).
  - LIM-PDF-NOT-BUILT cites :209, the "Slice 7 rules" heading (the PDF sentence is :210).
  - LIM-SELF-REPORTED cites CASES.md:192, which is E5.5 (E5.6 "self-reported" is :193).
  - LIM-SINGLE-RATER cites evals spec :53, the tariff line (single rater is :54).

  The full list, from my loop comparing `sed -n Np` at HEAD with `git show main:file`:
  - CASES.md:192;
  - evals spec :51, :52, :53;
  - spec :93, :94, :95, :99, :105, :108, :112, :113, :114, :165, :167, :169, :176, :177, :178 (also the :177-178 range), :190, :209, :212.

### 3f. gate.yml pins (R13)

- gate.yml lines 13, 14, 28 and 29 are `actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0` and `actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0`. `permissions: contents: read` is unchanged (lines 7-8).
- `git ls-remote` (run by me):
  - actions/checkout: `11d5960a...262 refs/tags/v4` and `11d5960a...262 refs/tags/v4.4.0`;
  - actions/setup-node: `49933ea5...020 refs/tags/v4` and `49933ea5...020 refs/tags/v4.4.0`.

  Neither tag has a `^{}` line, so both are lightweight tags pointing at a commit. v4 equals v4.4.0, so the pin is exactly what the tag ran.
- `gh run list --branch slice-8`: run 50584071414 (headSha a90acc9...) and run 50584351702 (523f6b6...), both with evals success and deploy success.
- `gh run view 50584071414 --log | grep "Download action repository"` printed four lines, two per job. Both jobs show `actions/checkout@11d5960a326750d5838078e36cf38b85af677262 (SHA:11d5960a...)` and `actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 (SHA:49933ea5...)`.
- The CI log for a90acc9 shows `E2 Traps 24/24`, `E8 Limits 4/4 ... no GREEN` and `Gate: PASS`.

### 3g. E5.12 can only fail by the missing function

- `grep -rn "previewQuote\|previewSticker" src public` prints nothing. The only uses are in evals/cases.mjs:1165-1173.
- The first two assertions (modules present, then `typeof S.previewQuote === 'function'`) come before any call, so the case cannot fail by a crash first.
- The case text equals reliability section 5. CASES.md:199 carries the R12 sentence ("raises the E5 floor to 12").

### 3h. Re-runs of agent claims

| Agent | Claim | My command | Result |
| --- | --- | --- | --- |
| security | MEDIUM-1: a deleted tag gives E8 RED and Gate PASS | L1 in 3e | same |
| security | pins are lightweight tags at real commits | 3f | same |
| security | `cmp` engine copies BYTE_SAME | `cmp` | same |
| security | privacy sweep 0 hits | sweep.py over the 17 changed files except history.csv | `private-only terms checked: 8 hits: 0` |
| reliability | P2 hidden mode prices at 12,819,567 cents, $256.3913; P4 array incoterm at 12,801,985, $256.0397 | p2.mjs on main and HEAD | same on main; both abstain at HEAD |
| reliability | E5.12 inverted value $4,499,775.0112 | BigInt division | same |
| builder | 216 calls byte-identical | 3d | same |
| builder | red at 44c6f4c | 3b | same |
| builder | LOW-3 response: "checked the cited spec lines by hand this session (lines 93 to 212 printed and read)" | 3e loop | **differs**: all 22 spec and CASES pointers are off by one at HEAD (F1) |

## 4. Builder follow-through on HIGH and BLOCKED items

| Source | Item | Response | Verified |
| --- | --- | --- | --- |
| reliability | L1 BLOCKED | "L1a": spec section 11 line 221, PROJECT_MEMORY.md:61; E8.1 checks generic patterns only | yes: no private terms in evals/cases.mjs (sweep 0 hits); L4 mutation caught |
| reliability | L2 BLOCKED | "L2a": E5.12 is the twelfth E5 case at floor 11 (spec line 221, CASES.md:199) | yes, 3a and 3g |
| reliability | R1 to R16 | **no builder response section** in reviews/reliability/slice-8.md or anywhere else (F3) | my own check, below |
| security | 0 HIGH; MEDIUM-1, LOW-1 to LOW-3 | builder response table in reviews/security/slice-8.md; 523f6b6 changes LIMITS.md lines 7, 54 and 59 to match | MEDIUM-1, LOW-1 and LOW-2 wording yes (3e). The LOW-3 claim is contradicted (F1) |

My R-item check, since none was recorded:

| R | Built? | Evidence |
| --- | --- | --- |
| R1 to R4 | yes | 3c |
| R5 | yes, not recorded | 3d. The SHA values and the 24 Refusals are not on file |
| R6 | yes | `cmp`, harness check |
| R7 | yes | 3b; E2 floor raise pending (C1) |
| R8 to R10 | yes | 3e; LIMIT_TAGS at cases.mjs:180 |
| R11, R12 | yes | 3g |
| R13 | yes | 3f. The optional pin self-check was not taken (allowed) |
| R14 | pending | post-merge production check (C3) |
| R15 | yes | specs/evals-and-harness.md tables now show E2 24, E5 12, E6 11, E8 4 |
| R16 | not applicable | no footer link was built (F4). `grep -rn LIMITS public/` prints nothing |

## 5. Spec drift (section 9 item 8 and section 11 "Slice 8 rules", spec lines 216-221)

Built as scoped:
- docs/LIMITS.md with E8 (floor 4, gating false until PASS);
- P1 to P4 fixed under "try to fix max", read as option (c) and logged at PROJECT_MEMORY.md:62;
- E5.12 red on purpose;
- Actions pinned to SHAs;
- DRAFTS_PRIVATE.md git-ignored (.gitignore:8);
- section 9 item 8 and the plan row "13 Deploy and limits ... 8" updated;
- section 11 line 170 now says "(slice 8)".

No idea was built; Lakshya chose none.

Deviations:
- **F2.** Spec line 219 and checkpoint answer Q3 say "Break-even is listed in LIMITS.md and the roadmap". It is in LIMITS.md, but not in docs/ROADMAP.md, and LIMITS.md:129 claims it is.
- **F4.** The checkpoint's reversible default "Where the page links to LIMITS.md: The footer gets one text link to the GitHub file on main" was accepted ("Reversible defaults: no changes"), and it was not built. The same checkpoint's Idea 1 is that link ("this idea is the explicit approval"), and Ideas 1 to 3 were declined. So the record contradicts itself. The builder resolved the conflict silently, without a line anywhere.

## 6. House rules

- Em-dashes: `git ls-files | xargs perl -CSD -ne 'print if /\x{2014}/'` printed nothing. This file has none.
- Display numbers: there is no src/ui; the page is public/ and only public/engine/index.js changed on this branch. `grep -nE "t\('[^']*[0-9]" public/view.mjs public/quote-form.mjs` has no hits.
- Privacy:
  - The sweep found 0 hits.
  - A name scan of every added line on the branch (excluding evals/results) for two capitalized words found only "Lakshya Jain", "Claude Code" and "Slip Robotics" (the banner), plus two phrase false positives.
  - `git check-ignore -v` gives `.gitignore:8:DRAFTS_PRIVATE.md` and `.gitignore:7:PRIVATE_NOTES.md`. DRAFTS_PRIVATE.md exists on disk and is untracked.
  - `git ls-files | grep -E "DRAFTS_PRIVATE|PRIVATE_NOTES|launch.json|\.pdf$"` prints nothing, and neither the resume PDF nor .claude/launch.json is in `git diff main...slice-8 --name-only`.
  - I saw no sign that anything was sent.

## 7. Questions and ideas

- The checkpoint exists. All five MUST ANSWER items have answers, committed in 44c6f4c before any engine code.
- Q2 "try to fix max" is an answer the builder interpreted as option (c). The interpretation is written out in the checkpoint (lines 106-107) and the decisions log, and every P was fixed, so nothing rests on an unasked choice.
- The reliability blocks L1 and L2 were answered before code.
- No idea was built.
- One mid-slice choice went unrecorded: the footer link (F4).

## 7b. Memory

- The decisions log has both slice 8 answer lines (PROJECT_MEMORY.md:61-62).
- There is no line for the security PASS or its builder responses. Minor; add it at close.
- The current state header still reads "slice 7 done" (line 93). By CLAUDE.md step 8 that follows the audit, so it is due at close, with C1 and C2.

## 8. Gaps, fixes and owners

Blocking (FAIL until done):
1. **F1, builder:** fix the 22 Source pointers in docs/LIMITS.md into specs/landed-cost-comparator-v1.md, specs/evals-and-harness.md and evals/CASES.md (list in 3e). Each moves by one line at HEAD; re-read each target sentence rather than adding one blindly. Then correct the LOW-3 response in reviews/security/slice-8.md, which claims they were checked. Optional, builder's call, and only with Lakshya's OK because E8 is a new frozen set: have E8.2 check a short quoted phrase per Source, which would have caught this. Until then, any later spec edit above a cited line shifts these pointers again without a failing case; the security LOW-3 note already says so.
2. **F2, builder:** add break-even (the FX or duty rate at which the ranking flips, the question for the sourcing lead) to docs/ROADMAP.md, as spec line 219 and answer Q3 require. Or, if Lakshya prefers, change LIMITS.md:129 and spec line 219 with his OK. Today LIMITS.md:129 is false.
3. **F3, builder:** add a builder response table to reviews/reliability/slice-8.md for L1, L2 and R1 to R16. Each row says built (with a file or case) or not (with a reason). R5 must carry the call count 216, "0 differences", the SHA-256 `0e7c7014...5a61` of both files, and the note that the 24 THROW lines are designed E7 Refusals, not crashes. Name the P and E8 mutations behind the history.csv lines at 05:00:55Z to 05:03:54Z (reliability 3.3 step 2 asked for them to be pasted). This repeats slice 7 F3.
4. **F4, builder with Lakshya's pick:** record which reading of the footer link he wants. Either the accepted default (one footer text link to docs/LIMITS.md on GitHub, checked first against E5.1's count of "slip" in page text, R16), or declined with Idea 1. Write his words in the checkpoint answers and spec section 11.

Conditions for merge (not for PASS; listed as asked):
- **C1, builder:** right after PASS, raise the E2 floor and baseline to 24 in evals/floors.json and in both specs/evals-and-harness.md tables (spec line 217). Until then a P1 to P4 regression passes CI (3c).
- **C2, builder:** in the close commit, set E8 `gating: true` and baseline 4 in floors.json and the evals spec tables. This is what makes LIMITS.md line 7's "blocks the build and the deploy" true, and closes MEDIUM-1 (3e: every LIMITS.md break passes CI today). Then update the PROJECT_MEMORY.md current state.
- **C3, builder, post-merge:** `curl -s <prod>/version.json` equals the first 7 characters of `git rev-parse main` (gate.yml writes `${GITHUB_SHA::7}`, R14). `curl -sI <prod>/` shows the five headers from vercel.json. Paste both into this file.
- **C4, Lakshya, post-merge:** the stranger check in a private window on production. The builder records only his seconds, date and browser. Today's stranger-loop.json was timed on `http://localhost:5174`, not production.

Non-blocking notes:
- N1: red-first in history.csv is improved (a 20/24 line before the tests commit), but the fixes existed in the working tree 42 s after it (3b).
- N2: checkpoint files should name their model, as slice 7's did.
- N3: docs/ROADMAP.md row F1 still says "spec drafted, Building first" (slice 0 text). This is not this slice's scope, but the sourcing lead may open the roadmap from LIMITS.md:129.
- N4: decisions log line for the slice 8 security PASS and its responses, at close.

## What I did not check

- Production response headers (I fetched only /version.json).
- A browser run of the page (only the engine changed under public/).
- The text of DRAFTS_PRIVATE.md (not opened, by instruction).
- Each of the 15 correct review-file pointers for meaning beyond the sentence printed.
- Whether Node and a real browser order ties the same way after P3. That is argued in reliability 1.4; I did not run a browser.

Credit by name:
- reliability-architect for P2 and P4. I reproduced both silent wrong numbers, and both are now abstentions. Also for the numbers-block design behind E8.3, which caught every number mutation I made, and for an R5 proof recipe I could re-run exactly.
- security-reviewer for MEDIUM-1, which turned into the right LIMITS.md wording, and for LOW-3, which named precisely the weakness F1 turned out to be.
- The builder for four surgical engine fixes, each caught by exactly its own case. Also for a byte-identical 216-call fingerprint, a red run that reproduces at its commit, pins looked up rather than typed, and a LIMITS.md whose 44 tags, numbers block and wording are otherwise careful and plain.

## Builder response (2026-12-20)

| Finding | What was done |
| --- | --- |
| F1 Source lines one off | Shifted (spec +1, evals spec +2, CASES.md +1, all from this branch's own edits) and every cited line printed and read. Commit 5601b85. |
| F2 break-even not on the roadmap | docs/ROADMAP.md rows added for E5.12 (red on purpose) and break-even (the question for the sourcing lead). Commit 5601b85. |
| F3 no reliability builder response | Added for L1, L2, R1 to R16, mutations and F1, with the R5 numbers. Commit 5601b85. |
| F4 footer link | Lakshya: "Add the link", then "Same-site copy" after a direct GitHub link failed frozen E5.2 (no external URL). Footer links to ./limits.txt, a byte copy staged by scripts/stage-public.mjs; new E8.5 seen red (no copy, wrong href) then green; browser check: the link opens /limits.txt as text/plain with no console error. |

## Re-audit 1 (HEAD f7a059c)

Auditor: activity-auditor (model: Opus 5.5, claude-opus-5-5), 2026-12-20. Scope: 5601b85 (F1 to F3) and f7a059c (F4) on branch slice-8. In the repo I changed only this file; my three harness runs added lines 233 to 235 to evals/results/history.csv and rewrote evals/results/latest.json, as every run does. Every mutation ran in a scratch copy made by `git archive HEAD` under /private/tmp/claude-501/s/023414247870/scratchpad/re8a. I did not open PRIVATE_NOTES.md or DRAFTS_PRIVATE.md (the sweep script reads PRIVATE_NOTES.md itself and prints only a count).

### Verdict: PASS

One-line reason: F1 to F4 are each done and proven by my own runs (every spec and evals Source lands on its sentence, the roadmap names E5.12 and break-even, the reliability builder response exists, and the footer link is recorded in Lakshya's words, staged byte for byte and caught by E8.5 and the stale check when broken). Three stale sentences in review files are left over; they are merge conditions M1 to M3 below, owner builder.

### F1: Source pointers (my run)

I printed every `specs/...:N` and `evals/...:N` Source in docs/LIMITS.md with `sed -n` (27 distinct pointers, 39 uses). Each one now lands on the sentence it describes. Examples: LIM-MPF-VALUES at spec :95 is "MPF defaults: FY2027 values (rate 0.3464%, min 34.58 USD, max 670.86 USD)"; LIM-MPF-INFORMAL at :114 is "MPF informal-entry case is not modeled in v1"; LIM-CARRY-BASE and LIM-PAY-OVERLAP at :115 are the G + F + D sentence and "the deposit and transit periods overlap"; LIM-LEDGER-TRUNCATION at :170 is the "Known limits for LIMITS.md (slice 8)" line; LIM-NO-RESUME at :177 contains "No resume."; LIM-PIPELINE-DIVERGENCE at :178-179 is "Known divergence (E7.8)"; LIM-CSV-NO-BOM at :191 contains "UTF-8, no BOM"; LIM-SINGLE-RATER, LIM-COST-ELEMENTS-ASKED and LIM-RATES-ILLUSTRATIVE at evals spec :55, :54 and :53 are the single rater, cost elements and real-rates sentences; LIM-SELF-REPORTED at CASES.md:193 is E5.6 "It is self-reported". The new spec line in f7a059c is at 221, below every cited line, so it shifted nothing. Credit: the builder re-read each target instead of shifting blindly.

Not done from F1: the LOW-3 builder response in reviews/security/slice-8.md:69 still says "The builder checked the cited spec lines by hand this session". The first audit showed 22 of those pointers were wrong at the time. Neither commit touches that file (`git log main..HEAD -- reviews/security/slice-8.md` lists only 523f6b6). See M1.

### F2: roadmap

docs/ROADMAP.md:12 names E5.12 (check before add, red on purpose) and :13 names break-even ("the FX or duty rate at which the landed ranking flips", "slice 8 answer Q3"). LIMITS.md:129 ("It is listed on the roadmap") is now true.

### F3: reliability builder response

reviews/reliability/slice-8.md ends with a builder response table of 20 rows: L1, L2, R1 to R16 each with evidence, the LIMITS mutations, and audit F1. R5 carries 216 calls, 24 THROW lines named as E7 refusals, cmp identical, and the SHA-256 prefix 0e7c7014af6cdf247fdc. R13 carries both full pin SHAs. Slack mark: R16 says "No footer link built ... waiting on Lakshya", which f7a059c made stale. The substance holds: the link text is "Known limits", E5.1's count of "slip" in page text is still 2 (`grep -o -i slip public/index.html | wc -l` gives 2) and E5 is 11/12 with only E5.12 failing. See M2.

### F4: footer link (my checks)

- Lakshya's words are recorded verbatim, "Add the link", then "Same-site copy": spec section 11 at specs/landed-cost-comparator-v1.md:221, the PROJECT_MEMORY.md decisions log (2026-12-20 line), CASES.md E8.5 and the f7a059c message. They match the two user messages passed to this audit as context. Slack mark: F4 also asked for the words in the checkpoint answers; reviews/checkpoints/slice-8.md is unchanged since 44c6f4c. See M3.
- public/index.html footer: `<p><a href="./limits.txt">Known limits</a></p>`, the only link in the footer and the only new markup; no digits added.
- `cmp public/limits.txt docs/LIMITS.md`: identical. scripts/stage-public.mjs adds `'public/limits.txt': readFileSync(... 'docs/LIMITS.md' ...)` to `want`, so the harness stale check (evals/run.mjs:21) covers it.
- scripts/serve.mjs maps .txt to `text/plain; charset=utf-8`. I served the scratch copy: `curl -D - http://localhost:5173/limits.txt` gave `HTTP/1.1 200 OK`, `content-type: text/plain; charset=utf-8`, `X-Content-Type-Options: nosniff`, and a body equal to docs/LIMITS.md. I did not run a browser (the builder reports one).
- E8.5 exists in evals/cases.mjs (last case) and in evals/CASES.md:228 (placed above E8.4, cosmetic).
- E5.2 unchanged: I pulled the E5.2 block (from `id: 'E5.2'` up to `id: 'E5.3'`) out of `git show main:evals/cases.mjs` and `git show HEAD:evals/cases.mjs`. Both are 55 lines, and `diff` is empty. `git diff main...HEAD -- evals/CASES.md` has no E5.2 line.
- LIMITS numbers block now says `E8 floor: 4` and `E8 cases: 5`, read from floors.json and the case list by E8.3.

Mutations (scratch copy, each restored before the next):

| Mutation | Result | Exit |
| --- | --- | --- |
| M-a: edit one word in docs/LIMITS.md, no restage | Harness check FAIL "stale: public/limits.txt"; E8 4/5 with E8.5 "public/limits.txt differs from docs/LIMITS.md"; Gate FAIL | 1 (strict) |
| M-b: href to ./LIMITS.md | E8.5 fails (deepEqual on the footer links); E8 4/5 at floor 4; Gate PASS, normal and strict | 0 |
| M-c: href to a GitHub URL | E5.2 fails "index.html names an external URL" (E5 10/12 RED) and E8.5 fails; Gate FAIL | 1 |
| M-d: delete public/limits.txt | Harness check FAIL "stale: public/limits.txt"; Gate FAIL | 1 |
| clean | E8 5/5, Gate PASS | 0 |

E8.5 or the gate catches every mutation. M-b passes the gate today only because E8's floor is 4 and E8 is not gating. That is the known MEDIUM-1 window, and it is why C2 below must set the E8 floor to 5, not 4. Credit: history.csv lines at 05:19:06Z (E8 3/5) and 05:19:17Z (E5 10/12, the GitHub URL failing E5.2) match the builder's account of seeing E8.5 red and the direct link failing frozen E5.2.

### Harness (this session)

`npm run evals`, exit 0, history.csv line 233 `2026-12-20T07:37:12.880Z,f7a059c,false,...,8/8,5/5`:

```
Set  Name            Direct  Pipeline  Floor  Baseline  Gating  Status
E1   Golden math     15/15   15/15     15     15        yes     GREEN
E2   Traps           24/24   24/24     20     20        yes     GREEN
E3   Properties      8/8     8/8       8      8         yes     GREEN
E4   Ranking         5/5     5/5       5      5         yes     GREEN
E5   UI and exits    11/12   -         11     11        yes     GREEN
E6   Ledger          11/11   -         11     11        yes     GREEN
E7   Pipeline        8/8     -         8      8         yes     GREEN
E8   Limits          5/5     -         4      0         no      GREEN

Failing cases (1):
  x E5.12 Check before add: the form shows the engine sticker per unit before the quote is added (red until built) not built: session previewQuote (next red metric)

Gate: PASS (0 gating set(s) or case(s) below floor)
```

`npm run evals:strict`, exit 0 (checked with `echo $?` on a separate run, line 235), history.csv line 234 `2026-12-20T07:37:20.401Z,f7a059c,true,...`: the same table with E8 `5/5 - 4 0 yes GREEN`, the same single failing case E5.12, and Gate PASS. All eight harness checks were ok in both runs. No floor was lowered: `git diff main...HEAD -- evals/floors.json` only adds the E8 entry (floor 4, baseline 0, gating false).

### House rules and privacy

- Em-dash: a Python byte scan of all 134 tracked files plus the untracked .claude/launch.json found 0 hits.
- No src/ui directory; the only display markup change is the footer link text, with no digits.
- `grep -rn -E "https?://" public/` gives no hits, so no external URL exists anywhere in public/ (page files and limits.txt).
- Privacy sweep (scratchpad sweep.py over the 24 files in `git diff --name-only main...HEAD`): "hits: 0". There is no e-mail address in the changed files except the noreply attribution.
- `git check-ignore -v DRAFTS_PRIVATE.md` gives .gitignore:8, and `git ls-files DRAFTS_PRIVATE.md PRIVATE_NOTES.md` is empty, so both files are untracked.

### Spec drift

F4 is recorded in spec section 11 (:221), so it is not drift. E8.5 is a new case in the E8 set, and the case traces to Lakshya's two picks. specs/evals-and-harness.md still says E8 has 4 cases (:18) and "4 of 4 after the slice 8 audit" (:43). Section 11 records "E8 has five cases; its floor becomes 5 at close", so these tables are a recorded pending edit (C2), not a hidden deviation.

### Before merge (builder)

- M1: correct the LOW-3 builder response at reviews/security/slice-8.md:69. It should say the pointers were one off and were fixed in 5601b85 (audit F1).
- M2: update the R16 row in reviews/reliability/slice-8.md: the link was built in f7a059c, its text is "Known limits", and E5.1's "slip" count is still 2.
- M3: add Lakshya's F4 words ("Add the link", then "Same-site copy") to the answers in reviews/checkpoints/slice-8.md.
- C1: E2 floor and baseline 24 in evals/floors.json.
- C2: E8 floor and baseline 5 with `gating: true` in evals/floors.json. Not 4: at floor 4 a broken href (M-b) still passes.
- C1 and C2 tables: specs/evals-and-harness.md lines 12, 18, 37 and 43 (case and floor tables) to match: E2 24, E8 5 cases with floor 5 and gating. This is a specs/ edit, already approved in section 11 lines 217 and 221.
- LIMITS numbers block: `E2 floor: 24` and `E8 floor: 5`, then run `node scripts/stage-public.mjs` so public/limits.txt matches. E8.3 and the stale check will fail until both are done, which is the intended mechanism.
- PROJECT_MEMORY.md: Current state (still dated 2026-12-19, slice 7, line 94) updated for slice 8, and a decisions log line for the slice 8 security PASS and this audit PASS (N4).
- Then `npm run evals:strict` is green with exit 0 and its table is pasted.

### Post-merge (builder, then Lakshya)

- C3: `curl -s <prod>/version.json` equals the first 7 characters of `git rev-parse main`. `curl -sI <prod>/` shows the five vercel.json headers. `curl -sI <prod>/limits.txt` gives 200 with a text/plain content type, and its body equals docs/LIMITS.md. Paste all three here.
- C4: Lakshya's stranger check in a private window on production, including one click on Known limits. The builder records only his seconds, date and browser.

### Credit

- Builder: F1 done properly (each target re-read, not shifted blindly). F4 found and reported that a GitHub link would break frozen E5.2, instead of loosening E5.2. The same-site copy reuses the existing staging and stale check with one line, and E8.5 pins both the href and the bytes.
- Lakshya: a two-word pick that kept every frozen case intact.

### What I did not check

- A real browser click on the link (I used curl on the local server), and production.
- The meaning of review-file pointers (reviews/...:N) beyond the first audit's spot checks; F1 covered only specs/ and evals/.
- The contents of PRIVATE_NOTES.md and DRAFTS_PRIVATE.md.

## Post-merge results (2026-12-20, builder and Lakshya)

- C3, run by the builder after PR #9 merged as 9fbefa2:
  - `curl -s <prod>/version.json` gives `{"commit":"9fbefa2"}`; `git rev-parse main` starts with 9fbefa2. Match.
  - `curl -sI <prod>/` shows: content-security-policy permissions-policy referrer-policy x-content-type-options x-frame-options (five of five).
  - `curl -sI <prod>/limits.txt` gives: HTTP/2 200  content-type: text/plain; charset=utf-8 ; the body is byte-identical to docs/LIMITS.md.
  - CI on main for that commit: evals success, deploy success.
- C4, Lakshya's stranger check on production in a private window: 52 seconds, Chrome. His words: "52sec chrome". The date is the day he reported it; he gave no date. Whether he clicked Known limits is not in his report, so it is not recorded as done.
