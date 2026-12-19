# Security review, slice 5 (model: sonnet)

Reviewer: security-reviewer, 2026-12-18. Scope: `git diff main` on branch slice-5 (uncommitted) plus untracked files: public/index.html, app.js, view.mjs, dom.mjs, format.mjs, scenarios.mjs, tokens.css, style.css, engine/index.js, seed.js; scripts/serve.mjs, scripts/stage-public.mjs; .claude/launch.json; evals/cases.mjs (E5.1, E5.2), evals/run.mjs, evals/CASES.md; spec section 11 (slice 5 rules), reviews/checkpoints/slice-5.md, reviews/reliability/slice-5.md. I also read PROJECT_MEMORY.md and CLAUDE.md. No code edited. Running `npm run evals` rewrote evals/results/latest.json and history.csv (as the harness always does). The dev server was started and stopped for the traversal test.

## Verdict: PASS (0 HIGH, 0 MEDIUM, 4 LOW)

Nothing blocks the slice. Every node the page renders is a text node, tag and attribute names come from fixed lists, there is one same-origin fetch, public/ holds no image or font, and the dev server cannot reach anything outside public/.

## Findings

LOW-1. Malformed percent escapes crash the local dev server. scripts/serve.mjs:9 calls `decodeURIComponent` outside the try block, so `GET /%E0%A4%A` throws inside the async handler and the process dies. Evidence: curl returned 000 for that request, and a following `GET /` also returned 000. Local preview only (Vercel serves public/ in production per vercel.json `outputDirectory`), so no exposure. Fix: move the decode inside the try, or answer 400.

LOW-2. Lakshya_Jain_Resume_Base_Dec2026.pdf is still untracked and not git-ignored (`git check-ignore -v` printed nothing for it; `git status --short` shows `??`). Not staged (`git diff --cached --name-only` is empty). Carried from slice 3 LOW-4 and slice 4 LOW-7. Fix: add `*.pdf` to .gitignore, or move the file out of the repo folder. I did not open it.

LOW-3. The rendering safety rests on the allow-lists in public/dom.mjs:2-3, but no case pins their contents. E5.2 scans source text for `innerHTML`, `javascript:` and `on...=` (cases.mjs, last block of E5.2), which a string-built name (`'inner'+'HTML'`) or a new ATTRS entry such as `href`, `src` or `style` would pass. I read dom.mjs (13 lines) and view.mjs (103 lines) by hand and found no such path today, so this is a regression risk only. Fix: add one assert that TAGS has no script, style, iframe, a, img, link, svg and ATTRS has no href, src, style, srcdoc or key starting with `on`.

LOW-4. Read-only path injection through ids. view.mjs:6 resolves `path.split('.')` with `x?.[k]`, and view.mjs:38, 40 and 49 put an engine id or flag code into that path. An id containing a dot or a name like `constructor` would read an unintended property. The result still goes through `String(...)` into a text node, so it cannot run anything, and ids here are fixed seed values (A to D). It would matter only if slice 6 adds editable ids. Fix: use `Object.hasOwn` in `at`, or ids restricted by the engine's `validAt`-style pattern.

Info. CSP and security headers are deferred to slice 7 (decision log, slice 0 M3). Slice 5 has no free-text input and no CSV, so nothing here makes them urgent. Slice 6 adds approve and CSV export, so they should land before or with slice 6. The `_note` in public/seed.js still says "Slice 1 replaces this", which is stale prose only.

## Checks, with evidence

