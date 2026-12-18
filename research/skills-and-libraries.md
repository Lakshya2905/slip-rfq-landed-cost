# Skills and libraries for Feature 1

Written by skills-advisor, 2026-12-18. Propose only. Nothing here was installed. Default answer to every row is "use nothing" unless the gain is clear.

Registry facts below were read from the npm registry on 2026-12-18 (URL given per row). The registry "latest" document did not give a release date, so "last release date" is UNVERIFIED for every library. Sizes are npm unpacked size, not bundle size.

## 1. Bottom line

Feature 1 needs zero runtime dependencies and zero dev dependencies, with one optional exception (a browser driver for E5, section 3.7). Everything else is plain Node ESM and plain browser JS.

| Capability | Recommendation | Added deps | Slice |
| --- | --- | --- | --- |
| Money math | Integer cents plus integer rates, one rounding helper, no library | 0 | 1 |
| Tables, waterfall | Plain HTML table; waterfall as inline SVG or CSS bars built by a small function | 0 | 5 |
| CSV export | 20-line function, no library | 0 | 6 |
| Printable summary | `@media print` CSS plus `window.print()` | 0 | 6 |
| Unit tests and harness | Existing `evals/run.mjs`; `node:test` not needed | 0 | 0 to 2 |
| Red/green output | ANSI codes in the harness, with `NO_COLOR` respected | 0 | 0 |
| E5 browser check | Two-tier: DOM-free render checks in the harness, plus a real browser pass using an existing Claude skill or one optional devDependency | 0 or 1 | 4 to 6 |
| Hosting | Vercel as already decided; CLI run by the Action via `npx` | 0 in package.json | 7 |
| Design tokens | DevTools console snippet or one `curl` plus `grep` | 0 | before 5 |

## 2. What each accepted idea needs

Ideas accepted from research/existing-tools.md are not yet recorded as accepted by Lakshya (the spec is still DRAFT and section 11 is empty). I map the in-scope items from section 3 of that file, plus the spec scope items. If an idea is later dropped, its row simply goes.

| Idea or scope item | Capability needed |
| --- | --- |
| Landed cost waterfall with provenance (spec 3.3, research idea 1) | math, table, chart |
| NetSuite-shaped export columns (idea 2, spec 3.7) | CSV, tests |
| Dated rates and entry date (idea 3, needs spec section 11 entry) | math (date compare), tests |
| Known subtotal for a NEEDS INPUT quote (idea 4, open question) | math, table |
| Sticker rank next to landed rank (idea 5, spec 3.4) | math, table |
| Flags and abstention (spec 6) | plain code, tests |
| Approval gate and audit log (spec 3.6, 3.8) | plain code, tests, hash for the ledger |
| One-page printable summary (spec 3.7) | print |
| Served commit hash in footer | deploy |
| Idea 6 to 11 | roadmap or out of scope, no capability now |

The ledger is hash-chained (spec 12 phase 10). That needs SHA-256. Use `crypto.subtle.digest` in the browser and `node:crypto` in Node. Both are built in. No library. Slice 3.

## 3. Recommendations per capability

### 3.1 Money: integer cents, no decimal library (slice 1)
What: store money as integer cents. Store rates and FX as integers at a fixed scale, for example basis points of a percent (0.3464% = 3464 at scale 1e6, so 0.3464% is 3464 per 1,000,000), FX as micro units (7.10 = 7_100_000). One helper `mulDiv(a, b, scale)` does `Math.round`-free half-up integer rounding, and it asserts `Number.isSafeInteger` on every result.

Why this is safe: the biggest value here is about 400 units x a few hundred dollars = roughly 1.2e7 cents. Times a 1e6 scale is about 1.2e13, far under the 9.0e15 safe integer limit. So plain `Number` is exact and no BigInt is needed. Use BigInt only if a quote ever exceeds about 9e9 cents ($90M), and the helper's assertion will fail loudly before that.

Unit prices with fractions of a cent (for example $0.0375 a screw) do not occur for a $200 motor, but the quote field should be stored in "ten-thousandths of a dollar" (scale 1e4) so a four-decimal price is exact. Decision for Lakshya below.

