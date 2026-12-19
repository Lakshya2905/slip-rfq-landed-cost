# Checkpoint: slice 5

Written by build-interviewer (model: sonnet, as set by the builder), 2026-12-18. Status: answered 2026-12-18 (section 5). The builder does not start any MUST ANSWER item until the Answers section at the bottom is filled in.

Read for this checkpoint: CLAUDE.md, PROJECT_MEMORY.md (current state, open questions, next steps, decisions log), specs/landed-cost-comparator-v1.md (sections 3, 6, 9, 10, 11 all slice rules, 11b, 12, and the Look line), features/rfq-quote-comparison.feature, specs/evals-and-harness.md, evals/CASES.md (E5), evals/cases.mjs (E5 lines), evals/floors.json, public/index.html, scripts/serve.mjs, vercel.json, package.json, .github/workflows/gate.yml, src/engine/index.mjs (exports, landedCost line shape, compare, quoteFlags, rankStage), data/seed.json (top), docs/ROADMAP.md, research/existing-tools.md and research/skills-and-libraries.md (sections 3.7 to 3.9, 4, 5, 6), reviews/security/slice-0 to slice-4 (carried LOW items), reliability slice-1, slice-2 and slice-4 idea lines, and reviews/checkpoints/slice-4.md for the format. I did not run the harness or any code, did not open evals/results/latest.json, and did not read PRIVATE_NOTES.md. Numbers from code (for example the 40-character id cap) are as read in the files above.

## 1. What this slice will build (confirm this is what you want)
Slice 5 builds a read-only review page in public/ with no build step: the banner at the top, then a comparison table of the four synthetic quotes showing sticker rank next to landed rank, then one section per quote with its ten cost lines, each line's formula and where every input came from, the quote's flags with their notes, and quotes that need input listed apart with what they still need. The page runs the engine in the browser through runPipeline with an in-page ledger, shows the decision date and a short run record (event count and head hash), shows every engine string with textContent only, and wraps the run in a try/catch that shows an error panel instead of a partial table. Every shown number comes from the engine through a view builder that has no number literals, the harness checks that on every run, and the page has no approve or export buttons and no editing until slice 6, so the slice ends with E5.1 and E5.2 green and E5.3 to E5.6 still red.

## 2. Questions for Lakshya (4 MUST ANSWER, most important first)

### Q1. MUST ANSWER: Slip design tokens (the known blocker)
- Question: How do the tokens get captured? Nothing is captured yet; the research fetch strips styles (research/existing-tools.md section 5, every token UNVERIFIED), and the spec Look line and your Dec 18 decision say "Slip's own color style".
- Why it matters: The page is what the sourcing lead sees first. A guessed palette or a misremembered font is the one thing here that cannot be checked by the harness. Colors also have to pass text contrast, so a captured palette may need one adjusted shade, and that is a judgment I will report, not hide.
- Options:
  - (a) You paste the output of this console snippet from sliprobotics.com (2 minutes, from research/skills-and-libraries.md 3.9): `["body","h1","a","button","section"].forEach(s=>{const e=document.querySelector(s);if(e){const c=getComputedStyle(e);console.log(s,c.color,c.backgroundColor,c.fontFamily,c.fontSize,c.borderRadius)}})`, plus any `:root` CSS variables you see in the Styles pane.
  - (b) You allow one read-only fetch by the builder of the public home page and its stylesheet (curl plus grep of colors, font-family and radius, as in 3.9 option 2). One-time capture, not a runtime call. No font files, no logo and no images are copied. A value counts as captured only when seen in two places (stylesheet and a computed style or two selectors). If the face is licensed or not self-hosted, the page uses a close system font stack and says so, which also avoids a font request.
  - (c) Slice 5 ships with neutral placeholder tokens (grey and one accent, system fonts) and the Slip look lands later.
- Recommendation: (b). It costs you nothing, it is read-only and one-time, and it keeps the decision you already made. If you would rather do it by hand, (a) is equally good. In every option the builder puts all colors, fonts and radii in one file of CSS custom properties (public/tokens.css), so (c) can be swapped for real tokens later by editing one file. Tokens go into PROJECT_MEMORY.md with page, element, value and date.

