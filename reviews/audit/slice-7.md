# Activity audit: slice 7 (model: opus, Opus 5.5, claude-opus-5-5)

Auditor: activity-auditor, 2026-12-19. Scope: branch slice-7 against main 99f9eb7 (`git log main..slice-7`: 8af64f1 tests first, a6826e1 build, e955f20 review fixes, 26f79cf security PASS and LOW-2, LOW-3 fixes). In the repo I changed only this file. `npm run evals` and `npm run evals:strict` rewrote evals/results/history.csv and evals/results/latest.json, as they do on every run; I did not restore them. Every mutation ran in a scratch copy made by `git archive` under /private/tmp/claude-501/s/023414247870/scratchpad/audit7 (no .git, PDF, PRIVATE_NOTES.md, .env or .claude). I did not open PRIVATE_NOTES.md.

## Verdict: FAIL

One-line reason: the engine, the new cases and the evidence are mostly strong, and every mutation I made was caught by a named case. But four things do not hold up. (a) A frozen case lost two assertions: E6.3's text and golden-head checks now sit inside a `//` comment. (b) The L2 record says "L2a" but describes the other option in the reliability file. (c) The reliability review has no builder response for R1 to R21, and four R-items were not built as written. (d) e955f20 went in after the security review and was never reviewed; it carries acknowledgement ticks from one run into the next. Redo: builder (F1, F2, F3), security-reviewer (F4), and Lakshya (F2 answer, F5 hand pass).

## 1. Attendance

| Agent due at slice 7 (docs/PROJECT_STRUCTURE.md) | File | Present |
| --- | --- | --- |
| tools-researcher, skills-advisor | research/ (kickoff only) | not due again; the checkpoint cites research/existing-tools.md line 181 and section 1c |
| build-interviewer | reviews/checkpoints/slice-7.md | yes, 5 MUST ANSWER items, answers recorded at lines 143-149 ("1a 2a 3a 4a 5a, Other needs note yes") |
| reliability-architect | reviews/reliability/slice-7.md | yes, BLOCKED on L1 to L3, then answered ("L1a L2a L3 yes", spec section 11 lines 215-218). No builder response section (F3) |
| security-reviewer | reviews/security/slice-7.md | yes, PASS, 0 HIGH, 0 MEDIUM, 4 LOW, with a builder response. Its scope is 8af64f1 and a6826e1 only; e955f20 is unreviewed (F4) |
| builder harness evidence | slice-7-evals-red.txt, slice-7-evals-green.txt | yes, both present |
| screenshots | reviews/audit/slice-7-screens/ (3 jpg) | yes. All are dated 17:08, before e955f20 (17:11) and 26f79cf (17:14) (see F5) |
| hand pass (checkpoint Q5 (a): "recorded in reviews/audit/slice-7-qa.md") | reviews/audit/slice-7-qa.md | **missing**, and no deferral is recorded (F5) |
| E5.6 re-time (checkpoint default, Lakshya agreed) | reviews/audit/stranger-loop.json | still the slice 6 record (90 s, 2026-12-19, last committed 03:30 Dec 19). Lakshya's open item (condition C2) |

## 2. Evidence check

| File | Findings with evidence | Without | Slack marks |
| --- | --- | --- | --- |
| checkpoints/slice-7.md (build-interviewer, sonnet) | Every question names the files and line refs it rests on; UNVERIFIED is marked on Idea 3 | 0 | Minor: lines 150-151 ("Reversible defaults: any to change?", "Ideas ...") are left blank. Line 149 answers both ("Ideas 1 to 3 not chosen. Defaults accepted"), so this is untidy, not missing. Credit: Q2's "hash only, no typed text in the chain" and Q4's rename at the cheapest moment, since nothing has been sent yet |
| reliability/slice-7.md (reliability-architect, opus) | Every R-item and L-item cites file:line. The arithmetic is shown (4.3 bound, 1.005 example, 2.85 duty) | 0 | None. Credit: L1 (a typed row would have been labeled SYNTHETIC in the one file sent to the sourcing lead); L3 (b) (I confirmed `1.005*100` = `100.49999999999999` and `2.8/100` = `0.027999999999999997` in Node); R10 (both-blank duty as an object would give DDP a false INPUT CONFLICT); R19 and R20 |
| security/slice-7.md (security-reviewer, sonnet) | 12 checks, each with a command, probe script or file:line; 1,446 fuzz calls; gate line pasted | 1: check 12 (run record with a hostile note) is reasoned from the schema, not probed, and says so | One: the review does not cover e955f20, and the builder response only notes "Also since this review: commit e955f20" (F4). Credit: LOW-2 (USER ENTERED appeared only in the CSV, while the banner says "Synthetic data") was real and is now fixed on screen |
| Builder (commits, evidence files, responses) | Red file reproduced exactly at 8af64f1; green file; the security response table; commit messages | 4 | Slack marks: (a) no builder response for R1 to R21 in the reliability file (F3); (b) the E6.3 edit put two frozen assertions inside a comment (F1); (c) "13 deliberate breakages caught" (a6826e1 message) names none. history.csv does have 13 failing runs at HEAD 8af64f1 from 22:05:35Z to 22:06:35Z, so the count holds, but what was broken is not recorded; (d) the badForm `fields ?? {}` fixture fix in a6826e1 is not mentioned in its commit message (only the E5.11 fix is) |

