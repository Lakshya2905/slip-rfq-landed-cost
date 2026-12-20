# Checkpoint: slice 8

Written by build-interviewer, 2026-12-19. Status: waiting for answers (section 5). The builder does not start any MUST ANSWER item until the Answers section at the bottom is filled in.

Read for this checkpoint: PROJECT_MEMORY.md (decisions log, current state, next steps item 0), CLAUDE.md, specs/landed-cost-comparator-v1.md (section 9 line 85, section 11 lines naming LIMITS.md, the slice 7 renumbering line), specs/evals-and-harness.md (sections 5 to 7), evals/floors.json, docs/ROADMAP.md (not re-read in detail), CLAUDE_CODE_PROMPTS.md (line 41 onward), .github/workflows/gate.yml, .gitignore, reviews/checkpoints/slice-7.md, and by grep the lines naming LIMITS.md, slice 8, P1 to P4, N3, N9, LOW-7 and LOW-8 in reviews/security, reviews/reliability and reviews/audit. I did not run the harness or any code, did not open PRIVATE_NOTES.md, and did not read the whole of every review file (the grep lines are the source of the carried list in section 2). Anything I could not confirm is marked UNVERIFIED.

## 1. What this slice will build (confirm this is what you want)
Slice 8 writes one honest LIMITS.md that says what is built and green and every known limit carried from the specs and reviews, and adds a CI test so the file cannot drift from the code (counts and floors must match evals/floors.json, every carried limit must appear, no em-dashes). It also pins the two GitHub Actions to full commit SHAs, checks the live site (served commit matches main, the five headers with curl), and names the next red metric, a deliberately failing check that says what gets built next. The stranger check on production and anything sent to the sourcing lead stay your actions; the builder only drafts outreach text into a private, git-ignored file and never sends it. The old slice 7 text in the spec (section 9 line 85) is what this slice delivers, so the spec line is updated to say so.

## 2. Questions for Lakshya (5, all MUST ANSWER, most important first)

### Q1. MUST ANSWER: where LIMITS.md lives and what the CI test checks (new public file, new frozen test, floors)
- Question: Approve this?
  - Location: docs/LIMITS.md. Reason: CLAUDE_CODE_PROMPTS.md line 41 and docs/PROJECT_STRUCTURE.md both say docs/LIMITS.md; the spec and cases say only "LIMITS.md". A root copy is easier for a reader to find; the page footer can link to the GitHub file.
  - Test: a new set E8 "Limits" in the harness, run in CI like the rest. E8.1 file exists, no em-dash, no PRIVATE_NOTES terms (the same sweep terms the harness already uses, if it has them: UNVERIFIED, I did not read the harness). E8.2 every carried-limit tag (a short stable id such as LIM-MPF-INFORMAL) listed in the test appears in the file, so deleting a limit fails CI. E8.3 every number the file quotes (floors, case counts, quote count, column count 33) equals evals/floors.json and the engine constants, read from those files, not typed twice. E8.4 the file has the sections "Built and green", "Known limits", "Not tested" and the banner line "Concept prototype by Lakshya Jain. Synthetic data." E8.5 (CI only) when the deploy job ran, /version.json equals the pushed commit (this already exists as a footer check; it is listed here so the file cites it instead of copying it).
  - Floors: E8 floor 4 (E8.5 is a deploy-time check, not a harness case), gating after audit PASS. E1 to E7 floors unchanged.
- Why it matters: the spec calls for "tested in CI", so the test shape is frozen once approved, and LIMITS.md is the one file the sourcing lead will read to decide how far to trust the numbers.
- Options: (a) docs/LIMITS.md plus E8 as above; (b) root LIMITS.md plus E8; (c) docs/LIMITS.md with no new set, only two checks added to the existing E5.
- Recommendation: (a). A new set keeps the red-first rule clean: E8 is written and seen red before the file exists.

