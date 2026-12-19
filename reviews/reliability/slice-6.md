# Reliability review: slice 6 plan (model: opus)

Model: opus

Written by reliability-architect, 2026-12-18, before any slice 6 code. Reviewed: reviews/checkpoints/slice-6.md (answered "1a 2a 3a 4a 5a", ideas "all three"), specs/landed-cost-comparator-v1.md (sections 3, 9, 11 with the slice 3 to 6 rules, 11b), specs/evals-and-harness.md, evals/CASES.md (E2, E5, E6), evals/cases.mjs, evals/run.mjs, evals/floors.json, evals/pipeline-golden.mjs, src/engine/index.mjs, data/seed.json, data/answer-key.json, public/ (app.js, view.mjs exports, scenarios.mjs, dom.mjs, index.html), scripts/serve.mjs, vercel.json, .github/workflows/gate.yml, reviews/reliability slice-3 to slice-5, reviews/security slice-5. I did not run code or the harness. I did not read PRIVATE_NOTES.md. Hand numbers below are from data/answer-key.json and evals/cases.mjs:147-152 (E1_KEY); nothing here is a new tariff or fee value.

## Verdict: BLOCKED (two calls for Lakshya, L1 and L2; everything else the builder can do alone)

The math does not change in slice 6 and the approved design is sound. Two things in the approved plan cannot be built as written without touching an approved contract or a frozen case:

- L1. The frozen E5.2 pins the exact tag and attribute lists of public/dom.mjs (evals/cases.mjs:427-428). A name field, a reason list, flag ticks, a check panel and `disabled` buttons need tags (`input`, `select`, `option`, `label`, `textarea`, `pre`) and attributes (`disabled`, `id`, `for`, `name`, `value`, `data-action`) that the pin refuses. Q5 approved edits to E5.3 to E5.6, E2.4 and new cases, not this E5.2 line.
- L2. The approved CSV columns (checkpoint line 47) have no place for RFQ-level flags (SINGLE VALID QUOTE, DATE CHECKS SKIPPED, src/engine/index.mjs:321-326), and `decision_date` has no defined value when rfq.today is missing. That is a silent gap in the one file that goes to the sourcing lead.

Options and my recommendation for both are in the Summary for Lakshya at the end. Engine work on approve(), the name rule, CSP and the session ledger can start now; the golden CSV and the page form wait for L1 and L2.

Required changes for the builder (R1 to R14), short list:
- R1 (item 1): approve() keeps every existing check in its current order before any options check, because frozen E7.1 calls `approve(p.output, {})` with no ledger and expects MISSING_REVIEWER (evals/cases.mjs:581).
- R2 (item 1): approve() refuses a comparison whose COMPARE_RUN is not the latest run in the ledger (STALE_COMPARISON), not only one with no run.
- R3 (item 1): the preflight checks free slots, time, and every payload with the ledger's own payload check before the first append.
- R4 (item 1): APPROVAL, OVERRIDE, FLAG_ACKNOWLEDGED and EXPORT payload fields stay exactly as they are; the E6 fixtures pin them (evals/cases.mjs:49-56, 466-470).
- R5 (item 1): approve() takes a frozen snapshot of the supplier names, incoterms, currencies, rfq id and decision date, read through descriptors, and exportCsv() never reads the caller's inputs again.
- R6 (item 2): the name rule is a fixed list of code points, not `\p{}` classes for Cf or Cn, so Node and every browser agree on what verifies.
- R7 (item 2): REASON_CODES is enforced in approve() and in the APPROVAL schema only; OVERRIDE and HALTED keep the capital-letters format, because the frozen E6 fixture uses `SUPPLIER_CONFIRMED` (evals/cases.mjs:55).
- R8 (item 3): the self re-verify compares each parsed cell to escape(original), never unescape(cell) to original.
- R9 (item 3): `ledger_head` in the CSV is the hash of the APPROVAL entry, documented as such (the head after EXPORT cannot be inside the file it hashes).
- R10 (item 4): runScenario() in public/scenarios.mjs becomes a thin wrapper over the session code, so the frozen E5.2 keeps testing the code the page runs.
- R11 (item 4): app.js keeps exactly one `new Date(` (evals/cases.mjs:423): one `now()` function used by every handler.
- R12 (item 5): headers come from one place: scripts/serve.mjs reads them from vercel.json. Whether Vercel applies a root vercel.json when the deploy command is `vercel deploy public` (gate.yml:38) is UNVERIFIED and must be checked by `curl -sI` on a preview before anyone says the CSP is live.
- R13 (item 6): the phone card layout reuses the table's own nodes with CSS, never a second copy of the numbers, or E5.2 completeness ("shown exactly once", evals/cases.mjs:131) fails.
- R14 (item 6): the summary sentence and every count in it come from one new engine function; the page computes none (spec section 11, slice 5 rule, line 194).

## 1. approve(comparison, decision, { ledger, at, inputs })

### 1.1 Can approve() reproduce both hashes? (checkpoint question 1)
Yes.
- outputHash: runPipeline records `stageHash(output)` (src/engine/index.mjs:657, 660), which is `sha256Hex(canonicalJson(output))` (line 609). The output is deep frozen and branded (line 327-328), so the same call on the comparison approve() receives gives the same 64 characters. Cost is one canonical JSON pass over the output, well under a millisecond for 4 quotes.
- inputsHash: runPipeline records `inputsHashOf(rfq, quotes, assumptions)` (line 645). approve() calls the same internal function on `inputs.rfq, inputs.quotes, inputs.assumptions`. A structurally equal copy of the inputs gives the same hash (it is a fingerprint of data, not of object identity); that is fine and a case should show it.
- If the caller changed its inputs after the run: refuse with INPUTS_CHANGED (the code already exists for the pipeline, spec line 178; reuse it as a Refusal code). If the view cannot be built (a trap throws, line 606): INPUTS_CHANGED as well, matching slice 4 LOW-4 ("unhashable now counts as changed", line 634).
- Known limit, unchanged: the fingerprint limit in spec line 178 (a getter can show different data on each read). R5 closes it for the CSV: the snapshot reads each needed value once through `readData` (line 454) and refuses an accessor, so the file can only carry values that were plain data.

