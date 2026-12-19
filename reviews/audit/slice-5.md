# Activity audit: slice 5 (model: opus)

Auditor: activity-auditor, 2026-12-18 (UTC 2026-12-19). Branch slice-5, uncommitted against main 9099fd8. I changed no file except this one, plus evals/results/latest.json and history.csv, which the harness rewrites on every run. I ran all mutations in a scratch copy of the repo, which has no .git, no PDF, no PRIVATE_NOTES.md and no .env.local. Afterwards `diff -r` of the scratch public/ against the repo public/ was empty. The repo page files have the same shasums before and after: view.mjs 99d6f6ae, dom.mjs 3554e625, format.mjs d4d56e59, scenarios.mjs 4efcfb6e, app.js 52367c03. `git diff --numstat main` is unchanged except for the two results files, and `node scripts/stage-public.mjs --check` exits 0.

## Verdict: FAIL

One-line reason: three spec section 11 slice 5 rules can break without E5.2 noticing (no counts on the page, review order, scenario labels that match the edits). Section 9 item 5 parts and accepted checkpoint defaults were left out without a recorded deviation. The design token capture has no evidence. The page itself is sound and every number I checked is right. Redo: the builder (notes N1 to N4).

## 1. Attendance

| Agent due at slice 5 (docs/PROJECT_STRUCTURE.md:49-52) | File | Present |
| --- | --- | --- |
| tools-researcher, skills-advisor | research/ (kickoff only) | yes, not due again. The spec Look line (spec:161) gave the token capture to tools-researcher; at Q1 Lakshya chose (b), so the builder did the fetch |
| build-interviewer | reviews/checkpoints/slice-5.md | yes. Answers "1b 2a 3a floor b 4a" are recorded (line 113) |
| reliability-architect | reviews/reliability/slice-5.md | yes. CLEAR with R1 to R9 |
| security-reviewer | reviews/security/slice-5.md | yes. PASS (0 HIGH, 0 MEDIUM, 4 LOW), with a builder response |
| builder harness evidence | reviews/audit/slice-5-evals-red.txt | yes, red file present. There is no green harness file (slice 4 had slice-4-evals.txt); see 2 |
| activity-auditor | this file | yes |

## 2. Evidence check

| File | Findings with evidence | Without | Slack marks |
| --- | --- | --- | --- |
| checkpoints/slice-5.md (build-interviewer, sonnet) | It lists every file it read and says plainly that it ran no code and did not read PRIVATE_NOTES.md. The questions cite the research sections and the security items. | 0 | None. Credit: the Q2 point that the seed never shows NEEDS INPUT led to the three scenarios, which is the most useful idea in the slice. |
| reliability/slice-5.md (reliability-architect, opus) | Every item cites file:line. The S2 hand numbers are complete. | 0 | None. Credit: I reproduced its S2 quote A numbers exactly with my own arithmetic (see 3e). R1, R7, R8 and R9 each caught a real defect before any code was written. |
| security/slice-5.md (security-reviewer, sonnet) | Each check gives its command and result, the traversal table has 11 requests, and the harness table is pasted. | 1: "a word-overlap heuristic" against PRIVATE_NOTES.md gives no counts. The reviewer says so honestly. | None. Credit: LOW-3 (the allow-lists were not pinned) was a real gap and is now pinned. My mutation M11 confirms the pin. |
| Builder (responses in security and the checkpoint, plus the red file) | LOW-1 fix, LOW-3 mutation result, red file with exit line. | 4 | Slack marks for the builder: (a) no green harness file pasted by the builder for slice 5. The only green table is in the security review. (b) The claim that S1, S2 and S3 matched the hand numbers in the browser, and that switching back to the seed left no stale numbers, has no screenshot or output behind it. (c) tokens.css:1-3 claims the tokens were "read once ... only values seen in at least two places" and that two shades were adjusted for contrast. No record exists of the URL, the selectors, the values or the date (see N4). (d) "The staged list is checked for any .pdf before each commit" is a promise, not a mechanism. |

## 3. Re-verify by mechanism

### 3a. npm run evals (run by me, exit captured)