Why not floats: `0.1 + 0.2` style drift breaks "exact to the cent" in E1 and breaks the E3 property tests (sum of lines equals total).

Library alternative, only if Lakshya wants it:
- decimal.js 10.6.0, MIT, 284 KB unpacked, last release date UNVERIFIED. https://registry.npmjs.org/decimal.js/latest . Cost: first runtime dependency, must be vendored into the page because there is no build step and no CDN allowed. Gain: readable code. Verdict: not worth it for one multiply-and-round pattern.
- big.js 7.0.1, MIT, 59 KB unpacked, last release date UNVERIFIED. https://registry.npmjs.org/big.js/latest . Same trade, smaller. Second choice if integers prove painful.

Use nothing: this is the "use nothing" answer, and it works.

Rounding rule (must be frozen before hand calculations): see decision 1.

### 3.2 Tables (slice 5)
Plain HTML `<table>` filled by a render function that returns a string or builds DOM nodes. Use `textContent`, not `innerHTML`, for any user-edited field (avoids injection from a pasted supplier name; relevant to the security-reviewer). No grid library. Cost 0.

### 3.3 Waterfall chart (slice 5)
Options:
- Plain code: one function that turns the line items into stacked horizontal bars (CSS `width` percentages on divs, or ~40 lines of inline SVG `<rect>`). Every bar length comes from the engine's numbers, which satisfies "every number from src/engine". Accessible with a text table under it. Cost 0, no network.
- Claude skill "dataviz" (named in the brief; I cannot see Lakshya's skill list from here, so its existence and output format are UNVERIFIED). Use it only to prototype the look in a throwaway file or to pick colors. Do not paste its output into the shipped page if it pulls a chart library or a CDN script. Cost: none if used as a design aid.
- Avoid Chart.js (and similar). Reason in section 4.

### 3.4 CSV export (slice 6)
Plain code. Rules in 20 lines: header row from a declared column list (research idea 2: NetSuite RFQ Compare field names), quote any field containing comma, quote or newline, double inner quotes, CRLF line ends, UTF-8 with no BOM unless NetSuite import needs one (UNVERIFIED, ask). Guard against spreadsheet formula injection: prefix a single quote or tab to any text cell starting with `=`, `+`, `-` or `@` (supplier names are user-edited). Re-parse the emitted CSV in a test and compare to the approved record (spec phase 11, "every emitted row re-verified"). Library (papaparse etc.): not needed, skip. Cost 0.

Spreadsheet alternative: Claude skill "xlsx" (UNVERIFIED availability). Only for Lakshya's own side use, for example to build a second-opinion hand calculation workbook for E1. Do not use it to produce the shipped export; the spec says CSV.

### 3.5 Printable summary (slice 6)
Plain CSS: `@media print` hides editor controls, sets black on white, `page-break-inside: avoid` on the waterfall, fixed `@page` size Letter. Button calls `window.print()`. "Save as PDF" comes free from the browser print dialog. A PDF library (jsPDF, pdf-lib) is not needed. Cost 0. Check: print preview in a real browser at slice 6; the summary must show the synthetic-data banner and the commit hash.

### 3.6 Tests and the red/green print (slices 0 to 2)
The harness already exists (`evals/run.mjs`, `npm run evals`, `--strict`). Per the evals spec it prints set, passed/total, floor, baseline, status, and failing cases with expected vs actual. Keep it. Do not add Vitest or Jest: the harness table with floors and baselines is the product here, and no runner prints that for free.

Where `node:test` could help: nowhere required. If Lakshya wants unit-test ergonomics for small helpers (the CSV escaper, `mulDiv`), `node:test` plus `node:assert/strict` ship with Node 20 (the package's `engines` floor) and cost 0. Run with `node --test`. Keep those tests as a separate file group so they do not blur the frozen eval sets. This is optional; I would skip it and let the E3 properties cover `mulDiv`.

Vitest 5.1.2, MIT, 2.9 MB unpacked, 13 runtime deps (npm lockfile grows by many more transitive packages). https://registry.npmjs.org/vitest/latest . Last release date UNVERIFIED. Not recommended.

Red/green printing, no library:
- GREEN `\x1b[32m`, RED `\x1b[31m`, reset `\x1b[0m`.
- Always print the words RED and GREEN, not color alone (color-blind safe, survives pasted logs, and the slice reviews paste the table as text).
- Honor `NO_COLOR` and `process.stdout.isTTY` so CI logs and piped output stay clean.
- Bring a one-line final summary and the exit code (0 only if every set meets its floor; `--strict` fails on any red set), already in the spec.
- Property test (E3, 500 random quotes): use a seeded PRNG (a 6-line mulberry32) and print the seed on failure so a failure is reproducible. Do not add fast-check (an optional library for this) unless E3 outgrows a 20-line generator.

### 3.7 E5 browser check (slices 4 to 6)
E5 is "rendered page and exports", 6 cases, "browser check plus file inspection". Honest options, cheapest first:

1. Tier A, in the harness, zero deps: keep rendering in pure functions (`renderRow(state) -> string`) and have E5 check the strings, plus parse the exported CSV and the print HTML for required text (banner, "synthetic", commit hash slot, disabled export before approval). This catches most of E5 in under a second with no browser. Limit: it does not prove layout, print preview or that the buttons are really wired.
2. Tier B, real browser pass, no install: use an existing Claude skill for launching and checking the page (the brief names "run"; availability UNVERIFIED) or a browser tool in Claude Code, against `npm run dev` (`scripts/serve.mjs`, already in package.json). Screenshot into reviews/ for the slice. Manual and reproducible by instruction, not by CI.
3. Tier C, only if the activity-auditor insists E5 be machine-run in CI: Playwright 1.66.1, Apache-2.0, 5.1 MB unpacked for the package, plus a separate browser download of hundreds of MB at install time. https://registry.npmjs.org/playwright/latest . Last release date UNVERIFIED. Cost: first devDependency, a runtime download, slower CI. I would not add it for Feature 1.
4. jsdom 31.3.0, MIT, 7.1 MB, 19 runtime deps. https://registry.npmjs.org/jsdom/latest . Avoid; it fakes a browser, so it gives false comfort about print and layout.

Recommendation: Tier A for the gate, Tier B for human sign-off, record in LIMITS.md that layout and print were checked by hand. This needs Lakshya's OK because the spec calls E5 a "browser check" (decision 2).

### 3.8 Deploy (slice 7)
Matches his other demos on Vercel. Already specified in the evals spec section 6. Steps:
1. Repo on GitHub, main protected, required check = the Action's harness job.
2. In Vercel, import the project but set Git auto-deploy off (Project Settings, Git, disable, or set `"git": {"deploymentEnabled": false}` in `vercel.json`).
3. Add three repo secrets to GitHub: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`. Those are CI secrets, not repo contents and not in the page; fine under "no secrets in the repo".
4. Action: `node evals/run.mjs --strict`, then only on exit 0: `npx vercel@69.5.0 pull`, `build`, `deploy --prebuilt` (preview on branches, `--prod` on main). Pin the CLI version so the deploy is reproducible. vercel CLI 69.5.0 is the registry latest, Apache-2.0, 1.46 MB unpacked: https://registry.npmjs.org/vercel/latest . Last release date UNVERIFIED. Using `npx` keeps it out of package.json.
5. Framework preset "Other", no build command, output directory = the static folder (for example `public/` or repo root). Add `vercel.json` with `cleanUrls` and security headers: `Content-Security-Policy: default-src 'self'; connect-src 'none'` (this enforces "no runtime network calls" in the browser, a cheap and strong check), plus `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`.
6. Inject the commit hash at deploy time into a tiny `version.json` or by a sed step in the Action, so the footer needs no build tool. Verify served hash equals main (slice 7).
7. Stranger check in incognito.

Vercel MCP and a Vercel plugin are available in this environment (per the tool list), which can inspect deployments and logs. Use them for step 7 checks only; they are not needed in the pipeline.

Alternative "use nothing": GitHub Pages needs no token, but Lakshya decided on Vercel (PROJECT_MEMORY, Dec 18). Keep Vercel.

### 3.9 Design tokens, cheapest reliable capture (before slice 5)
The fetch tool strips styles, so research got none. Cheapest options, best first:
1. DevTools console, 2 minutes, no tools (Lakshya or any browser tool). Open sliprobotics.com, paste in the console:
   `["body","h1","a","button","section"].forEach(s=>{const e=document.querySelector(s);if(e){const c=getComputedStyle(e);console.log(s,c.color,c.backgroundColor,c.fontFamily,c.fontSize,c.borderRadius)}})`
   Also `getComputedStyle(document.documentElement).getPropertyValue("--x")` for any CSS variables listed in the `:root` rule of the Styles pane. Record page, element and value in PROJECT_MEMORY.md with the date.
2. Terminal: `curl -s https://sliprobotics.com | grep -o '/_next/static/css/[^"]*\.css'`, then `curl -s <that url> | grep -oE '#[0-9a-fA-F]{3,8}|--[a-z-]+:[^;]+' | sort | uniq -c | sort -rn | head -40`. The most frequent hex values are likely the palette. This is the builder's job and is read-only; it is a one-time capture, not a runtime call. Fonts: `grep -o 'font-family:[^;}]*'` on the same file, and check whether the site self-hosts fonts (`/_next/static/media/*.woff2`).
3. Do not copy font files or the logo. If the font is a licensed face, use a system font stack that looks close and note it; this also avoids a runtime font request (a network call). Hex colors and generic shapes are fine to use as stated in the spec (palette, fonts, shapes, no logo).
Verification rule: the tokens are not final until one value of each kind has been seen in two places (CSS file and computed style).

## 4. What to avoid and why

| Avoid | Why |
| --- | --- |
| React, Vue, Svelte, Next.js, any bundler (Vite, webpack) | Needs a build step and node_modules; spec asks for a static dependency-free page; breaks single-file portability (section 6) |
| Chart.js, D3, Recharts, Plotly | Hundreds of KB for one bar chart; most are loaded from a CDN, which is a runtime network call; every drawn number must come from the engine anyway |
| CSS frameworks from a CDN (Tailwind CDN, Bootstrap CDN), Google Fonts | Runtime network calls, tracking surface, and the look must be Slip's tokens, not a framework default |
| Analytics, error trackers (GA, Sentry, Vercel Analytics, Speed Insights) | Spec: no tracking scripts. Vercel Analytics script injection must stay off |
| Any backend, database, Vercel Functions, Edge Config, Blob | Spec: static site; state lives in the browser session |
| Live FX or tariff APIs, HTS lookup services (Zonos, Flexport, Descartes) | Spec: no live rates, no runtime network; rates are labeled user inputs |
| LLM SDKs, MCP calls from the page | No LLM in Feature 1 |
| localStorage or cookies for state | Spec: ephemeral state is a feature; also avoids a consent surface |
| PDF libraries (jsPDF, pdf-lib, html2canvas) | Browser print to PDF is enough |
| CSV, date or money libraries (papaparse, date-fns, dinero.js, currency.js) | Each solves under 30 lines of code here |
| Vitest, Jest, Mocha | Duplicate the harness; add dozens of transitive packages |
| jsdom, happy-dom | Fake browsers give false comfort for E5 |
| TypeScript compiler | Build step. The structural safety types (RankableQuote, ApprovedComparison) can be done in plain JS with factory functions that throw and frozen objects, plus JSDoc. If Lakshya wants real types, `node --check` plus `tsc --noEmit` on JSDoc is a devDependency decision (decision 3) |
| Playwright in the gate (unless audit demands) | Browser download in CI, slow and flaky for six checks |

## 5. Test approach for the asserted examples

- The 8 headline examples (spec 7) are already covered by the 37 frozen cases in evals/CASES.md across E1 to E5. Do not add a parallel suite.
- Expected values come from hand calculations in evals/CASES.md, never from the engine (evals spec section 3). Hand calcs use the same integer rounding rule as the engine (decision 1) so "to the cent" is unambiguous.
- Each trap changes one input from a clean quote (trap purity), and must reject an engine stub that throws NotImplemented (already built).
- Compare money with `assert.strictEqual` on integer cents, not `toBeCloseTo`. There is no tolerance in this project.
- E3 properties over 500 seeded random quotes: sum of line items equals total, DDP never adds freight or duty, changing FX changes only non-USD quotes, rank is stable under quote reordering, blanked required field never ranks, export refuses without approval. Print the seed.
- Print format per run: table (set, passed/total, floor, baseline, RED or GREEN) then each failure as `expected` / `actual` on two lines, then one summary line and the exit code. Paste the table, as text, into each slice review (CLAUDE.md step 5).
- Seen-red rule: at slice 0 run once, capture the RED output, then never skip it.
- `npm run evals` in CI also runs a "no network" guard: grep `src/` and the page for `fetch(`, `XMLHttpRequest`, `http://`, `https://` (other than allowed text like the Slip URL in notes) and fail on a hit. This is a plain script, 10 lines, and backs the spec rule by mechanism. Propose as E5 case support or a CI step; adding a case to the frozen set needs Lakshya's approval, so run it as a CI step first.

## 6. Portability note: rebuilding inside an in-house app builder

Facts about any in-house app builder are UNVERIFIED. Plan for the strictest plausible case.

- Single file: the page can be shipped as one `index.html` with inline `<style>` and one inline `<script type="module">`. The engine is plain functions with no imports other than relative files, so a small script `scripts/bundle.mjs` (plain Node, no dependencies, string concatenation, strip `export` keywords) can emit `dist/landed-cost.html`. Write it only when portability is requested; not part of Feature 1.
- No build step: nothing in the page needs compiling. No TypeScript, no JSX, no imports from npm.
- No secrets: none exist. The deploy secrets (Vercel token) live only in GitHub Actions, never in the page.
- No external requests: no fonts, CDN scripts or analytics, so it runs inside a sandboxed iframe with a strict CSP.
- State: in memory only. If the builder offers persistence, map the ledger download to it; otherwise keep the manual download.
- Data: swap the synthetic seed for the user's own entry fields. The page already allows editing every field.
- Check on arrival: print and download may be blocked inside an iframe sandbox (`allow-modals`, `allow-downloads` needed). Test both first; fall back to a "copy CSV to clipboard" button and an on-screen print view.
- Keep the banner and "synthetic data" label if any copy of the page is built from the seed; remove the Slip-styled look if Slip's own builder is used, since inside Slip the look is theirs.
- Honesty line unchanged: designed by Lakshya, built with Claude Code.

## 7. Decisions needed from Lakshya

1. Rounding rule and units, needed before the E1 hand calculations are frozen: (a) integer cents with every line item rounded half-up at the line, then landed unit cost = total cents / Q shown to the cent and also as total; or (b) carry fractions to the end and round once. I propose (a), because each line is something a person can see and re-add. Also confirm unit prices stored at four decimals (scale 1e4) and rates in millionths.
2. E5: accept Tier A (string checks in the harness) plus a hand-run Tier B browser pass, with Playwright left out? Or require a machine-run browser check (adds one devDependency and a browser download)? Spec wording says "browser check", so this is a spec-reading call.
3. Types: plain JS with throwing factories and frozen objects (my proposal), or add TypeScript-via-JSDoc checking as a devDependency?
4. Design tokens: OK for the builder to do the one-time read-only `curl` capture of Slip's public stylesheet, or will Lakshya paste the DevTools console output himself?
5. Confirm the CSP header (`connect-src 'none'`) goes in `vercel.json`. It is stricter than the spec asks and enforces the no-network rule in the browser.

## 8. What I did not check
- Release dates for every library (registry "latest" document had none). Fetch the registry `time` field before any is adopted.
- Whether the Claude skills named in the brief (dataviz, xlsx, run) exist for Lakshya, or what they output.
- NetSuite CSV import requirements (BOM, date format, column names).
- Slip's actual stylesheet, fonts and licenses.
- Vercel `vercel.json` key names against current docs; confirm against https://vercel.com/docs/project-configuration at slice 7.