## 3. Re-verify by mechanism

### 3a. npm run evals (run by me, HEAD 26f79cf)

```
Harness check: ok every case belongs to a set in evals/floors.json
Harness check: ok public/engine/index.js and public/seed.js equal src/engine and data/seed.json (run node scripts/stage-public.mjs)
Harness check: ok gatingCases name real cases of their set, only on a set with gating false
Harness check: ok vercel.json sets the slice 6 security headers, serve.mjs uses them, index.html has no inline script or style
Harness check: ok evals/exact.mjs selfTest against the E1 hand calcs
Harness check: ok data/answer-key.json matches the E1 literals in evals/cases.mjs
Harness check: ok every E1 to E4 case gives the same result on both paths
Harness check: ok pipeline output equals compare() output byte for byte

Set  Name            Direct  Pipeline  Floor  Baseline  Gating  Status
E1   Golden math     15/15   15/15     15     15        yes     GREEN
E2   Traps           20/20   20/20     18     18        yes     GREEN
E3   Properties      8/8     8/8       8      8         yes     GREEN
E4   Ranking         5/5     5/5       5      5         yes     GREEN
E5   UI and exits    11/11   -         9      9         yes     GREEN
E6   Ledger          11/11   -         10     10        yes     GREEN
E7   Pipeline        8/8     -         8      8         yes     GREEN

Cases that reached the pipeline: 45 of 48 (not reached: E2.16, E2.18, E2.20)

Gate: PASS (0 gating set(s) or case(s) below floor)
```

- `npm run evals` exit 0. `npm run evals:strict`: the same table, `Gate: PASS`, exit 0. This matches reviews/audit/slice-7-evals-green.txt line for line (that file was taken at a6826e1; e955f20 and 26f79cf did not change any score).
- history.csv went from 188 to 192 lines during my runs; the last two are `2026-12-19T22:16:38.393Z,26f79cf,false,...` and `22:16:43.334Z,26f79cf,true,15/15,20/20,8/8,5/5,11/11,11/11,8/8`.
- Floors: `git diff main...slice-7 -- evals/floors.json` is empty (E2 18, E5 9, E6 10). Nothing was lowered. The approved raise to E2 20, E5 11, E6 11 waits for PASS, as recorded in spec section 11 line 214.

### 3b. Seen red first

- I extracted 8af64f1 with `git archive` and ran the harness. The output is exactly the red file: E2 14/20, E5 2/11, E6 6/11, 20 failing cases with the same reasons (for example `e.parseQuoteForm is not a function`, `payload does not match the APPROVAL fields`), `Gate: FAIL (3 gating set(s) ...)`, exit 1.
- Commit order: 8af64f1 (parent 99f9eb7 = main) holds cases, goldens, spec and reviews, and no engine or page file (`git show 8af64f1 --stat`). The engine and page arrive in a6826e1.
- Limit (repeat of slice 6 N6): history.csv has no red line. The first line on the branch (21:59:28Z, HEAD 8af64f1) already shows E2 19/20 and E6 11/11, 103 seconds after the commit (21:57:45Z). So the engine was largely written in the working tree before the tests were committed. Git proves the order of the commits, not of the writing. I accept the red because I reproduced it at the commit itself, and the goldens do not come from the engine (3d).

### 3c. Mutations (scratch copies, current floors, then the approved raise simulated)