### 1.2 Check order (R1)
Existing checks first, exactly as today (src/engine/index.mjs:337-344), then the new ones. Each read of a decision field happens once into a local (line 339 already does this).
1. NOT_A_COMPARISON (brand, line 337).
2. BAD_DECISION (not an object, line 338).
3. MISSING_REVIEWER: not a string, empty, or no letter or digit (keeps `''` and `'   '` on this code, as today).
4. BAD_REVIEWER: fails the name rule (item 2). New code. The message never echoes the value.
5. BAD_REASON_CODE: format (line 341), then not in REASON_CODES.
6. AWARD_NOT_RANKED (line 342).
7. BAD_DECISION for acknowledgedFlags: not a plain array, a hole, an extra own key, a getter, a duplicate, a name outside FLAG_NAMES (line 424), or a flag the awarded quote does not carry. Read by index through descriptors, the same way cleanPayload reads lists (lines 468-472). This is E2.16 and security slice-2 LOW-2.
8. UNACKNOWLEDGED_FLAG (line 344).
9. OVERRIDE_REASON: awarded quote's landedRank is not 1 and reasonCode is LOWEST_LANDED. New code.
10. Options, read once inside try, like runPipeline (line 621): NOT_A_LEDGER (line 623 pattern).
11. BAD_TIME: `at` fails validAt (line 479) or is earlier than the ledger's last `at`.
12. NOT_RECORDED: no COMPARE_RUN in this ledger with outputHash equal to the comparison's hash. New code. Covers a compare() output, another ledger's run, and another run's output.
13. STALE_COMPARISON (R2): the matching COMPARE_RUN is not the latest COMPARE_RUN, or any entry after it is INPUT_EDITED, STAGE_CHECKPOINT or HALTED. Only FLAG_ACKNOWLEDGED, OVERRIDE, APPROVAL and EXPORT may follow it. New code. Without this the engine would approve a run that is no longer on screen, which the checkpoint (line 78) only enforces in the page.
14. INPUTS_CHANGED: inputsHashOf(inputs) differs from that COMPARE_RUN's inputsHash, or cannot be built.
15. BAD_INPUTS: the snapshot (R5) fails: for every ranked id, the first quote with that id in inputs.quotes (validateStage keeps the first, line 284) must have `supplier` as plain data passing the name rule with a 120 limit; rfq.id must pass it with a 40 limit; rfq.today must be a real date (see L2). The refusal names the quote id or field, never the value.
16. LEDGER_FULL: `entries().length + n > 10000`, where n = acknowledged flags + (override ? 1 : 0) + 1 (R3).
17. Build every payload, then dry-check each with `cleanPayload(type, payload)` (line 456). A null here is a bug: throw BAD_PAYLOAD before any append.
18. Append FLAG_ACKNOWLEDGED for each acknowledged flag, in the order the flags appear in `comparison.flags[awardQuoteId]` (not tick order, so the result is deterministic), then OVERRIDE if any, then APPROVAL last. All with the one `at`.
19. Build, freeze and brand the approved record. Nothing after step 18 may throw a Refusal (reliability slice-3 6.1).

### 1.3 Why the preflight is enough (checkpoint question 2)
append() can refuse for five reasons (src/engine/index.mjs:536-544): LEDGER_FULL, UNKNOWN_EVENT_TYPE, BAD_PAYLOAD, BAD_TIME, entry too long. Steps 11, 16 and 17 cover the first four. The longest possible APPROVAL line is under 1,000 characters (80-unit reviewer, 9 flag names, a 64-hex hash), far below 65,536, so the fifth cannot happen. JavaScript runs approve() to the end with no other code between the appends, so nothing else can append in the middle. Result: either all events are written or none. E2.18 proves it with a nearly full ledger.

### 1.4 Payload schemas (R4: closed fields, unchanged)
| Type | Fields (all required, no others) | Values approve() or exportCsv() writes |
| --- | --- | --- |
| FLAG_ACKNOWLEDGED | quoteId (id), flag (FLAG_NAMES) | awarded id; one of its flags |
| OVERRIDE | quoteId (id), field (path), old (scalar), new (scalar), reasonCode (format) | awarded id; `"award"`; `comparison.ranked[0].id`; awarded id; the decision reason code |
| APPROVAL | reviewer (name rule), reasonCode (REASON_CODES), awardQuoteId (id), acknowledgedFlags (FLAG_NAMES, max 9, unique), outputHash (hash64) | as typed; as chosen; awarded id; the step 18 order; the comparison's hash |
| EXPORT | format (`csv`, `summary`, `dry-run`), approvalSeq (count below 10000), rowCount (count), fileHash (hash64) | as asked; the APPROVAL seq; the number of data rows; SHA-256 of the exact text |

- OVERRIDE `old` with a tie at rank 1 below another awarded quote: `ranked[0].id`, the first in the engine's own rank order (line 320). A tie at rank 1 awarded to either tied quote is not an override.
- Adding a field such as inputsHash or compareRunSeq to APPROVAL would change the frozen E6.3 golden head (evals/cases.mjs:468-470) and break E6.5 to E6.7. Do not. The link from APPROVAL to its run is outputHash plus position (1.5).
- APPROVAL.reasonCode narrowed to REASON_CODES is safe: every APPROVAL fixture uses LOWEST_LANDED (evals/cases.mjs:53, 468). OVERRIDE.reasonCode must keep the format check only, because VALID.OVERRIDE uses SUPPLIER_CONFIRMED (line 55) and E6.6 appends it (line 523) (R7).
- EXPORT for the ledger download (idea 1): no event, because `ledger` is not an allowed format and adding one is a schema change. State it in docs/export-fields.md: "downloading the ledger is not itself logged".

### 1.5 What a reader treats as an approval
An APPROVAL entry at seq n counts only if all hold:
1. The chain verifies through seq n.
2. The latest COMPARE_RUN before n has outputHash equal to the APPROVAL's outputHash, and between them there are only FLAG_ACKNOWLEDGED, OVERRIDE, APPROVAL and EXPORT entries.
3. The entries directly before n back to the previous non-(FLAG_ACKNOWLEDGED, OVERRIDE) entry all carry quoteId equal to awardQuoteId and the same `at` as n; their flags equal acknowledgedFlags exactly and in order; there is an OVERRIDE if and only if the awarded quote is not in rank 1.
4. No later APPROVAL for the same run (a later one supersedes it).

FLAG_ACKNOWLEDGED or OVERRIDE entries not followed by their APPROVAL are "an approval attempt that did not complete, not an approval". The engine cannot produce them (1.3); the audit view still labels them that way if a file has them. An EXPORT counts only if its approvalSeq points at an APPROVAL that counts and only EXPORT entries lie between them.

exportCsv() enforces its part of this: `entries()[approved.approvalSeq]` must be an APPROVAL whose hash equals `approved.approvalHash` (APPROVAL_NOT_IN_LEDGER otherwise), and every entry after it must be an EXPORT (STALE_APPROVAL otherwise). Write the rule in docs/export-fields.md so a receiver can apply it by hand.