### Q2. MUST ANSWER: editing in slice 5, or read-only
- Question: Does slice 5 let the visitor change anything, and if so how much?
- Why it matters: The spec scope item 2 and the feature file promise editing, but the spec slice list puts only the review surface in slice 5 and puts approval, exits and E5.5 (audit log with edits) in slice 6. A read-only seed has a real gap: the seed has no abstained quote, so the page would never show NEEDS INPUT, EXPIRED or the FX change, which are the headline traps. Free-text editing also needs the CSP header first (security slice-0 M3, which says it must land before slice 5 ships user-editable fields), and you moved headers to slice 7.
- Options:
  - (a) Read-only, plus a "what if" switch with exactly three fixed scenarios, each a named change to the seed run through the engine: clear the Shenzhen duty rate (shows NEEDS INPUT and removal from the ranking), set CNY per USD to 7.30 (only the Shenzhen quote moves), move the decision date past the Taichung validity date (shows EXPIRED). Each switch starts a new pipeline run and appends INPUT_EDITED events in the format frozen in slice 3, so the in-page record shows what changed. No free-text field exists, so M3 can stay at slice 7. About 3 hours more than (c).
  - (b) Full editing of any field now, with the CSP header (M3) pulled forward from slice 7 into this slice. Matches the spec scope most closely, but it is the largest option, doubles the surface for security review, and the INPUT_EDITED format says old and new are single values, so editing the duty rate object needs a rule for two events.
  - (c) Read-only seed only. Smallest, but a visitor cannot see abstention, which is the project's headline behavior.
- Recommendation: (a). It shows the three traps with no free-text input, keeps M3 at slice 7 as you decided, and the full editor can arrive in slice 6 next to the approval and the ledger view. The three scenario definitions are data in one file and are not shown as numbers; only engine output is displayed.

### Q3. MUST ANSWER: how E5.1 and E5.2 are proven, and the frozen-file edits that need your OK
- Question: Approve the test method below and these edits to frozen files?
- Why it matters: Spec wording says E5 is a "browser check". Research advises against jsdom (false comfort) and against Playwright in the gate for six checks (a browser download in CI, slow), and recommends: string checks in the harness for the gate, a hand-run real-browser pass for sign-off. CASES.md, cases.mjs and floors.json are frozen, and the harness currently prints E5 as TODO.
- E5.1 (banner): the exact banner sentence from spec section 3.9 is stored as one string in the harness, and the case fails unless that exact text is in the static HTML of public/index.html as the first element in the body (so it shows even if scripts fail) and no other copy of it differs. It also fails if the page text names Slip anywhere except the banner and the footer line "concept built by Lakshya Jain, not by Slip Robotics" (decision of Dec 18).
- E5.2 (numbers come from the engine): the page code is split into a view builder (engine output in, a plain tree of elements out) and a 15-line adapter that turns the tree into DOM with textContent. The harness runs the same builder on a fresh engine run and walks the tree. Every number-looking token in any text must be found in an expected set. The expected set is built in the harness from the engine output and, for the four seeded quotes, from data/answer-key.json and the hand calculations in evals/CASES.md, so it is not only the engine agreeing with itself. A mutation check changes one cent in a fake engine output and the case must then fail. A source check fails if the builder file contains a number literal outside a short listed allow-list (array positions 0 and 1, and static labels such as F2 to F5 on the roadmap panel).
- Hand pass (not in the gate): you or a browser tool open the page at 1280 and 390 pixels wide and I save screenshots in reviews/audit/slice-5.md. Layout, contrast and print are checked by hand, and LIMITS.md says so.
- Frozen-file edits needing your OK:
  1. CASES.md E5.1 and E5.2 get the method above. E5.2 as written says "DOM vs results/latest.json". I did not open latest.json; it is the harness results file, so I propose comparing against a fresh engine run instead.
  2. evals/cases.mjs: E5.1 and E5.2 become real checks; E5.3 to E5.6 stay TODO and still reject a stub.
  3. Floors: E5 is 6 and non-gating until slice 6, so with no change a banner or number regression in slices 5 to 6 would not fail CI. Options: (a) leave as is; (b) add case-level gating, E5.1 and E5.2 gate from this slice after the activity-auditor PASS, E5.3 to E5.6 stay red until slice 6 (edits floors.json and run.mjs; floors rise, never lower); (c) no E5 checks until slice 6.
- Recommendation: approve the method; floor option (b).