| # | Break | Case that failed | Gate today | Raised floors |
| --- | --- | --- | --- | --- |
| M1 | parseQuoteForm percent as float: `Number(m[1] + "." + (m[2] ?? "0")) / 100` | E2.19 (strict deep-equal), E5.10 | PASS, exit 0 | FAIL, exit 1 |
| M2 | session reuses ids: `U${input.quotes.length - seedIds.length + 1}` | E5.10 | PASS, exit 0 | FAIL, exit 1 |
| M3 | data_label always `'SYNTHETIC'` | E5.11 | PASS, exit 0 | FAIL, exit 1 |
| M4 | approve() stores tick order (`[...codes]`) | E2.20, E5.11 ("an approval event did not pass the ledger check") | PASS, exit 0 | FAIL, exit 1 |
| M5 | hero names only the first lowest-sticker quote (R19) | E5.10 "hero must name U1" | PASS, exit 0 | FAIL, exit 1 |
| M6 | error view drops the added-quotes list (R3) | none | PASS, exit 0 | **PASS, exit 0** |
| M7 | add pane shows `output.ranked.0.unitLanded` (R17) | E5.2, E5.3, E5.5, E5.8, E5.10 | FAIL, exit 1 | FAIL, exit 1 |

What this shows: every new case does its job, but **on today's floors any single break in the new behavior passes CI and deploys** (M1 to M5). This is the same as slice 6, and it is condition C1. R3 is built (view.mjs:324) but no test covers it (M6; see F3). The repo has no diff from my mutations: `git status --short` shows only the two evals/results files and the two untracked files.

### 3d. Frozen-case edits in 8af64f1 (`git diff main 8af64f1 -- evals/`)

- Allowed and clean:
  - DECISION, VALID.APPROVAL, VALID.OVERRIDE and E2.4's decision: `reasonCode: X` became `reasonCodes: [X], note: ''`.
  - E5.3: `reasonCode: ''` became `reasonCodes: []`, still BAD_REASON_CODE.
  - E5.5: `reasonCodes: ['LEAD_TIME']`.
  - E6.7: `note` swapped for `remark`, and the old `reasonCode` key added to the extra-field list (approved in Q3).
  - E5.4's golden gained `"",` (approval_note) and the new goldenHead text. The ROW money cells are unchanged.
  - E6.3's APPROVAL payload gained the note `He said "ok" a\b`, with the escaped text hand-typed in evals/ledger-golden.mjs:14.
  - E6.5, E6.6 and E7.3 changed only through the shared fixtures (L3 (a)).
  - The PAGE import also loads quote-form.mjs (harness plumbing, not a check).
  - No refusal code changed meaning.
- **Not allowed (F1).** evals/cases.mjs:668 now reads:
  ```
  assert.equal(L.head(), '89758b11...ff46'); // slice 7 payload, printed by node evals/ledger-golden.mjs assert.equal(L.head(), g.head); assert.equal(L.toJsonl(), g.jsonl);
  ```
  On main (line 651) the two trailing asserts were live. Now they are comment text. The independent check that the engine's JSON Lines text equals the hand-typed golden text (`L.toJsonl() === g.jsonl`) no longer runs anywhere. I grepped for `g.jsonl`: this is the only use. The head literal is still correct (`node evals/ledger-golden.mjs` prints `head: 89758b11...ff46`), and line 670 still checks the reverse-order head against `g.head`. In a scratch copy with the comment moved back to the end of the line, E6 stays 11/11 and the gate is PASS. So nothing is hidden today, but a frozen check was dropped, and L3 approved data-only edits.
- E5.11 fixture fix in a6826e1: `note":"=Ask for \"best\" price"` became `\\"best\\"` inside the template literal. Before the fix the hashed text held a bare `"`, which is not canonical JSON, so no correct engine could ever match it. After the fix it holds `\"`, which is what canonical JSON must write. The case still requires `x.text === want` (the exact 33-column CSV) with HEAD computed by `csvSha` = `createHash('sha256')` from node:crypto (evals/csv-check.mjs:14) over a hand-typed text built from pipelineGolden values. The fix corrected the test; it did not weaken it. M3 and M4 show it still bites.

### 3e. Re-runs of agent claims

| Agent | Claim | My command | Result |
| --- | --- | --- | --- |
| security | refused removes write nothing | probe: `removeQuote` with `__proto__`, `A`, `nope`, `U9`, 5, null | UNKNOWN_QUOTE, NOT_REMOVABLE, then UNKNOWN_QUOTE x4; entry count unchanged |
| security | supplier text not in the ledger, note is | add supplier `SUPPLIERSECRET`, approve with OTHER and note `NOTESECRET` | supplier in ledger false, note in ledger true; CSV header 33 cells |
| security | no change to vercel.json, package.json, dom.mjs, index.html | `git diff main a6826e1 -- ... \| wc -l` | 0 at a6826e1, as claimed. At HEAD it is 13, because e955f20 changed index.html after the review (F4) |
| security | privacy sweep 0 hits | `python3 .../scratchpad/sweep.py` over the 24 changed text files | `private-only terms checked: 8 hits: 0` |
| reliability | `1.005 * 100` and `2.8 / 100` float traps | `node -e` | `100.49999999999999 0.027999999999999997` |
| reliability | R11 shift agrees with toM (builder was to add the self-check) | my script: the engine's shift for every n 0 to 1,000,000, 10,000 random n up to 10^15, and 142,858 percents through the real parseQuoteForm | 0, 0, 0 mismatches. The math holds; the builder's self-check was never added (F3) |
| builder | harness red at 8af64f1, green at HEAD | 3a, 3b | match |