### 1.6 Approved record and exportCsv()
- approve() returns a frozen, branded `{ comparison, reviewer, reasonCode, awardQuoteId, acknowledgedFlags, override, approvalSeq, approvalHash, approvedAt, outputHash, inputsHash, snapshot }`, where snapshot is `{ rfqId, decisionDate, quotes: { [id]: { supplier, incoterm, currency } } }`.
- exportCsv(approved, { ledger, at, format }) order: NOT_APPROVED first (keeps frozen E2.10, evals/cases.mjs:237-239, which calls it with one argument and with a forged copy), then BAD_FORMAT (`csv` or `dry-run`), NOT_A_LEDGER, APPROVAL_NOT_IN_LEDGER, STALE_APPROVAL, BAD_TIME, LEDGER_FULL (1 slot), build the text (pure), re-verify (EXPORT_MISMATCH), hash, append EXPORT, return frozen `{ text, fileName, fileHash, rowCount, exportSeq }`.
- exportSummary(approved, { ledger, at }) follows the same order with format `summary`. Its text is the engine's lines joined with LF plus a final LF; fileHash is over that text.
- EXPORT means "this exact text was released to the browser" (reliability slice-3 6.3). A cancelled save or print dialog still leaves the event; a retry appends another.

## 2. Reviewer name rule (checkpoint question 4)

### 2.1 The check (one predicate, `T.name(max)`)
A value passes only if all hold:
1. `typeof v === 'string'` and `v.isWellFormed()` (no lone surrogates, so Cs is covered).
2. Length 1 to max counted in UTF-16 code units (`v.length`). This is today's rule (src/engine/index.mjs:425) and the unit the HTML `maxlength` attribute counts, so the page and the engine agree. The reviewer max stays 80 (spec line 165, frozen E6.7 checks 80 and 81 at evals/cases.mjs:530-535). Supplier names use 120, rfq.id uses 40.
3. No code point from this fixed list (R6). It is a superset of FORBIDDEN_CHARS (line 423):
   - U+0000 to U+001F, U+007F to U+009F (Cc)
   - U+00A0, U+00AD, U+034F, U+061C, U+115F, U+1160, U+1680, U+17B4, U+17B5, U+180B to U+180F
   - U+2000 to U+200F (spaces other than U+0020, zero width space, ZWNJ, ZWJ, LRM, RLM)
   - U+2028 to U+202F (line and paragraph separator, bidi embeddings and overrides, narrow no-break space)
   - U+205F to U+206F (word joiner, invisible operators, bidi isolates)
   - U+2800, U+3000, U+3164, U+FE00 to U+FE0F, U+FEFF, U+FFA0, U+FFF0 to U+FFFB
   - U+E000 to U+F8FF, U+1BCA0 to U+1BCA3, U+1D173 to U+1D17A, U+E0000 to U+E007F (tags), U+E0100 to U+E01EF, U+F0000 to U+10FFFF (private use planes)
4. First code point is not U+0020 and not a combining mark (`\p{M}`); last code point is not U+0020.
5. At least one code point matching `\p{L}` or `\p{N}`.

Why a written-out list, not `\p{Cf}` and `\p{Cn}`: Cn (unassigned) and Cf both change with the Unicode version of the JavaScript engine. A ledger written in a newer browser could then fail BAD_PAYLOAD in an older Node verifier, or the reverse. The fixed list gives the same answer everywhere. Cn is not refused: an unassigned code point renders as a visible box, not an invisible one. Rule 5 still uses `\p{L}\p{N}`; for any name with common letters or digits this agrees across engines.

Is one letter or digit enough? It blocks names made only of punctuation, symbols or emoji. It does not make a name real (`a` passes). That is fine: the name is a claim, and LIMITS.md says so.

Known cost, for LIMITS.md: some Persian and Indic names need ZWNJ or ZWJ, and some emoji need U+FE0F; those are refused. No normalization (spec line 171), so precomposed and decomposed forms are different names.

Frozen fixtures still pass: `Test Reviewer`, `Test`, `Test Reviewer Zoë € 😀` (E6.3), `R` x 80; every value E6.7 expects refused is still refused (evals/cases.mjs:532). Grep the E6 and E7 cases for every `reviewer:` before merging.

### 2.2 Where it lives
- Ledger payload check: `T.reviewer = T.name(80)` in the APPROVAL schema (line 428, 444), so verifyJsonl refuses a hand-built file with an invisible name (BAD_PAYLOAD). This is Lakshya's Q3 (a).
- approve(): the same predicate at step 4 (1.2), so the refusal is BAD_REVIEWER with a plain sentence, not BAD_PAYLOAD from the ledger.
- Page: never re-implements it. It shows the engine's refusal code and a fixed sentence per code. It never echoes the typed value and never sets the input's `value` from typed text. No `maxlength` attribute unless its number comes from an engine export (a digit in view.mjs fails E5.2, evals/cases.mjs:418-420).

## 3. CSV writer, self re-verify, harness parser, golden (checkpoint question 3)