```
generator check: seed matches planted data, answer key is current
Harness check: ok every case belongs to a set in evals/floors.json
Harness check: ok public/engine/index.js and public/seed.js equal src/engine and data/seed.json (run node scripts/stage-public.mjs)
Harness check: ok evals/exact.mjs selfTest against the E1 hand calcs
Harness check: ok data/answer-key.json matches the E1 literals in evals/cases.mjs
Harness check: ok every E1 to E4 case gives the same result on both paths
Harness check: ok pipeline output equals compare() output byte for byte

Set  Name            Direct  Pipeline  Floor  Baseline  Gating  Status
E1   Golden math     15/15   15/15     15     15        yes     GREEN
E2   Traps           15/15   15/15     15     15        yes     GREEN
E3   Properties      8/8     8/8       8      8         yes     GREEN
E4   Ranking         5/5     5/5       5      5         yes     GREEN
E5   UI and exits    2/6     -         6      0         no      RED
E6   Ledger          10/10   -         10     10        yes     GREEN
E7   Pipeline        8/8     -         8      8         yes     GREEN

Cases that reached the pipeline: 43 of 43
Failing cases (4): E5.3, E5.4, E5.5, E5.6 (TODO, slice 6 and the manual timing)
Gate: PASS (0 gating set(s) below floor)
evals EXIT=0
```
Run time 3.5 s wall (limit 10). This table is identical to the one pasted in the security review.

### 3b. npm run evals:strict

The table is the same, except that every set is gating: E5 is 2/6 RED and all other sets are GREEN. The run ends `Gate: FAIL (1 gating set(s) below floor)` with `strict EXIT=1`. It fails on E5 only, as expected.

- **Floors:** `git diff main -- evals/floors.json` is empty, so no floor changed. gatingCases for E5.1 and E5.2 is not in yet. That is correct by the E6 and E7 precedent: it lands after PASS. Note that reliability item 4 also needs code in run.mjs for gatingCases (a harness check, gateFails, and the table line). That code does not exist yet either, and it is due at the same time.
- **history.csv:** my runs added lines at 01:42:43 (strict false), 01:42:51 and 01:42:59 (strict true), and a final non-strict run. The file went from 98 to 102 lines.
- **stage-public:** `node scripts/stage-public.mjs --check` exits 0. Security's `cmp` claim (src/engine/index.mjs equals public/engine/index.js) is covered by this check.

### 3c. Seen red first

- reviews/audit/slice-5-evals-red.txt was written at 01:33:40Z. The history line at 01:33:22Z shows E5 0/6.
- The page modules were created after that, per `stat` birth times (UTC): format.mjs 01:36:43, scenarios.mjs 01:36:50, view.mjs 01:36:54, app.js 01:36:09. The red file therefore comes before the page code.
- **E5.1** failed on "footer line missing". The checks before it all passed against the old index.html. The old placeholder line "Slip's look" plus the banner happened to make the Slip count exactly 2, so that check did not trip. So E5.1 failed on a real content check, not on a crash: it is a real test.
- **E5.2** failed on "public/view.mjs, scenarios.mjs or format.mjs is missing". That is a precondition, so the red run did not exercise the E5.2 logic itself. Three things make up for it:
  - the three built-in mutations (one cent, a swap, a dropped line) assert that the logic fails;
  - history shows six runs at 1/6 between 01:36:40 and 01:36:57;
  - my own mutations below.
  I accept this as evidence that E5.2 was seen red.

### 3d. My mutations (scratch repo, full `node evals/run.mjs` each)

| # | File | Mutation | E5.2 | Caught by |
| --- | --- | --- | --- | --- |
| M1 | view.mjs | a quote section shows another quote's lines | fails | keyed check: seed C\|line:Goods |
| M2 | view.mjs | the comparison total comes from the next ranked quote | fails | keyed check: seed B\|total |
| M3 | view.mjs | the landed unit cell shows the sticker | fails | keyed check: seed B\|unit |
| M4 | format.mjs | unit cut to 2 decimals | fails | parse-back |
| M5 | format.mjs | cents print as .00 | fails | cents(1) |
| M6 | scenarios.mjs | the dutyRate.additional edit is not recorded | fails | S1 replay |
| M7 | scenarios.mjs | records 7.3 but applies 7.4 | fails | S2 replay |
| M8 | view.mjs | shows "Events: " from path `entries.length` (fmt int) | **passes** | NOT caught |
| M9c | view.mjs | shows "Flag count: " from path `output.flags.<id>.length` | **passes** | NOT caught |
| M10 | view.mjs | shows a count as static text `'Events: ' + data.entries.length` | fails | static text with a digit |
| M11 | dom.mjs | adds 'href' to ATTRS | fails | dom.mjs attribute list changed |
| M12 | dom.mjs | append instead of replaceChildren | fails | must replace, not append |
| M13 | dom.mjs | text node via `s['inner' + 'HTML']` | passes | not caught; reliability item 8 assigned this to a hand read, see notes |
| M14b | view.mjs | memo rows dropped | fails | completeness: seed B\|memo |
| M15 | view.mjs | review order by landed rank only (flag sort removed) | **passes** | NOT caught |
| M16 | view.mjs | "Needs input" section never shown | fails | S1 flags of A |
| M17 | view.mjs | the first reviewed quote dropped | fails | completeness |
| M18 | scenarios.mjs | S2 edit becomes 7.4; the label still says "7.30" | **passes** | NOT caught |
| M19 | scenarios.mjs | S3 date becomes 2027-01-10; the label still says "2027-01-16" | fails | S3 flags of B (incidental) |