## 4. Builder follow-through on HIGH and BLOCKED items

| Source | Item | Response | Verified |
| --- | --- | --- | --- |
| reliability | L1 BLOCKED | L1 (a), spec line 216; src/engine/index.mjs:612 `USER_ID.test(r.id) ? 'USER ENTERED' : 'SYNTHETIC'`; docs/export-fields.md:47 | yes, M3 |
| reliability | L2 BLOCKED | spec line 217 "at most 8 added quotes at once; ids count on ... U9 and up". **That is option (b) in reviews/reliability/slice-7.md:270-273. Option (a) there is "eight adds per session in total; ids U1 to U8 only".** The quoted answer is "L2a". session.mjs:11,77,79, the schema `/^U[1-9][0-9]{0,8}$/` (index.mjs:444) and E5.10 step 7 ("U10 after U9") all build (b). Spec line 210 still says "U1 to U8, never reused" | **contradiction on the record** (F2) |
| reliability | L3 BLOCKED | L3 yes: spec line 218; freight k = 2 (E2.19 `['freightMain', '1.005']` refused) | yes |
| reliability | R1 to R21 | **no builder response section** in the reliability file and none elsewhere (grep over reviews/, specs/, PROJECT_MEMORY.md) | my own check, below |
| security | 0 HIGH; LOW-1 to LOW-4 | LOW-1, LOW-4 carried to LIMITS.md (slice 8) with reasons; LOW-2, LOW-3 fixed in 26f79cf | yes: view.mjs:16 `userTag`, used at :78 (comparison), :103 (cost grid header), :129 (detail card); the add pane text at :247 starts "Use made-up values only: this is a demo page." and says the run record keeps the note as typed |

My spot check of R1 to R21 (since the builder recorded none):

| R | Built? | Evidence |
| --- | --- | --- |
| R1, R2, R14 | yes | E5.10 steps 4, 5, 8; M2 |
| R3 error view keeps remove buttons | built, untested | view.mjs:324 `errorPanel(data), data.lists && addPane(data)`; M6 removes it and the gate stays PASS. The reliability review asked for "one view test in E5.10 with a forced error" (10.2 table) |
| R4, R10, R12, R13 | yes | E2.19, E5.10 step 1 (nodeSha over the literal with id), E6.11 (`U0`, `U01`, `A` refused) |
| R5, R6, R7, R8, R15, R16 | yes | E6.11, E2.20 (`{}` still MISSING_REVIEWER, note `undefined` BAD_NOTE), index.mjs:494 and :737 use nameOk(200) |
| R9 closed field list, app.js throws on a missing element | **partly** | engine side yes (FORM_FIELDS, E2.19 unknown or missing key). But app.js `formFields` uses `val('f-'+k)`, which returns `''` for a missing element, and `?.checked === true` for usmcaQualifies. R9 said "never uses val()'s '' fallback for the form". No reason is recorded |
| R11 self-check | **not added** | no such loop in evals/ or src/; my run in 3e found 0 mismatches |
| R17 add pane shows no money | yes | E5.10; M7 caught |
| R18 no digits or caps in static text | **partly** | no digits, but the caps are written in words: view.mjs:245 "Up to eight at a time", :285 "at most two hundred characters", :290 "Up to eight added quotes". R18 says caps "come from engine or session values with a from path". If MAX_ADDED changes, the page will be wrong |
| R19 hero names a tie | yes | view.mjs:53-60; M5 caught; screenshot compare-tie-desktop.jpg shows "Tied for lowest sticker price: Example Motor Co. (Shenzhen) and Typed Copy of A" |
| R20 typed values survive a tab switch | yes (hand only) | app.js:72 keepTyped/restoreTyped around show(). There is no DOM harness; the e955f20 message says "Checked in the browser". But see F4: the same mechanism over-reaches on acknowledgement ticks |
| R21 audit rows show id and short hash, never typed text; nothing pre-ticked | id and hash yes; **pre-ticked no longer true** | E5.10 step 10 and E5.11 check the paths. But since e955f20, act() (app.js:30-34) restores every checkbox by key `name=value+quote` (app.js:45) after a scenario switch (app.js:78), an add or a remove. Reason and `ack` ticks from the last run come back already ticked on a new run |