### 3.1 Writer rules
- Columns: EXPORT_COLUMNS in the order of checkpoint line 47 (31 columns). Header cells are text cells, so they are quoted.
- Text cells: wrapped in `"`, inner `"` doubled. If the value's first character is `=`, `+`, `-`, `@`, U+0009 or U+000D, prefix one `'` inside the quotes. Text columns: rfq_id, quote_id, supplier_name, award, incoterm, currency, flags, decision_date, approved_by, reason_code, override, approved_at, ledger_head, data_label. With 2.1 applied to supplier names, tab, CR and LF can no longer reach a cell; the tab and CR rule stays as defense.
- Number cells: never quoted, never escaped. Must match `^\d+$` (landed_rank, sticker_rank, order_qty), `^\d+\.\d{2}$` (every `_usd` money column) or `^\d+\.\d{4}$` (sticker_unit_price_usd, landed_unit_cost_usd). The writer throws before returning if a cell fails its pattern.
- Money from integer cents: require `Number.isSafeInteger(c) && c >= 0`, then `s = String(c).padStart(3, '0')`, cell `s.slice(0, -2) + '.' + s.slice(-2)`. No float division.
- Four-place units: landed_unit_cost_usd is `divR(BigInt(totalLanded) * 100n, BigInt(orderQty))` as ten-thousandths, the same formula the engine used (line 165), padded the same way; the writer also asserts it equals `String(results[id].unitLanded)` padded to 4 places. sticker_unit_price_usd comes from `ranked[i].unitSticker` (a dollars4 Number, line 174): `String(x)` must match `^\d+(\.\d{1,4})?$`, then pad to 4 places. No multiplication.
- Rows: one per `comparison.ranked` entry, in that order (B, C, A, D for the seed). Abstained quotes are not rows.
- excess_moq_memo_usd when the memo amount is null (annual qty blank, line 168): the quoted text `NEEDS INPUT`, never empty and never `0.00`. docs/export-fields.md says the column is a number or that text.
- flags: `comparison.flags[id].join('; ')`, an empty list is `""`.
- award: `YES` on the awarded row, `NO` elsewhere. override: the same `YES` or `NO` on every row.
- ledger_head: `approved.approvalHash`, 64 hex (R9). approved_at: the APPROVAL entry's `at`, "time reported by this browser".
- File: UTF-8, no BOM, every line ends CRLF including the last. Name `synthetic-rfq-comparison-<first 8 of outputHash>.csv`, built in the engine from hex only, so no user text reaches a file name.

### 3.2 Does the self re-verify share a single point of failure? Yes, partly.
The engine's reader and writer share the escape rule and the column-to-value mapping. If both carry the same mistake (escape forgets `@`, or freight and insurance swapped in the mapping), the self check passes. What it does catch: serialization faults (a missing quote, a stray comma, a lost CRLF, a doubled quote not undone). So:
- R8: the self check parses the text with its own small state machine (not `split(',')`), then compares each parsed raw cell to `escape(expected)`, where expected comes from the approved record. Comparing `unescape(cell)` to the original is ambiguous: a supplier named `'=x` would be stripped to `=x`. The escape direction is exact.
- Mapping and escape faults are caught outside the engine by the golden CSV and an independent parser and predicate in evals (3.3, 3.4). docs/export-fields.md should say what each proves: "the file parses back to the cells the engine meant to write" (engine) and "the cells are the right numbers in the right columns" (harness).
- The self check cannot be reached by a test without a seam in the engine. Do not add one. The activity-auditor runs one scratch mutation (writer drops a cell) and records that exportCsv refuses EXPORT_MISMATCH and appends nothing.
- E5.4 should escape-test a ledger value too (checkpoint question 3): yes, reviewer `=SUM(A1)` in approved_by, plus suppliers with `=`, `+`, `-`, `@`.

### 3.3 Independent harness parser (evals/csv-check.mjs, imports nothing from src or public)
- Reject if the first code unit is U+FEFF, if the text does not end in CRLF, or if any LF is not preceded by CR outside a quoted field.
- Tokenize with one sticky regex: `/("(?:[^"]|"")*"|[^",\r\n]*)(,|\r\n)/y`, repeated until the end; anything left is a failure. Each field gives `{ quoted, value }`, where value undoes `""`.
- Rows must all have 31 fields. The header must equal a column list typed as a literal in evals (not imported from EXPORT_COLUMNS).
- Per column, typed in evals: text columns must be quoted; number columns unquoted and match the patterns in 3.1.
- Formula predicate, written separately: for every text cell, if `value[0]` is one of `= + - @ \t \r` it fails; if `value[0]` is `'` then the expected source text (known to the case) must start with one of those characters and equal `value.slice(1)`; otherwise value must equal the source text.
- Mutation it must catch: take the real export text and remove every `"'` to `"`; the predicate must throw. A second mutation: swap two money cells in one row; the golden comparison must throw.

### 3.4 Golden CSV for the seed (approve B, reason LOWEST_LANDED)
Fixed test values: pipeline run at `2026-12-21T09:00:00Z` on a fresh ledger (5 events, seq 0 to 4), approve at `2026-12-21T09:05:00Z`, reviewer `Test Reviewer`, no flags ticked. B is landed rank 1, so no OVERRIDE; the APPROVAL is seq 5.

Every line ends CRLF. `<HEAD>` is the only cell not hand-typed (item 3.5):

```
"rfq_id","quote_id","supplier_name","award","landed_rank","sticker_rank","incoterm","currency","order_qty","sticker_unit_price_usd","landed_unit_cost_usd","total_landed_usd","goods_usd","freight_usd","insurance_usd","duty_usd","mpf_usd","hmf_usd","broker_fee_usd","tooling_nre_usd","payment_terms_usd","in_transit_carrying_usd","excess_moq_memo_usd","flags","decision_date","approved_by","reason_code","override","approved_at","ledger_head","data_label"
"RFQ-DEMO-001","B","Example Drives Ltd. (Taichung)","YES",1,2,"CIF","USD",400,214.0000,226.0636,90425.44,85600.00,500.00,0.00,2329.60,288.20,104.00,150.00,0.00,0.00,1453.64,0.00,"","2026-12-21","Test Reviewer","LOWEST_LANDED","NO","2026-12-21T09:05:00Z","<HEAD>","SYNTHETIC"
"RFQ-DEMO-001","C","Example Motores S.A. (Monterrey)","NO",2,3,"FCA","USD",400,229.0000,235.9668,94386.73,91600.00,2150.00,281.25,0.00,0.00,0.00,150.00,0.00,0.00,205.48,0.00,"USMCA CHECK","2026-12-21","Test Reviewer","LOWEST_LANDED","NO","2026-12-21T09:05:00Z","<HEAD>","SYNTHETIC"
"RFQ-DEMO-001","A","Example Motor Co. (Shenzhen)","NO",3,1,"FOB","CNY",500,190.1408,256.6290,128314.51,95070.42,3150.00,294.66,26429.58,329.32,118.84,150.00,0.00,586.05,2185.64,855.43,"FX EXPOSURE","2026-12-21","Test Reviewer","LOWEST_LANDED","NO","2026-12-21T09:05:00Z","<HEAD>","SYNTHETIC"
"RFQ-DEMO-001","D","Example Motion LLC (Georgia)","NO",4,4,"DDP","USD",400,262.0000,264.6436,105857.42,104800.00,0.00,0.00,0.00,0.00,0.00,0.00,1000.00,0.00,57.42,0.00,"DDP CHECK","2026-12-21","Test Reviewer","LOWEST_LANDED","NO","2026-12-21T09:05:00Z","<HEAD>","SYNTHETIC"
```