### Q2. MUST ANSWER: which open items are published as limits, and which are fixed (outward-facing wording; any fix edits the engine and needs a new E2 case)
- Question: Publish all of these as limits and fix none of them in this slice? The builder lists each in plain words with its source.
  - Rates and fees: duty rates are illustrative and not current law; MPF uses FY2027 values (0.3464 percent, min 34.58, max 670.86), illustrative; MPF informal entry not modeled; domestic non-DDP quote is charged MPF, HMF and broker fee (reliability slice-1); CV and NRE apportionment as approved, verify with a broker; FX direction is the user's rate, not CBP's certified rate (reliability slice-0); the FX input is units per USD, and a typed inverse gives wrong but visible numbers (reliability slice-7 10.2).
  - Carrying: in-transit carrying stays on G + F + D, which slightly overstates carrying; days paid early and transit overlap (spec section 11).
  - Ledger: entries are not signed; cutting entries off the end is caught only by the head hash; time is what the browser reports; no leap second; names are stored as typed, look-alike characters not merged; some names and notes with ZWNJ, ZWJ or U+FE0F are refused (reliability slice-6, slice-7); the downloaded run record keeps the approval note as typed (security slice-7 LOW-3); run records saved before slice 7 that hold an APPROVAL fail the new check.
  - Fingerprints and halts: inputs compare() never reads share one fingerprint (security slice-4 LOW-6); an input that shows different data on each read is not caught (LOW-1, in spec section 11); a stage can throw on odd input and leave an incomplete run seen only as a missing COMPARE_RUN; a halted run cannot be resumed; Proxy traps run during hashing.
  - Code-level: approve() runs a getter if the decision object has one (security slice-7 LOW-1); the path walker `at` has no own-key check, not reachable today (LOW-4); audit N9 (the R11 percent self-check compares rounded values and cannot catch float division, the exact 0.028 assertion does); engine rejects nothing at engine level for two price rows with the same minimum quantity (reliability slice-7 10.2).
  - Old bugs still open, each needing a new E2 case and your OK to fix: P1 hole in priceBreaks crashes compare() instead of abstaining; P2 an inherited or non-enumerable field passes validation then crashes; P3 tie order uses localeCompare, which can differ between Node and a browser (still present at src/engine/index.mjs:317, I checked by grep); P4 user toString code can run in validation.
  - Environment: String.prototype.isWellFormed needs Chrome 111, Safari 16.4 or Firefox 119 or newer, older browsers show UNKNOWN_ERROR at approval (audit slice-6 N3); Safari, Firefox and screen readers not tested; no BOM in the CSV so Excel may garble non-ASCII names; NetSuite import format unverified; E5.6 (52 s) and the hand passes are self-reported; the harness tests the engine and session in Node, not the real browser wiring; single rater, answer keys not checked by a customs broker (specs/evals-and-harness.md section 7); whether these are the cost elements the sourcing lead uses is asked, not tested; PDF quote reading is roadmap F2, not built.
- Why it matters: this text is what the sourcing lead sees. Fixing P3 would change compare() output order for tied ids, which changes hashes; the slice should not do that on the day before a send.
- Options: (a) publish all as limits, fix none (above); (b) also fix P1 and P2 now (an abstain instead of a crash; new E2.21 and E2.22, about 4 hours more); (c) fix P1 to P4.
- Recommendation: (a). The crashes are only reachable by a caller passing odd objects, not by the page form, which goes through parseQuoteForm. Say so in the file. If you pick (b) or (c), E2 floor rises and the audit rechecks both paths.

### Q3. MUST ANSWER: the next red metric (spec section 9 names it as a slice deliverable; it becomes a published failing check)
- Question: Which one becomes the next red metric: a case written and seen failing, published as RED in the harness with baseline 0 and gating false, so the repo shows what is deliberately not built?
  - (a) Break-even: for each quote, the FX rate or duty rate at which the ranking flips. New engine function and an E4 case (E4.6), about 4 to 6 hours when built later. Evidence: the job posting in PROJECT_MEMORY.md lists should-cost models used in negotiation; reliability slice-7 idea 2.
  - (b) Check before add: the form shows the sticker USD per unit for a typed price and FX, so an inverted FX is seen before the quote is added (E5.12). About 2 hours. Closes the biggest silent-input risk the form allows (reliability slice-7 10.2).
  - (c) A verified NetSuite import mapping, tested against a column list from the sourcing lead. Not buildable without his answer, so it cannot be a test yet; it would only be a limit line and a question.
- Why it matters: the red metric is what the send note says is next; it is also a frozen case once approved (floors rise, never lower).
- Recommendation: (b) as the red metric, because it is small and addresses a failure the form can produce today, and (a) listed in LIMITS.md and ROADMAP as the one to ask the sourcing lead about. Only (b) gets a written, red case in this slice; nothing else is built.