## 5. Spec drift (section 9 and section 11 slice 7 blocks)

Built as scoped:
- the Add a quote tab: parseQuoteForm, FORM_FIELDS, the 8 currencies, the 7 Incoterms, FX with old null;
- QUOTE_ADDED and QUOTE_REMOVED (hash only);
- several reason codes plus a note, with OTHER needing a note;
- the 33-column CSV with reason_codes and approval_note;
- USER ENTERED on U rows;
- the renumbering (old slice 7 becomes slice 8).

docs/export-fields.md lists exactly 33 columns, in the order of the reliability header, with reason_codes ("joined with a semicolon and a space"), approval_note and the USER ENTERED rule at line 47. No idea was built: there is no "still needed" list, copy button or CSV upload (grep over view.mjs and app.js). The phone tab fade (style.css, the 600 px media rule) is the accepted default.

Deviations:
- **F2.** The L2 record contradicts its own source (section 4). Spec line 210 ("U1 to U8, never reused") also contradicts line 217.
- **F1.** E6.3 weakened beyond the approved list (3d).
- **F4.** The e955f20 tick carry-over changes approval behavior (a gate input pre-filled from a previous run). It is not in the spec or the checkpoint and was not asked of Lakshya.
- Minor (N3). Q5 (a) approved in-place edits that were not made:
  - spec line 18 still says "reason code";
  - line 85 (section 9 item 7) still describes the old slice 7;
  - line 165 still says the reviewer name is "the only personal data" and that payloads have "no free text".

  The section 11 block at lines 208-214 states the new rules, so a reader can tell which rule wins. That makes this incomplete housekeeping, not unrecorded drift.

## 6. House rules

- Em-dashes: `git ls-files | xargs perl -CSD -ne 'print if /\x{2014}/'` printed nothing. This file has none.
- Display numbers: there is no src/ui; the page is public/.
  - `grep -nE "t\('[^']*[0-9]" public/view.mjs public/quote-form.mjs` has no hits.
  - E5.2 passes and M7 shows it still catches an extra money node.
  - The spelled-out caps (R18) are listed in section 4.
- Privacy:
  - sweep 0 hits (3e);
  - `git ls-files --error-unmatch Lakshya_Jain_Resume_Base_Dec2026.pdf .claude/launch.json` fails for both, so both are untracked;
  - neither is in `git diff main...slice-7 --name-only`;
  - the only person named in changed public text is Lakshya (banner).

## 7. Questions and ideas

- The checkpoint exists, and all five MUST ANSWER items have answers (lines 143-149), committed in 8af64f1 before the engine commit a6826e1.
- Reliability L1 to L3 were answered and recorded in spec section 11 and the decisions log (PROJECT_MEMORY.md:61). L2's wording does not match its letter (F2).
- No idea was built without his yes; ideas 1 to 3 were declined.
- Mid-slice choices not taken to Lakshya:
  - the e955f20 behavior of keeping ticks across runs (F4);
  - the builder's own "chosen tab kept in view on phones" scroll. That is layout, so it is acceptable.

## 7b. Memory

- Decisions log: updated with both slice 7 answer lines (PROJECT_MEMORY.md:61-62). The deploy row is fixed (production live from main 99f9eb7), as the checkpoint asked for the first commit.
- Current state: the header still reads "slice 6 done" (line 86), and the Harness row still says E2 18/18, E5 9/9, E6 10/10. By CLAUDE.md step 8 this follows the audit, so it is not a gap yet. It is due with C1.

## 8. Gaps, fixes and owners

Blocking (FAIL until done):
1. **F1, builder:** in evals/cases.mjs:668, move the comment to the end of the line so that `assert.equal(L.head(), g.head); assert.equal(L.toJsonl(), g.jsonl);` run again. I checked that E6 stays 11/11 with them restored.
2. **F2, builder with Lakshya's answer:** ask Lakshya which L2 he meant.
   - If he meant "8 at once, ids count on" (what was built), record in spec section 11 and reviews/reliability/slice-7.md how the options were labeled when he answered. Then fix spec line 210 "U1 to U8".
   - If he meant the file's option (a), change MAX_ADDED logic, USER_ID, E5.10 step 7 and CASES.md E5.10 to U1 to U8 only, 8 adds per session.
