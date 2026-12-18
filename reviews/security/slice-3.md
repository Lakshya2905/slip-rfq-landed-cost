# Security review, slice 3

Reviewer: security-reviewer (model: sonnet, as set by the builder). Scope: `git diff main` (src/engine/index.mjs lines 331 to 527, evals/cases.mjs, evals/run.mjs, evals/floors.json, evals/CASES.md, specs, PROJECT_MEMORY.md, evals/results/*, .gitignore) plus untracked evals/ledger-golden.mjs, reviews/checkpoints/slice-3.md, reviews/reliability/slice-3.md, reviews/audit/slice-3-evals*.txt. No code edited. Fuzz scripts are in the session scratchpad, not committed.

## Verdict: PASS (0 HIGH, 0 MEDIUM, 4 LOW)

## Findings

LOW-1. Invisible characters are allowed in the reviewer name. FORBIDDEN_CHARS (src/engine/index.mjs:380) blocks C0, C1, U+2028, U+2029, LRM, RLM, U+202A to U+202E and U+2066 to U+2069. It does not block U+200B (zero-width space), U+2060, U+00AD, U+180E, U+3164, U+FEFF, U+061C (Arabic letter mark) or tag characters (U+E0000 range). A reviewer of just U+200B passes the "not blank" check (`trim()` does not strip it) and is stored as a blank-looking name. This is not injection (the chain stores and escapes it), but the approval record can show an empty or look-alike name. Fix before slice 6: add these to the forbidden list or require at least one letter or digit in the reviewer name. Same list applies to `T.text120` and `T.id`.

LOW-2. Text fields can start with `=`, `+`, `-`, `@`. Accepted: reviewer `=SUM(A1)`, `@x`, quote id `=1+1`, and scalar old/new values. They are plain text in the ledger and in JSON Lines. They matter only if slice 6 writes them to CSV, where they must be escaped (carried from slice 2 LOW-3). Slice 5 must render ledger text with textContent (id `<img onerror=1>` is accepted and stored verbatim).

LOW-3. Not a flaw, a stated limit worth keeping in LIMITS.md. A forged ledger passes `verifyJsonl(text)` when a whole new chain is built, because entries are not signed. I built a fresh ledger with reviewer "Mallory": it verified ok. With the real head passed as `expectedHead` it gave HEAD_MISMATCH. Cutting entries off the end also passes unless the head is compared (truncated to 2 of 3 lines: ok without head, HEAD_MISMATCH with it). Both match spec section 11 "Known limits". The UI must show the full 64-character head and make the compare step visible, as the spec says.

LOW-4. Untracked Lakshya_Jain_Resume_Base_Dec2026.pdf is in the repo folder and is not git-ignored (`git check-ignore` returned nothing). It is not staged (`git diff --cached --name-only` empty). Accepted exception from slice 1 HIGH-1. One `git add -A` would stage it. Suggest `*.pdf` in .gitignore or moving the file out. I did not open it.

Info. `evals/results/history.csv` now has a header-change line in the middle (line 40 area). That is the intended fix (reliability M1). Counts only. E6 is `gating: false` in evals/floors.json, as the spec says (gating after the slice 3 audit passes). Flip it then.

## Checks, with evidence

1. Secrets. Command: `grep -rniE "(api[_-]?key|secret|token|passw(or)?d|bearer|BEGIN [A-Z ]*PRIVATE|sk-[A-Za-z0-9]{10,}|ghp_|AKIA)" -I --exclude-dir=node_modules --exclude-dir=.git --exclude=PRIVATE_NOTES.md --exclude-dir=security .` Result: prose only (design tokens, the names VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID, the agent definition). No values. `git ls-files | grep -iE "\.env|\.pem|\.key"` returned nothing. `.vercel` added to .gitignore. PASS.
2. Data. The new files hold synthetic ids (Q1, B), "Test Reviewer Zoe" and fixed hashes (ledger-golden.mjs output above). Email and phone regex over evals/ledger-golden.mjs, evals/cases.mjs, src, specs, the slice 3 reviews and PROJECT_MEMORY.md: no hits. PASS.
3. Runtime. Command: `grep -rnE "https?://|eval\(|new Function|import\(|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|innerHTML|document\.write|Math\.random|Date\.now|new Date|Date\(|crypto|process\.env|localStorage|require\(" src` returned nothing. The engine has no clock, random, network, dynamic code or `node:` import (the file has no imports of node modules; the SHA-256 uses TextEncoder, DataView and Uint32Array). External URLs in src, public, data, evals/*.mjs, scripts, vercel.json, package.json: only http://localhost:5173 and a dummy base http://x in scripts/serve.mjs (local dev server, unchanged). `git diff main --stat -- public data scripts` is empty. PASS.
4. Input handling. Ledger text is validated and copied; nothing here touches the DOM or writes CSV (slice 5 and 6 duties are in LOW-2). `cleanPayload` reads data descriptors only, so getters never run (a counting getter ran 0 times and was refused). PASS for this slice.
5. Dependencies. package.json has no dependencies or devDependencies and there is no lockfile. Nothing to audit. PASS.
6. Trademark and honesty. No logo or banner change in this diff (public/ untouched). package.json description keeps "Concept prototype by Lakshya Jain. Synthetic data." PASS.
7. Human gate. `git diff main -- src/engine/index.mjs` shows two removed lines, both the old createLedger stub. approve() and exportCsv() are unchanged. Slice 3 adds no path to the APPROVED set, so export is still unreachable. The new LEDGERS WeakSet is added to only inside createLedger(). A ledger EXPORT event type exists but nothing gates on it yet (spec says slice 6). PASS.

## append() payload attack results

Command: scratchpad f.mjs and g.mjs, calling `createLedger().append(type, payload, at)`. Refuse means a named Refusal (BAD_PAYLOAD, BAD_TIME or UNKNOWN_EVENT_TYPE). Nothing threw a raw error.

| Attack | Result |
| --- | --- |
| own `__proto__` key (via JSON.parse), extra `constructor` key, symbol key, non-enumerable extra key | refuse |
| object with prototype carrying fields, class instance | refuse |
| accessor (getter), throwing getter, array element getter | refuse; getter never invoked |
| revoked Proxy, Proxy with throwing ownKeys | refuse |
| Proxy with empty handler (object and array) | accept; values are read through descriptors and copied into fresh frozen data, so a stateful Proxy cannot change what is hashed |
| sparse array, array with extra prop, array with symbol key, duplicate flags | refuse |
| frozen payload with mutable child | accept; stored data is a fresh copy, later edits to the original do not reach the ledger (checked: toJsonl and head unchanged after mutating the original) |
| null, array as payload | refuse |
| type `__proto__`, `constructor`, `toString`, array, non-string | refuse UNKNOWN_EVENT_TYPE |
| -0, NaN, Infinity, bigint, undefined in old/new | refuse |
| 1e21 | accept, hashed as 1e+21 |
| path `__proto__`, five-segment path, trailing newline | refuse |
| reviewer: lone surrogate, U+2028, U+202E, U+2066, 1e7 characters, spaces only, NBSP only | refuse |
| reviewer: U+200B, U+FEFF, U+061C, U+2060, U+00AD, tag char, `=SUM(A1)`, `@x` | accept (LOW-1, LOW-2) |
| time: Feb 30, 24:00:00, :60 seconds, String object, going backwards | refuse BAD_TIME |
| 10,001st event | refuse LEDGER_FULL (10,000 appended in 85 ms) |

Refusals never echo typed values: with a marker string in the reviewer, target, type and time fields, no message contained it (all four messages are fixed text naming the event type or field set).

## Mutation and forgery

- `entries()` returns a frozen copy; push and index writes throw TypeError. The entry, its payload and its acknowledgedFlags array are frozen (writes throw). The ledger object is frozen (replacing `append` or adding a key throws). After all attempts, toJsonl and head were byte-identical and verify() was ok.
- The private `list` and `lines` are closure variables with no accessor. `toJsonl()` returns a new string each time.
- Entries share Object.prototype, so a caller who pollutes Object.prototype (global state) changes nothing stored: SCHEMAS is null-prototype, keys are checked with Object.hasOwn and descriptors.
- Forged ledger: see LOW-3. Duplicate-key line, CRLF, reordered lines, a changed reviewer name and a wrong or non-hex expected head were each rejected (NOT_CANONICAL, NOT_CANONICAL, BAD_SEQ, BAD_HASH, BAD_EXPECTED_HEAD). 5,000 random single-character mutations of a valid ledger: 0 accepted.

## verifyJsonl fuzz

- 14,029 inputs, 0 threw. These included undefined, null, numbers, objects, arrays, Symbol, bigint, a function, a Proxy, an object with a throwing toString, empty and newline-only text, `{"__proto__":{}}`, `{"constructor":1}`, 1e5 quotes, 1e5 and 1e6 open brackets, 30-deep nesting, 1e6 newlines, 1e5 `{}` lines, a 1e8-character line, a 70,000-character line, a lone surrogate, 11,000 lines, plus 9,000 random byte strings (latin1, utf8, base64) and 5,000 mutated valid ledgers. Total time 139 ms for all of it.
- Time bound: a valid 10,000-event ledger (2.7 MB) verifies in 91 ms. Size caps apply before parsing (65,536 per line, 10,000 lines, TOO_LARGE above). 10,000 copies of a valid line stop at the second line (BAD_SEQ, 1 ms). Worst case is bounded by the caps.

## SHA-256 check

Compared sha256Hex with node:crypto on 11 fixed strings (empty, "a", "abc", an accented letter, an emoji, 55, 56, 63, 64 and 119 character strings, 1,000,000 characters) and 2,000 random latin1 strings: 0 mismatches. A lone surrogate throws TypeError (it is refused earlier in canonicalJson). canonicalJson refuses undefined, sparse arrays, symbol keys, inherited properties, Date, Map, functions and lone-surrogate keys; writes -0 as 0 and 1e21 as 1e+21.

## Slice 1 and 2 findings still fixed

Slice 1: isInt guards, 1e9 limit, null quote abstain, null-prototype maps unchanged (the diff touches nothing above line 328). Slice 2 MEDIUM-1 (floors): E2 15 gating, E3 8 gating, E4 5 gating are in floors.json and show GREEN below. approve() and exportCsv() are byte-for-byte unchanged (only two removed lines in the engine diff). Slice 2 LOW items remain open for slices 5 and 6 as listed in PROJECT_MEMORY.md next steps.

## Privacy sweep

Terms from PRIVATE_NOTES.md (16 terms of 4 or more characters, case-insensitive) searched across every tracked and untracked-not-ignored file (62 files, PDF excluded and not opened, PRIVATE_NOTES.md excluded as git-ignored). Total hits: 0. Files with hits: 0. This includes the new review, checkpoint and audit files and evals/results. Only the reviewer name is personal data in the ledger design; the test name is synthetic.

## Harness output (this session, `npm run evals`)

```
Decision date: 2026-12-21 (from data/seed.json)
Harness check: ok every case belongs to a set in evals/floors.json
Harness check: ok evals/exact.mjs selfTest against the E1 hand calcs
Harness check: ok data/answer-key.json matches the E1 literals in evals/cases.mjs

Set  Name            Passed  Floor  Baseline  Gating  Status
E1   Golden math     15/15   15     15        yes     GREEN
E2   Traps           15/15   15     15        yes     GREEN
E3   Properties      8/8     8      8         yes     GREEN
E4   Ranking         5/5     5      5         yes     GREEN
E5   UI and exits    0/6     6      0         no      RED
E6   Ledger          10/10   10     0         no      GREEN

Gate: PASS (0 gating set(s) below floor)
```

This run appended one row to evals/results/history.csv and rewrote latest.json (counts only). `node evals/ledger-golden.mjs` ran and printed a chain whose head matches its recomputed value.

## Builder response (2026-12-18)
- LOW-1 (invisible characters such as U+200B accepted in names and ids): carried to the slice 6 checkpoint as an item for Lakshya. Widening the forbidden list changes what the ledger format accepts, which is frozen spec text, so it needs his OK; the fix proposed is "a reviewer name needs at least one letter or digit, and the invisible characters listed are refused". Logged in reviews/checkpoints/slice-3.md ideas.
- LOW-2 (text starting with = + - @, markup in ids): carried to slice 5 (render with textContent) and slice 6 (CSV escapes), already in PROJECT_MEMORY.md next steps.
- LOW-3 (no signature, truncation): known limit, recorded in spec section 11 for LIMITS.md at slice 7; slice 6 shows the full 64-character head.
- LOW-4 (resume PDF not git-ignored): Lakshya decided at slice 1 not to git-ignore it ("Don't add resume"). Files are staged by name only and the staged list is checked for any .pdf before each commit.
- E6 gating: flips to true only after the activity audit passes.
