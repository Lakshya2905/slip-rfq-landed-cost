# Security review, slice 6 (model: sonnet)

Reviewer: security-reviewer, 2026-12-18. Scope: branch slice-6 against main: commit 847c1c1 (evals/csv-check.mjs) plus the uncommitted working tree. Read: CLAUDE.md, PROJECT_MEMORY.md, reviews/security/slice-5.md, reviews/reliability/slice-6.md, spec section 11 slice 6, src/engine/index.mjs (approve, exportCsv, exportSummary, summarizeRun, NAME_BAD, nameOk, schemas, verifyJsonl), public/session.mjs, app.js, dom.mjs, view.mjs, index.html, vercel.json, scripts/serve.mjs, docs/export-fields.md. No project file edited. Probe scripts were written to the scratchpad only. `npm run evals` rewrote evals/results as the harness always does.

## Verdict: PASS (0 HIGH, 0 MEDIUM, 5 LOW)

Nothing blocks the slice or the send. The export is reachable only through approve(). Every CSV text cell I could build that starts with = + - @ tab or CR gets an apostrophe or is refused. User text reaches the page only as text nodes. The CSP is the right shape. Production headers are still unverified (LOW-3).

## Findings

LOW-1. The reviewer and supplier name rule has gaps for a few format and invisible code points. src/engine/index.mjs:600 (NAME_BAD). Probed with a script against the engine: U+13430 (Egyptian hieroglyph vertical joiner, a format control) is accepted as a reviewer name (`a` + U+13430 exported) and in a supplier name. Same family not on the list: U+13431 to U+13455, Arabic number signs U+0600 to U+0605, U+06DD, U+070F, U+08E2, U+110BD, U+110CD, and noncharacters U+FDD0 to U+FDEF, U+FFFE, U+FFFF. Impact: display only (a name that looks shorter or different). Not a CSV injection path, because none of these is = + - @ tab or CR, and a name must begin with a letter or digit. Fix: add those ranges to NAME_BAD (keep the fixed list so Node and browsers agree), then add them to the E-case that walks the list.

LOW-2. A stale dev server may hide the CSP in a hand check. PID 49146 is listening on port 5173 and answers `curl -sI http://localhost:5173/` with no Content-Security-Policy (it was started before serve.mjs read vercel.json). A copy of the new scripts/serve.mjs on port 5199 returned all five headers (check 3). Anyone who clicks through the page on the old process sees no CSP, so a manual check there proves nothing. Fix: stop that process and restart `npm run dev` before the manual download and print check.

LOW-3. Production headers are unverified. vercel.json:6-12 sets the five headers, and the harness checks the file, but no deploy has been checked. Vercel adds HSTS on https by itself; it is not in the file. Fix: after deploy, `curl -sI https://<deploy-url>/` and `curl -sI https://<deploy-url>/version.json` and confirm the five values on both; record the output in the slice 7 review.

LOW-4. Carried from slice 5 LOW-4 (still open, not triggered). public/view.mjs:6 `at` reads `path.split('.')` with `x?.[k]`, and ids go into paths (for example `output.results.${r.id}`). Quote ids are still not editable (scenarios.mjs edits fixed fields; the UI has no id input), so no user text reaches a path. Fix when ids become editable: use `Object.hasOwn` in `at` and check ids against the engine id pattern before use.

LOW-5. Honest note on the CSV apostrophe. The apostrophe is a real character in the file. Excel and NetSuite CSV import show it as part of the text (it is not the hidden Excel text marker). docs/export-fields.md already says the NetSuite format is UNVERIFIED. Fix: tell the sourcing lead in the send note that a cell that began with = + - @ appears with a leading apostrophe by design. No code change.

## Checks, with evidence

