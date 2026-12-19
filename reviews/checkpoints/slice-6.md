# Checkpoint: slice 6

Written by build-interviewer (model: sonnet, as set by the builder), 2026-12-18. Status: answered 2026-12-18 (section 5). The builder does not start any MUST ANSWER item until the Answers section at the bottom is filled in.

Read for this checkpoint: CLAUDE.md, PROJECT_MEMORY.md (decisions log, current state, open questions, next steps 1 to 3), specs/landed-cost-comparator-v1.md (section 3 items 6 to 8, section 9, section 11 with the slice 3, 4 and 5 rules, section 12), specs/evals-and-harness.md (E5 lines), evals/CASES.md (E5.1 to E5.6, E2.4, E2.10), evals/cases.mjs (E2.4, E2.10, E5.1 to E5.6), evals/floors.json, src/engine/index.mjs (approve, exportCsv, Refusal, SCHEMAS, createLedger, runPipeline, COMPARISONS, APPROVED), public/app.js and public/scenarios.mjs, the export list of public/view.mjs, research/skills-and-libraries.md 3.4, research/existing-tools.md (NetSuite lines), reviews/reliability slice-3 (W1), slice-4 (5.7, 8.6), slice-5 (items 7 and 8), reviews/security slice-0 (M3), slice-2 (LOW-2, LOW-3), slice-3 (LOW-1, LOW-2), slice-4 (LOW-2), slice-5 (LOW-4), and reviews/checkpoints/slice-3.md and slice-5.md. I did not run the harness or any code, did not read PRIVATE_NOTES.md, and did not open public/dom.mjs, public/format.mjs or the CSS. Things I could not confirm are marked UNVERIFIED.

## 1. What this slice will build (confirm this is what you want)
Slice 6 adds the human gate to the review page: the reviewer picks one ranked quote to award, types a name, picks a reason code from a fixed list and ticks any flags they accept, and only then the export buttons turn on. Approval and every export write their ledger event first and act only if that write succeeded, and the engine now refuses to approve a comparison that its own ledger did not record. Three exits then work: a CSV for a NetSuite-style import with documented column names, a dry-run preview that shows the exact CSV without saving it, and a printable one-page summary, with every CSV row parsed back and compared to the approved result before the file is offered. The page keeps one ledger for the whole session and shows it as an audit log with each edit's old and new value, the approval and each export, and the slice ends with E5.3 to E5.5 green by tests and E5.6 green once you time the stranger loop once.

## 2. Questions for Lakshya (5 MUST ANSWER, most important first)

### Q1. MUST ANSWER: record before act, and the frozen cases it changes
- Question: Do you approve these engine changes? (a) `approve(comparison, decision, { ledger, at, inputs })` succeeds only if the ledger holds a COMPARE_RUN whose outputHash equals the hash of this comparison and whose inputsHash equals the hash of `inputs`. It appends its events first (FLAG_ACKNOWLEDGED for each ticked flag, OVERRIDE if needed, APPROVAL last) and returns the approved object only if every append worked. (b) `exportCsv(approved, { ledger, at, format })` builds the file text, re-verifies every row, appends one EXPORT event, and returns the text only after that append worked. (c) approve() also refuses a sparse acknowledgedFlags list (security slice-2 LOW-2).
- Why it matters: This is the "record before act" rule you approved at slice 3 ("not claimed as enforced until slice 6") and the fix for reliability slice-3 W1, slice-4 5.7 and security slice-4 LOW-2: today compare() brands output that no ledger recorded, and approve() would accept it. It changes two public function signatures, which are one-way doors once the repo is read by others. It also touches frozen cases:
  - E2.4 must change. Its second call (acknowledge EXPIRED, expect no refusal) now needs a ledger, so E2.4 would build the comparison with runPipeline and a ledger. Every refusal check in it stays the same, and the second call becomes stricter: it must return an approved result, not merely "not a Refusal".
  - E2.10 does not need to change if the NOT_APPROVED check stays the first check in exportCsv (a one-argument call is still refused first). I will keep that order and say so in the review.
  - Three new cases (floor E2 15 to 18, gating after audit): E2.16 sparse acknowledgedFlags refused; E2.17 approve refuses a comparison with no matching COMPARE_RUN in the ledger (a compare() output, a changed output, or a changed input) and writes nothing; E2.18 when the append is refused (a time earlier than the last event) approve returns no approved object and exportCsv returns no text.
