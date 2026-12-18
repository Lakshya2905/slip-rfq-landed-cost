# Activity audit: slice 2

Auditor: activity-auditor, 2026-12-18. Model: Opus (claude-opus-5-5). Branch slice-2, uncommitted. I edited nothing in src/, specs/, evals/ or data/. Mutation runs used a copy of the repo in my scratchpad (no .git, no PDF, no private notes). After the runs, `cmp` showed the repo engine was untouched.

## Verdict: FAIL

One-line reason: the engine, harness and mutation checks all hold, but the build drops part of what Lakshya approved for INPUT CONFLICT (a duty rate on a DDP or USMCA quote, and the matching E2.12 sub-check) and adds triggers nobody approved. None of this is recorded in spec section 11. That is the same failure class as slice 1 F1.

Redo: the builder (main session) fixes F1 below. No agent needs to redo its file. Then rerun `npm run evals` and ask for a re-audit. The non-blocking notes N1 to N9 should be handled in the same pass where they are cheap. N1 is the one that matters most.

## Blocking finding

F1. INPUT CONFLICT triggers do not match the approved text and the gap is not recorded (builder).
- Approved text:
  - Checkpoint Q1 (a) (reviews/checkpoints/slice-2.md, Q1, answered "1a, keep all extra names") defines INPUT CONFLICT to include "a duty rate on DDP or USMCA".
  - The accepted reversible default "DDP CHECK meaning" says "A DDP quote that also carries freight or a duty rate gets INPUT CONFLICT as well".
  - Idea 1 (ii), approved by "ideas 1 2 3", says "E2.12 INPUT CONFLICT on a DDP quote carrying a duty rate and on a FOB quote carrying intlFreightInsuranceInPrice".
  - B1 removed only the unknown-key trigger.
- Built:
  - src/engine/index.mjs:248-252 has three triggers: intlFreightInsuranceInPrice off CIF, CIP or DAP; freight lines the Incoterm does not need; and fx.USD not 1. There is no duty-rate check.
  - The new frozen line evals/CASES.md E2.12 and the E2.12 code (evals/cases.mjs) keep only the FOB half.
- Shown by mechanism (scratchpad probe against the repo engine):
  ```
  DDP+duty flags ["DDP CHECK"] 10585742
  USMCA+duty flags ["USMCA CHECK"] 9438673
  DDP+freight ["DDP CHECK","INPUT CONFLICT"] 10585742
  ```
  A duty rate typed on D or C is ignored with no flag. Spec section 12 phase 10 uses exactly this example ("DDP quote with a duty value entered").
- Addition nobody approved: "FX for USD is not 1" (index.mjs:251) comes from reliability edge case 10. It is not in the checkpoint, the reliability Builder response, or spec section 11.
- Smaller text drift (fix it in the same pass): the accepted DDP CHECK default also reminds the reviewer "that no tariff surcharge clause can be added later". The note at index.mjs:243 leaves that out.
- Fix: either build the duty-rate trigger and add the DDP-with-duty sub-check to E2.12 (inside the approved Idea 1 text), or get Lakshya's OK to drop it. Then write the full INPUT CONFLICT trigger list, including the fx.USD rule, into spec section 11 with his approval.

## 1. Attendance

Due this slice (docs/PROJECT_STRUCTURE.md, CLAUDE.md workflow): build-interviewer, reliability-architect, security-reviewer, activity-auditor. tools-researcher and skills-advisor run once at kickoff, and their files are in research/.

| Agent | File | Present |
| --- | --- | --- |
| build-interviewer | reviews/checkpoints/slice-2.md (154 lines) | yes |
| reliability-architect | reviews/reliability/slice-2.md (236 lines, with Builder response) | yes |
| security-reviewer | reviews/security/slice-2.md (84 lines, with Builder response) | yes |
| harness output | reviews/audit/slice-2-evals.txt (21 lines) | yes |
| activity-auditor | this file | yes |

Attendance: PASS.

## 2. Evidence check