1. CSV formula injection. PASS.
   - Writer: src/engine/index.mjs:437 `csvText` wraps every text cell in quotes, doubles inner quotes, and prefixes `'` when the text matches `/^[=+\-@\t\r]/`. Text columns (rfq_id, quote_id, supplier_name, award, incoterm, currency, flags, rfq_flags, decision_date, approved_by, reason_code, override, approved_at, ledger_head, data_label, and the NEEDS INPUT memo text) all go through csvText (index.mjs:493-505). The other columns go through csvCents, csvUnit, csvInt, which accept only non-negative integers or digit strings and throw otherwise, so a number cell can never start with `-` or `=`.
   - Probe (node script, quote A supplier edited): `=1+1`, `+1`, `-1`, `@SUM(A1)`, `"=1` all exported; `=HYPERLINK("x")` came out as `"'=HYPERLINK(""x"")"`. Reviewer `=1+1` came out `"'=1+1"`, reviewer `-x` as `"'-x"`, rfq id `=ID` as `"'=ID"`.
   - Refused at approval (BAD_INPUTS): supplier `\tx`, `\rx`, `\nx`, `x\ny`, ` =1+1` (leading space). rfq id `a\nb`.
   - Incoterm and currency: T.text120 uses `str()` whose FORBIDDEN_CHARS covers U+0000 to U+001F, so tab, CR and LF cannot appear (index.mjs:596, 603, 417). A leading space then `=` is plain text in Excel and not a formula.
   - Second line of defence: the export reads its own text back (csvCells, index.mjs:445) and evals/csv-check.mjs is an independent reader that refuses an unquoted formula start (cases.mjs:527 removes the apostrophes and expects failure).
   - File name: `synthetic-rfq-comparison-${outputHash.slice(0,8)}.csv` (index.mjs:513), hex only. Ledger file name `synthetic-ledger-${head.slice(0,8)}.jsonl` (session.mjs). No user text reaches either file name.
2. Reviewer name rule. PASS with LOW-1.
   - Probe, all refused with BAD_REVIEWER or MISSING_REVIEWER: U+200B, U+202E, U+2066, U+00AD, U+3164, U+2800, U+FE0F alone, U+E0041, a lone surrogate, leading combining mark, U+180E, U+2062, U+061C, U+1D173, U+00A0, U+2065, U+200C, U+034F, U+17B4, U+115F, U+E0001, U+2028, U+0085, U+1BCA0, trailing space, leading space. U+FFFC alone refused (no letter or digit).
   - Accepted as designed (visible): `=a`, `a` + U+0301, an emoji plus `x`. Accepted and invisible: U+13430 (LOW-1).
   - Echo: refusal messages are constants (index.mjs:386-387) and the page shows `Refused: <code>. <fixed sentence>` from the SAY table (view.mjs, buildStatus), with the code passed through `code()`. Probe: reviewer `SECRET` + U+200B + `value` produced a refusal whose code and message did not contain SECRET ("no echo"). app.js:17-19 `refuse` passes only `err.code` when `err.name === 'Refusal'`, else UNKNOWN_ERROR.
3. CSP. PASS (production unverified, LOW-3).
   - vercel.json:8: `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. Other four: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`. No unsafe-inline, unsafe-eval, wildcard, data: or blob:.
   - Live evidence, copy of scripts/serve.mjs on port 5199: `curl -sI http://localhost:5199/` printed exactly those five headers; `/nope` (404) also carries the CSP.
   - index.html has no inline script, no style tag, no style attribute, no event attribute (grep for `style=|<style|onclick` empty; one script tag `src="./app.js"`). style.css has no url(), @import or expression. The dom.mjs allow-list has no `style` attribute, so rendering cannot trip style-src.
   - Blob downloads: app.js:27-31 creates an object URL, clicks one anchor with `download`, removes it, and revokes the URL on the next tick. CSP fetch directives do not govern an anchor download, and the policy has no `navigate-to`, so this should work under default-src 'none'. `window.print()` (app.js:55) is not CSP-controlled. `file.text()` reads a local File and is not a fetch. This is reasoning, not a click test: the builder did not click downloads or print, and I did not either (no browser used). Treat it as unconfirmed until Lakshya clicks CSV, run record and print once on a fresh `npm run dev` process (LOW-2) and watches the console for violations.
4. Page never renders user text as HTML. PASS.
   - dom.mjs:5-9: text via `document.createTextNode`; tag must be in the 30-entry TAGS set (no script, style, iframe, a, img, link, svg, object, embed); attribute must be in the 21-entry ATTRS set (no href, src, style, srcdoc, on*); values go through `setAttribute(k, String(val))`. The lists grew from 19 and 10 and E5.2 pins the exact lists (slice 5 LOW-3 fix). The additions are form controls plus `id`, `for`, `name`, `value`, `disabled`, `readonly`, `autocomplete`, `spellcheck`, `data-action`, `aria-live`, `aria-describedby`. None can run script or load a URL. `value` is set on options and checkboxes from engine ids, flag names and fixed reason codes only.
   - Sweep `grep -nE "innerHTML|outerHTML|insertAdjacent|document\.write|eval\(|new Function|localStorage|sessionStorage|cookie|import\(|location|navigator|DOMParser|createContextualFragment"` over public/app.js, dom.mjs, session.mjs, view.mjs, scenarios.mjs, format.mjs returned nothing. The only `.href` is app.js:30 on the one anchor, set to an object URL made by the page.
   - Check panel: view.mjs ledgerTools shows only `check.ok`, `check.eventCount`, `check.head` (a hash the engine computed), `check.reason` and `check.badSeq`. The engine's reasons are fixed codes (index.mjs:668-689). Probe: pasting `SECRETX`, `{"a":"SECRETX"}` and a bad head `SECRETHEAD<b>` returned only codes. Pasted text is never echoed.
   - The dry-run `pre` shows engine-built CSV text in a text node. Audit log rows show payload fields the engine validated (schemas at index.mjs:609-626).