The keyed design (R3) is strong: every misplaced, swapped, rounded or dropped number I tried is caught. Four of my mutations survive:

- **M8 and M9c:** spec section 11 (slice 5 reliability additions) says the page shows "no counts". A count passes if it is given a `from` path that ends in `.length`, because `atPath` reads the array length and `String(v)` matches.
- **M15:** the approved rule "Review order: quotes that need input first, then ranked quotes by number of flags, most first, ties by landed rank" has no check.
- **M18:** the scenario labels (public/scenarios.mjs:8 "7.30", :9 "2027-01-16") are display numbers typed by hand. Nothing ties them to the edit values. With M18 the page reads "What if CNY is 7.30 per USD" over numbers computed at 7.4. The checkpoint (Q2 a) said "the three scenario definitions ... are not shown as numbers".

### 3e. Independent recompute, S2 quote A at CNY 7.30

I computed this with Python `fractions` and half-up rounding per line, using the spec section 5 rules and the seed values. I did not import src/engine.

```
lines 9246575 315000 28685 2570548 32030 11558 15000 0 56999 212728
total 12489123
unit x1e4 2497825     (249.7825)
sticker x1e4 1849315  (184.9315)
memo 83261
```
This matches reliability item 1 to the cent. The page's view tree for S2 (runScenario plus buildView on the committed public/ copies) shows these values for A, in order: $249.7825, $124,891.23, $184.9315, $92,465.75, $3,150.00, $286.85, $25,705.48, $320.30, $115.58, $150.00, $0.00, $569.99, $2,127.28 and memo $832.61. The ledger reads INPUT_EDITED fx.CNY 7.1->7.3, then 4 STAGE_CHECKPOINT and COMPARE_RUN, 6 events in all.

### 3f. Re-runs of agent commands

- **Security traversal and LOW-1:** I started scripts/serve.mjs from the scratch copy and sent these requests:
  - `/%E0%A4%A` gave 400, and the server stayed up: `/` then gave 200;
  - `/..%2f..%2fpackage.json` gave 404;
  - `/PRIVATE_NOTES.md` gave 404;
  - `/engine/index.js` gave 200.

  LOW-1 is fixed (scripts/serve.mjs:8).
- **Security URL grep** `grep -rnoE "https?://..." public`: rc 1, same as theirs. The only fetch is public/app.js:27, `/version.json`, same origin. `find public -type f` lists the same 10 files, with no image or font file.
- **Security LOW-3:** fixed. cases.mjs pins TAGS and ATTRS exactly (E5.2, the last block). My M11 fails with "dom.mjs attribute list changed".
- **Reliability S2 numbers:** reproduced (3e).
- **Builder red file:** its table matches history line 83.

## 4. Builder follow-through

- **Reliability:** CLEAR, with no BLOCKED item. R1 to R9 checked against the code:
  - R1, leaf edits: public/scenarios.mjs:5-7. Two INPUT_EDITED with `new: null`; the S1 ledger has 7 events (E5.2 asserts SCEN.events).
  - R2, fresh seed: scenarios.mjs:14 does `structuredClone(base)` each run, and app.js:9 builds base once from the seed.
  - R3, keyed plus completeness plus order plus three mutations: cases.mjs `checkTree` and E5.2. Confirmed by M1 to M3, M14b and M17.
  - R4, expected values not from the engine: `expectedKeys` uses E1_KEY for the seed and `exactLanded` for S1 to S3, and the ranks come from harness cross-multiplication. The sticker is also checked against E1_KEY.
  - R5, no percent formatter: public/format.mjs has cents, unitDollars, int, raw, shortHash and code only.
  - R6, no page-computed numbers: met in today's view.mjs. flagCount (view.mjs:97) is used only to sort, seq numbers are shown instead of a length, and there are no bars. But it is not enforced: M8 and M9c pass (N1).
  - R7, committed copies plus byte check: scripts/stage-public.mjs and evals/run.mjs:21. The copies are not git-ignored (`git check-ignore` rc 1).
  - R8: the footer has `<span id="version">` (public/index.html:17), and the placeholder line is gone (diff).
  - R9: the static line is at public/index.html:15.