| File | With evidence | Without | Slack marks |
| --- | --- | --- | --- |
| checkpoints/slice-2.md (build-interviewer) | Every question cites files. Trade facts are marked UNVERIFIED with "verify with broker". Hand day-of-year arithmetic is shown. | It says it ran no code, which is honest. | (a) It counts "17 inputs" for E3.2 but lists 18: 10 per quote plus 8 assumptions. (b) D's lead-time arithmetic was wrong and the builder corrected it in the file. Minor. |
| reliability/slice-2.md (reliability-architect) | About 60 findings with file:line, a full monotonicity proof, the FX counterexample and day arithmetic. I checked the boundary claim (A lands exactly on need-by from 2026-12-28 and is late from 2026-12-29): matches (probe output below). | None. | (a) Its MPF test baseline (rate 0.003464, min 100) cannot make the min bind. Its own figure says raw MPF is at least 145.88, which is above 100. The builder caught this. (b) It claims the E2.4 differential "still holds" in slice 6. That is false, and I proved it (N1). |
| security/slice-2.md (security-reviewer) | Greps with output, a forgery and fuzz list, a privacy sweep with counts only, PDF status. I re-ran its URL and secrets greps and got the same hits (it left out the localhost line at scripts/serve.mjs:12, which is trivial). I re-ran its approve and export forgeries and got the same codes. | The fuzz script is not kept, so the fuzz list cannot be replayed from the file. | A leftover "(To be filled in by the builder.)" placeholder sits above the real Builder response. MEDIUM-1 asks for floors to be raised now, which is against CLAUDE.md step 8. The builder rejected it with a reason. |

Credit:
- The builder caught the reliability MPF baseline error, and its 0.001 test rate is right: 0.001 x 42,112 = 42.11 is below min 100, so both clamps bind.
- Reliability's B2 holes were real: my M1 and M8 below would have passed under the old refuses().
- The security forgery list (Proxy, Object.create, structuredClone, spread) is thorough.

## 3. Re-verify by mechanism

`npm run evals`, run by me this session, exit 0:
```
generator check: seed matches planted data, answer key is current
Decision date: 2026-12-21 (from data/seed.json)
Harness check: ok evals/exact.mjs selfTest against the E1 hand calcs
Harness check: ok data/answer-key.json matches the E1 literals in evals/cases.mjs
Set  Name            Passed  Floor  Baseline  Gating  Status
E1   Golden math     15/15   15     15        yes     GREEN
E2   Traps           15/15   10     0         no      GREEN
E3   Properties      8/8     7      6         no      GREEN
E4   Ranking         5/5     5      5         yes     GREEN
E5   UI and exits    0/6     6      0         no      RED
Failing cases (6): E5.1 to E5.6 (all TODO)
Gate: PASS (0 gating set(s) below floor)
EXIT=0
```
`npm run evals:strict`, exit 1:
```
E1   Golden math     15/15   15     15        yes     GREEN
E2   Traps           15/15   10     0         yes     GREEN
E3   Properties      8/8     7      6         yes     GREEN
E4   Ranking         5/5     5      5         yes     GREEN
E5   UI and exits    0/6     6      0         yes     RED
Gate: FAIL (1 gating set(s) below floor)
EXIT=1
```
- These match the builder's table in reviews/audit/slice-2-evals.txt and the tables in the reliability and security files.
- history.csv: 26 lines before my normal run, 27 after. The new row is `2026-12-18T20:56:24.044Z,0ee85cb,false,15/15,15/15,8/8,5/5,0/6`.
- Floors: `git diff main --quiet -- evals/floors.json data/ evals/exact.mjs evals/gen.mjs` is empty. floors.json still reads E2 floor 10 and E3 floor 7, both non-gating. Nothing was raised early and nothing was lowered.
- After PASS, the raise goes E2 to 15 and E3 to 8, both gating, as specs/evals-and-harness.md section 5 now says.

Frozen-case edits (git diff main -- evals/cases.mjs, 15 removed lines, every one accounted for):