- Options:
  - (a) As described. E2.4 edited as above, E2.16 to E2.18 added. About 6 hours including the cases.
  - (b) Keep E2.4 as it is by letting `ledger` be optional. That leaves the hole open (approve works with no record), so the rule would be a promise again. I do not recommend it.
  - (c) No ledger rule at slice 6, only the page writes the ledger. Smallest, but "record before act" stays unenforced in the engine.
- Recommendation: (a). It is the point of building the ledger before anything that acts. The `inputs` argument is needed because the engine output has no supplier name (ranked rows carry only the id), and the CSV needs it (E5.4 is about a supplier named "=HYPERLINK(...)"). Hashing `inputs` against the recorded inputsHash proves the names in the file are the ones that were compared. New public names: none beyond the signatures, except EXPORT_COLUMNS and REASON_CODES (Q3, Q4).

### Q2. MUST ANSWER: the reviewer name field and the CSP (security decision)
- Question: The reviewer name is the first free-text field on the page. Security slice-0 M3 and reliability slice-5 item 8 say the CSP header must land before a user-editable field ships; your Dec 18 decision put CSP and headers at slice 7. Which way?
- Why it matters: A free-text field is where script injection would enter, and the sourcing lead will type into it. The page already has no inline script (public/app.js is external) and uses textContent only, so the page itself is ready; what is missing is the header that makes a browser enforce it.
- Options:
  - (a) Pull the CSP and the other headers (nosniff, no-referrer, frame denial, permissions policy) into slice 6, in vercel.json and in scripts/serve.mjs so the local preview is tested under the same policy. Proposed policy: `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. No unsafe-inline. A harness check (not a frozen case) fails if vercel.json lacks it or contains unsafe-inline. About 2 to 3 hours. Whether a blob download and window.print work under this policy is UNVERIFIED; I test both in the hand pass.
  - (b) No free text: the reviewer is chosen from a fixed list, for example "Sourcing lead (demo reviewer)". No CSP needed now. But a named reviewer who is a drop-down is not a named reviewer, and the stranger loop and E5.3 ("name plus reason code") lose their meaning.
  - (c) Free text with strict validation now (Q3), CSP stays at slice 7 as you decided. Smallest, but it ships the exact combination M3 warned about, and a later slice 7 slip would leave it open on a live URL.
- Recommendation: (a). The name must be real for the approval to mean anything, and the CSP is mostly a header on a page that is already clean. Slice 7 keeps LIMITS.md, the deploy and the stranger check.

### Q3. MUST ANSWER: name rule, reason codes, and what "overrides recorded" means
- Question: Approve these rules? They change what the frozen ledger format accepts and add a public list.
  - Reviewer name: 1 to 80 characters, at least one letter or digit, refused (never fixed, never trimmed) if it holds control characters, invisible or format characters (zero width space, byte order mark, direction marks, word joiner, soft hyphen, tag characters) or leading or trailing spaces. The page shows the refusal reason in words and never echoes a hidden character. A name that starts with = + - @ is allowed (plain text in the ledger, escaped in the CSV).
  - Reason codes: a fixed list in the engine, exported as REASON_CODES, and approve() refuses any other (the ledger format stays the same capital-letters rule). Proposed list: LOWEST_LANDED, SUPPLIER_RELIABILITY, LEAD_TIME, QUALITY_OR_FIT, EXISTING_RELATIONSHIP, DUAL_SOURCE, OTHER. No free-text note, because the ledger format has no free text field.
  - Overrides: awarding a quote whose landed rank is not 1 is an override. approve() then appends an OVERRIDE event { quoteId: the awarded id, field: "award", old: the id of the rank 1 quote, new: the awarded id, reasonCode } and refuses the reason LOWEST_LANDED for it (a contradiction). A tie at rank 1 is not an override. Acknowledged flags are recorded as FLAG_ACKNOWLEDGED events. Only EXPIRED must be acknowledged (as in the spec); the page offers the other flags on the awarded quote as optional ticks. The OVERRIDE and FLAG_ACKNOWLEDGED shapes already exist from slice 3, so no schema change there.
- Why it matters: The name rule widens what the ledger format refuses (security slice-3 LOW-1 asked for it; the format is frozen spec text, so it needs your OK, and I will grep the E6 cases first so no existing fixture breaks). The reason list is a public name and the override rule decides what "recorded as signal" (spec phase 9) means.
- Options:
  - (a) All three as written, the name rule enforced in the ledger payload check so there is one place.
  - (b) Same, but the name rule only in approve() and the page, ledger check unchanged. Smaller, but a ledger file built by hand could still carry an invisible name.
  - (c) Reason codes stay free capital-letter strings from the page only (no engine list).
- Recommendation: (a). If the reason list wording is wrong for a sourcing lead's real choices, say so now; changing it after the CSV goes out is awkward.

### Q4. MUST ANSWER: the CSV contract (this goes to the sourcing lead)
- Question: Approve this shape?
  - One row per ranked quote (abstained quotes are not in the file; the summary and dry-run say how many were left out and why). Columns, in order (EXPORT_COLUMNS, exported and documented in docs/export-fields.md, with the same text shown beside the export buttons): rfq_id, quote_id, supplier_name, award (YES or NO), landed_rank, sticker_rank, incoterm, currency, order_qty, sticker_unit_price_usd, landed_unit_cost_usd, total_landed_usd, one column per cost line (goods_usd, freight_usd, insurance_usd, duty_usd, mpf_usd, hmf_usd, broker_fee_usd, tooling_nre_usd, payment_terms_usd, in_transit_carrying_usd), excess_moq_memo_usd (memo, outside the total), flags (names joined by a semicolon and a space), decision_date, approved_by, reason_code, override (YES or NO), approved_at, ledger_head, data_label (always SYNTHETIC).
  - Money: dollars as a plain string, dot decimal, two places for amounts (`2178.50`), four for unit values, no thousands separator, no currency symbol. Built in the engine from integer cents by integer division and padding only. No float on money.
  - Text cells: every text cell is quoted; a text cell that starts with = + - @, a tab or a carriage return gets a leading apostrophe. Number cells are engine digits and are never escaped. Re-verification removes exactly one leading apostrophe when the original would have started with one of those characters.
  - File: UTF-8, no BOM, CRLF line endings, header row first, one final CRLF. File name `synthetic-rfq-comparison-<first 8 of outputHash>.csv`.
  - Re-verification: before the text is returned, the engine parses it back (a small RFC 4180 reader) and compares every cell to the approved record; any difference refuses with EXPORT_MISMATCH and nothing is offered. The harness uses a separate parser and a hand-typed golden CSV for the seed.
- Why it matters: These are exported field names, the one thing that goes to the sourcing lead and that he may map into his own tooling. I cannot confirm what NetSuite's real CSV import expects: the names are modeled on the NetSuite RFQ compare labels in research/existing-tools.md (tier rates, minimum purchase amount, incoterm, payment terms, UNVERIFIED as an import mapping), and the BOM and date format needs of a real NetSuite import are UNVERIFIED (research/skills-and-libraries.md line 180). The file says "shaped for" an import, not "imports into NetSuite", and LIMITS.md will say so.
- Options:
  - (a) As above, one row per ranked quote with cost lines as columns.
  - (b) Long format, one row per quote per cost line (40 rows). Closer to NetSuite landed cost categories (research/existing-tools.md idea 6), but harder to read in a spreadsheet and a lead cannot sort quotes.
  - (c) Both as two files. Doubles the contract to document and verify.
- Recommendation: (a). Easy to scan, one award row, and a reviewer can pivot it. Tell me which columns the sourcing lead would drop or add; the file says it is open to that (spec section 4, riskiest assumption). One more open point: no BOM means Excel may garble non-ASCII supplier names; the seed names are ASCII, and this goes in LIMITS.md.

### Q5. MUST ANSWER: how E5.3 to E5.6 are proven, the frozen-file edits, and the floor
- Question: Approve this test method, these edits to frozen files and this floor change?
  - Structure that makes it testable with no browser library: public/session.mjs holds the session as plain state (one ledger, current scenario, current run, approval, exports), takes the engine as an argument, and app.js only wires clicks to it. The harness drives session.mjs in Node, then reads the view tree from buildView (the slice 5 walker) and the adapter.
  - E5.3: before approval the export, dry-run and summary buttons in the view tree carry `disabled`, and the engine refuses export (E2.10); after approve with a name and a reason code they do not; a missing name or code leaves them disabled; switching scenario after approval disables them again.
  - E5.4: the session approves an input whose supplier is `=HYPERLINK("http://x","y")` and whose reviewer is `=SUM(A1)` (and other starters: +, -, @, tab, CR); an independent parser in evals reads the CSV; every text cell starts with an apostrophe where needed, numeric cells match a digits-only pattern, and a naive writer with escaping removed fails the same check (a mutation).
  - E5.5: after a scenario switch, an approval with an override, and a dry-run and a download, the audit log in the view tree lists every ledger event, and each INPUT_EDITED row shows its old and new value, equal to the ledger entry's own values; the APPROVAL and EXPORT rows are there; the chain verifies; E5.2's expected set also covers numbers shown in the audit log.
  - E5.6: you time the stranger loop once (open in incognito, find the lowest landed cost quote, approve, download the CSV) and the result goes in reviews/audit/stranger-loop.json as seconds, date and browser. The harness check passes only if that file exists and says 120 seconds or less. It is your word, visible in the repo. Timed on the local preview or a preview deploy, since Vercel is not linked yet; slice 7 repeats it on the live URL.
  - Hand pass in a real browser at 1280 and 390 pixels with screenshots in reviews/audit/slice-6.md: the buttons really do what the state says, the file downloads under the CSP, the print preview is one page, the CSV opens in a spreadsheet.
  - Frozen-file edits needing your OK: CASES.md method text for E5.3 to E5.6 and the E2.4 note; evals/cases.mjs E5.3 to E5.6 become real checks, E2.4 changes, E2.16 to E2.18 are added; floors.json E2 floor 15 to 18 (gating), E5 set gating true with floor 6 after the audit PASS (the floor only rises); spec section 11 gets a "Slice 6 rules" block.
- Why it matters: Same reasoning as slice 5 (research: jsdom gives false comfort, a browser in CI is slow for six checks). The risk is that wiring bugs between app.js and session.mjs are only caught by the hand pass, and LIMITS.md says so.
- Options: (a) the method above; (b) add Playwright to CI (new dependency, a browser download in CI, UNVERIFIED cost); (c) keep E5.3 to E5.5 as hand checks only. 
- Recommendation: (a), with the floor change as written.

## Reversible defaults (proceeding with these unless you say otherwise)

| Item | Default | Why it is reversible |
| --- | --- | --- |
| Session ledger | One ledger for the page session, created on load, kept across clicks, gone on reload (spec 11b). Each scenario switch first appends revert INPUT_EDITED events (old = the changed value, new = the seed value) for the previous scenario's leaf edits, then the new scenario's edits, then runPipeline's 5 events. The log therefore shows every edit with old and new values, and the replay of edits from the seed still holds (slice 5 leaf rule). | Page wiring only |
| Clock | One browser time per action. If it is earlier than the ledger's last event the page shows an error panel with BAD_TIME and refuses to continue; it never clamps. Recovery is a reload (a new session, a new ledger). | Page behavior |
| Approval belongs to one run | Approval stores the run's outputHash. Switching scenario clears the approved state on screen (the approval and exports stay in the log as history) and disables the exit buttons until a new approval. Approval cannot be re-used for a different run. | Page behavior |
| Approval screen | Approve box under the comparison: choose the awarded quote from the ranked list (default none selected, no auto-pick), name field, reason code list, optional flag ticks, an "Approve award" button. Refusals show the Refusal code and a plain sentence, never the typed value. | Layout and wording |
| No new editing | No new editable fields besides the reviewer name; the three scenarios stay the only edits. So ids stay non-editable and security slice-5 LOW-4 (check ids before view paths) stays carried, not triggered. | Scope; the full editor is a later slice |
| Dry run | A "Preview export (dry run)" button builds the same text through the same code, re-verifies it, records an EXPORT event with format dry-run, and shows the text in a read-only block with the row count, file hash and the words "dry run, nothing saved". It never makes a file. | Wording and layout |
| Download | Blob plus an object URL plus a download link made in app.js, URL revoked after the click. No network. The EXPORT event (format csv, approvalSeq, rowCount, fileHash) is appended before the Blob is made. | Page wiring |
| Printable summary | A "Print summary" button records an EXPORT event with format summary, then calls window.print on a print-only one-page section (print CSS in style.css, no new library, black on white): banner text, RFQ line, awarded quote, reviewer, reason code, date, ledger head, a small table of the ranked quotes (landed rank, sticker rank, landed unit cost, total), flags, override line, "synthetic" label. The text lines are built by the engine (exportSummary) so no number is made on the page. | Layout |
| Ledger view | The slice 5 run record becomes an audit log table: seq, time reported by this browser, event type, a plain sentence (old and new shown as `old -> new`), short hash. All text via textContent. The ledger download button is not in this slice (idea 1). | Display only |
| Engine names | New exports: REASON_CODES, EXPORT_COLUMNS, exportSummary; approve and exportCsv gain an options argument. No other engine change; compare, runPipeline and the ledger format are untouched. The harness checks the E1 to E4 and E7 scores stay identical on both paths. | Named in spec section 11 after your answer |
| Preflight | approve() and exportCsv() check the ledger has enough free slots for all their events before the first append (reliability slice-4 8.6 applied to these two functions only). The pipeline preflight stays not built. | Engine detail |
| Time estimate | About 24 to 30 hours with Q2 (a): engine approve, export, summary and cases 10, session.mjs and page 7, CSP 2, print and styles 3, tests and mutations 4, hand pass and review 2. | Planning only |
| Docs edits (after answers) | spec section 11 "Slice 6 rules", CASES.md, docs/export-fields.md, PROJECT_MEMORY.md current state and decisions, LIMITS.md notes for slice 7 (no BOM, NetSuite shape unverified, time is a claim, stranger loop is self-reported). | Text only |

## 3. Ideas (3 maximum, none built unless you say so; a new engine function or case in a frozen set needs your OK)

### Idea 1. Ledger download plus a "check a log" panel
- The idea: a button downloads the session ledger as synthetic-ledger-<head8>.jsonl (the format and name were fixed at slice 3), and a panel takes a pasted or chosen file and shows "chain intact, N events, head abcd1234" or the first bad event number, using verifyJsonl.
- Evidence it fits his flow: this is slice 3 idea 2, deferred to slice 6; the autonomy table says the push to purchasing happens only after approval, so someone receiving the CSV can check the record behind it. Spec phase 11 (rows re-verified). No call quote used.
- Cost: about 3 hours (download 1, panel 2). No engine change.
- Eval case it needs: E5.7 (new): a downloaded file verifies intact and the same file with one changed character names the first bad event. A new case in a frozen set needs your OK.

### Idea 2. Phone card layout for the comparison table
- The idea: below about 600 pixels each ranked quote becomes a card (supplier, sticker rank, landed rank, landed unit cost, total, flag count) instead of a six-column table.
- Evidence: reviews/audit/slice-5.md lines 225 and 335: the phone view clips "Total landed" mid-number and the audit accepted it as a known limit; PROJECT_MEMORY.md next step 1 lists it. The stranger loop (E5.6) may run on a phone. I have no evidence he uses a phone, so I rate this lower.
- Cost: about 3 to 4 hours (view builder change and CSS, same numbers, no engine change).
- Eval case it needs: E5.8 (new): the card view shows the same strings as the table row for every quote, and the E5.2 walker still passes. Hand check at 390 pixels.

### Idea 3. One plain sentence per run
- The idea: a line above the table such as "4 quotes in, 1 needs input, 3 ranked, 5 flags, 5 ledger events", built from stage events and engine counts, so a stranger sees what was dropped without reading the table. It also feeds the printable summary.
- Evidence: slice 4 idea 2 and slice 5 idea 3 (not chosen then); spec section 12 phases 9 and 10. No call quote used.
- Cost: about 1.5 hours (the page may not count, so the sentence needs the engine to give the counts; the view builder only joins them. If the engine gives no counts today, add them inside exportSummary at no extra cost).
- Eval case it needs: E5.9 (new): the sentence for the seed run equals the engine counts and changes when a scenario makes a quote abstain.

## 4. Questions for the other agents

For reliability-architect (before code):
1. approve() hashes `inputs` with the same data view runPipeline used (inputsHashOf, src/engine/index.mjs:561) and the comparison with stageHash. Confirm that approve can reproduce both hashes from the frozen output and the caller's input objects, and say what happens if the caller mutated its inputs after the run (I expect INPUTS_CHANGED style refusal, new code).
2. Order of events inside approve: FLAG_ACKNOWLEDGED, then OVERRIDE, then APPROVAL last. If a later append fails (time or full ledger), earlier events stay and no approved object exists. Confirm the preflight for free slots is enough, and that a partial set without APPROVAL cannot be read as an approval by the audit view or by exportCsv (approvalSeq must point at an APPROVAL event).
3. The CSV writer and the re-verification parser both live in src/engine. Is a shared quoting rule a single point of failure? Does the golden hand-typed CSV plus an independent parser in evals cover it, and should E5.4 also run the escaping on a ledger value (reviewer) as well as a supplier name?
4. The name rule in T.reviewer: which Unicode categories should be refused exactly (Cf, Cc, Co, Cs, Zl, Zp, and Zs other than U+0020)? And is requiring one letter or digit enough to block a name made only of punctuation?
5. Session ledger revert events: is old = changed value, new = seed value an honest record, and does it keep the "replay edits on the seed" check from slice 5 valid?

For security-reviewer (at the diff review): the CSP under a blob download and window.print; the reviewer field path (any route to innerHTML, href or an attribute); the CSV formula cases (= + - @, tab, CR, a leading space before =, a quote or comma inside a name, LF inside a cell); the download link built in app.js (no user text in href or file name); that the printable section carries nothing hidden on screen; that PRIVATE_NOTES terms and the resume PDF stay out of public/ and docs/export-fields.md; the engine REASON_CODES list refusing a forged code.

For activity-auditor: E2.4 changed only as approved (refusals unchanged, second call stricter); E2.10 unchanged; E2.16 to E2.18, and E5.3 to E5.5 seen red before the code and green after; the E5.4 mutation fails when escaping is removed; the golden CSV is hand typed and was written before the writer; E5.6 file exists with a real time; screenshots at 1280 and 390 and the print preview in reviews/audit/slice-6.md; floors rose only; E1 to E4 and E7 scores equal on both paths.

## 5. Answers (Lakshya fills in)

Date: 2026-12-18. Lakshya: "1a 2a 3a 4a 5a" and, on the ideas, "all three".

- Q1 record before act, E2.4 edit, new cases E2.16 to E2.18 (a / b / c): (a).
- Q2 CSP and reviewer name (a pull CSP into slice 6 / b fixed list / c free text, CSP at slice 7): (a).
- Q3 name rule, reason list, overrides (a / b / c), and any change to the reason list: (a), list unchanged.
- Q4 CSV contract (a / b / c), columns to add or drop: (a), no change.
- Q5 test method, frozen-file edits, floor change (a / b / c): (a).
- Reversible defaults: any to change? none raised; accepted as listed.
- Ideas 1 to 3: build at slice 6 (ledger download and check panel, phone card layout, one summary sentence per run), each with its new case E5.7 to E5.9.