1. Rendering safety. PASS.
   - dom.mjs:5 builds text with `document.createTextNode(node.text)`. dom.mjs:6 throws unless the tag is in the 19-entry TAGS set (no script, style, iframe, a, img, link, svg). dom.mjs:8 throws unless the attribute is in the 10-entry ATTRS set (class, role, scope, type, aria-label, aria-pressed, data-quote, data-field, data-line, data-scenario; no href, src, style or on*). dom.mjs:13 builds the whole tree, then `replaceChildren`.
   - view.mjs: every `el(tag, attrs)` call uses a string literal tag and literal attribute keys. Data reaches only two attribute values, `data-quote` (engine id, view.mjs:36, 66, 79) and `data-scenario` (fixed scenario id, view.mjs:16), both through `setAttribute` and `String(val)`. All other engine or seed text (supplier, formula, notes, flag names, inputs, provenance) goes through `v()` or `t()` into text nodes. No data is used as a tag, an attribute name, an event handler, a URL or a style.
   - Command: `grep -nE "innerHTML|outerHTML|insertAdjacent|document\.write|eval\(|new Function|\.style|localStorage|cookie|import\(|srcdoc|\.href|\.src|location" public/*.js public/*.mjs public/*.html public/*.css` (excluding seed.js) returned nothing. The same grep on public/engine/index.js (`https?://|fetch\(|innerHTML|eval\(|new Function|document\.|window\.`) returned nothing.
   - Bypass check by hand: no string concatenation or bracket access builds an API name in dom.mjs or view.mjs; the only bracket access is `x?.[k]` in `at` (LOW-4), which reads, never writes.
2. app.js wiring. PASS.
   - One clock read: app.js:12 `new Date().toISOString()` is the only `new Date(` (E5.2 asserts exactly one). The same `at` goes to the run and the page.
   - Fresh ledger per run: scenarios.mjs `runScenario` calls `engine.createLedger()` each time.
   - Error panel: app.js:15 and 17 pass `err?.code`; view.mjs:25 shows `code(data.error.code)`; format.mjs:17 returns the code only if it matches `/^[A-Z_]{1,40}$/`, else `UNKNOWN_ERROR`. `err.message` is never read. The only other error text is `error.stage` from the engine's fixed stage names (view.mjs:26), shown as text.
   - Click handler: app.js:20-24 uses delegation on `#app`, takes `closest('button[data-scenario]')?.dataset.scenario`, and runs only if `SCENARIOS.find((x) => x.id === id)` returns one of the four frozen entries (seed, S1, S2, S3). Any other string finds nothing and does nothing. A DOM-tampered attribute cannot select anything else.
3. Network. PASS.
   - Only fetch: app.js:27 `fetch('/version.json')`, same origin; the reply goes through `textContent` (app.js:28), a failure is swallowed. public/version.json is git-ignored.
   - Command: `grep -rnoE "https?://[^ \"')]*|//[a-z0-9.-]+\.[a-z]{2,}/" public` found no URL in any public file. Module imports are relative (`./engine/index.js`, `./seed.js`, and so on). index.html loads only `./tokens.css`, `./style.css`, `./app.js`. No script tag with inline code, no CDN, no analytics.
   - Files: `find public -type f` lists 10 files (app.js, dom.mjs, engine/index.js, format.mjs, index.html, scenarios.mjs, seed.js, style.css, tokens.css, view.mjs). The image and font search (png, jpg, gif, webp, svg, ico, woff, ttf) returned nothing. E5.1 asserts this too. `grep -nE "url\(|@import|@font-face|@charset|content:" public/*.css` returned nothing.
   - External URLs in built files: none.
4. Privacy sweep. PASS.
   - Secrets command: `grep -rnIiE "(api[_-]?key|secret|token|passw(or)?d|bearer|BEGIN [A-Z ]*PRIVATE|sk-[A-Za-z0-9]{10,}|ghp_|AKIA)" public scripts .claude evals/cases.mjs evals/run.mjs reviews/checkpoints/slice-5.md reviews/reliability/slice-5.md`. Result: prose only (the words "design tokens" in tokens.css:1, cases.mjs:68 "one token per node", checkpoint text, and agent prompt files). No values. `git ls-files | grep -iE "\.env|\.pem|\.key"` returned nothing. .gitignore has `.env*`, `.vercel`, `public/version.json`, PRIVATE_NOTES.md.
   - Email and phone regex over the changed files and the two slice-5 review files: no hits.
   - Em-dash search (U+2014 and U+2013) over public, scripts, .claude, evals/cases.mjs, evals/run.mjs: none. a count of added lines containing an em-dash in `git diff main` returned 0.
   - Names: the only person named in the added lines is Lakshya Jain (banner, footer, package description); "Slip Robotics" appears only in the banner and the footer disclaimer.
   - Private notes: PRIVATE_NOTES.md exists and is git-ignored (`.gitignore:6`). I compared its distinctive words against every changed and new file without printing them. The only matches were common or public words (Lakshya, Robotics, quotes, files, sources, PROJECT_MEMORY). No private-only term appears in changed files. This is a word-overlap heuristic, not a proof.
   - Data: seed is the synthetic generator output (`_note` says SYNTHETIC, rfq id RFQ-DEMO-001, fictional suppliers). Scenario labels reference Shenzhen and Taichung, which are the seed's synthetic quotes.
   - The resume PDF is not staged (LOW-2).