| Edit | Approval | Stricter or value-preserving? |
| --- | --- | --- |
| refuses() now requires name Refusal and a string code | B2 (i), "B2 yes" | stricter |
| E2.4: code UNACKNOWLEDGED_FLAG plus the differential | B2 (ii) | stricter (see N1 for its slice 6 problem) |
| E2.10: code NOT_APPROVED plus a forged `{ ...r, approved: true }` | B2 (iii) | stricter |
| E3.4: line and input provenance must be one of the four values | Q4, "4a" (N8) | stricter |
| E1.1 to E1.4 literals moved to the exported E1_KEY | accepted reversible default "Harness wiring" | Unchanged. I extracted the LINES, total, unit, sticker and memo literals from main and from the branch, and `diff` is empty for all 4 rows. The qty values (500, 400, 400, 400) are equal too. |
| E3.7 regex also rejects `import(` and `require(` | same default (audit N5) | stricter |
| E3.2 TODO replaced by a real case | checkpoint E3.2 design | new assertions |

Mutations (scratchpad copy, harness run per mutation, failing cases listed):
```
M1 approve always refuses (right code) -> E2.4
M2 INPUT CONFLICT always on -> E2.12
M3 fixed decision date -> E3.8
M4 clock read -> E3.8
M5 EXPIRED quotes dropped from ranking -> E2.4 E3.8
M6 date changes a number -> E3.8
M7 export trusts approved:true -> E2.10
M8 approve crashes with TypeError -> E2.4
M9 USMCA CHECK always on -> E2.15
M10 provenance label outside four values -> E3.4
```
Harness self-checks fail when they should:
- Answer key total for A + 1 gives "Harness check: FAIL ... answer key differs for A" and Gate FAIL.
- exact.mjs A literal + 1 gives "Harness check: FAIL ... E1.1 A total: got 12831451, CASES.md says 12831452" and Gate FAIL.

Flags never change numbers:
- In src/engine/index.mjs, compute() (lines 127-172) and the ranker (rankBy at 233-237, ranking at 293-297) contain 0 references to flags. quoteFlags() (240-262) runs after compute() and landedCost() and returns only names and notes.
- My own run of the seed at four dates (2026-12-21, 2027-06-01, none, "garbage") gave identical totals {A 12831451, B 9042544, C 9438673, D 10585742} and ranks B1 C2 A3 D4 every time. Flags changed: at 2027-06-01 every quote is EXPIRED and LATE RISK, and the last two runs show DATE CHECKS SKIPPED.

Clock, independence, network:
- `grep -rnE "Date\.now|new Date|performance\.now|process\.hrtime" src/` gives none. Date.UTC in dayNumber() is pure arithmetic.
- evals/exact.mjs imports only node:fs.
- No fetch or URL in src/.
- seed.json is unchanged against main.

Other probe results:
- approve(undefined decision) gives BAD_DECISION.
- A spread copy gives NOT_A_COMPARISON.
- With no reviewer: MISSING_REVIEWER. An award quote not in the comparison: AWARD_NOT_RANKED.
- A full valid decision gives NotImplemented, so the success path is not built.
- exportCsv(null), exportCsv(undefined) and exportCsv(compare output) all give NOT_APPROVED.
- MOQ exactly 800 gets no EXCESS MOQ.

Agents' claims re-run: the security greps and forgeries, and the reliability arithmetic, as above. The builder's mutation list in the reliability Builder response matches my M1, M2, M7, M8, M9 and M10. All results agree with the agents, except the reliability slice 6 claim (N1).

E2.4 and E2.10 pass on refusal paths only. The approve success path and the CSV are not built (index.mjs:322, :328), as the checkpoint asked me to confirm.

## 4. Builder follow-through

- Reliability B1, B2 and B3: each has Lakshya's answer ("B1a B2 yes B3 yes") and a builder response, and each is in spec section 11 and the code:
  - Freight allow-list: index.mjs:98.
  - Refusal, brand and freeze: index.mjs:23-26, 63-65, 304-305 and 313-329.
  - Whole-number lead time and the date round-trip: index.mjs:97 and 54-62.
  - DATE CHECKS SKIPPED: index.mjs:301-302.
- Reliability SHOULD items 1 to 7: done. The skipped ones are listed with reasons in the Builder response.
- One SHOULD was skipped without a note: date field classes in notes (N3).
- Security: 0 HIGH. MEDIUM-1 was rejected with a reason (CLAUDE.md step 8), which is correct. LOW-1 to LOW-4 are carried to slices 5 and 6, each with a reason.
- Follow-through PASS, apart from F1.