5. File read. PASS. app.js:37 refuses a file over MAX_CHECK (5,000,000) by `file.size` before `file.text()`; app.js:39 checks the length again for pasted text. The engine adds its own cap (index.mjs:697, 699: more than 10,000 lines or 655 million characters refuses) and one line over 65,536 characters is BAD_LINE. Timing probes: a valid 500-event ledger (200,890 characters) verified in 11 ms; 5,000,000 characters of short lines refused TOO_LARGE in 19 ms; 5,000 lines of 1,000 characters refused BAD_LINE in 1 ms. Worst case is 10,000 valid-looking lines, each one hashed, about 0.2 s by extrapolation, within the 5 MB cap. I found no way to hang the tab. The check is synchronous, so it blocks the tab briefly, not indefinitely.
6. Network, tracking, secrets. PASS.
   - One `fetch`: app.js:62 `fetch('/version.json')`, same origin, result into textContent, failure swallowed. A grep for XMLHttp, WebSocket and sendBeacon over public found nothing.
   - External URLs in built files: `grep -nE "https?://|//[a-z0-9.-]+\.[a-z]{2,}/"` over public/*.js, *.mjs, *.html, *.css and vercel.json: none. `find public -type f` lists 11 files (app.js, dom.mjs, engine/index.js, format.mjs, index.html, scenarios.mjs, seed.js, session.mjs, style.css, tokens.css, view.mjs): no image, font or third-party file. URLs elsewhere: PROJECT_MEMORY.md:20 (the public company home page, cited as the design token source, pre-existing from slice 5), scripts/serve.mjs and cases.mjs `http://x` and `http://localhost:5173` (parser base and local server).
   - Secrets: `grep -nIiE "(api[_-]?key|secret|passw(or)?d|bearer|BEGIN [A-Z ]*PRIVATE|sk-[A-Za-z0-9]{10,}|ghp_|AKIA)"` over all changed and new text files hit only PROJECT_MEMORY.md:93, 97 (the names VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID as a to-do, no values) and specs/landed-cost-comparator-v1.md:88 ("No secrets in the repo"). The word "token" hits are design tokens and parser tokens. `git ls-files | grep -iE "pdf|launch.json|\.env"` printed nothing. .gitignore has `.env*`, `.vercel`, `public/version.json`, `PRIVATE_NOTES.md`.
   - Email and phone regex over the same files: no hits.
7. Privacy sweep. PASS.
   - Names: the only individual named in changed files is Lakshya (banner, footer, package description, honesty line). The contact is "the sourcing lead" throughout (PROJECT_MEMORY.md:6, 12, 54, 56; spec; checkpoint; reliability review). "Slip Robotics" appears only in the banner (index.html:11), the footer and the print summary's first line (exportSummary), each as "not built by or for". No Slip logo, image or font in public/.
   - Data: synthetic. The CSV carries `data_label` = SYNTHETIC on every row and the summary starts with "SYNTHETIC DATA. Concept prototype, not built by or for Slip Robotics." Supplier names in the probes come from the seed (Example Drives Ltd., Example Motores S.A., Example Motion LLC).
   - PRIVATE_NOTES.md: git-ignored (`git check-ignore -v` printed `.gitignore:6:PRIVATE_NOTES.md`). I compared every word of 5 characters or more in it against every changed and new file, keeping only words absent from main. Hits: none (term withheld; nothing to report by file and line). This is a word-overlap heuristic, not proof.
8. Files that must never be committed. PASS. `git diff --cached --name-only` printed nothing, so nothing is staged. Lakshya_Jain_Resume_Base_Dec2026.pdf and .claude/launch.json show as `??` (untracked), and `git ls-files` lists neither. launch.json holds only `node scripts/serve.mjs` and port 5173. I did not open the PDF. Staging by name remains the control (PROJECT_MEMORY.md:75); .gitignore is unchanged by Lakshya's decision.
9. Em-dashes. PASS. A perl scan for U+2014 and U+2013 over every changed or new text file (PROJECT_MEMORY.md, evals, public, scripts, specs, src, vercel.json, docs, the two review files, the two evals output files) printed nothing.
10. Carried items.
   - CSP before free-text editing (slice 5 Info, slice 0 M3): closed in code (vercel.json, serve.mjs, harness check "vercel.json sets the slice 6 security headers"); production verification open (LOW-3).
   - Slice 5 LOW-1 (serve.mjs malformed escape): closed in slice 5; serve.mjs:11 still catches and answers 400.
   - Slice 5 LOW-2 (resume PDF): accepted exception by Lakshya; not staged. Unchanged.
   - Slice 5 LOW-3 (allow-list pinned): closed. E5.2 pins TAGS and ATTRS and passed this session after the lists grew.
   - Slice 5 LOW-4 (id path injection): open, not triggered (LOW-4 above).
   - Quote-id check once ids are editable: not due; ids are not editable.
11. Human gate. PASS. `NotImplemented` is gone. exportCsv and exportSummary both start with `approvedTail` (index.mjs:456-457), which refuses with NOT_APPROVED unless the argument is in the module-private `APPROVED` WeakSet (index.mjs:61). Only approve() adds to that set, after its ledger appends and checks. approve() requires a compare() output, a ledger created by createLedger(), the run still current (no later non-approval event), inputs hashing to the run's inputsHash, a ranked award, a clean reviewer, a valid reason, EXPIRED acknowledged, an override reason other than LOWEST_LANDED when not rank 1, and a decision date present. approvedTail also requires the APPROVAL event to be in the ledger at the recorded seq and hash, and only EXPORT events after it (STALE_APPROVAL otherwise). An object that merely looks approved is refused. The export is logged before the file text is returned (release(), index.mjs:470-474). The session clears `approved` on every scenario switch.
12. Dependencies. package.json has no dependencies or devDependencies and there is no lockfile; `npm audit` does not apply. The engine and page use no third-party code (SHA-256 is in-house, checked in E6).
13. public copies. `cmp src/engine/index.mjs public/engine/index.js` printed no difference; the harness check confirms public/seed.js equals data/seed.json.

## Harness output (npm run evals, this session)

```
generator check: seed matches planted data, answer key is current

Eval harness

Decision date: 2026-12-21 (from data/seed.json)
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
E2   Traps           18/18   18/18     15     15        yes     GREEN
E3   Properties      8/8     8/8       8      8         yes     GREEN
E4   Ranking         5/5     5/5       5      5         yes     GREEN
E5   UI and exits    8/9     -         6      0         2 cases GREEN
E6   Ledger          10/10   -         10     10        yes     GREEN
E7   Pipeline        8/8     -         8      8         yes     GREEN
Case gating (E5): E5.1 GREEN, E5.2 GREEN

Cases that reached the pipeline: 44 of 46 (not reached: E2.16, E2.18)

Failing cases (1):
  x E5.6 Stranger loop under 2 minutes (manual, timed once by Lakshya) ENOENT: no such file or directory, open '.../reviews/audit/stranger-loop.json'

Gate: PASS (0 gating set(s) or case(s) below floor)
```

E5.6 is the manual stranger timing, not a security case, and only E5.1 and E5.2 gate in E5. The gate passes; E5.6 itself does not pass yet.

## What I did not check
- No browser was used: CSV download, run record download and print under the CSP are reasoned, not clicked (check 3).
- Excel or NetSuite import behaviour was not tested; only the file text was inspected.
- Production response headers (LOW-3).

## Builder response (2026-12-18)

| Finding | What was done |
| --- | --- |
| LOW-1 name rule gap | Fixed. NAME_BAD now also refuses U+0600 to U+0605, U+06DD, U+070F, U+08E2, U+FDD0 to U+FDEF, U+FFFE, U+FFFF, U+110BD, U+110CD, U+13430 to U+13455, and the two noncharacters at the end of planes 1 to 14 (planes 15 and 16 were already refused as private use). E2.16 gained four of these as refused names; ordinary names (Test Reviewer, Zoë Ö, 李雷, José María) still pass. Public engine copy restaged; `npm run evals` gate PASS. |
| LOW-2 stale server on 5173 | Not mine to stop: the Claude app started it. Lakshya restarts `npm run dev` before the manual click-through; scripts/serve.mjs now sends the five headers. |
| LOW-3 production headers | Open, slice 7: curl -sI on / and /version.json after the first working deploy, recorded in the slice 7 review. |
| LOW-4 id path read in view.mjs | Carried, not triggered (ids are not editable). |
| LOW-5 visible apostrophe | No code change; noted in docs/export-fields.md and for the send note. |