### Q4. MUST ANSWER: outreach drafts, where they go, and that the builder sends nothing (a .gitignore edit and a public rule)
- Question: CLAUDE_CODE_PROMPTS.md line 41 asks for a LinkedIn message and an email reply with the live link and one question (which landed cost elements would he add or remove). Approve this?
  - The builder drafts both into a new file DRAFTS_PRIVATE.md in the repo folder, added to .gitignore beside PRIVATE_NOTES.md (a public one-line edit), and shows them to you in chat. The file is not committed. Drafts name the recipient by role only in the chat, never in any tracked file.
  - The builder never sends, posts, emails or opens a compose window. Sending is yours. The drafts say the data is synthetic, link LIMITS.md, state the CSV change (reason_codes, approval_note) and ask the one question.
  - Before every commit the staged file list is checked for DRAFTS_PRIVATE.md and PRIVATE_NOTES.md terms (the standing sweep).
- Why it matters: anything outward-facing is irreversible once sent, and a draft in a tracked file would put the contact in public history again (the scar in PROJECT_MEMORY.md).
- Options: (a) DRAFTS_PRIVATE.md, git-ignored, as above; (b) draft only in chat, no file; (c) append the drafts to PRIVATE_NOTES.md (already git-ignored, but I may not open it, so the builder would need your say-so to touch it).
- Recommendation: (a). Chat only (b) is the safest if you prefer no new file.

### Q5. MUST ANSWER: the plan, spec edits, floors and who does the production checks
- Question: Approve this plan?
  - Spec edits (specs/ is frozen, needs your OK): section 9 line 85 changed to say slice 8 delivers LIMITS.md with its CI test, the pinned actions, the production checks and the red metric, and section 13 row "Deploy and limits" (table at line 154) says slice 8; a "Slice 8 rules" block in section 11 for the answers to Q1 to Q4. Section 11 lines that say "slice 7" for LIMITS.md (lines 95, 113, 114 refer to LIMITS.md without number; line 169 says "(slice 7)") get "(slice 8)".
  - evals/CASES.md gets E8, specs/evals-and-harness.md gets an E8 row in both floor tables, evals/floors.json gets E8 floor 4, baseline 0 until seen green, gating false until audit PASS; and, if Q3 (b), E5.12 as a non-gating red case with baseline 0. No existing case changes. E1 to E7 scores stay identical (the check: harness output before and after).
  - Production checks: the builder runs `curl -sI` on the production URL for `/` and `/version.json` after the merge deploy and pastes the five headers and the served commit into reviews/audit/slice-8.md, with the commit compared to `git rev-parse main`. The stranger check in a private window on production is yours; the builder prepares a 4-line script for you to follow and records only your result (seconds, date, browser) as in E5.6.
  - Order: E8 written and seen red, committed first; then docs/LIMITS.md; then the pins; then production checks after merge. Branch slice-8; merge only after PASS.
- Why it matters: the order is the red-first rule; the floors and spec lines are frozen.
- Options: (a) as above; (b) skip the new test set and only publish the file (breaks the spec words "tested in CI"); (c) do the production checks before the merge on the preview only.
- Recommendation: (a).

## Reversible defaults (proceeding with the recommendation unless you say otherwise)

| Item | Default | Why it is reversible |
| --- | --- | --- |
| Pin actions to SHAs (security slice-0 M4, slice-6 LOW-8) | The builder looks up the full commit SHA of the v4 release of actions/checkout and actions/setup-node from the GitHub repos at the time of the edit, writes `uses: actions/checkout@<40-hex> # v4.x.y` in all four places of gate.yml, and shows you the lines. I will not type a SHA from memory (UNVERIFIED if I did). Proof is the CI run on the branch: both jobs green. vercel@69.5.0 is already exact. | One file, one revert |
| Dependabot or a monthly check for the pins | Not added. LIMITS.md says the pins are manual. | Config only |
| Where the page links to LIMITS.md | The footer gets one text link to the GitHub file on main, no new asset. Page text change, E5.2 pin checked first. If the dom.mjs pin needs a new tag I stop and ask. | Page text |
| Writing style of LIMITS.md | Plain sentences, one limit per bullet, each with "why it matters to a reader" and a tag, grouped as in Q2. No jargon such as "fingerprint" without a one-line meaning. | Text |
| LIMITS.md numbers | Floors and set counts are written as "E2 20 of 20" etc. and are read by the test from floors.json, so a floor raise forces an update. | Test detail |
| PROJECT_MEMORY.md | Builder updates current state, decisions log and next steps at close, as in every slice. | Text |
| Hours | About 16 to 20: LIMITS.md text 4; E8 cases written and seen red 3; pins 1; production checks and prep 2; red metric case 2; spec, CASES, floors and docs 2; review rounds (reliability, security, audit) 4. Option (b) of Q2 adds about 4. | Planning only |

