# Reliability review: slice 5 plan (model: opus)

Written by reliability-architect, 2026-12-18, before any slice 5 code. Reviewed: reviews/checkpoints/slice-5.md (answered "1b 2a 3a floor b 4a"), specs/landed-cost-comparator-v1.md (3.9, section 10, section 11 slice 1 to 5 rules, Look line), specs/evals-and-harness.md, evals/CASES.md (E5), evals/cases.mjs, evals/run.mjs, evals/floors.json, evals/exact.mjs, evals/pipeline-golden.mjs, src/engine/index.mjs, data/seed.json, data/answer-key.json, public/index.html, scripts/serve.mjs, vercel.json, .gitignore, package.json, .github/workflows/gate.yml, research/skills-and-libraries.md. I did not run code or the harness. I did not read PRIVATE_NOTES.md. Hand numbers below are mine, from the engine rules in src/engine/index.mjs:127-172, and must be confirmed by evals/exact.mjs when the case is written.

## Verdict: CLEAR (with required changes R1 to R9 before or during the build)

Nothing in the plan computes a wrong landed cost, and every frozen-file edit it needs was approved at the checkpoint (CASES.md and cases.mjs E5.1 and E5.2 text, floors.json case gating). No item is BLOCKED. Nine required changes keep the page honest; each has a small fix inside the approved scope and is listed with its item. Three need a spec section 11 line, proposed as text in item 10 for Lakshya to approve.

Required changes, short list:
- R1 (item 1): "clear the duty rate" is two INPUT_EDITED events, one per leaf, each `new: null`. No schema change.
- R2 (item 1): each scenario applies to a fresh copy of the seed, never on top of another scenario.
- R3 (item 2): E5.2 checks numbers by key (scenario, quote, line), not as a bag of tokens, and checks completeness and row order.
- R4 (item 2): E5.2 expected values for the three scenarios come from evals/exact.mjs plus literals in cases.mjs, not from the engine.
- R5 (item 5): no percent formatter in the page. Rates show as the engine gives them; percents only inside engine formula strings.
- R6 (item 5 and 9): no page-computed displayed numbers: drop the per-quote "flag count" column (show flag names), show ledger seq numbers instead of a counted length, and no bar widths computed in JavaScript.
- R7 (item 6): commit the staged copies and check bytes in the harness (preferred), or, if git-ignored, stage and re-run the harness in the deploy job.
- R8 (item 3 and 9): the footer disclaimer must not live in the element whose textContent the version fetch overwrites (public/index.html:14-18), and the placeholder line naming "Slip's look" (public/index.html:12) must go.
- R9 (item 8): a static "if this stays, the engine did not load" line, because a failed module import never reaches the try/catch.

## 1. The three scenarios

Common rules for all three:
- Base input: `const s = structuredClone(seed); s.rfq.today = s.today;` exactly as evals/run.mjs:14. Each scenario starts from that, never from the previous scenario's input (R2). A "seed, no change" choice returns to the base with no INPUT_EDITED.
- Event order in the fresh ledger: the INPUT_EDITED events first (record before act, spec section 11 slice 3 line 168), then runPipeline's 5 events (src/engine/index.mjs:641-660). All events use the one `at` read for this run (item 7). Same `at` is allowed: append and the pipeline preflight refuse only an earlier time (src/engine/index.mjs:540, 624-625).
- `field` is relative to the scope object, matching the frozen E6 fixtures (`scope: 'assumption', field: 'fx.CNY'`, evals/cases.mjs:41). Quote scope paths are relative to the quote; rfq scope paths to rfq.
- Replay proof (new harness check inside E5.2): applying each payload to a fresh base (set `field` to `new`) must deep-equal the scenario input that ran, and the value at `field` in the base must equal `old`. This is what keeps the ledger honest.