## 5. Spec drift (section 9 slice 2 and section 11 slice 2 rules against the build)

- Section 9 scope: "Validation and abstention, made structural with types. E2 and E3 green." Built: RankableQuote and comparison brands, and E2 15/15 and E3 8/8. Matched.
- Section 11 slice 2 rules, all matched in the code:
  - flag shape plus flagNotes
  - landedCost() has no flags
  - the 13 names
  - abstained quotes get only NEEDS INPUT
  - rfq.today with strict EXPIRED and LATE RISK
  - refusal codes
  - the four provenance values with "verify with broker" as a note
  - usmcaQualifies is "from quote"
  - the new cases
  - B1, B2 and B3
- Unrecorded deviations: F1.
- Recording gaps that do not block: N2, N3 and N4.
- The E3.2 MPF test baseline (rate 0.001, min 100, max 200) is a test fixture, not engine behavior or spec text. Its reason is in the reliability Builder response and checks out by arithmetic. It needs no spec section 11 line.

## 6. House rules

- Em-dashes: 0 hits in 56 tracked and untracked non-ignored files, excluding the PDF. Positive control: a file with U+2014 gives 1 hit. I checked this audit file after writing it.
- Hard-coded display numbers: src/ui does not exist yet (slice 5). The engine builds every number in notes and formulas from computed values.
- Privacy sweep against the PRIVATE_NOTES.md terms (19 terms: the name parts, the product term, the posting site, call quote phrases, call and send date forms, role title, email time). Counts only:
  - 17 terms: 0 hits.
  - One term: 23 hits, all inside other words ("internal", "international"), 0 as a whole word.
  - One generic phrase: 2 hits, PROJECT_MEMORY.md:36 and reviews/security/slice-0.md:53. Both were already accepted at slice 0 and carry no date or person.
- Resume PDF: untracked, `git diff --cached --name-only` is empty, `git ls-files | grep -ci pdf` is 0. I did not open it.
- PRIVATE_NOTES.md is git-ignored (.gitignore:6).

## 7. Questions and ideas

- The checkpoint exists. All 4 MUST ANSWER items have answers in the Answers section, and the slice 2 decisions-log line quotes "1a 2a 3a 4a 5 yes, ideas 1 2 3".
- Reliability BLOCKED items have answers, quoted as "B1a B2 yes B3 yes".
- Ideas 1 to 3 had his yes before they were built.
- Ideas logged during the build (pack-multiple excess, the two boundaries, the flip readout) are not built. I checked: no case asserts them.
- One built trigger had no approval: fx.USD (F1).

## 7b. Memory

- Decisions log: both slice 2 lines are present.
- Current state still reads "slice 1 done". Next steps still say "Slice 2 ...". Open questions still asks for an OK on the stale evals spec lines, which Lakshya gave this slice ("5 yes").
- Under CLAUDE.md step 8 these update after PASS, so they do not block. The stale open question should go now (N7).

## 8. Models