3. **F3, builder:** add a builder response table to reviews/reliability/slice-7.md for L1 to L3 and R1 to R21. Each line says built (with a file or case) or not (with a reason). At minimum:
   - R3: add the forced-error view test the review asked for. M6 must then fail the gate.
   - R9: make formFields throw when an element is missing, or record why not.
   - R11: add the percent self-check, or record why my 0-mismatch run is enough.
   - R18: take the caps from engine or session values, or record a reason with Lakshya's OK.
4. **F4, security-reviewer, then builder:** add a delta review of e955f20 (public/app.js:30-34, 45-53, 72, 78; public/index.html:14). The question: does restoring `ack` and `reason` checkboxes across a scenario switch, an add or a remove (a new run) weaken the per-run human gate, against R21's "nothing pre-ticked"? My suggested fix, for the builder to decide with Lakshya: clear `ack`, `reason`, `note` and `award` on any action that starts a new run, and keep only the add form and the run-record boxes.
5. **F5, Lakshya, or his written deferral:** the Q5 (a) hand pass at 1280 and 390 px (add, remove, approve with three codes and a note, download and open the CSV), recorded in reviews/audit/slice-7-qa.md. Take fresh screenshots after F4: all three current ones predate e955f20 and 26f79cf. They show the old intro text, and none shows the "user entered, not synthetic" tag.

Conditions for merge (not defects today; PASS on re-audit does not wait for them, merge does):
- **C1, builder:** right after PASS, raise evals/floors.json to E2 20, E5 11, E6 11 (floor and baseline) and show it green on the PR. Until then a single break in the new behavior passes CI (3c, M1 to M5). Then update the PROJECT_MEMORY.md current state (7b).
- **C2, Lakshya:** re-time E5.6 once on the preview, because the approval screen changed. The builder writes stranger-loop.json only with his number, time, browser and date. **PASS is not conditional on the re-timed run, but merge is**: the stored record is from slice 6 (committed 03:30 Dec 19) and times a different approval screen.

Non-blocking notes:
- N3, builder: in-place spec edits approved in Q5 (a): line 18, line 85, line 165 (section 5).
- N4: red-first again was not visible in history.csv (3b). Next slice: commit the cases, run the harness once on the commit, then start the engine.
- N5, builder: name the mutations behind "13 deliberate breakages" in the slice review, and note the badForm `fields ?? {}` fix.
- N6: LOW-1 (decision accessors) and LOW-4 (`at` own-key) are carried to slice 8 LIMITS.md, as is the note that a run record keeps the note in plain text.

## What I did not check

- Real-browser behavior: tab switch, the e955f20 tick carry-over (I read it from the code, I did not click it), downloads, print, phone layout beyond the three screenshots.
- Production headers (no request made).
- Whether Lakshya saw the L2 options in the same order as the reliability file.
- Safari, Firefox, screen readers.

Credit by name:
- reliability-architect for L1, L3 (b), R10, R19 and R20, which all turned into real code and tests;
- security-reviewer for 1,446 probes and LOW-2;
- the builder for a red run that reproduces exactly at its commit, goldens typed by hand and hashed by node:crypto, a tie-aware hero, and new cases that caught every one of my five behavioral mutations.

## Re-audit (HEAD 70a00a3)

Auditor: activity-auditor, model Opus 5.5 (claude-opus-5-5), 2026-12-19. Branch slice-7, HEAD 70a00a3, range a6826e1..70a00a3 (e955f20, 26f79cf, afde156, e261067, 70a00a3). PRIVATE_NOTES.md was not opened. I edited only this file. My harness runs rewrote evals/results/history.csv and evals/results/latest.json (two new 70a00a3 lines), as the harness always does; I left them modified and did not restore them.

### Verdict: FAIL

One-line reason: F1 to F4 are fixed and proven by my own mutations and runs, but F5 is still open. Checkpoint Q5 (a) gives the hand pass to Lakshya ("is yours again", reviews/checkpoints/slice-7.md:72). The pass on file was done by the builder, it skips the real CSV download and open, and Lakshya has not written a deferral. Redo: Lakshya (the hand pass, or one written line deferring it), with the builder recording his words.

### Harness, run by me this session

`npm run evals`: exit 0, 4.36 s wall (budget 10 s, specs/evals-and-harness.md:25). `npm run evals:strict`: exit 0, 4.36 s. The two tables are identical:

```
Set  Name            Direct  Pipeline  Floor  Baseline  Gating  Status
E1   Golden math     15/15   15/15     15     15        yes     GREEN
E2   Traps           20/20   20/20     18     18        yes     GREEN
E3   Properties      8/8     8/8       8      8         yes     GREEN
E4   Ranking         5/5     5/5       5      5         yes     GREEN
E5   UI and exits    11/11   -         9      9         yes     GREEN
E6   Ledger          11/11   -         10     10        yes     GREEN
E7   Pipeline        8/8     -         8      8         yes     GREEN
Cases that reached the pipeline: 45 of 48 (not reached: E2.16, E2.18, E2.20)
Gate: PASS (0 gating set(s) or case(s) below floor)
```

All eight harness checks print ok. history.csv got `2026-12-19T22:28:59.687Z,70a00a3,false,...` and `2026-12-19T22:29:04.046Z,70a00a3,true,...`. This matches the builder's reviews/audit/slice-7-evals-green.txt. evals/floors.json is unchanged, so no floor was lowered. C1 (raising the floors) is still to come, as planned.

Frozen checks: `git diff a6826e1..70a00a3 -- evals/` touches only cases.mjs and the two results files.
- E6.3 gets its two assertions back.
- E2.19 gets the R11 loop.
- E5.10 gets the R3 error-view check.

No assertion was removed or loosened, and specs/evals-and-harness.md and evals/CASES.md are untouched.

### F1 to F5, by mechanism

**F1: fixed (afde156).** evals/cases.mjs:668 now runs `assert.equal(L.head(), g.head); assert.equal(L.toJsonl(), g.jsonl);` as code; only the provenance note is a comment. I tested it in a scratch copy of 70a00a3 (git archive into the scratchpad), with two mutations:
- M1 changed only the JSONL text from evals/ledger-golden.mjs (`jsonl: jsonl + " "`; the head stays the same). E6 went to 10/11 with "x E6.3 ... Expected values to be strictly equal". Only the restored toJsonl assertion can catch this mutation, so that assertion is live.
- M2 changed only the golden head. E6.3 failed again.

After I restored the file, it was byte-identical to the repo copy (`diff` empty) and E6 was back to 11/11. Both mutations still let the gate PASS, because the E6 floor is 10; that is C1.

**F2: fixed (e261067), on Lakshya's recorded word.**
- Spec line 210 now reads "U1, U2, ... counting on, never reused; at most 8 added quotes at once, see L2".
- Spec line 217 states that this is option (b) of the reliability file, shown to him labeled "(a)", and confirmed 2026-12-19 ("Yes, correct both").
- PROJECT_MEMORY.md:61 logs the correction, and line 62 adds the note to the L2 line.
- The code matches: MAX_ADDED 8 (public/session.mjs:11) and USER_ID `/^U[1-9][0-9]{0,8}$/`.

I cannot see the chat, so the quote is taken as recorded. Spec edits are a frozen path; this one carries his quoted OK. Small gap (N7 below): F2 also asked for the labeling note in reviews/reliability/slice-7.md, and it is not there.

**F3: fixed (afde156).** reviews/reliability/slice-7.md:280-302 has a response row for every item from R1 to R21. I checked the ones the audit named:
- R3: in the scratch copy I dropped `data.lists && addPane(data)` from the error branch (public/view.mjs:324). E5.10 failed: "error view must keep the remove buttons". The builder's mutation claim holds.
- R9: public/app.js:55-59 throws on a missing box. Every FORM_FIELDS key is in FORM_LAYOUT (my node check printed `missing from layout: []`), so the throw cannot fire on a normal page.
- R11: the loop is in E2.19. In the scratch copy I replaced the text shift with `Number(v) / 100` in both engine copies, and E2.19 failed. Note N9 explains that the exact 0.028 assertion caught this, not the new loop.
- R18: `grep -nE "t\('[^']*[0-9]" public/view.mjs public/quote-form.mjs` has no hits. The words "eight" and "two hundred" are gone from view.mjs, and the caps render from v(data, 'limits.added') and v(data, 'limits.note'). Those values come from MAX_ADDED and engine.NOTE_MAX (session.mjs:41).
- R1: quoteHash is computed before room() and the first append in both addQuote and removeQuote (session.mjs:81, 98).

The L1 to L3 rows are still missing from this table (N7). Their substance is recorded in spec section 11 lines 215-218 and in the decisions log, so criterion 4 (every BLOCKED item has a recorded response) is met.

**F4: fixed (afde156) and reviewed (70a00a3).** app.js act() (lines 29-36) deletes every key containing "=" (the reason and ack ticks; keyOf at line 45 builds `name=value+quote`) and the key `award` after any action redraw. A tab switch still keeps them on the same run. This matches R21 ("nothing pre-ticked") and the fix I suggested.

