# Security review, slice 1

Reviewer: security-reviewer. Scope: git diff plus untracked data/generate.mjs, data/answer-key.json, evals/exact.mjs, reviews/checkpoints/slice-1.md, reviews/reliability/slice-1.md, reviews/audit/slice-1-evals.txt.

## Verdict: FAIL (1 HIGH, 2 MEDIUM, 3 LOW)

The HIGH is a commit-hygiene block, not a code flaw. Fix .gitignore and re-check, then the verdict becomes PASS if the MEDIUMs are accepted as tracked work for slice 2.

## Findings

HIGH-1. Resume PDF is not git-ignored. `Lakshya_Jain_Resume_Base_Dec2026.pdf` (repo root) shows as `??` in `git status`; `git check-ignore -v` returned rc=1 (not ignored). `git add -A` or `git add .` would publish it to a public repo (personal data). Not opened. Fix: add it (or `*.pdf`) to .gitignore, or move it out of the repo, before any commit. .gitignore currently lists only node_modules/, .vercel/, .env*, .DS_Store, public/version.json, PRIVATE_NOTES.md.

MEDIUM-1. Crash on non-integer inputs, src/engine/index.mjs (validateQuote then compute). `moq`, `priceBreaks[].minQty`, `transitDays`, `daysPaidEarly`, `nreAmortizationQty`, `rfq.annualQty` are checked only with `isNum`/`pos`/`nonNeg`, then converted with `BigInt(x)` in compute (for example `BigInt(q.moq)`, `BigInt(b.minQty)`, `BigInt(q.transitDays)`, `BigInt(q.daysPaidEarly)`, `BigInt(q.nreAmortizationQty)`, `BigInt(annual)`). Reproduced, each throws RangeError instead of abstaining: moq 0.5, minQty 0.5, transitDays 1.5, daysPaidEarly 1.5, nreAmortizationQty 0.5, annualQty 0.5. A user-edited field in the slice 5 UI would crash compare() for all quotes (one bad quote kills the whole table). This also breaks "missing or bad input means abstain". Fix: add Number.isInteger to those checks (needs path like packMultiple already does).

MEDIUM-2. Other throws from compare(), same area. Reproduced: `fx.CNY = 1e-300` passes `pos()` but `toM` rounds it to 0n, so `divR` gets a zero divisor ("Division by zero"). `unitPrice 1e305` makes `Math.round(x*1e6)` Infinity, so `BigInt(Infinity)` throws. A quote with a function-valued field throws in `structuredClone`. A null entry in `quotes` throws at `q.id` (compare line `flags[q.id]`). Fix: in validateQuote, require the converted BigInt value to be above 0 and finite, bound magnitudes (for example price and cost fields below 1e12), and wrap each quote in try/catch that returns an abstain with need "invalid input" so one bad quote cannot take down the page.

LOW-1. Strings built from user fields, for slice 5 to escape. Nothing renders them in this slice (public/index.html is a static placeholder, no innerHTML in src, public, data, evals, scripts). The engine returns user-controlled text inside result strings:
- Freight line `note`: `not added, ${q.incoterm} does not need: ${c.fIgnored.join(', ')}` (src/engine/index.mjs, Freight line). The freight key names come straight from the quote. Reproduced: key `<img src=x>` comes back verbatim in `note`.
- `needs` entries `fx.${quote.currency}` (validateQuote). Any currency string appears.
- Goods `formula` and `inputs` carry `q.currency` and `q.incoterm`; HMF `inputs` carries `q.mode`. Incoterm and mode are allow-listed (FREIGHT_NEEDED via Object.hasOwn, MODES set), so safe. Currency is only safe if it exists as a key in assumptions.fx, which is user-editable.
- `abstained[].id`, `ranked[].id` are free text.
Slice 5 rule: render every engine string with textContent (never innerHTML, never an inline handler or href built from them). Consider an allow-list for currency (3 uppercase letters) and a key allow-list for freight in validateQuote, which is also cleaner data.

LOW-2. Prototype pollution: no issue found. Object.hasOwn guards incoterm lookup. Tested incoterm `__proto__` and `constructor`: both abstain with need "incoterm". Currency `__proto__` and `constructor` abstain via `fx.<name>` (pos() fails on a non-number). A freight object with an own `__proto__` key (via JSON.parse) did not throw or pollute. Residual: `a.fx?.[quote.currency]` is a plain property read, so keep fx values numeric only. The `RANKABLE` WeakSet works: landedCost on a plain copy throws TypeError (tested).

LOW-3. CSV export, human gate, dependencies: not in this slice. No export code exists; the Slice 6 stubs (approve and export) still throw NotImplemented, so export is unreachable today (see line grep below). Slice 6 must still prove it structurally and escape =, +, -, @ (and tab and CR) in CSV cells. No dependencies: package.json has no dependencies or devDependencies and no lockfile, so nothing for npm audit. Engines node >=20.

## Checks, with evidence