Sources, checked by hand: line amounts, totals, units and memo from data/answer-key.json:4-75 and E1_KEY (evals/cases.mjs:148-151); stickers 190.1408, 214, 229, 262 (same lines); ranks: landed B, C, A, D (answer-key.json:77-82), sticker A, B, C, D (A 190.14 is lowest); flags from SCEN.seed (evals/cases.mjs:74); supplier names, incoterms, currencies and rfq id from data/seed.json:5, 22-40; decision date seed.today (seed.json:3). Row sums: A 12,831,451, B 9,042,544, C 9,438,673, D 10,585,742 cents, each equal to its total. Memo 0.00 on B, C, D because order qty equals need (src/engine/index.mjs:168). This golden assumes L2 option (a) is not chosen; if a `rfq_flags` column is added, insert `""` after flags on every row and its name in the header.

### 3.5 The `<HEAD>` cell, computed outside the engine
Extend evals/pipeline-golden.mjs (or a sibling with node:crypto only): `outputHash` and `head` come from `golden(seed, output, AT)` (pipeline-golden.mjs:16-36). Then hash this hand-typed text with node:crypto:

`{"at":"2026-12-21T09:05:00Z","payload":{"acknowledgedFlags":[],"awardQuoteId":"B","outputHash":"<outputHash>","reasonCode":"LOWEST_LANDED","reviewer":"Test Reviewer"},"prev":"<head>","seq":5,"type":"APPROVAL","v":1}`

That digest is `<HEAD>`, and must also equal `ledger.head()` after approve and the APPROVAL entry's hash. The golden text and the parser must be committed before the writer (activity-auditor checks the order).

### 3.6 What results[id] and the comparison expose, per column
| Column | Source | Engine supplies it? |
| --- | --- | --- |
| rfq_id, decision_date | snapshot from inputs.rfq.id, rfq.today | from inputs, hash-checked (1.1) |
| quote_id, landed_rank, sticker_rank, sticker_unit_price_usd | comparison.ranked[i] | yes |
| supplier_name, incoterm, currency | snapshot from inputs.quotes | from inputs, hash-checked |
| award, override, approved_by, reason_code, approved_at, ledger_head | approved record | yes |
| order_qty, total_landed_usd, landed_unit_cost_usd | results[id].orderQty, totalLanded, unitLanded (line 230) | yes |
| ten cost-line columns | results[id].lines found by name (lines 198-222) | yes |
| excess_moq_memo_usd | results[id].memo[0].amount (line 225) | yes, or null (3.1) |
| flags | comparison.flags[id] | yes |
| data_label | constant `SYNTHETIC` in the engine | yes |

No column needs a page-computed number. RFQ-level flags have no column (L2).

## 4. Session ledger across scenario switches (checkpoint question 5)

### 4.1 Is "revert, then new edits, then pipeline" honest? Yes.
Each INPUT_EDITED describes a real change to the session's one working input: switching from S1 to S2 really sets A's duty rates from null back to 0.028 and 0.25, then CNY from 7.1 to 7.3. The log never claims a value that was not there, and every run's COMPARE_RUN inputsHash is the hash of exactly the state the edits reach. Rules:
- Reverts in reverse order of the previous scenario's edits (undo order), `old` = the scenario value, `new` = the seed value. No event when old equals new.
- One `at` per user action for all its events (reverts, edits, the 5 pipeline events). Same `at` is allowed (line 540).
- The session's working input changes only in step with a successful append. If runPipeline then refuses (time, full ledger), the edits stay in the log and in the working input, the page shows the error panel, and no run exists to approve. The log is still true.
- Re-clicking the current scenario appends 5 more events and a new COMPARE_RUN, and clears the approval. Fine.

### 4.2 How the slice 5 replay check changes
Slice 5 replays one scenario's edits on the seed (evals/cases.mjs:394-398). For the session it becomes a whole-log replay (E5.5):
- Start from a fresh copy of the seed base. Walk the entries in order. For INPUT_EDITED, assert the current value at `field` equals `old`, then set it to `new`. At each COMPARE_RUN, assert its inputsHash equals `sha(write({ assumptions, quotes, rfq }))` of the replayed state, using the writer in evals/pipeline-golden.mjs:9-11, 17 (node:crypto, no engine).
- At the end, the replayed state deep-equals the session's working input.
- R10: keep `runScenario(engine, base, scenario, at)` exported from public/scenarios.mjs, but implement it as "new session, select the scenario, return the same data shape" (scenarios.mjs:24-31 shape: scenario, input, at, ledger, entries, head, output or error). The frozen E5.2 then still exercises the code the page runs, and its event counts (5, 7, 6, 6, evals/cases.mjs:74-77) still hold for a fresh session.

### 4.3 Backwards clock
- One clock read per action in app.js, through one `now()` function, so `new Date(` appears once (R11, evals/cases.mjs:423).
- If `now()` is earlier than the last entry's `at`, the session refuses before any append (append, runPipeline and approve all refuse BAD_TIME on their own, lines 540 and 625, so nothing partial is written), sets a halted state, and the page shows the error panel with BAD_TIME and the sentence "This browser's clock went back. Reload to start a new session." All action buttons are disabled. Never clamp (reliability slice-5 item 7).

## 5. CSP and headers

### 5.1 Exact values (vercel.json, `headers` with `source: "/(.*)"`)
| Header | Value |
| --- | --- |
| Content-Security-Policy | `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` |
| X-Content-Type-Options | `nosniff` |
| Referrer-Policy | `no-referrer` |
| X-Frame-Options | `DENY` |
| Permissions-Policy | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |

What each need maps to:
- Same-origin `fetch('/version.json')` (public/app.js:28): `connect-src 'self'`.
- Module scripts and their relative imports: `script-src 'self'`. index.html already has no inline script (public/index.html:28).
- Stylesheets: `style-src 'self'`. No `style` attribute anywhere: dom.mjs has none in ATTRS (public/dom.mjs:3). The phone layout and print CSS go in style.css.
- Blob download: the `<a download href="blob:...">` is created in app.js and clicked. No fetch directive covers this download, so nothing is added for `blob:`. UNVERIFIED in Chrome, Firefox and Safari; the hand pass checks it.
- window.print: CSP does not govern it. UNVERIFIED per browser; hand pass.
- File read in the check panel (FileReader or `file.text()`): local, no CSP directive. UNVERIFIED; hand pass.
- `form-action 'none'`: the approve box must not be a submitting `<form>`, or Enter in the name field would try to submit and be blocked. Use buttons with `type="button"`.

### 5.2 Local server
scripts/serve.mjs reads `headers` from ../vercel.json at start and sets them on every response next to content-type (line 10), so local and deployed use one source (R12).