5. Design tokens. PASS. tokens.css is 18 lines: 9 hex colors, 3 radii, 2 system font stacks (`system-ui`, `ui-monospace` lists). No `url(`, `@font-face`, `@import`, no image or font file, no copied rule bodies. style.css is 26 lines of ordinary layout written for this page and uses only the tokens. Trademark: no logo or image; "Slip" appears only in the banner (index.html:11) and the footer line (index.html:17), and E5.1 asserts exactly two occurrences. The banner reads "Concept prototype by Lakshya Jain. Synthetic data. Not built by or for Slip Robotics. Rates illustrative, verify with your customs broker." No claim that Slip uses it.
6. scripts/serve.mjs. PASS with LOW-1. Root is `../public/` (serve.mjs:5). Requests tried against the live server (curl `--path-as-is`):

   | Request | Status |
   | --- | --- |
   | /PRIVATE_NOTES.md | 404 |
   | /..%2fPRIVATE_NOTES.md | 404 |
   | /%2e%2e/PRIVATE_NOTES.md | 404 |
   | /..%2f..%2fpackage.json | 404 |
   | /../package.json | 404 |
   | /%2e%2e%5cpackage.json | 404 |
   | /engine/../../package.json | 404 |
   | /reviews/security/slice-4.md | 404 |
   | /%00 | 404 |
   | /index.html | 200 |
   | /%E0%A4%A (malformed) | no reply, server died (LOW-1) |

   `URL` resolves dot segments, `normalize` collapses the rest, and `join(root, path)` stays under public/. Nothing outside public/ was readable. .claude/launch.json holds a local preview command and port only, no secret.
7. Staging copies. `cmp src/engine/index.mjs public/engine/index.js` printed identical. The harness check "public/engine/index.js and public/seed.js equal src/engine and data/seed.json" is ok (below), so a drifted copy fails the run. Dependencies: package.json has no dependencies or devDependencies and there is no lockfile; `npm audit` is not applicable.
8. Human gate. PASS. Slice 5 does not touch src/engine (`git diff main --stat` lists no src file). The page imports `createLedger`, `runPipeline` only (app.js, scenarios.mjs); it has no approve or export control, and approve and exportCsv remain as reviewed in slice 4 (approve ends in NotImplemented, export needs APPROVED). E5.3 to E5.6 are still TODO and belong to slice 6.

## Harness output (npm run evals, this session)

```
generator check: seed matches planted data, answer key is current

Eval harness

Decision date: 2026-12-21 (from data/seed.json)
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
```

E5 is non-gating and its floor (6) is not met by design until slice 6; E5.1 and E5.2 now pass.

## Builder response (2026-12-18)
- LOW-1: fixed. scripts/serve.mjs wraps decodeURIComponent in try and answers 400; node --check passes.
- LOW-2: not changed. Lakshya decided "Don't add resume" (decisions log): the PDF is never staged and .gitignore stays as it is. The staged list is checked for any .pdf before each commit.
- LOW-3: fixed. E5.2 now pins the exact TAGS and ATTRS lists in dom.mjs. Mutation: adding 'href' to ATTRS fails E5.2 with "dom.mjs attribute list changed".
- LOW-4: carried to slice 6. If ids become editable, ids must be checked before they go into view paths (logged in PROJECT_MEMORY.md open items).
- Also from the hand pass: on a 375 px phone the 6-column comparison table scrolls sideways and the screen edge cuts a total mid-number. A blue edge line marks the scroll. A card layout for phones is logged as an idea, not built.