The security-reviewer's delta section (reviews/security/slice-7.md, "Delta review", Sonnet 5.5) covers:
- the redraw paths;
- the failed-action path;
- the BAD_TIME path;
- restoreTyped not bypassing the engine;
- formFields;
- userTag and the limits;
- a ledger line-count probe for the session.

Its verdict is PASS. LOW-5 and LOW-6 have builder answers. LOW-5 (reviewer name and note kept across runs) is a convenience Lakshya was not asked about (N8). It does not pre-tick or pre-choose anything, and the engine still enforces every rule.

**F5: not closed.**
- The builder's pass (reviews/audit/slice-7-qa.md) is good work: 12 steps with what was seen, including the F4 tick clearing and the R18 caps.
- The three screenshots were retaken at 17:26, after 26f79cf. I opened two of them: add-desktop.jpg shows the "Use made-up values only" text and "four synthetic supplier quotes plus any you add"; compare-tie-desktop.jpg shows the "user entered, not synthetic" tag under Typed Copy of A. The screenshot half of F5 is done.
- The hand pass belongs to Lakshya. Q5 (a), which he approved, says it "is yours again". The builder's file says "Run by the builder" and "Not checked: ... a real CSV download". My F5 asked for Lakshya's pass or his written deferral, and neither is on file (grep over PROJECT_MEMORY.md, the checkpoint and the spec found none).

**E5.6 re-time.** PASS does not depend on it. It remains merge condition C2: stranger-loop.json is still the slice 6 record (Dec 19 04:51) and times the old approval screen.

### House rules, privacy, memory

- Em-dashes: `git ls-files | xargs perl -CSD -ne 'print if /\x{2014}/'` printed nothing. This section has none.
- Privacy: `python3 /private/tmp/claude-501/s/023414247870/scratchpad/sweep.py` over the 18 changed non-image files printed "private-only terms checked: 8 hits: 0".
- Untracked files: `git ls-files --error-unmatch` fails for both Lakshya_Jain_Resume_Base_Dec2026.pdf and .claude/launch.json, and neither appears in `git diff main...slice-7 --name-only`. Both are untracked. I did not open the PDF.
- Memory: the decisions log is updated (PROJECT_MEMORY.md:61-62). The current state still reads "slice 6 done" (line 87), and the harness row still shows the old counts (line 96). As in section 7b, this is due with C1, after PASS.

### Still required (numbered)

1. **F5, Lakshya (blocking).** Do the Q5 (a) hand pass at 1280 and 390 px: add, remove, approve with three codes and a note, and download the real CSV and open it. Or write one line deferring it. The builder then records his words verbatim in reviews/audit/slice-7-qa.md and the decisions log. The builder's own pass can stay as supporting evidence.

Non-blocking:
- N7, builder: add L1 to L3 rows to the response table in reviews/reliability/slice-7.md, with the "(b) shown as (a)" labeling note that F2 asked for there.
- N8, builder: ask Lakshya, in the same message as item 1, whether keeping the reviewer name and note across runs (LOW-5) is fine. Record his answer.
- N9, slice 8: the R11 loop compares `Math.round(got * 1e6)` with the millionths, so it proves agreement with the engine's toM, not exactness. My probe: `Number(t) / 100` gives a different double on 2,760 of the 10,001 two-decimal texts, and the loop flags 0 of them. Exactness is covered today only by the fixed-value assertions in E2.19 (for example 0.028). To make the loop check exactness, compare `got` with `Number(\`${m / M}.${pad6(m % M)}\`)` as well. The reliability review specified the round form, so this is not a builder defect.
- N10: refusal message texts still spell out the caps: "200" in the BAD_NOTE message (src/engine/index.mjs:495) and "eight" in the ADD_LIMIT refuse (public/session.mjs:78). They are not displayed (refuse() shows a rule only when a field is named), so they are not display numbers. Keep them in sync with NOTE_MAX and MAX_ADDED.
- C1 and C2 stand as written in section 8.

Credit by name:
- The builder fixed F1, F3 and F4 cleanly, and every mutation claim I re-ran held: R3, the E6.3 restore, and E2.19.
- The builder retook all three screenshots after the fixes and wrote an honest "Not checked" list.
- The security-reviewer's delta review traced every redraw path and backed it with a ledger line-count probe.

What I did not check: real-browser clicking (I read app.js and opened two screenshots; I did not open add-phone-390.jpg), Lakshya's chat answer for F2, production headers.