- **Reliability item 2, beyond R1 to R9:**
  - Check 6 (money tokens inside formula strings belong to that quote) is not built. Formulas are only checked verbatim against the engine.
  - Check 8 tests a halted result but not a fake Refusal.
  - Neither is in the approved CASES.md method text, so neither is a FAIL. They are logged as notes.
- **Security LOWs:** all four have a recorded builder response.
  - LOW-1: fixed, verified.
  - LOW-2: Lakshya's decision recorded.
  - LOW-3: fixed, verified.
  - LOW-4: carried to slice 6. The response says it is logged in PROJECT_MEMORY.md open items, but the only trace there is the decisions log line 55 ("LOW-4 ... carried"). That is acceptable.
- **The three section 10 lines and R7:** in the spec at section 11 "Slice 5 reliability additions" (spec:186-190) and in the decisions log (PROJECT_MEMORY.md:56). The wording matches reliability item 10.

## 5. Spec drift (section 9 item 5, Look line, section 11 slice 5 rules, accepted checkpoint defaults)

Section 9 item 5 (spec:83): "worst-confidence quotes first, flags grouped by cause, line-item waterfall, sticker vs landed rank, banner, roadmap panel."
- Built:
  - worst confidence first (needs input first, then most flags);
  - sticker vs landed rank, in two columns;
  - the banner;
  - the line items as a table. The bars were left out, which R6 allows.
- **Not built and not recorded as a deviation:**
  - the roadmap panel. Spec:24 says PDF and email parsing is "shown on the roadmap panel only", so nothing on the page mentions it now;
  - flags grouped by cause. Flags are listed per quote.
- **Accepted checkpoint defaults that were not built and not recorded** (Lakshya: "none raised; accepted as listed", checkpoint:118):
  - the RFQ line (part, need qty, ship-to, need-by);
  - the RFQ-level flags (`_rfq`: SINGLE VALID QUOTE, NO VALID QUOTE, DATE CHECKS SKIPPED). view.mjs never reads `output.flags._rfq`, so those flags would be silently dropped. No scenario produces one today, and the `_rfq: []` check in `checkTree` is therefore empty by construction;
  - the "approval and export arrive in the next slice" line;
  - the table caption;
  - the rank change in words;
  - the native details disclosure for inputs.
- Look line (spec:161) and section 11 slice 5 tokens rule (spec:182): see N4.
- Recorded and fine:
  - committed copies instead of a git-ignored stage step (spec:190, "replaces the git-ignored copy default");
  - serve.mjs root moved to public/ (reliability item 6);
  - no engine diff (`git diff main --stat -- src data` is empty);
  - E1 to E4, E6 and E7 cases unchanged: the cases.mjs diff only adds helpers and replaces the two E5 TODO bodies.
- Minor, not a FAIL:
  - spec:184 says "390 px", and the screenshots are 375 px (narrower, so stricter);
  - the decision date line has no "user assumption, changed by this scenario" wording (reliability item 1, S3).

## 6. House rules

- **Em-dash (U+2014):** `grep -rlI` over the repo (excluding .git and PRIVATE_NOTES.md) returns nothing (rc 1). I also checked this file.
- **Hard-coded display numbers:** src/ui does not exist; the page lives in public/.
  - view.mjs and dom.mjs contain no digits, enforced by E5.2.
  - index.html has no digits in its static text.
  - app.js:12 has only `slice(0, 19)` for the clock format.
  - **Hit:** the scenario labels at public/scenarios.mjs:8-9 show "7.30" and "2027-01-16" as typed text (N2).