### Scenario S1: clear the Shenzhen duty rate
- Input change: quote A `dutyRate.mfn` 0.028 to null and `dutyRate.additional` 0.25 to null. The object stays.
- Can it be one event? No. `old` and `new` must be scalars (src/engine/index.mjs:435, 441); the duty rate is an object, and spec section 11 (line 171) says old and new are single values. A single event with `field: 'dutyRate'` would need either an object (refused, BAD_PAYLOAD, evals/cases.mjs:367 shows `old: { a: 1 }` is refused) or a placeholder, and a placeholder makes the ledger say something that did not happen.
- Rule (R1, the smallest one, no schema change): an edit to a value that is not a scalar is recorded as one INPUT_EDITED per scalar leaf it changes, in key order, and `new: null` means "the field is blank" (set to null, not deleted). Both paths pass the regex at src/engine/index.mjs:429 (`dutyRate.mfn`, `dutyRate.additional`).
- Payloads:
  1. `{ scope: 'quote', target: 'A', field: 'dutyRate.mfn', old: 0.028, new: null }`
  2. `{ scope: 'quote', target: 'A', field: 'dutyRate.additional', old: 0.25, new: null }`
- Expected result: A abstains with needs `['dutyRate.mfn', 'dutyRate.additional']` (src/engine/index.mjs:103-104, null fails nonNeg), flags A `['NEEDS INPUT']` with note "Not ranked. Needs: dutyRate.mfn, dutyRate.additional." (line 308). Ranked: B landed 1, C landed 2, D landed 3; sticker B 1, C 2, D 3. B, C, D numbers equal the answer key (data/answer-key.json:22-75). Flags B none, C USMCA CHECK, D DDP CHECK, _rfq none. COMPARE_RUN flagCount 3. Ledger: 7 events, seq 0 to 6.
- Note: the needs list differs from data/answer-key.json:84-91 ("dutyRate removed", needs `dutyRate`) because a removal and a blank are different inputs. That is correct and no frozen case compares them. A's section must show no money at all (no total, no unit, no lines), and the planted insight readout must disappear because A is not ranked. No static page text may claim "Shenzhen is cheapest on sticker".