- Verifiable: I run on Opus (claude-opus-5-5), from my own runtime. The reliability file states "Model: Opus (claude-opus-5-5)".
- Not verifiable from files: the .claude/agents/*.md frontmatter has no model field, so the model is picked per call by the main session. The checkpoint and security files do not state a model. The memory rule says build-interviewer and security-reviewer run on sonnet, but I cannot confirm it from any file.
- Recommendation: each agent writes its model in its header line, as reliability did.

## Non-blocking notes

- N1. The E2.4 differential will turn RED in slice 6.
  - It asserts `assert.throws(..., err.name !== 'Refusal')` (evals/cases.mjs, E2.4), so it needs a throw.
  - I made approve() return a record instead of NotImplemented in the scratch copy. Result: "E2.4 ... Missing expected exception", E2 14/15.
  - The approved B2 (ii) wording is "must NOT throw a Refusal". Rewriting it now as "does not throw a Refusal" (try/catch) matches that text and avoids a frozen-case edit later. Recommended in this pass.
- N2. Spec section 11: the slice 1 line "Generator: data/generate.mjs plants ..." (already on main) now sits under the Slice 2 heading, because the slice 2 block was inserted above it. Move it back above "Slice 2 rules".
- N3. Spec section 11 "Field classes for dates" has no surface. Dates never appear as line inputs, and the EXPIRED and LATE RISK notes do not label the decision date as a user assumption (FX EXPOSURE does). Reliability section 5 asked for this. Either add it or record it as slice 5 work.
- N4. Test parameters differ from the checkpoint design text, with no note:
  - E3.2 bump sizes (unit price +5% rounded, not +10% rounded up; duty additional +0.05; nre +500; transit +5; assumption bumps as fixed steps, not +25%).
  - E3.8 uses 4 seeded plus 40 generated quotes, not 100.
  - The "each bump raises at least one quote" guard and E3.8's five dates keep both checks strict. One line in the reliability Builder response is enough.
- N5. The validateQuote doc comment (index.mjs:71-72) still says "Slice 1 is a presence check only; flags arrive in slice 2". Its `flags: []` return is now dead.
- N6. reviews/security/slice-2.md has an empty "(To be filled in by the builder.)" Builder response heading above the real one.
- N7. PROJECT_MEMORY.md open question 1 is answered. Remove it when the current state is updated.
- N8. Q4 is recorded as "(a); E3.4 tightened". Lakshya's literal word was "4a". The Q4 recommendation bundled the tightening, so this reading is fair, and the edit is stricter only. Noted for the record.
- N9. VALIDITY UNKNOWN only fires when rfq.today is valid. That is reasonable (DATE CHECKS SKIPPED covers it) but it is not written down.

## What clears this FAIL

1. F1: make the INPUT CONFLICT triggers match the approved text (duty rate on DDP or USMCA, E2.12 DDP sub-check), or get Lakshya's OK to drop that. Record the full trigger list, including fx.USD, in spec section 11. Restore or record the DDP CHECK surcharge wording.
2. Rerun `npm run evals` and paste the table.
3. Ask for a re-audit. I will re-run the DDP and USMCA duty probe and the mutation set.

## Builder response (2026-12-18)
- F1: fixed to match the approved text. INPUT CONFLICT now fires on a duty rate entered on a DDP or USMCA quote (the value is not used), next to the existing triggers. The unapproved "FX for USD is not 1" trigger is removed. The DDP CHECK note now includes the tariff surcharge clause reminder. E2.12 gained the approved DDP half (D with a duty rate costs 10,585,742 cents like clean D, gets INPUT CONFLICT, clean D0 does not). The full trigger list is in spec section 11, recorded as approved in Q1 (a) and idea 1, with no new behavior beyond that approval.
- N1: E2.4's acknowledged branch now passes when approve() returns or throws anything other than a Refusal, so slice 6's success path will not turn it red.
- Spec placement: the slice 1 Generator line moved back above the slice 2 rules.
- Date labels: EXPIRED and LATE RISK notes say the decision date is a user assumption.
- Leftovers: validateQuote comment updated, empty security placeholder removed, the answered open question removed from PROJECT_MEMORY.md.
- E3.2 and E3.8 settings: kept as built (60 quotes, the listed bumps, 5 decision dates); both are stricter than or equal to the checkpoint design.
- Probe: C with a duty rate gets USMCA CHECK and INPUT CONFLICT; D with a duty rate gets DDP CHECK and INPUT CONFLICT; seeded flags unchanged (A FX EXPOSURE, C USMCA CHECK, D DDP CHECK).
- After the fixes: `npm run evals` exit 0, E1 15/15, E2 15/15, E3 8/8, E4 5/5, Gate PASS (reviews/audit/slice-2-evals.txt).

## Re-audit (2026-12-18, activity-auditor, Opus)

### Verdict: FAIL

One-line reason: F1 and the notes are fixed in the code and hold up when I re-run them. But the new spec section 11 trigger list is narrower than the code in one place, so one behavior is still not recorded.

Redo: the builder (main session), a one-line spec fix (RF1). No agent needs to redo its file.

### RF1 (blocking): the recorded trigger list does not match quoteFlags
- The spec says INPUT CONFLICT fires for "intlFreightInsuranceInPrice on EXW, FCA or FOB".
- The code fires on any Incoterm outside CIF, CIP and DAP: `!PRICE_INCLUDES_FREIGHT.has(q.incoterm) && q.intlFreightInsuranceInPrice` in quoteFlags. That includes DDP.
- Probe against the repo engine: D with intlFreightInsuranceInPrice 100 gives `["DDP CHECK","INPUT CONFLICT"]`, with the note "freight and insurance in price is entered on a DDP quote and is not deducted."
- The behavior is right under the defining sentence of Q1 (a): "a value was entered that this quote's Incoterm ignores". The written list just leaves it out.
- I saw this trigger shape in the first audit and did not name it. That was my miss. The rule is the same either way: the spec has to describe what the code does.
- Fix, recommended: change the spec line to "intlFreightInsuranceInPrice on any Incoterm other than CIF, CIP or DAP (EXW, FCA, FOB, DDP)". The other option is to narrow the code to EXW, FCA and FOB. That would let a DDP value be dropped silently, which goes against "flags, never fixes".

### Did the recording need a fresh OK from Lakshya?
- No, for what was recorded:
  - The checkpoint's accepted default "Spec text" says section 11 gets one line for each answer and default.
  - The trigger list, the DDP CHECK wording and the date labels all copy text Lakshya already accepted: Q1 (a), idea 1 (ii), the DDP CHECK default, and the existing date field-class rule.
  - Removing the USD FX trigger goes back to the approved text.
- The RF1 wording fix also needs no fresh OK, because it is covered by the Q1 (a) defining sentence. A change that goes beyond Q1 (a) would need his OK.

### Checked by mechanism
- **quoteFlags:**
  - The new trigger is `(c.ddp || c.usmca) && q.dutyRate != null`. The USD FX trigger is gone: with fx.USD = 2, B gets no INPUT CONFLICT.
  - The DDP CHECK note now includes the tariff surcharge clause.
  - The EXPIRED and LATE RISK notes say "(user assumption)".
  - Probe results:
    - D with a duty rate: `["DDP CHECK","INPUT CONFLICT"]`, total 10585742.
    - C with a duty rate: `["USMCA CHECK","INPUT CONFLICT"]`, total 9438673.
    - Seed flags are unchanged: A FX EXPOSURE, C USMCA CHECK, D DDP CHECK.
- **E2.12:**
  - The FOB half is unchanged.
  - The DDP half asserts that D's total is 10585742, that D has INPUT CONFLICT and that the clean D0 does not.
  - The CASES.md E2.12 line matches the code.
- **E2.4:** the acknowledged branch is now a try/catch that fails only on a Refusal. That matches B2 (ii) ("must NOT throw a Refusal") and is no weaker on the refusal side.
- **Spec placement and leftovers:**
  - The slice 1 Generator line is back above "Slice 2 rules" (spec lines 122 and 125).
  - The security file no longer has the placeholder (0 hits).
  - The answered open question is gone from PROJECT_MEMORY.md. The current-state row still mentions it, which is updated after PASS (step 8).
- **Frozen paths:** `git diff main --quiet -- evals/floors.json data/ evals/exact.mjs evals/gen.mjs` is empty, so floors are unchanged and seed.json is unchanged.

`npm run evals`, exit 0 (NORMAL EXIT=0):
```
generator check: seed matches planted data, answer key is current
Decision date: 2026-12-21 (from data/seed.json)
Harness check: ok evals/exact.mjs selfTest against the E1 hand calcs
Harness check: ok data/answer-key.json matches the E1 literals in evals/cases.mjs
Set  Name            Passed  Floor  Baseline  Gating  Status
E1   Golden math     15/15   15     15        yes     GREEN
E2   Traps           15/15   10     0         no      GREEN
E3   Properties      8/8     7      6         no      GREEN
E4   Ranking         5/5     5      5         yes     GREEN
E5   UI and exits    0/6     6      0         no      RED
Gate: PASS (0 gating set(s) below floor)
```
`npm run evals:strict`, exit 1 (STRICT EXIT=1). E1 to E4 are GREEN and gating, E5 is 0/6 RED, and the output reads "Gate: FAIL (1 gating set(s) below floor)".

history.csv went from 30 to 31 lines on my normal run. The last row is `2026-12-18T21:03:19.455Z,0ee85cb,false,15/15,15/15,8/8,5/5,0/6`.

Mutations (fresh scratchpad copy; afterwards `cmp` showed the repo engine was untouched):
```
R1 drop duty-rate trigger -> E2.12
R2 duty-rate trigger USMCA only (DDP dropped) -> E2.12
R3 DDP uses the entered duty rate -> E2.12 E3.7
R4 INPUT CONFLICT always on -> E2.12
R5 approve always refuses -> E2.4
R6 approve success returns a record (slice 6 shape) -> NOTHING CAUGHT (correct: N1 fixed, E2.4 survives slice 6)
R7 fixed decision date -> E3.8
```

House rules:
- Em-dashes: 0 in the 14 changed and new files, excluding the PDF.
- Privacy sweep of the same files, using whole-word matching with the 19 PRIVATE_NOTES.md terms:
  - 0 hits for 18 terms.
  - 1 hit for one term, the generic phrase at PROJECT_MEMORY.md:36, which was accepted at slice 0.
- Nothing is staged, and the PDF is untracked and was not opened.

### Non-blocking
- The USMCA half of the duty-rate trigger is not pinned by any case. Dropping only the USMCA half would pass. This is within the approved idea 1 (ii), which named only DDP. Worth one assertion in E2.15 later, with Lakshya's OK.
- The E3.2 and E3.8 settings were kept as built, and the reason is recorded in the Builder response. That is acceptable.

### What clears this FAIL
Fix the RF1 wording in spec section 11. No new run of the harness is needed for a spec-only edit, but paste `npm run evals` anyway, then ask for a re-check of that one line.

## Builder response to re-audit (2026-12-18)
- RF1: spec section 11 now says INPUT CONFLICT fires for intlFreightInsuranceInPrice "on any Incoterm other than CIF, CIP or DAP (EXW, FCA, FOB, DDP)", matching the code. Covered by the Q1 (a) defining sentence; no code change.
- USMCA half of the duty-rate trigger has no case yet: logged as an idea for Lakshya in the slice 2 checkpoint, not added.
- `npm run evals` after the fix: exit 0, E1 15/15, E2 15/15, E3 8/8, E4 5/5, Gate PASS (reviews/audit/slice-2-evals.txt).

## Re-check (2026-12-18, activity-auditor, Opus)

### Verdict: PASS

One-line reason: RF1 is fixed. All three triggers in the spec section 11 INPUT CONFLICT list now match quoteFlags, the engine is the same file I audited, and the harness is green at every gating floor.

- **Spec matches code, all three triggers:**
  - The spec says "intlFreightInsuranceInPrice on any Incoterm other than CIF, CIP or DAP (EXW, FCA, FOB, DDP)".
  - The code agrees. src/engine/index.mjs:34 defines `PRICE_INCLUDES_FREIGHT = new Set(['CIF', 'CIP', 'DAP'])`, and index.mjs:249 fires the trigger when the Incoterm is not in that set.
  - The other two triggers also match: unneeded freight lines (c.fIgnored) and a duty rate on DDP or USMCA (`(c.ddp || c.usmca) && q.dutyRate != null`).
- **No code change:** `cmp` shows src/engine/index.mjs is byte-identical to the copy I mutated at the re-audit. floors.json and data/ are still unchanged against main.
- **Harness:** `npm run evals`, run by me, exits 0. E1 15/15, E2 15/15, E3 8/8, E4 5/5, E5 0/6 (RED, not gating). Both harness self-checks are ok. Gate PASS. history.csv went from 35 to 37 lines over my two runs.
- **Strict mode:** `evals:strict` exiting 1 was confirmed at the re-audit. Nothing in the engine or cases has changed since then.
- **USMCA half of the duty-rate trigger:** logged as an idea in reviews/checkpoints/slice-2.md:155, waiting for Lakshya. It is not built.
- **Sweeps** of the spec, checkpoint and this file:
  - Em-dashes: 0.
  - Privacy: 0 hits for all 19 PRIVATE_NOTES.md terms (whole word).
- **After this PASS (CLAUDE.md step 8):**
  - Raise E2 to floor 15 and E3 to floor 8, both with `gating: true`.
  - Update the current state in PROJECT_MEMORY.md.
  - Stage files by name and check that no .pdf is staged before the commit.