### 5.3 Harness check (not a frozen case, next to evals/run.mjs:21)
- vercel.json has one header block for `/(.*)` whose five values equal literals typed in run.mjs.
- No `unsafe-inline`, `unsafe-eval`, `*`, `data:` or `blob:` in the CSP.
- scripts/serve.mjs mentions `vercel.json`.
- public/index.html has no `<script>` without `src`, no `<style`, and no `style=`.

### 5.4 UNVERIFIED and must be checked (R12)
gate.yml:38 runs `vercel deploy public`, which makes public/ the project root. Whether a vercel.json at the repo root (with `outputDirectory: "public"`, vercel.json:2) is read for that deploy is UNVERIFIED; I expect it is not. Until a preview is deployed and `curl -sI <url>` shows the five headers, docs and the review say "CSP enforced on the local preview; production headers not yet confirmed". Fix options for the builder at slice 7: deploy from the repo root, or place the file Vercel actually reads.

## 6. Test designs

All in evals/cases.mjs, fixed `at` text, never the clock. E2 cases run on both paths (evals/run.mjs:45); they call `e.runPipeline` directly, which the piped adapter passes through unchanged (line 49), so both paths behave the same.

### E2.4 (edit, approved)
Keep lines 215-219 as they are (compare() for the flag and the first UNACKNOWLEDGED_FLAG refusal, which comes before any options check, R1). Replace line 221 with: run `e.runPipeline` with a fresh ledger on `[q, C]`, approve with EXPIRED acknowledged and `{ ledger, at: AT2, inputs }`; assert it returns (no throw), the ledger's last two types are FLAG_ACKNOWLEDGED then APPROVAL, and `e.exportCsv(approved, { ledger, at: AT2, format: 'csv' })` returns text. Mutation: an approve() that still throws after the checks fails.

### E2.16 sparse and malformed acknowledged list
For each of `['EXPIRED', , ]`, `new Array(1)`, `['EXPIRED', 'EXPIRED']`, `['NOPE']`, `['LATE RISK']` on a quote without it, `Object.assign(['EXPIRED'], { x: 1 })`, an array with a counted getter at index 0, a Proxy array: refused BAD_DECISION, ledger length and head unchanged, getter count 0. Mutation: `every()` (skips holes, line 343) passes the sparse list and fails the case.

### E2.17 no matching COMPARE_RUN
Refused, nothing written, for: (a) a compare() output with a ledger that has no run (NOT_RECORDED); (b) run on ledger L1, approve with L2 (NOT_RECORDED); (c) run seed then S2 on one ledger, approve the seed output (STALE_COMPARISON); (d) run, then append an INPUT_EDITED, approve (STALE_COMPARISON); (e) run, then change `inputs.quotes[1].moq`, approve (INPUTS_CHANGED); (f) a fake ledger object (NOT_A_LEDGER). Positive control: a structurally equal copy of the inputs is accepted. Mutations: approve() that skips the run lookup passes (a); one that matches any COMPARE_RUN passes (c).

### E2.18 append refused, nothing returned
(a) approve with `at` earlier than the run's: BAD_TIME, ledger unchanged; (b) a ledger with 9,994 INPUT_EDITED then a 5-event run (9,999 events), approving EXPIRED-acknowledged B needs 2 slots: LEDGER_FULL and no FLAG_ACKNOWLEDGED written; the same with no flag needs 1 slot and succeeds; (c) exportCsv with an earlier `at`: BAD_TIME, no text; (d) exportCsv on that now-full ledger: LEDGER_FULL, no text. Mutation: an approve() that appends FLAG_ACKNOWLEDGED before checking slots leaves one orphan entry and fails (b). Watch the 10-second budget (specs/evals-and-harness.md:25): 10,000 pure-JS hashes per path, twice; E6.6 already does one such fill (evals/cases.mjs:525).

### E5.3 exit buttons follow approval
Drive public/session.mjs in Node with the engine, then walk buildView's tree with the slice 5 walker (evals/cases.mjs:102-108):
1. Fresh session on seed: the `csv`, `dry-run` and `summary` buttons (by `data-action`) each appear once and carry `disabled`; `session.exportCsv(at)` refuses NOT_APPROVED; ledger unchanged.
2. Approve with reviewer `''`: MISSING_REVIEWER; reason `''`: BAD_REASON_CODE; no award: AWARD_NOT_RANKED. Buttons still disabled, ledger unchanged each time.
3. Valid approval: no `disabled` on the three; last entry APPROVAL.
4. Select S2: disabled again; `session.exportCsv(at)` refuses (STALE_APPROVAL from the engine).
5. checkTree on the approved tree with the seed expected keys still passes.
Mutations: a view ignoring approval state fails 1; a session keeping the approval across a switch fails 4.

### E5.4 formula escaping
Engine path (supplier names are not editable on the page): a seed copy with B supplier `=HYPERLINK("http://x","y")`, C `+1`, A `-2`, D `@x`; run, approve B with reviewer `=SUM(A1)`, export. Parse with evals/csv-check.mjs: each of those cells equals `'` + source; approved_by is `'=SUM(A1)`; number cells unquoted digits; header literal. A supplier `He said "hi", ok` round-trips with doubled quotes. Suppliers starting with tab or CR, or containing LF: approve refuses BAD_INPUTS and writes nothing (see 2.1 and L-note N1). EXPORT fileHash equals node:crypto SHA-256 of the text. Mutations: the `"'` removal and money swap in 3.3 must throw.

### E5.5 audit log
Session: select S1, then S2 (reverts then edit), approve C with LEAD_TIME (an override: S2 ranks B first), dry-run, download. Checks: the audit rows in the tree are one per ledger entry in seq order; each INPUT_EDITED row's old and new nodes have `from` pointing at that entry's payload and show it as written; the OVERRIDE row shows `B -> C`; APPROVAL and both EXPORT rows present; dry-run and csv EXPORT have the same fileHash and rowCount and the texts are equal; `verifyJsonl(toJsonl(), head())` ok; the whole-log replay in 4.2 passes; checkTree on the final tree with S2 expected keys passes. Mutations: an audit view that shows only the current scenario's edits fails the row count; one that shows the session's current value instead of the entry's `old` fails the from check; a session that skips reverts fails the replay at the first `old`.

### E5.6 stranger loop
Read reviews/audit/stranger-loop.json: exactly `{ seconds, date, browser, url, by }`; seconds an integer 1 to 120; date a real YYYY-MM-DD; browser and url non-empty; by `Lakshya`. The case passes only on that file. It is self-reported, and LIMITS.md says so.