- **Synthetic data:** the seed is the generator output, the rfq id is RFQ-DEMO-001, and the suppliers are "Example ...". public/seed.js carries the stale `_note` "Slice 1 replaces this". It comes from the frozen seed, the page never shows it, and it is a note only.
- **Network:** one same-origin fetch, `/version.json` (app.js:27). There is no other fetch, XHR, WebSocket, beacon or dynamic import outside the engine copy. No URL appears in public/, and the CSS has no `url(`, `@import` or `@font-face`.
- **Image and font files in public/:** none (find, and E5.1).
- **Privacy sweep:** across the 15 new or changed slice files and the added diff lines, the only two-word names are Lakshya Jain, Slip Robotics, Claude Code and "Landed Cost". No email address or phone number appears. PRIVATE_NOTES.md is git-ignored (.gitignore:6), and I did not open it.
- **Resume PDF:** untracked, not git-ignored by Lakshya's decision, and not staged (`git diff --cached --name-only` is empty).
- **Contrast** (my computation from tokens.css):
  - text on accent: 4.91;
  - muted on bg, surface and surface-2: 5.76, 5.36 and 4.95;
  - accent-text on surface: 4.79;
  - danger on surface: 4.89.

  All are at least 4.5.

## 7. Questions and ideas

- The checkpoint exists, and all 4 MUST ANSWER items carry "1b 2a 3a floor b 4a" (checkpoint:113, decisions log PROJECT_MEMORY.md:57).
- The code came after the answers: the checkpoint was answered at 18:15 local and the reliability review was written at 18:22. The page files are from 20:36 on.
- Ideas 1 to 3 are not built:
  - no break-even readout;
  - no partial subtotal (the S1 section for A shows no money: the M16 path and E5.2's "abstained quote shows a number" assertion);
  - no run sentence.
- The phone card layout is logged as an idea in the security builder response and is not built.

## 7b. Memory

- The decisions log has slice 5 (PROJECT_MEMORY.md:55-57).
- "Current state" is due after PASS. Line 20 ("Design tokens: NOT captured yet") and lines 81, 90 and 93 are stale. Line 20 belongs to N4, because the spec requires the token record whatever the timing of the close.

## 8. Hand browser check (screenshots)

- **What is there:** reviews/audit/slice-5-screens/ has desktop-1280-seed.jpg, phone-375-top.jpg and phone-375-table.jpg.
  - The desktop seed table matches E1_KEY: B $226.0636 / $90,425.44, C $235.9668, A $256.6290 / $128,314.51, D $264.6436. Sticker ranks are 2, 3, 1, 4.
  - The phone view stacks the scenario buttons and clips "Total landed" mid-number. This is the known limit, and the blue edge line marks the scroll.
- **What is not there:**
  - no screenshot of S1, S2 or S3;
  - no screenshot of the switch back to the seed;
  - no screenshot of the footer.
- The desktop page shows "Run at ... 2026-12-19T01:37:23Z". view.mjs was last modified at 01:37:52Z, so the desktop shot predates the final view.mjs.
- **Judgement:** the numbers and the no-stale behavior are proven by mechanism, not by the browser. E5.2 walks the exact tree that dom.mjs renders, for all four scenarios, and E5.2 asserts `replaceChildren` (M12 caught). So the missing scenario screenshots are a slack mark (2b), not a FAIL. The builder's browser claim stays unconfirmed by me.

## 9. Notes and who redoes what

- **N1 (FAIL, builder):** enforce the approved rules inside E5.2. These are assertions only, with no new case and no CASES.md or floor change.
  - (a) A `from` path may not end in `length`. An `int` node is allowed only for landedRank, stickerRank or `entries.N.seq`. This catches M8 and M9c.
  - (b) For each scenario, assert the order of the quote sections under "Review" against a literal in SCEN (seed: C, A, D, B by flags then landed rank). This catches M15.
- **N2 (FAIL, builder):** the scenario labels show hand-typed numbers (public/scenarios.mjs:8-9). Either:
  - build the number in the label from the edit value through a `from` path, or
  - assert in E5.2 that every number in a label equals an edit value of that scenario.

  M18 must then fail.
- **N3 (FAIL, builder):** record the slice 5 deviations in spec section 11 and get Lakshya's OK on each. Each one is either built now or recorded as moved to slice 6:
  - the roadmap panel;
  - flags grouped by cause;
  - the RFQ line;
  - the `_rfq` flags;
  - the next-slice line;
  - the table caption;
  - the rank change in words;
  - the inputs disclosure.

  At minimum, `_rfq` flags must not be dropped silently once slice 6 can produce them.
- **N4 (FAIL, builder):** record the token capture in PROJECT_MEMORY.md (spec:161, spec:182, checkpoint Q1). It must give the URL, then for each token the selector or variable, the value and the second place it was seen, then the date, and the two shades changed for contrast with their original values. If the fetch was not actually made, say so and Lakshya decides.
- **After N1 to N4:** rerun my M8, M9c, M15 and M18, paste the results, and rerun `npm run evals` and `evals:strict`.
- **Non-blocking notes:**
  - Reliability item 2, checks 6 (formula money tokens) and 8 (fake Refusal): add them if cheap.
  - M13 (`'inner' + 'HTML'` in dom.mjs) passes E5.2. Reliability item 8 assigned it to a hand read, and the security reviewer read dom.mjs by hand. A cheap pin is that dom.mjs contains no `[` bracket access with `+`.
  - Paste a builder green harness file for slice 5.
  - At close (after PASS):
    - floors.json `gatingCases` plus the run.mjs support from reliability item 4;
    - PROJECT_MEMORY.md Current state;
    - commit and PR, with the resume PDF left unstaged.
- **Credit:**
  - The builder's E5.2 keyed design caught every number corruption I tried. The formatter refuses rather than guesses. The whole slice touched no engine, seed or frozen E1 to E4, E6 or E7 case.
  - The reliability-architect's S2 hand numbers were right to the cent.
  - The security-reviewer's LOW-1 and LOW-3 were real and are now fixed.

## 10. Builder claims I could not confirm

- S1, S2 and S3 "matched the hand numbers in the browser", and switching back left no stale numbers. There is no browser artifact; the mechanism evidence (E5.2, replaceChildren) covers the substance.
- The tokens were "read once from the public stylesheet ... only values seen in at least two places". There is no record of this anywhere.
- "The staged list is checked for any .pdf before each commit." There is no mechanism.

## Builder response (2026-12-18)
- N1 fixed. checkTree in evals/cases.mjs now refuses any node whose `from` ends in `length`, and an `int` node must end in `.landedRank`, `.stickerRank` or `.seq`. Review order is checked against an order the harness builds itself (needs input first, then most flags, ties by landed rank) from heading markers in view.mjs. Your M8 (entries.length), M9c (flags length) and M15 (sort removed) now fail E5.2 with "page shows a count it computed" and "review order".
- N2 fixed. Scenario labels hold no numbers ("What if the CNY rate per USD changes", "What if the decision date moves past the Taichung quote validity ..."). The header shows each edit from the ledger ("Changed for this scenario: fx.CNY from 7.1 to 7.3"). E5.2 fails if a label holds a digit; your M18 (put "7.30" back) now fails.
- N3: every listed item is built, so no deviation needs recording. Roadmap panel (static, index.html), flags grouped by cause including RFQ-level flags (view.mjs byCause), RFQ line, next-slice line (index.html), table caption, rank change in words (better, worse or same, no number), inputs behind a native disclosure. RFQ-level flags now have a test: E5.2 adds a DATE CHECKS SKIPPED flag to a copy of the output and fails if its note is not shown. Items the approved R6 line already replaced (flag count column, run record event count, CSS bars) stay out; that is the spec, not a deviation. Also done from the accepted defaults: 44 px buttons, tables reachable by keyboard (app.js sets tabIndex after render).
- N4 fixed. PROJECT_MEMORY.md "Design tokens" now gives the URL, the two stylesheet files, each token's CSS variable, value and place count, the radii counts, the fonts not copied, and the two shades changed for contrast with their original values and ratios.
- Notes: M13 (`'inner' + 'HTML'`) now fails E5.2 ("dom.mjs builds a string by concatenation"). Builder green file: reviews/audit/slice-5-evals-green.txt (EXIT=0, captured with pipefail).
- New bug found by the browser re-check, fixed: my separator change for the "Missing:" list nested arrays in the view tree, so the S1 page showed "Could not compute, RENDER_FAILED" while E5.2 passed (the walker skipped nodes with no tag). Fixed in view.mjs (flat(Infinity)); the walker now fails on any node that is neither text nor an element, and with the old code E5.2 fails. Screenshot of the failure and the fix are in reviews/audit/slice-5-screens/.
- Screens retaken after the last page edit: desktop 1280 for seed, S1 (before and after the fix), S2, S3; phone 390. Switching back to the seed after S3 showed one tree, 5 ledger entries, no needs block and the seed totals.

---

## Re-check after N1 to N4 (activity-auditor, model: opus, 2026-12-18)

### Final verdict: FAIL (one small item)

One-line reason: N1 to N4 are fixed and proven by mechanism, and so is the walker bug. One new piece of page logic has no check: the "Rank change" words, which are the planted sticker-vs-landed insight. Swapping "better" and "worse" passes E5.2. Redo: the builder, with one assertion (N5 below).

What I checked, by mechanism. I ran the mutations in a fresh scratch copy (no .git, PDF, private notes or .env.local) with a full `node evals/run.mjs` each. Afterwards `diff -r` of the scratch public/ against the repo public/ was empty. `shasum -c` of the repo page files, index.html and cases.mjs taken before my runs reports every file OK.

| # | Mutation | E5.2 | Caught by |
| --- | --- | --- | --- |
| M8 | "Events" from `entries.length` | fails | page shows a count it computed |
| M9c | "Flag count" from `output.flags.C.length` | fails | page shows a count it computed |
| M15 | review sort by flags removed | fails | review order |
| M18 | label "What if CNY is 7.30 per USD" put back | fails | scenario label holds a hand-typed number |
| M13 | `s['inner' + 'HTML']` in dom.mjs | fails | dom.mjs builds a string by concatenation |
| N2 (new) | count hidden in a literal node with `from: 'entries.0.seq'` | fails | not shown as written |
| N3 (new) | count hidden in a literal raw node with `from: 'head'` | fails | not shown as written |
| N4 (new) | byCause skips `_rfq` | fails | RFQ-level flags are not shown |
| N5 (new) | walker bug back: `children.flat()` one level | fails | view node is neither text nor an element |
| N6 (new) | needs-input heading marker removed | fails | review order |
| N7 (new) | needs-input block moved after the review | fails | review order |
| N8 (new) | label number spelled as words ("seven point three") | passes | not caught. A note only: there is no digit, and the spec rule is about hand-typed numbers |
| N9 (new) | rank-change words inverted ("better" and "worse" swapped) | **passes** | NOT caught |

- **N1, fixed.** The count guard (`from` may not end in `length`, and `int` is allowed only for landedRank, stickerRank or seq) and the review-order check against a harness-built order both hold. My two attempts to slip a count past the guard (N2, N3) also fail.
- **N2, fixed.** The labels have no digits (public/scenarios.mjs:4-9), and E5.2 asserts it. The real values now show from the ledger: "Changed for this scenario: fx.CNY from 7.1 to 7.3" (view.mjs:20-21, each through a `from` path). That is better than the label was.
- **N3, fixed.** Every item is now built:
  - the roadmap panel (index.html:17-25, static, "not built");
  - flags by cause, including `_rfq` (view.mjs:90-101), with an E5.2 test that adds DATE CHECKS SKIPPED and fails if its note is missing;
  - the RFQ line (view.mjs:18);
  - the next-slice line (index.html:15);
  - the table caption (view.mjs:38);
  - the rank change in words (view.mjs:47);
  - the inputs inside native `details` (view.mjs:69).

  E5.2 pins the 3 new tags (caption, details, summary). The ATTRS list is unchanged. Buttons are 2.75rem, which is 44 px (style.css:12). Tables get tabIndex in app.js:17, which does no DOM string work. The builder rightly kept the flag-count column, the event count and the bars out under the approved R6 line. No deviation remains unrecorded.
- **N4, fixed as a record.** PROJECT_MEMORY.md now gives:
  - the URL, the two stylesheet file names and the fetch time;
  - per token, the CSS variable, value and count of places;
  - the radii counts;
  - the fonts not copied (Switzer, JetBrains Mono);
  - the two contrast changes with their original values and ratios. My computed ratios agree: 5.76, 5.15 and 4.91.

  The fetched CSS stayed in the builder's scratchpad, so I cannot re-see the place counts. I did not re-fetch the site. That part stays the builder's word.
- **Walker bug:** the S1 RENDER_FAILED screenshot shows the real browser failure, and the after-fix screenshot shows S1 rendering. `flat(Infinity)` is at view.mjs:7. My N5 shows the stricter walker now fails E5.2 on the old code, so a nested array can no longer pass the harness while breaking the page. Credit to the builder for finding this in the browser and closing the harness gap, not just the bug.
- **Screens:** they were retaken after the last page edit:
  - desktop seed, S1 before and after the fix, S2 and S3;
  - phone 390.

  S2 shows A at $249.7825, $124,891.23 and $184.9315, which matches my exact recompute in 3e. The phone 390 view still clips the table at the edge, which is the known limit, now with a caption and the scroll edge line. I accept the switch-back claim on the mechanism (replaceChildren, asserted) plus the screenshots.
- **`npm run evals`:** EXIT=0.
  - All six harness checks are ok, including the staged copies.
  - E1 15/15, E2 15/15, E3 8/8 and E4 5/5 on both paths. E5 2/6 RED, not gating. E6 10/10 and E7 8/8.
  - "43 of 43" cases reached the pipeline. Gate: PASS.
- **`npm run evals:strict`:** EXIT=1. Only E5 is RED, so `Gate: FAIL (1 gating set(s) below floor)`, as expected.
- **`node scripts/stage-public.mjs --check`:** EXIT=0.
- **history.csv:** went from 115 to 119 lines over my four runs. floors.json is unchanged against main.
- **House rules:**
  - 0 em-dashes in the repo, including this section.
  - No URL, image or font file in public/.
  - Nothing is staged; the resume PDF is untracked.
  - reviews/audit/slice-5-evals-green.txt ends with EXIT=0. That clears slack mark 2a.

### Note N5 (FAIL, builder)
- **Problem:** view.mjs:47 computes "better", "worse" or "same as sticker" in the page as a static node (`from` null), so no check ties it to the ranks. Inverting the words passes E5.2 (N9).
- **Fix:** put `data-field: 'rankChange'` on that cell, and in checkTree assert that each row's text equals the word derived from the harness's own landedRank and stickerRank in `expected`. Seed rows: B better, C better, A worse, D same.
- **Done when:** N9 fails, and `npm run evals` and `evals:strict` are rerun.
- **Scope:** no new case, no CASES.md change and no floor change.

### Carried to close (after PASS)
- floors.json `gatingCases` for E5.1 and E5.2, plus the run.mjs support (reliability item 4).
- PROJECT_MEMORY.md Current state, Next steps, and the stale lines 81, 90 and 93.
- Commit and PR, with the resume PDF left unstaged.

Credit: the builder answered all four notes and three earlier slack marks in one pass, with mechanism behind each.

## Builder response to the re-check (2026-12-18)
- N5 fixed. The rank change cell is tagged data-field rankChange (public/view.mjs). checkTree checks each row's words against the harness's own expected landed and sticker ranks, and that every ranked row has them. Swapping "better" and "worse" now fails E5.2 with "rank change words for B". npm run evals exit 0 (E5 2/6), evals:strict exit 1; reviews/audit/slice-5-evals-green.txt updated.

---

## Second re-check, N5 only (activity-auditor, model: opus, 2026-12-18)

### Final verdict: PASS

One-line reason: the rank-change words are now tied to the harness's own ranks. Every mutation of that cell I tried fails E5.2, and both harness modes give the expected exit codes.

- **The check:** evals/cases.mjs:134-139 reads the expected landedRank and stickerRank from `expectedKeys`. Those ranks come from harness cross-multiplication, not from the engine. It checks each row's words against them and checks that every ranked row has the words. The cell is tagged `data-field: 'rankChange'` (public/view.mjs:47).
- **Mutations** (fresh scratch copy, full `node evals/run.mjs` each):

| # | Mutation | E5.2 | Caught by |
| --- | --- | --- | --- |
| N9 | "better" and "worse" swapped | fails | rank change words for B |
| N10 (new) | `<=` instead of `<`, so a tie reads "better" | fails | rank change words for D |
| N11 (new) | rank-change cell dropped for the last row | fails | rank change words missing |

- **Repo left as found:** `diff -r` of the scratch public/ against the repo public/ is empty afterwards. `shasum -c` of the repo page files, index.html and cases.mjs, taken before my runs, is all OK.
- **`npm run evals`:** EXIT=0. E1 to E4 are green on both paths, E5 is 2/6 (not gating), and E6 and E7 are green. "43 of 43" cases reached the pipeline. Gate: PASS.
- **`npm run evals:strict`:** EXIT=1. Only E5 is RED, so `Gate: FAIL (1 gating set(s) below floor)`, as expected.
- **Staged copies:** `node scripts/stage-public.mjs --check` exits 0.
- **Builder evidence:** reviews/audit/slice-5-evals-green.txt ends with EXIT=0.
- **Em-dash:** 0 in this section.

Slice 5 is PASS. Due now at close:
- floors.json `gatingCases` for E5.1 and E5.2, plus the run.mjs support (reliability item 4);
- PROJECT_MEMORY.md Current state, Next steps, and the stale lines 81, 90 and 93;
- commit and PR, with the resume PDF left unstaged.