### Q4. MUST ANSWER: money and percent formatting, and whether the engine gets a new export
- Question: Cents become "$1,234.56" for display. Who does it?
- Why it matters: CLAUDE.md says every displayed number is computed by src/engine. Engine line amounts are integer cents and unit values are dollars at 4 decimals, so the page must turn cents into text. If the engine exports a formatter, that is a new public name (a one-way door); if the page does it, a reader can ask whether the page "computes".
- Options:
  - (a) Page-local formatter in public/ui: integer divide by 100 and string pad only, no rounding, no arithmetic on money. The engine's own formula strings (already built by the engine from the same numbers) are shown as written. E5.2 proves each formatted amount parses back to the engine's cent value exactly, and the source check forbids any `*`, `/` or `Math.` on money outside the formatter.
  - (b) Add `formatCents` and `formatRate` to the engine exports. One place, but a new public export and a new engine change in a slice that should not touch the engine.
  - (c) Show raw cents everywhere ("217850 cents"). Safest and unreadable.
- Recommendation: (a). The engine stays unchanged in slice 5 (no engine file diff), which the auditor can check.

## Reversible defaults (proceeding with these unless you say otherwise)

| Item | Default | Why it is reversible |
| --- | --- | --- |
| Page content, in order | Banner (exact spec 3.9 text, static HTML); title and one-line purpose; decision date line ("decision date 2026-12-21, user assumption, from the seed") and RFQ line (part, need qty, ship-to, need-by); RFQ-level flags with notes (SINGLE VALID QUOTE, NO VALID QUOTE, DATE CHECKS SKIPPED); comparison table; "Needs input" block; per-quote sections; run record; roadmap panel; footer with commit hash and the "concept built by Lakshya Jain, not by Slip Robotics" label. | Layout only |
| Comparison table | One row per ranked quote in landed rank order, columns: supplier, sticker unit price, sticker rank, landed unit cost, landed rank, flag count. Ties shown as ties (1, 1, 3). A rank change is written in words ("sticker 1, landed 3"), not by color alone. Totals in dollars. | Display only |
| Per-quote breakdown | All 10 lines always shown (0 lines too, with the engine's note), each with name, amount, formula, and an expandable inputs list showing name, value and provenance (from quote, user assumption, default (illustrative), computed). The memo line (excess MOQ) sits below the total with the engine's note "outside the landed total". A simple CSS bar per line, widths from engine cents, no chart library (research 3.3). | Display only |
| Flags | Grouped by cause (flag name first, then the quotes it hits), each with the engine's note text from flagNotes, never reworded. Marked as flags, not fixes. | Display only |
| Review order ("worst-confidence first", spec slice 5) | Quotes that need input first, then ranked quotes with the most flags, then fewer flags; ties by landed rank. The table itself stays in landed rank. This is my reading of "worst confidence"; no spec line defines it. | Sort order only |
| Needs input block | Each abstained quote with the engine's `needs` list in plain words, "Not ranked", and no total (the engine gives none). A quote with a missing or duplicate id shows as "quote with missing or duplicate id" because its id is null in the engine output. | Display only |
| Path and clock | runPipeline with a fresh createLedger() on each run (page load or scenario switch). `at` is read from the browser clock once per run, formatted `YYYY-MM-DDTHH:MM:SSZ` whole seconds, and shown as "time reported by this browser" (spec section 11, slice 3). The engine never reads the clock. If runPipeline refuses or halts, the page shows an error panel with the Refusal code and no table. The page does not use compare() directly, so slice 6 can reuse the same ledger for approve and export. | Page wiring |
| Run record | One line: number of events, short head (8 characters), "ledger is in memory, resets on reload". No download button until slice 6. The decision date is not the browser clock; it is rfq.today from the seed. | Display only |
| Loading the engine | No build step and no bundler (research section 4). Vercel deploys only `public/` (gate.yml `deploy public`), so src/ is not served. A small script `scripts/stage-public.mjs` copies src/engine/index.mjs into public/engine/ and writes public/seed.mjs from data/seed.json (a module, so no fetch for data); the copy is git-ignored and made by `npm run dev` and by the deploy job (a new step in gate.yml; the file is not frozen). The harness fails if the staged copy differs byte for byte from src. I rejected a symlink (Vercel CLI behavior with symlinks UNVERIFIED) and rejected deploying the repo root (it would upload evals, reviews and any local private file). | Wiring only |
| Files | public/index.html (banner and mount points), public/app.js (wiring, the only script, external so a CSP can land later), public/view.mjs (view builder, no DOM), public/dom.mjs (adapter), public/tokens.css and public/style.css. No framework, no dependency. | Layout only |
| Safe rendering | Every engine string and every quote id and supplier name goes in with textContent only. No innerHTML, insertAdjacentHTML, outerHTML, document.write or inline handlers anywhere in public/ (security slice-1 LOW-1, slice-2 LOW-3, slice-3 LOW-2). A CI-step grep enforces it, run as a plain script first, not a frozen case. Ids like `<img onerror=1>` and `=SUM(A1)` get a render test. | Code style plus a check |
| Try/catch | compare/runPipeline and the view build are inside one try; on error the page shows "Could not compute" with the error name and no partial table (security slice-2 LOW-1). | Error handling |
| Network and tracking | None at runtime beyond the existing same-origin fetch of /version.json for the footer. No external fonts, scripts or images, no analytics, no cookies, no localStorage. The CI grep also fails on `http://` or `https://` in public/ other than the allowed text. Note for slice 7: research proposed `connect-src 'none'`, which would block the version.json fetch, so the CSP should say `connect-src 'self'`. | Check and header text |
| Logo and endorsement | No logo, no wordmark, no Slip image or font file. The page names Slip only in the banner and the footer disclaimer (security slice-0 trademark note). The look is described as "styled after the public site palette" nowhere on the page. | Text only |
| Accessibility | Lang set; landmarks (header, main, footer); one h1, ordered headings; the table has a caption and th with scope; no meaning by color alone (every flag and rank change is text); visible focus outline; keyboard works for the scenario switch (native buttons) and the inputs disclosure (native details); text contrast at least 4.5 to 1 checked on every token pair, and if a Slip color fails it I use the nearest passing shade and report which; no motion. | Style and markup |
| Mobile | Single column at 390 pixels wide: the comparison table sits in a keyboard-focusable, labeled horizontal scroll area; per-quote sections stack; tap targets at least 44 pixels. Checked by hand at 390 and 1280 pixels. | CSS only |
| Roadmap panel | Lists F2 to F5 from docs/ROADMAP.md with the text "not built", names only (F2 reading a quote email or PDF with a human confirming every field; F3 supplier scorecard; F4 multi-line RFQs; F5 should-cost). No promise of dates. | Text only |
| Approve and export | No buttons in slice 5; one line says approval and export arrive in the next slice. approve() and exportCsv() are untouched. | Scope |
| Engine and frozen data | No change to src/engine, data/seed.json or evals/cases for E1 to E4 and E6, E7. The seed's decision date (rfq.today = seed.today) is copied into the run as the harness does. | Scope |
| Carried security items | LOW-1, LOW-3 (slice 1 and 2) and ledger text (slice 3 LOW-2) are met by the safe rendering and try/catch rows above. Slice 6 items (CSV escapes, sparse acknowledgedFlags, reviewer invisible characters) are not touched. M3 CSP and headers stay at slice 7 (decision of Dec 18); the inline script moves to public/app.js now, so the later header is only a header. | Already planned |
| Docs edits (after your answers) | Spec section 11 gets one "Slice 5 rules" block; CASES.md E5.1 and E5.2 text; PROJECT_MEMORY.md tokens, decisions and current state; gate.yml stage step. | Text only |
| Time estimate | About 12 to 16 hours of build with Q2 (a): view builder and adapter 4, styles and tokens 3, three scenarios 3, harness cases and mutation checks 3, hand pass and review 2. | Planning only |

## 3. Ideas (3 maximum, none built unless you say so; a new engine function or case in a frozen set needs your OK)

### Idea 1. "What would flip the ranking" readout
- The idea: for the top two ranked quotes, show the one input change that would swap them, for example the Shenzhen additional duty rate at which it ties the Taichung quote. The engine is linear in each input, so it can solve the break-even exactly and the page shows the engine's number.
- Evidence it fits his flow: the seed's planted insight is that sticker order and landed order differ, and tariff layers move (research/existing-tools.md idea 3 notes 2026 tariff changes in Feb, Jul and a Dec proposal; spec section 1 says the lead compares before going to purchasing). Logged for slice 5 by reliability-architect (reviews/reliability/slice-1.md, "what would flip the ranking", and slice-2.md idea 1: "turns the planted insight into a negotiation number"). The call evidence is in PRIVATE_NOTES.md and I did not read it.
- Cost: 4 to 6 hours (reliability estimate), including an engine function. That would be the first engine change in slice 5, so it needs your OK and the answer-key check.
- Eval case it needs: E4.6, break-even for the seed pair equals a hand-solved value to the cent, and moving the input by one cent past it swaps the order (frozen-set addition, your OK).

### Idea 2. Known subtotal for a quote that needs input, clearly not a total
- The idea: on a NEEDS INPUT quote, show the cost lines that can be computed (for example goods and freight) labeled "known so far, not a total, not ranked", next to the list of what is missing. The reviewer sees how much is known and the quote still abstains.
- Evidence: research/existing-tools.md ranked idea 4 (in-scope, "question for Lakshya, UI choice not in spec", source UNVERIFIED); autonomy table: a quote with a missing input is "informs only". No call quote used.
- Cost: about 3 hours, because today landedCost refuses an abstained quote, so a partial-lines function in the engine is needed, built so it cannot return a total.
- Eval case it needs: E2.16, the partial view for a blank-duty quote has no total, no unit cost and no rank, and ranked output is unchanged.

### Idea 3. One plain sentence per run, from the stage events
- The idea: the page shows "4 quotes in, 1 needs input, 3 ranked, 5 flags, ledger events 1 to 5". This is slice 4 idea 2, whose display was always slice 5. A stranger sees how many quotes were dropped before ranking without reading a table.
- Evidence: spec section 12 phases 9 and 10 (flags grouped by cause, nothing changes without an event); research/existing-tools.md section 4 gap 3 (every number with provenance, which NetSuite shows as text). Not chosen at slice 4.
- Cost: about 1.5 hours (the sentence is built by the view builder from engine counts, no engine change).
- Eval case it needs: E5.7 (new): the sentence for the seed run matches the engine counts exactly and changes when a scenario makes one quote abstain. A new case in a frozen set needs your OK.

## 4. Questions for the other agents

For reliability-architect (before code):
1. E5.2 is only as strong as its expected set. Is "engine output plus data/answer-key.json and the hand calcs for the four seeded quotes, plus a one-cent mutation check" enough, or should the harness also recompute expected strings from evals/exact.mjs for the three scenarios?
2. Scenarios under Q2 (a): INPUT_EDITED says old and new are single values, and the duty rate is an object (mfn, additional). Should clearing it be two events (mfn then additional), or one event with target the quote id and field `dutyRate` and a single placeholder? Please pick the rule so the ledger stays honest.
3. The staged copy of the engine: is a byte-equality check between src/engine/index.mjs and public/engine/index.mjs enough to rule out drift, and should the deploy job run the harness against the staged tree?
4. Browser clock: `at` must not go backwards inside one ledger. A new ledger per run avoids it; confirm there is no reason to keep one ledger across scenario switches (a single log of the whole session would be closer to spec section 3 item 8).
5. Pipeline refusals the seed cannot hit (an id over 40 characters) but a slice 6 editor could: confirm slice 5 only needs the error panel.

For security-reviewer (at the diff review): the element builder and adapter for any path to innerHTML, href or an event attribute built from engine text or ids; scenario definitions as data only; that public/ contains no PRIVATE_NOTES term, no resume, no logo or font file; the `deploy public` path uploading only the staged files; same-origin version.json as the only fetch; that the CI grep for innerHTML and external URLs cannot be bypassed by string concatenation.

For activity-auditor: please check that E5.1 and E5.2 were seen red before the page code and green after, that the one-cent mutation case fails when it should, that the tokens are in PROJECT_MEMORY.md with their two-place check (or the placeholder choice is stated), that screenshots at 1280 and 390 pixels are in reviews/audit/slice-5.md, that src/engine, data/seed.json and the E1 to E4, E6, E7 cases are unchanged in the diff, and that E5 is reported gating only for E5.1 and E5.2 and only after PASS.

## 5. Answers (Lakshya fills in)

Date: 2026-12-18. Lakshya: "1b 2a 3a floor b 4a".

- Q1 design tokens (a paste / b allow read-only fetch / c neutral tokens now): (b).
- Q2 editing (a three fixed scenarios, no free text / b full editing with CSP now / c read-only only): (a).
- Q3 E5.1 and E5.2 method, CASES.md and cases.mjs edits, floor option (a / b / c): method approved (a); floor option (b).
- Q4 formatting (a page-local formatter / b engine export / c raw cents): (a).
- Reversible defaults: any to change? none raised; accepted as listed.
- Ideas 1 to 3: later, no, or build at slice __: not chosen; not built.