### E5.7 ledger download and check panel
- `session.downloadLedger()` returns `{ text, fileName }`: text strictly equals `ledger.toJsonl()`; fileName matches `^synthetic-ledger-[0-9a-f]{8}\.jsonl$` and its 8 characters equal `head().slice(0, 8)`.
- `session.checkLedger(text)`: the panel shows the engine's `ok`, `length` and head (8 characters) with `from` paths into the verifyJsonl result.
- Tamper one character inside entry 3's payload: the panel shows the engine's reason and `badSeq` 3 as "event seq 3", from the result, never `badSeq + 1` (that would be a page-computed number).
- Truncated file with no expected head: shows intact plus the fixed sentence "Head not checked; paste the head shown at download to catch cut-off entries." With the head: HEAD_MISMATCH.
- The panel never echoes the pasted text: inject a marker string into a payload; no tree text node contains it.
- Mutations: download text built from `JSON.stringify(entries)` fails equality; a panel showing `badSeq + 1` fails.
- app.js caps the pasted or chosen file size before reading (verifyJsonl's own cap, line 520, is about 655 million characters, too big for a browser tab).

### E5.8 phone card layout (R13)
One structure, no second copy. Each comparison cell holds one static label node (from null, class `cell-label`, text equal to its column header) plus its value. On desktop CSS hides `.cell-label`; under `@media (max-width: 600px)` the rows and cells become `display: block`, the header row is hidden and `.cell-label` shows. Checks: every data cell has exactly one label node equal to its header text; style.css has that media block with `display: block` for the comparison rows and shows `.cell-label`; E5.2 completeness still finds every key exactly once. No flag count on the card (checkpoint line 99): show flag names; a count would be page-computed. Mutations: a separate card list fails E5.2 completeness (shown twice); a count fails the `.length` and static-digit checks (evals/cases.mjs:113-114). Hand check at 390 px.

### E5.9 summary sentence (R14)
One new engine function, `summarizeRun(comparison)`, returns frozen `{ quotesIn, ranked, needsInput, flagCount, sentence }` with quotesIn = ranked + abstained entries, flagCount counted exactly as COMPARE_RUN does (line 659), and the sentence built in the engine with plurals, for example `4 quotes in: 3 ranked, 1 needs input. 3 flags, counting NEEDS INPUT.` exportSummary reuses it. No ledger event count in the sentence (the run record already shows seq numbers). The view shows it as one raw node, `from: 'summary.sentence'`, field `runSummary`. Checks per scenario: the text equals a literal typed in cases.mjs for seed, S1, S2, S3; quotesIn, ranked and needsInput equal counts the harness takes from SCEN (evals/cases.mjs:74-77); flagCount equals the run's COMPARE_RUN flagCount (seed 3, S1 3, S2 3, S3 6). Mutations: a view that joins counts itself fails the static-digit or `.length` check; an engine off by one fails the literal.

## 7. Frozen cases, floors and earlier rules

| Item | Effect | Action |
| --- | --- | --- |
| E2.4 (evals/cases.mjs:214-221) | changes as approved | 6, E2.4 |
| E2.10 (lines 237-239) | unchanged if NOT_APPROVED stays first | 1.6 |
| E7.1 (line 581) | `approve(p.output, {})` must still give MISSING_REVIEWER | R1 |
| E7.3 area (line 618) | halted result still NOT_A_COMPARISON | unchanged |
| E6.3, E6.5 to E6.7 fixtures (lines 49-56, 466-470, 527-535) | APPROVAL fields frozen; name rule must keep them passing; OVERRIDE reason stays format-only | R4, R7, 2.1 |
| E5.2 dom.mjs pin (lines 427-428) | blocks form tags and attributes | L1 |
| E5.2 one `new Date(` in app.js (line 423) | many handlers | R11 |
| E5.2 completeness (line 131) | the printable section and cards must not repeat keyed numbers | R13; the print section shows exportSummary lines as raw text nodes with field `summaryLine`, never `landedRank` or `total` |
| E5.2 view.mjs source scan (lines 418-421) | new labels must hold no digit and not contain the substrings `Date`, `eval`, `Function(`, `Number(`, `*` or `%` (so "Decision date", not "Decision Date"; "UTF-8" and "RFC 4180" must come from engine strings) | builder |
| E5.2 runScenario (scenarios.mjs:24-31) | would test dead code once app.js uses a session | R10 |
| floors.json E2 (line 10-16) | 15 to 18 after the audit, approved | builder |
| floors.json E5 (lines 31-41) | floor 6 with 9 cases would let 3 fail once E5 gates as a set; gatingCases must be removed when gating is true (run.mjs:24 throws otherwise), and `_rule` (line 2) says removing one needs Lakshya's written OK | written OK, see below |
| specs/evals-and-harness.md:15, 39 | say E5 has 6 cases, floor 6 | text update |
| PROJECT_MEMORY.md:102 | still says CSP lands at slice 7 | update after the slice |

Proposed spec text for section 11, "Slice 6 rules" (for Lakshya; I did not edit specs/):
- "approve() checks, in order: the comparison brand, the decision, reviewer, reason code, award, acknowledged flags, unacknowledged EXPIRED, LOWEST_LANDED on an override; then the ledger, time, a matching and latest COMPARE_RUN (NOT_RECORDED, STALE_COMPARISON), the inputs hash (INPUTS_CHANGED), the input snapshot (BAD_INPUTS) and free slots (LEDGER_FULL), all before the first append. Event payload fields are unchanged from slice 3."
- "A ledger reader counts an APPROVAL only when its latest COMPARE_RUN has the same outputHash with only approval and export events between them, and its FLAG_ACKNOWLEDGED and OVERRIDE entries sit directly before it with the same time. exportCsv() refuses an approval that is not in the given ledger or has any later event other than EXPORT."
- "Reviewer and supplier names: a fixed list of control, invisible, format, private-use and non-ASCII space code points is refused, the first character is not a space or combining mark, the last is not a space, at least one letter or digit, length in UTF-16 code units. The same rule is in the ledger payload check and in approve()."
- "CSV ledger_head is the hash of the APPROVAL entry. A null memo is the text NEEDS INPUT. Downloading the ledger is not logged."
- "New engine names: REASON_CODES, EXPORT_COLUMNS, exportSummary, summarizeRun."
- "E5 has 9 cases. After the slice 6 audit it gates as a set at floor 9, and gatingCases is removed from E5 (Lakshya's written OK)."

## Math, edge cases, abstention, provenance (role checklist)

- Math: slice 6 adds no landed cost formula. Incoterm handling, customs value, MPF clamp, HMF ocean only, duty stacking, FX direction, rounding, price breaks and pack multiples are unchanged from the reviewed engine (src/engine/index.mjs:127-172). The only new arithmetic is formatting (3.1), done from integer cents and ten-thousandths. Rates in the CSV are not shown; duty and fee values stay illustrative, "verify with broker".
- Edge cases the cases above add: stale run approval (E2.17 c, d); a near-full ledger (E2.18 b); a supplier name with a quote, a comma, a leading formula character, tab, CR or LF (E5.4); a tampered or truncated ledger file (E5.7); a null memo in the CSV (add to E5.4 with `annualQty: null`; expected cell `"NEEDS INPUT"`); a tie at rank 1 awarded to either tied quote (no OVERRIDE; add to E2.17 as a positive control using two copies of B, the E4.5 pattern at evals/cases.mjs:362-364).
- Abstention, places the plan could silently guess, each turned into a refusal or a label: blank supplier name (BAD_INPUTS); missing rfq.id (BAD_INPUTS); missing decision date (L2); null memo (`NEEDS INPUT` cell); unchecked head in the check panel (fixed sentence); a browser clock going back (BAD_TIME panel, no clamp); an override with LOWEST_LANDED (OVERRIDE_REASON).
- Provenance: every CSV cell traces to the engine output, the hash-checked input snapshot, the approval or a constant (3.6). docs/export-fields.md lists each column with its source path and class: from quote (supplier, incoterm, currency), user assumption (decision date), computed (every number), as typed (reviewer), time reported by this browser (approved_at). The file itself does not carry per-cell provenance; the docs do, and the ledger_head cell ties the file to the log.

## Ideas (at most two)

The slice already builds three ideas on top of the approved plan (about 24 to 30 hours plus 7.5 for the ideas, checkpoint lines 87, 95, 101, 107). No new idea fits. For later: "what would flip the ranking" (break-even FX or duty rate per quote), about 4 to 6 hours with an engine function and an E4 case; it is the number a sourcing lead takes into a negotiation. Not for this slice.

## Summary for Lakshya

Verdict: BLOCKED on two calls. Everything else is for the builder.

L1. The page form needs new tags and attributes, and the frozen E5.2 pins the lists (evals/cases.mjs:427-428).
- (a) Allow an exact new pin: add tags `input`, `label`, `select`, `option`, `textarea`, `pre`, `fieldset`, `legend`; add attributes `disabled`, `id`, `for`, `name`, `value`, `readonly`, `autocomplete`, `spellcheck`, `data-action`, `aria-live`, `aria-describedby`. Still never `href`, `src`, `style` or `on*`; the download link stays in app.js only. Recommended: the harness can then see and test the form.
- (b) Keep the pin; put the form as static HTML in index.html. Smaller E5.2 change (none), but the reason list would be typed twice (drift risk) and E5.3 cannot see the form.

L2. RFQ-level flags and a missing decision date in the CSV.
- (a) Add a `rfq_flags` column after `flags` (same value on every row), and make approve() refuse when DATE CHECKS SKIPPED is on the RFQ (expiry was never checked, so an approval would hide it). Recommended.
- (b) Keep the 31 columns; approve() refuses when the RFQ has any RFQ-level flag. Simpler file, but an honest single-quote RFQ (SINGLE VALID QUOTE) could never be approved.
- (c) Keep the 31 columns and allow it; the flags exist only in the printable summary. Not recommended: the file purchasing receives would omit them.

Also needs a one-line written OK (no design choice): E5 floor 6 to 9 and removing gatingCases from E5 once it gates as a set (floors.json:2).

Note N1 for Lakshya (no decision needed unless you object): suppliers whose name starts with a tab or CR are refused at approval instead of escaped, so E5.4 checks a refusal for those two, and escaping for `= + - @`.

The builder can fix alone: R1 to R14 above, the golden CSV and parser written before the writer, the CSP header values and harness check, the session replay check, and the docs and spec text proposals.

## Builder response (2026-12-18)

Lakshya answered "L1a L2a floor yes"; recorded in spec section 11 and the decisions log.

| Item | What was done |
| --- | --- |
| L1 (a) | public/dom.mjs TAGS and ATTRS grew to the exact approved lists; the E5.2 pin lines in evals/cases.mjs match them. href, src, style and on* stay out; the download link is made only in app.js. |
| L2 (a) | rfq_flags column added after flags (32 columns); approve() refuses DATE_CHECKS_SKIPPED. |
| Floor | E5 floor 6 to 9 and E2 floor 15 to 18 are raised only after the activity audit PASS; gatingCases is removed from E5 then. |
| R1 | Existing checks run first in their old order; E7.1 still gets MISSING_REVIEWER. |
| R2 | STALE_COMPARISON: only approval and export events may follow the run. The separate latest-run test was dropped after mutation M2 showed it can never fire alone. |
| R3 | Slots, time and every payload (cleanPayload) are checked before the first append. E2.18 proves it with one free slot. |
| R4 | Payload fields unchanged; E6.3 golden head still passes. |
| R5 | approve() reads rfq.id, rfq.today and each ranked quote's supplier, incoterm and currency once through descriptors into a frozen snapshot; exportCsv() reads only the snapshot. |
| R6 | Name rule is the fixed code point list in item 2.1 (NAME_BAD), used by the APPROVAL schema and approve(). |
| R7 | REASON_CODES enforced in approve() and the APPROVAL schema only; OVERRIDE and HALTED keep the format check. |
| R8 | The self check parses the text with its own state machine and compares raw cells to the escaped cells. Scratch mutation (writer drops a cell): refused EXPORT_MISMATCH, ledger unchanged. |
| R9 | ledger_head is the APPROVAL entry hash; documented in docs/export-fields.md. |
| R10 | runScenario() is a wrapper over createSession(); applyScenario() was removed because nothing else used it. |
| R11 | app.js has one now() and one `new Date(`. |
| R12 | scripts/serve.mjs reads its headers from vercel.json; curl on the local server shows all five. Production headers are UNVERIFIED until a preview deploy is checked with curl -sI. |
| R13 | The comparison table has class cards; each cell holds one static label; CSS turns rows into cards under 600 px. No second copy of any number. |
| R14 | summarizeRun() in the engine builds the counts and the sentence; the page shows summary.sentence. |

Golden and parser (3.3 to 3.5) were committed before the writer (commit 847c1c1). The seed export equals the golden file byte for byte, and the APPROVAL hash equals the hand-typed node:crypto value.

Mutations run in scratch copies (20): 19 caught by the intended case; M2 (latest-run test removed) was not caught because the check was redundant, so the redundant test was removed (see R2).