## 3. Ideas (3 maximum, none built unless you say so)

### Idea 1. A "Known limits" link in the page footer, and the first screen says "synthetic" next to it
- The idea: one link in the footer to LIMITS.md, so a stranger who opens the live URL finds the limits without reading the repo.
- Evidence: the goal in PROJECT_MEMORY.md is a stranger finishing in under 2 minutes with no instructions; the decision "send with LIMITS.md honest about the rest" (decisions log, Dec 18) assumes the reader can find it. No call quote used.
- Cost: about 1.5 hours (included in the default above if you want only the link; this idea is the explicit approval).
- Eval case: E5.12 or E8.6 (new): the footer link target equals the LIMITS.md path and the file exists.

### Idea 2. A one-line "last verified" stamp in LIMITS.md, written by the CI run
- The idea: the test prints the harness table and commit short hash into a generated block at the top of LIMITS.md (or a sibling file), so the numbers shown to the sourcing lead are always from a run, never typed.
- Evidence: CLAUDE.md "Every displayed number is computed" and "never say passes without that output"; the harness already writes evals/history.csv (audit slice-7 line 356).
- Cost: about 2 hours; risk is a generated file in git diffs. UNVERIFIED how history.csv is written in CI.
- Eval case: E8.7 (new): the block in the file equals the latest harness output for floors and counts.

### Idea 3. A "questions I would ask you" section in LIMITS.md
- The idea: three questions the sourcing lead can answer in a reply: which landed cost elements he would add or remove (already in CLAUDE_CODE_PROMPTS.md line 41), what his NetSuite import columns are, and whether he treats freight as quote or user input.
- Evidence: the job posting in PROJECT_MEMORY.md (NetSuite is the ERP; should-cost models in negotiation); spec section 4 riskiest assumption (the CSV columns are open to change). I have no evidence beyond that of what he would say.
- Cost: about 1 hour, text only.
- Eval case: E8.8 (new): the file has exactly the listed question tags and no more than 3 questions.

## 4. Questions for the other agents
For reliability-architect (before code):
1. E8.3 reads numbers from floors.json and engine constants. Is a regex over LIMITS.md for lines like "E2 20 of 20" strict enough, or should the file hold a small machine-readable block the test parses? A prose number the test does not read is the failure to avoid.
2. P3 (localeCompare at src/engine/index.mjs:317): is there a case where Node and a browser order a tie differently for ids the form can produce (U1 to U8, A to D, uppercase only)? If not, the limit text can say "not reachable with current ids".
3. Confirm each limit line in Q2 matches what the review says, with its file and line, so LIMITS.md cites sources and none is softened.
4. How should the test detect a missing carried limit without a hand-typed tag list that itself drifts (for example by reading the "carried to LIMITS.md" lines out of spec section 11)?

For security-reviewer (at the diff review): the pinned SHAs (that each equals the tag it replaces, UNVERIFIED by me), that gate.yml permissions stay `contents: read`, that DRAFTS_PRIVATE.md is git-ignored and absent from the staged list, that LIMITS.md and the footer link name no individual and carry no PRIVATE_NOTES term, and the curl output of the production headers.

For activity-auditor: E8 committed and seen red before docs/LIMITS.md exists; each limit tag in Q2 traced to its source review; floors rose only; E1 to E7 identical before and after; production curl output and served commit pasted from this session; the stranger result recorded only with your number; no outreach was sent and DRAFTS_PRIVATE.md is not tracked.

## 5. Answers (Lakshya fills in)

Date: 2026-12-19. Lakshya, verbatim: "1a 2try to fix max 3b 4a 5a".

- Q1 location and CI test: (a) docs/LIMITS.md plus set E8 "Limits", floor 4, gating after audit PASS.
- Q2 which items are limits, which are fixed: "try to fix max", read as option (c): fix as many of the old bugs P1 to P4 as can be fixed safely in this slice, each with a new E2 case seen red first; whatever cannot be fixed safely stays a published limit with the reason. All other listed items are published as limits.
- Q3 next red metric: (b) check before add (E5.12, red on purpose); break-even listed in LIMITS.md and ROADMAP as the question for the sourcing lead.
- Q4 drafts: (a) DRAFTS_PRIVATE.md, git-ignored; the builder never sends anything.
- Q5 plan: (a).
- Reversible defaults: no changes.
- Ideas 1 to 3: none chosen.
- Footer link (audit F4, 2026-12-20), verbatim: "Add the link", then "Same-site copy": the footer links to ./limits.txt, a staged copy of docs/LIMITS.md.