1. Secrets. Command: `grep -rniE "(api[_-]?key|secret|token|passw(or)?d|bearer|BEGIN [A-Z ]*PRIVATE|sk-[A-Za-z0-9]{10,}|ghp_|AKIA)" -I --exclude-dir=node_modules --exclude-dir=.git --exclude=PRIVATE_NOTES.md .`. Result: only prose hits (design tokens, the names VERCEL_TOKEN / VERCEL_ORG_ID / VERCEL_PROJECT_ID in docs and gate.yml referencing `secrets.*`). No values. `git ls-files | grep -iE "\.env|\.pem|\.key"` returned nothing. PASS.
2. Data. data/seed.json and PLANTED in data/generate.mjs use "Example ..." supplier names, RFQ-DEMO-001, rates marked "default (illustrative)". answer-key.json carries `_note: Synthetic`. Email and phone regex over the repo: no matches (only price rows from reviews/audit/slice-0.md matched the digit pattern, not phone numbers). public/index.html banner: "Concept prototype by Lakshya Jain. Synthetic data. Not built by or for Slip Robotics." PASS.
3. Runtime. `grep -rnE "https?://|//cdn|<script"` over src, public, data, evals, scripts, vercel.json, package.json: no external URLs, no script tags. Only network-like call is public/index.html:16 `fetch('/version.json')` (same origin, existing since slice 0, not in this diff). No eval, `new Function`, dynamic `import(`, WebSocket, sendBeacon in src/data/evals/scripts. `execSync` in evals/run.mjs:37 is a fixed `git rev-parse` string, unchanged. PASS.
4. Input handling. No DOM code in this diff. See LOW-1 for strings the UI must escape. No CSV code yet.
5. Dependencies. None. PASS.
6. Trademark and honesty. No Slip logo file in the tree. Banner says concept by Lakshya Jain, synthetic, not built by or for Slip. PASS.
7. Human gate. Not touched by this diff. Stubs remain at slice 6 (grep output below).
8. File writes. data/generate.mjs has one writer: `writeFileSync(new URL('./answer-key.json', import.meta.url), ...)` (line 61), fixed path, only on the non-`--check` branch. `--check` reads only. evals/exact.mjs reads only data/seed.json. evals/run.mjs still writes evals/results/ only (pre-existing). PASS.
9. CI and package.json. Diff changes only the `evals` and `evals:strict` scripts (now `node data/generate.mjs --check && node evals/run.mjs`) and adds `generate`. .github/workflows/gate.yml is unchanged; it calls `npm run evals` so the check now gates deploy, which is the intent. No install step, no new dependency, the deploy step pins `vercel@69.5.0`. Deploy publishes `public` only, so the root PDF would not deploy, but would be exposed by a commit. `generate` writes locally only. PASS.
10. Engine robustness. See MEDIUM-1 and MEDIUM-2. Good: structuredClone plus Object.freeze on the rankable quote, one-way WeakSet gate, no use of user text in code paths. Very large integers (needQty 1e21, moq 1e21, annualQty 1e300) did not throw (BigInt handles them), but results are meaningless; bound them.

Stub grep (`grep -nE "NotImplemented\('" src/engine/index.mjs`): see end of this file.

## Privacy sweep (PRIVATE_NOTES.md terms)

Terms were taken from PRIVATE_NOTES.md (not reproduced here). Files swept: every tracked file (51 with the untracked list), plus data/answer-key.json, data/generate.mjs, evals/exact.mjs, reviews/checkpoints/slice-1.md, reviews/reliability/slice-1.md, reviews/audit/slice-1-evals.txt. Case-insensitive search for the contact's name, the call-quote phrases, the product and posting names.
Result: 0 hits in every file.
The PDF was not opened or searched. It is not ignored (HIGH-1) and must not be committed.
PRIVATE_NOTES.md itself is git-ignored (listed in .gitignore) and not tracked.
  232:export function approve(comparison, decision) { throw new NotImplemented('approve', 6); }
  235:export function exportCsv(approvedComparison) { throw new NotImplemented('exportCsv', 6); }
  238:export function createLedger() { throw new NotImplemented('createLedger', 3); }

## Builder response (2026-12-18)

- HIGH-1 (resume PDF not git-ignored): not committed. Every commit stages files by name, never `git add -A`. Lakshya decided (2026-12-18, "Don't add resume"): the file is never committed and .gitignore is not changed. Commits stage files by name, and the builder checks `git diff --cached --name-only` for any .pdf before each commit.
- MEDIUM-1 (non-integer inputs crash compare): fixed in src/engine/index.mjs. moq, packMultiple, priceBreaks[].minQty, transitDays, daysPaidEarly, nreAmortizationQty, rfq.needQty and rfq.annualQty must be whole numbers, or the quote abstains naming the field.
- MEDIUM-2 (other throws): fixed. Numbers above 1e9 abstain; rates, prices and FX must stay above 0 after conversion to millionths (fx 1e-300 abstains with fx.CNY); a function-valued field abstains with "quote"; a null quote abstains with "quote" under id "(no id)".
- Re-run of every reproduced input (scratchpad fuzz, not committed): moq 0.5, minQty 0.5, transitDays 1.5, daysPaidEarly 1.5, nreAmortizationQty 0.5, unitPrice 1e305, function field, fx 1e-300, annualQty 0.5, null quote. All 10 abstain; none throw. `npm run evals` after the fix: E1 15/15, E3 6/7, E4 5/5, Gate PASS.
- LOW-1 (strings the UI must escape): carried to slice 5. The UI must render every engine string with textContent. Currency and freight key allow-lists are a slice 2 validation candidate, logged in the slice 1 checkpoint ideas.
- LOW-2: no action needed.
- LOW-3: carried to slice 6 (export gate and CSV escaping).