### Scenario S2: CNY at 7.30
- Payload: `{ scope: 'assumption', target: null, field: 'fx.CNY', old: 7.1, new: 7.3 }` (7.10 and 7.1 are the same number; this matches the frozen fixture at evals/cases.mjs:315).
- Expected result, my hand calculation from the engine rules (confirm with exactLanded): A order qty 500; Goods 1350 x 500 / 7.3 = 92,465.7534, so 9,246,575 cents; Freight 315,000; Insurance 0.003 x 95,615.75 = 286.84725, so 28,685; Duty 92,465.75 x 0.278 = 25,705.4785, so 2,570,548; MPF 0.003464 x 92,465.75 = 320.301358, so 32,030 (inside min and max); HMF 0.00125 x 92,465.75 = 115.5822, so 11,558; Broker fee 15,000; Tooling 0; Payment terms 0.30 x 92,465.75 x 0.10 x 75 / 365 = 569.99435, so 56,999; In-transit carrying (92,465.75 + 3,150.00 + 25,705.48) x 0.20 x 32 / 365 = 2,127.27636, so 212,728. Total 12,489,123 cents ($124,891.23); unit 249.7825; sticker 1350 / 7.3 = 184.9315; memo 12,489,123 / 150 = 83,260.82, so 83,261 (same rule that gives the seed's 85,543, data/answer-key.json:8).
- Ranking unchanged: landed B 1 (226.0636), C 2 (235.9668), A 3 (249.7825), D 4 (264.6436); sticker A 1, B 2, C 3, D 4. B, C, D unchanged to the cent (E4.2, evals/cases.mjs:264-268). Flags as the seed: A FX EXPOSURE with note "Priced in CNY at 7.3 per USD (user assumption)..." (src/engine/index.mjs:245), C USMCA CHECK, D DDP CHECK. flagCount 3. Ledger 6 events.

### Scenario S3: decision date past the Taichung validity
- Payload: `{ scope: 'rfq', target: null, field: 'today', old: '2026-12-21', new: '2027-01-16' }`. 2027-01-16 is the first day strictly after B's validUntil 2027-01-15 (data/seed.json:31), and before A's 2027-01-31, so only B expires.
- Expected result: totals and ranks unchanged (E3.8, evals/cases.mjs:228-235). Flags: A FX EXPOSURE, LATE RISK; B EXPIRED, LATE RISK; C USMCA CHECK; D DDP CHECK. flagCount 6. Ledger 6 events.
- Why LATE RISK appears twice: today + lead + transit is strictly after need-by 2027-03-15 (src/engine/index.mjs:257). A: 2027-01-16 + 77 days = 2027-04-03. B: + 70 = 2027-03-27. C: + 29 = 2027-02-14, not late. D: + 21 = 2027-02-06, not late. A becomes late for any date after 2026-12-28 and B for any date after 2027-01-04, so no date past Jan 15 shows EXPIRED alone. This is correct behavior, but the scenario label must say "shows EXPIRED on B, and LATE RISK on A and B" so the lead is not surprised. The decision date line must then read "decision date 2027-01-16, user assumption, changed by this scenario", never the seed text.

### Can a scenario show a number no frozen case checks?
Yes:
- S2: every A number (10 lines, total, unit, sticker, memo, the 7.3 in the FX note and the Goods formula). E4.2 only checks that A changed and B, C, D did not.
- S1: the three-quote ranks (1, 2, 3) and sticker ranks. E4.4 only checks abstained quotes are not ranked.
- S3: the specific EXPIRED and LATE RISK set for 2027-01-16 and the dates inside the notes.
So E5.2 must carry its own expected values for all three scenarios (R4, item 2). Optional: add my S2 numbers above to CASES.md under E5.2 as a hand calc. That is inside the approved E5.2 method ("hand calcs"), but log it in the decisions log because CASES.md is frozen.

## 2. E5.2 design

### Split
- public/view.mjs: `buildView(data)` where `data = { scenario, input, output, entries, head, at, version }`. Pure, imports nothing from the engine, no DOM, no clock. Returns a tree of plain objects: `{ tag, attrs?, children? }` or text nodes `{ text, from, fmt }`.
  - `from` is a path into `data` (for example `output.results.A.lines.3.amount`) or null for a static label.
  - `fmt` is one of `cents`, `dollars4`, `int`, `raw` (string or number passed through as String), `date`, `time`, `hash8`.
- public/scenarios.mjs: the three scenario definitions as data, plus `applyScenario(base, scenario)` returning `{ input, edits }`. Imported by app.js and by the harness, so the harness tests the same code the page runs.
- public/format.mjs: the formatter (item 5). The only page file allowed digit literals.
- public/dom.mjs: about 15 lines. `createElement(tag)` with tag from a fixed allow-list, `setAttribute` only for allow-listed names, `textContent = node.text` for text, and `mount.replaceChildren(built)` once. No string building.
- public/app.js: wiring only (read clock once, create ledger, append edits, runPipeline, buildView, render, error panel).

### How the harness walks the tree (no browser library)
A plain recursive function in evals/cases.mjs: collect every text node as `{ text, from, fmt, context }` where context is the nearest ancestor keys (scenario, quote id, line name) carried as `data-key` style markers in `attrs` set from static labels. Also collect every attribute value. No jsdom, matching research/skills-and-libraries.md:98, 140.

### Checks, per scenario (seed, S1, S2, S3), with a fixed `at` of '2026-12-21T09:00:00Z' (the same text as evals/run.mjs:38)
1. Static text: a node with `from: null` must contain no digit, except exact allow-listed labels (`F2`, `F3`, `F4`, `F5` on the roadmap panel). Attribute values follow the same rule unless they carry `from`.
2. Sourced text: resolve `from` in `data`. For `raw` the text must equal String(value) exactly (formulas, notes, needs, supplier names, provenance labels are shown verbatim, never reworded). For `cents` and `dollars4` the text must parse back (item 5) to the value at `from`.
3. Keyed expected values (R3, the main strength): build a map `(scenario, quoteId, field)` to an integer from sources that are not the engine:
   - seed lines, totals, units, memo: E1_KEY (evals/cases.mjs:62-67) and data/answer-key.json;
   - S1, S2, S3 lines, totals, memo: `exactLanded` (evals/exact.mjs:43-110) on the scenario input; unit from its `unitTenThousandths`; sticker from an exact fraction in the harness (unit price x 10000 / FX, half-up);
   - ranks: harness sorts exact `total / Q` by cross-multiplying, ties share a rank;
   - flags, needs, event counts, dates, scenario payloads: literals in cases.mjs, from item 1;
   - seed head: `golden(seed, output, at).head` from evals/pipeline-golden.mjs:16, 36 (node:crypto, independent of the engine's SHA-256). For S1 to S3 the head must equal `ledger.head()` and `ledger.verify().ok` must be true.
   Each rendered number with a `from` must hit its key and equal the key's value. A swap of two line amounts, or B's total shown on C's row, fails here; a bag-of-tokens check would pass it.
4. Completeness: every key in the map is rendered exactly once in its own section (10 lines for each ranked quote, total, unit, sticker, both ranks, memo or its null note). Dropping a line fails.
5. Order: comparison table rows in landed rank order (seed B, C, A, D); S1 B, C, D.
6. Formula strings: besides verbatim equality (check 2), every money token inside a formula must be a value of that quote: a line amount, a freight input, the broker fee, MPF min or max, or customs value. The harness computes customs value itself (G minus the converted deduction plus the NRE share; B seed is 8,560,000 minus 240,000 = 8,320,000 cents). This catches a formula that disagrees with its own line.
7. Abstention on the page: in S1, A's section has no `cents` or `dollars4` node; a null memo shows the engine note (src/engine/index.mjs:225, 228), never "$0.00"; every input `note` (for example "verify with broker", src/engine/index.mjs:188-189) is rendered.
8. Error tree: `buildView` on a fake halted result `{ halted: true, stage: 'cost', reasonCode: 'TEST_HALT' }` and on a fake Refusal produces the error panel with the code and no `cents` or `dollars4` node.

### Mutations that must fail (each must fail on the expected check, not by crashing)
- M1 one cent: `structuredClone(output)`, add 1 to `results.A.lines[0].amount`, build, expect check 3 to fail. The output is frozen and branded (src/engine/index.mjs:327-328); the clone is plain, and buildView must accept plain data.
- M2 swap: exchange Freight and Insurance amounts on A; expect check 3 to fail.
- M3 drop: remove one line from B; expect check 4 to fail.

### Source checks
- public/view.mjs and public/dom.mjs: after removing the allow-listed strings (`'h1'`, `'h2'`, `'h3'`, `'F2'` to `'F5'`), no digit may remain anywhere, comments included (comments are reworded instead of exempted; that keeps the check a one-line regex with no tokenizer). Also none of: `Math.`, `toFixed`, `toPrecision`, `toLocaleString`, `Intl`, `parseFloat`, `parseInt`, `Number(`, `Date`, `performance`, `*`, `%`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `Function(`.
- public/app.js: exactly one `new Date(` and no other clock read.
- public/style.css and tokens.css: no `content:` with a digit, no `url(`, no `@import`, no `@font-face`.

### Is it strong enough, and what can slip past
Strong enough for the gate once R3 and R4 are in. What still slips past, and who catches it:
- CSS hiding or reordering a node (display none, a zero width column). Hand pass at 1280 and 390 px.
- The adapter appending instead of replacing, so a previous scenario's numbers stay on screen. Source check that dom.mjs calls `replaceChildren`, plus the hand pass switching seed, S1, S2, seed.
- app.js wiring (clock, which ledger, which input goes to runPipeline). Not walked by the harness; keep app.js under about 40 lines and hand-checked by security-reviewer. The replay proof covers the scenario edits because app.js uses applyScenario.
- A number assembled from two text nodes ("1" and "2" read as "12"). Rule: one number per text node; the walker checks a `cents` or `dollars4` node holds exactly one token.
- Browser-only behavior (module loading, MIME). Item 6 and R9.

Answer to checkpoint question 1 (reviews/checkpoints/slice-5.md:101): yes, recompute from evals/exact.mjs for the three scenarios; the answer key alone covers only the seed.

## 3. E5.1 banner

- Exact string, from spec line 21: `Concept prototype by Lakshya Jain. Synthetic data. Not built by or for Slip Robotics. Rates illustrative, verify with your customs broker.`
- Store it once in cases.mjs as a literal. Do not read it from the spec at run time (a spec edit would then silently change the expected text).
- Check against the raw text of public/index.html, no parser: `/<body[^>]*>\s*<div\b[^>]*\bid="banner"[^>]*>([^<]*)<\/div>/`. The body's first element must be the banner, its only child text must equal the literal exactly (one line, no entities, no wrapping), and the tag must have no `hidden`, `style` or `class` attribute that is not allow-listed. The current file already meets this (public/index.html:8-9).
- No second copy: the literal appears exactly once in public/index.html, and nowhere in the view tree.
- Name check: case-insensitive "slip" appears in the static page text only in the banner and in the footer line "concept built by Lakshya Jain, not by Slip Robotics", and in no view tree text. Today public/index.html:12 says "Slip's look", which fails this, so it must be removed (R8).
- CSS: no rule targeting `#banner` with `display: none`, `visibility: hidden`, `opacity: 0` or `font-size: 0`. Visual placement is the hand pass.
- No logo (spec line 88, line 161): fail if public/ contains any image or font file (.png, .jpg, .jpeg, .gif, .webp, .svg, .ico, .woff, .woff2, .ttf, .otf).

## 4. Case-level gating for E5.1 and E5.2

floors.json (approved option b), E5 entry only; floor 6, baseline 0, gating false and slice 6 unchanged:
```
"E5": { "name": "UI and exits", "floor": 6, "baseline": 0, "gating": false, "slice": 6, "gatingCases": ["E5.1", "E5.2"] }
```
Add to `_rule`: "gatingCases only grow; removing one needs Lakshya's written OK."

run.mjs:
- New harness check next to evals/run.mjs:19: every id in any `gatingCases` exists in `cases` with that set, and `gatingCases` appears only on a set with `gating: false` (on a gating set it would be redundant and confusing).
- After the set loop (evals/run.mjs:74-83): for each listed case, if it failed, `gateFails++`. `--strict` behavior is unchanged (the whole set already gates).
- Table: the E5 row prints `2 cases` in the Gating column (fits the 8-character pad) and stays RED at 2/6. Under the table, one line: `Case gating (E5): E5.1 GREEN, E5.2 GREEN`. The final line becomes "(N gating set(s) or case(s) below floor)".
- latest.json: add `gatingCases` with pass or fail per case to the E5 summary. history.csv columns stay the same (E5 shows 2/6), so no header change.
- Timing: follow the E6 and E7 precedent (spec lines 170, 179): the slice commit leaves `gatingCases` out; the floors.json line lands after the slice 5 audit PASS. E5.1 and E5.2 must be seen RED before the page code, as the auditor asks.
- No other set changes; no floor lowers.

## 5. Formatter (public/format.mjs)

- `cents(c)`: refuse unless `Number.isSafeInteger(c) && c >= 0` (engine line amounts are never negative). Refusal throws, which shows the error panel; it never prints a guess. `null` throws too, so a null memo can never become "$0.00"; the view routes null to the engine note before formatting. Body: `const s = String(c).padStart(3, '0'); return '$' + s.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + s.slice(-2);` Same grouping regex as the engine's money (src/engine/index.mjs:45).
- `dollars4(x)` for unitLanded and unitSticker: refuse unless finite, at least 0, and `String(x)` matches `/^\d+(\.\d{1,4})?$/` (no exponent, at most 4 decimals). Pad the decimals to 4 with string padding. No multiplication: a double that came from an integer over 10000 prints back as that exact decimal, so String is safe here. Shown as "$256.6290", never cut to 2 decimals.
- No percent formatter (R5). The engine does not expose rates in millionths; turning 0.028 into "2.8%" in the page would need `x * 100` (0.028 x 100 is 2.8000000000000003 in floating point) or `Math.round(x * 1e6)`. Show rate inputs as the engine lists them (String(0.028) is "0.028") with the label from the line inputs, and let the engine's formula strings carry the percent (src/engine/index.mjs:46, 207-208). If percent inputs are wanted later, that is an engine export with Lakshya's OK.
- Integers (quantities, ranks, seq numbers): `String(n)` after `Number.isSafeInteger`. Dates and `at` are strings shown as is. Never `toLocaleString` or `Intl` (locale digits and separators would differ by browser and could not be checked).
- Parse-back proof in E5.2: strip `$` and `,`, split on `.`, `BigInt(whole + frac)` must equal the expected integer (cents, or ten-thousandths for dollars4). Unit cases: 0, 1, 99, 100, 101, 9,507,042, 9,007,199,254,740,991 must round-trip; null, -1, 1.5, NaN, '100', 1e21 must throw.

## 6. Loading the engine in the browser with no build step

- The engine file has no imports (src/engine/index.mjs:1-70), so a single-file copy works.
- Name the copies `.js`, not `.mjs`: public/engine/index.js and public/seed.js. The local server maps .mjs to JavaScript (scripts/serve.mjs:6), but whether Vercel serves .mjs with a JavaScript MIME type is UNVERIFIED, and a module script with the wrong MIME type fails before any page code runs. Bytes stay identical to src, only the name differs.
- seed copy: `'export default ' + <exact text of data/seed.json>`. JSON is valid JavaScript, and the raw text keeps "7.10" as written. Drift check: bytes equal that string exactly.
- R7, preferred: commit both copies (no .gitignore entry) and add a harness check "public/engine/index.js equals src/engine/index.mjs byte for byte; public/seed.js equals the seed wrapper". A stale copy then fails CI before deploy, and the deployed tree is the tested tree with no extra deploy step. `scripts/stage-public.mjs` writes them; `--check` mode is what the harness check calls.
- If Lakshya keeps them git-ignored instead: the evals job must stage before the harness (add `node scripts/stage-public.mjs` to the `evals` script in package.json:9, before run.mjs), and the deploy job (gate.yml:28-38) must run, before `vercel deploy public`, `node scripts/stage-public.mjs && npm run evals`, so the uploaded tree is the one that just passed. Without that, a deploy uploads a page whose engine import 404s.
- Risks and their catch: stale copy (byte check); deploy without staging (only in the git-ignored variant; the deploy job step); seed drift (byte check against the wrapper, plus data/generate.mjs --check already guards seed.json); someone edits the public copy instead of src (byte check fails, src stays the source of record).
- Local layout mismatch: scripts/serve.mjs:5 serves the repo root and maps `/` to public/index.html (line 9), so relative URLs on the page resolve against the repo root locally and against public/ on Vercel (vercel.json:2). `./app.js` would 404 locally. Change the server root to public/ so local and deployed match (this also stops the local server from serving evals, reviews and any private file). scripts/ is not frozen.

## 7. Browser clock and `at`

- Read once per run in app.js: `const at = new Date().toISOString().slice(0, 19) + 'Z';`. The slice is required: the millisecond form is refused with BAD_TIME (evals/cases.mjs:371; src/engine/index.mjs:479-482).
- Use that one `at` for the INPUT_EDITED appends and for runPipeline. Shown as "time reported by this browser (UTC)" with no local-time conversion (spec line 167).
- Allowed only in public/app.js. The engine scan in E3.8 covers src/engine/index.mjs only (evals/cases.mjs:229-230), and E6.10 checks the ledger, so neither sees public/. The item 2 source checks keep the clock out of view.mjs and dom.mjs, and the byte check keeps the served engine equal to the scanned one.
- One ledger per run (confirms reviews/checkpoints/slice-5.md:61). With one `at` per ledger the time can never go backwards. A session ledger would hit BAD_TIME if the browser clock steps back (a time sync, a user change), and it would need "undo" events to return to the seed (old null, new 0.028), which slice 5 does not need. Spec 3 item 8 (session audit log) is E5.5, slice 6.
- For slice 6: if a session ledger is used, a clock earlier than the last event must refuse with the error panel, never clamp to the last time (clamping is a silent fix).

## 8. Safe rendering, network, error panel, and what slice 6 needs

- textContent only, through dom.mjs. Tag names and attribute names come from fixed allow-lists in dom.mjs, never from data. No `href`, `src`, `on*` or `style` attribute built from engine text. CI grep over public/ for `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `on[a-z]+=`, `setAttribute('on`, `javascript:`, and for `http://`, `https://`, `//` inside import specifiers. String-concatenation bypass (`'inner' + 'HTML'`, bracket access) is a security-reviewer item; the small dom.mjs is the place to read by hand.
- Imports in public/ are relative only. The only fetch stays same-origin `/version.json`.
- Error panel: build the whole tree first, then render once. On a Refusal show fixed text "Could not compute" plus `err.code` only if it matches `/^[A-Z_]{1,40}$/`, else "unknown error"; never show `err.message` (a TypeError message can quote input). On `halted: true` show the stage and reason code. The panel replaces the previous scenario's table (replaceChildren on the same mount), so no stale numbers stay next to it.
- R9: a failed module import (404, wrong MIME, syntax error in a staged copy) never reaches the try/catch. Put a static line in the mount in index.html: "Computing the comparison. If this message stays, the engine did not load." app.js replaces it on success or with the error panel.
- The seed cannot reach a pipeline refusal (ids are one letter; the 40-character cap at src/engine/index.mjs:427 and E7.8 divergence are for a slice 6 editor). Slice 5 needs only the panel and its item 2 check 8 test (answers reviews/checkpoints/slice-5.md:105).
- Slice 6 needs: a session ledger with the backwards-clock refusal (item 7); the R1 leaf rule for any object field the editor touches; E5.5 showing each INPUT_EDITED old and new from ledger entries; record before act for approve and export; and CSP. Security slice-0 M3 says the CSP must land before user-editable fields ship, and headers are planned for slice 7, so a slice 6 free-text editor conflicts with that decision. Raise it at the slice 6 checkpoint.

## 9. Anything that breaks frozen cases or earlier slice rules

- Frozen files: CASES.md E5.1, E5.2 text, cases.mjs E5.1, E5.2 bodies, floors.json `gatingCases`: approved ("3a floor b"). E5.3 to E5.6 stay `todo` (evals/cases.mjs:284-287). E1 to E4, E6, E7 untouched. data/seed.json untouched. No engine diff (Q4 a).
- Two-path harness: E5 is not in TWO_PATH (evals/run.mjs:37), so E5.2 gets the plain engine and calls runPipeline itself. No effect on the path comparison.
- Harness time: four scenarios plus three mutations add well under a second; the 10-second budget (specs/evals-and-harness.md:25) holds.
- CLAUDE.md "every displayed number is computed by src/engine" (R6):
  - the per-quote "flag count" column (reviews/checkpoints/slice-5.md:56) is a page-computed number; show the flag names instead (sorting by count for review order is fine because the count is not shown);
  - the run record "number of events" (line 62) is a page-computed length; show "events seq 0 to 4" from the engine's own `seq` fields;
  - "a simple CSS bar per line, widths from engine cents" (line 57) must not compute a ratio in JavaScript. Either set the two engine integers as CSS custom properties (`--part`, `--whole`, via an allow-listed style property in dom.mjs) and let CSS do `calc(var(--part) / var(--whole) * 100%)`, or leave bars out of slice 5. No running subtotal and no per-unit line amount, because the engine provides neither.
- public/index.html:14-18: the footer element's textContent is overwritten by the version fetch, so a disclaimer placed in it would vanish (R8). Put the version in its own `<span id="version">` inside the footer and move the script to app.js.
- Review order "worst-confidence first" (spec line 83) has no spec definition; the checkpoint's reading (line 59) is reasonable and changes order only. Record it in section 11 (item 10) so it is not re-argued.
- Banner and no-logo rules: met by item 3, provided R8 removes the placeholder line.

## 10. Proposed spec text for section 11 (for Lakshya's approval; I did not edit specs/)

Add to "Slice 5 rules":
- "Edits to a value that is not a scalar are recorded as one INPUT_EDITED per scalar leaf changed, in key order. new null means the field is blank (set to null, not deleted). Each scenario starts from the seed; the harness replays the recorded edits on the seed and must get the input that ran."
- "The page shows only engine numbers and engine text. It computes no displayed number: no counts, no subtotals, no per-unit lines, no rate conversions, no bar ratios in JavaScript. Rates are shown as entered; percents appear only in engine formula strings."
- "Review order: quotes that need input first, then ranked quotes by number of flags, most first, ties by landed rank. The comparison table stays in landed rank order."

## Ideas (at most two; none chosen at the checkpoint, so none are built)
- Keep "what would flip the ranking" (checkpoint idea 1) for slice 6 or later. S2 shows the lead that FX moves only A; the break-even readout is the negotiation number. About 4 to 6 hours with an engine function and a new E4 case, so it does not fit this slice.
- No second idea. The slice is already at 12 to 16 hours (reviews/checkpoints/slice-5.md:76).
