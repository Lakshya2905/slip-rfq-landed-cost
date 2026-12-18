# Security review, slice 2

Reviewer: security-reviewer. Scope: `git diff main` (src/engine/index.mjs, evals/cases.mjs, evals/run.mjs, evals/CASES.md, specs/*.md, PROJECT_MEMORY.md, evals/results/*) plus untracked reviews/checkpoints/slice-2.md, reviews/reliability/slice-2.md, reviews/audit/slice-2-evals.txt. No code edited.

## Verdict: PASS (0 HIGH, 1 MEDIUM, 4 LOW)

No blocker. The MEDIUM must be fixed before the send.

## Findings

MEDIUM-1. The trap and property sets do not gate. evals/floors.json still has E2 floor 10, gating false, and E3 floor 7. The slice 2 decision says E2 rises to 15 and E3 to 8 (PROJECT_MEMORY.md decisions log). evals/floors.json is not in the diff. E2 holds the human-gate traps (E2.4, E2.10) and the odd-input traps, so a regression there would not fail the gate or block the deploy. Fix: set E2 floor 15, E3 floor 8, and gating true for E2 and E3 (slice 2 has landed), then re-run `npm run evals`.

LOW-1. Throws on hostile object shapes, not on JSON-shaped input. In my fuzz, `compare()` throws if `quotes` is not iterable (`{}`), or if a quote has an accessor property that throws (a `validUntil` or `freight` getter). The same applies to a throwing getter on the decision passed to `approve()`. JSON from a form or file cannot create getters, so this matters only for code that passes live objects. Slice 5 should wrap `compare()` in try/catch and show a plain error. Everything JSON-shaped abstained or ran (see fuzz).

LOW-2. `approve()` accepts a sparse `acknowledgedFlags` array (`new Array(3)`) because `every` skips holes. Harmless today (the check is `includes('EXPIRED')`). Slice 6 should reject holes. Also `approve()` only gates on EXPIRED; other flags (LATE RISK, USMCA CHECK) need no acknowledgement. That matches the spec text, noted for the record.

LOW-3. Strings that still carry user text, for slice 5 (render with textContent) and slice 6 (CSV escape). Exact list:
- Quote id: `ranked[].id`, `abstained[].id`, the keys of `flags`, `flagNotes`, `results`. Free text, any length. Verified: `<img src=x onerror=alert(1)>` and `<b>Q</b>` come back verbatim as keys. The id is not inside any note text.
- Decision fields: `reviewer` (free text), `awardQuoteId` (equals a quote id), `acknowledgedFlags` entries. Not yet echoed anywhere (approve ends in NotImplemented). They will reach the CSV and ledger in slices 3 and 6.
- Dates inside notes: `rfq.today`, `rfq.needBy`, `quote.validUntil` appear in EXPIRED and LATE RISK text (index.mjs:256, :258), but only after `dayNumber()` accepted them as `^\d{4}-\d{2}-\d{2}$` and a real calendar day (lines 55 to 61), so they are digits and hyphens only. Checked: newline suffix, Arabic digits, `{}`, `[]`, numbers all rejected. Safe.
- No longer user text: currency (`/^[A-Z]{3}$/`, line 86, so `needs` entries `fx.XXX` are safe), incoterm (Object.hasOwn on FREIGHT_NEEDED), mode (MODES set), freight keys (FREIGHT_KEYS, never echoed; abstain says only "freight"), assumption labels (mapped to the four PROVENANCE values or the fixed "verify with broker"). All other note numbers come from engine math.
- `abstained[].needs`, `flagNotes`, `lines[].note`, `formula` and `inputs` are built from fixed strings plus those allow-listed values.
Slice 6 CSV must escape cells starting with `=`, `+`, `-`, `@`, tab and CR, applied to quote id, reviewer, flag names and notes.

LOW-4. `evals/results/history.csv` and `latest.json` are tracked and rewritten on every `npm run evals` (I ran it once for the table below, so history.csv gained one row). They contain only counts, a commit hash and a timestamp. No privacy issue. Expect noisy diffs.

## Checks, with evidence

1. Secrets. Command: `grep -rniE "(api[_-]?key|secret|token|passw(or)?d|bearer|BEGIN [A-Z ]*PRIVATE|sk-[A-Za-z0-9]{10,}|ghp_|AKIA)" -I --exclude-dir=node_modules --exclude-dir=.git --exclude=PRIVATE_NOTES.md --exclude=*.pdf .` Result: prose only (design tokens, the names VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID as things to set in GitHub secrets, the agent definition). No values. `git ls-files | grep -iE "\.env|\.pem|\.key"` returned nothing. .gitignore covers .env*. PASS.
2. Data. Seed and cases use synthetic suppliers and RFQ-DEMO data (data/seed.json is not in the diff). Email and phone regex over the tree: no email hits; the only phone-shaped hits are number rows in reviews/audit/slice-0.md. PASS.
3. Runtime. `grep -rnE "https?://|//cdn|<script" src public data evals scripts vercel.json package.json`: no external URLs. Hits: public/index.html:15 inline module script (existing), scripts/serve.mjs:1 (localhost comment) and :8 (dummy base `http://x` for URL parsing, local dev server only). A grep for eval, new Function, import(, WebSocket, sendBeacon, XMLHttpRequest, innerHTML, outerHTML, document.write, Math.random, Date.now in src public data evals scripts found none. `fetch(` only at public/index.html:16, `fetch('/version.json')`, same origin, unchanged since slice 0. `new Date` only in evals/run.mjs:58 and :61 (timestamps for results files, harness only). The engine never reads the clock: no Date.now or new Date in src/engine. evals/run.mjs still has the fixed `execSync('git rev-parse --short HEAD')` (line 56). No third-party CDN. PASS.
4. Input handling. No DOM code in this diff. Engine analysis above (LOW-3). No CSV code yet, so formula escaping cannot be tested until slice 6.
5. Dependencies. package.json has no dependencies or devDependencies and there is no lockfile. Nothing to audit. PASS.
6. Trademark and honesty. No logo file added; banner unchanged (public/index.html is not in the diff). PASS for this slice.
7. Human gate. The `APPROVED` WeakSet (index.mjs:64) is never added to anywhere in the module and is not exported (export list: PROVENANCE, Refusal, approve, compare, createLedger, exportCsv, landedCost, val, validateQuote). `exportCsv` (line 326) refuses unless `APPROVED.has(x)`, so no input can reach past it. approve() ends in NotImplemented (line 322) after the refusals. Tried: `exportCsv(compareOutput)`, `{}`, and a Proxy whose `has` and `get` return true: all Refusal NOT_APPROVED. The gate is structural, in the engine. PASS. Slice 6 must add to APPROVED only inside approve(), after every check.

## Fuzz results (script in the scratchpad, not committed)

Forgery (approve): structuredClone of compare output, a spread copy, `new Proxy(output, {})`, `Object.create(output)`, a stolen `results[id]`, and null all gave Refusal NOT_A_COMPARISON. Mutating the output throws TypeError in strict mode (push to ranked, edit results[id].lines[0].amount, push to flags[id]), so it is frozen deep. A Proxy around a valid decision passes the refusals and reaches NotImplemented, never a success. `acknowledgedFlags` null or `[1]`: Refusal BAD_DECISION. `awardQuoteId` `__proto__` or `[id]`: AWARD_NOT_RANKED. reasonCode `"A\n"`: BAD_REASON_CODE (anchored regex, no newline bypass). Decision with a throwing getter: raw Error (LOW-1).

Ids: `__proto__` and `constructor` rank normally with no pollution (output maps are null-prototype). `_rfq`, a duplicate id, a numeric id and a null quote abstain with id null and need "id". An HTML id is ranked and returned verbatim (LOW-3).

Abstains (clean, field named): rfq null, assumptions null, bad validUntil (`{}`, `[]`, 5, `"x"`, `"2026-02-29"`), freight as array, string or number, extra key, own `__proto__` key, amounts that are strings, negative, NaN, Infinity or 1e10, odd currency `<x>`, null-prototype fx. Skips with no throw: bad `rfq.today` of any shape (`"2026-02-30"`, `"2026-13-01"`, `""`, null, number, object, newline suffix, Arabic digits) gives DATE CHECKS SKIPPED with numbers unchanged. Lead time and transit of 1e9 run. Throws: `quotes` not iterable, a throwing getter (LOW-1). Nothing else threw.

deepFreeze: it freezes before recursing, so cycles end, and each node is visited once, so cost is linear. 5000 quotes through compare() took 576 ms total, mostly the O(n squared) rankBy. One limit: it skips children that are already frozen, so a frozen parent holding mutable children would stay mutable. Nothing in the output is built that way (no input object is aliased into it), so no leak found.

## Slice 1 findings still fixed

- MEDIUM-1 (non-integer crash) and MEDIUM-2 (other throws): still fixed. `isInt` guards moq, minQty, transitDays, daysPaidEarly, nreAmortizationQty, annualQty, leadTimeDays (line 97); the 1e9 limit holds; structuredClone sits in try/catch (line 121); a null quote abstains.
- LOW-1 (freight key and currency echo): now fixed by allow-lists (lines 86, 98, FREIGHT_KEYS).
- LOW-2 (prototype pollution): still clean, now with null-prototype maps.
- HIGH-1 (resume PDF): accepted exception by Lakshya. Not staged (below).

## Harness output (this session, `npm run evals`)

```
Decision date: 2026-12-21 (from data/seed.json)
Harness check: ok evals/exact.mjs selfTest against the E1 hand calcs
Harness check: ok data/answer-key.json matches the E1 literals in evals/cases.mjs
E1   Golden math     15/15   15  15  yes  GREEN
E2   Traps           15/15   10  0   no   GREEN
E3   Properties      8/8     7   6   no   GREEN
E4   Ranking         5/5     5   5   yes  GREEN
E5   UI and exits    0/6     6   0   no   RED
Gate: PASS (0 gating set(s) below floor)
```
evals/run.mjs line 14 copies `seed.today` into `seed.rfq.today`, a data field, no clock. The two new self-checks (lines 19 to 27) read only repo files.

## Privacy sweep (PRIVATE_NOTES.md terms)

Terms were taken from PRIVATE_NOTES.md and are not reproduced here: the contact's name, the product term, the call-quote phrases, the posting site name, the call-date phrase and the send-date phrase. Files swept: every tracked file plus untracked non-ignored files, excluding the PDF and PRIVATE_NOTES.md (55 files, including the three new slice 2 review files and the modified specs, memory and results files). Case-insensitive.
Result: 0 hits for every term, in every file.
Resume PDF: `git status --short` shows `?? Lakshya_Jain_Resume_Base_Dec2026.pdf` (untracked), `git diff --cached --name-only` is empty (nothing staged), and `git ls-files | grep -ci pdf` is 0. It is not git-ignored, by Lakshya's decision, and not staged. The PDF was not opened or searched. PRIVATE_NOTES.md is listed in .gitignore and not tracked.

## Builder response (2026-12-18)
- MEDIUM-1 (floors not raised): by design. CLAUDE.md step 8 raises floors only after the activity audit PASS. E2 goes to floor 15 and E3 to floor 8, both gating, in the same commit as the audit PASS; the audit checks floors.json is unchanged before that.
- LOW-1 (non-iterable quotes, throwing getters): carried to slice 5. The page wraps compare() in try/catch and shows an error, never a partial table. JSON input cannot produce these.
- LOW-2 (sparse acknowledgedFlags): carried to slice 6 approval.
- LOW-3 (user text in output): carried to slice 5 (render with textContent) and slice 6 (CSV escapes = + - @ tab CR). Quote id is the only free text that reaches keys and ids.
- LOW-4 (results files rewritten each run): known since slice 0; they hold counts, commit and time only.
