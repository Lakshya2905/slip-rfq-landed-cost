# Export fields (slice 6, columns changed in slice 7)

Synthetic data only. Concept prototype. Duty and fee rates are illustrative; verify with your customs broker.

## The CSV file
- One header row, then one row per ranked quote in landed rank order. Quotes that need input are not rows.
- UTF-8, no byte order mark, every line ends with CRLF (including the last).
- Text cells are wrapped in double quotes, and a double quote inside is doubled. A text cell that starts with `=`, `+`, `-` or `@` gets one apostrophe in front, inside the quotes, so a spreadsheet does not run it as a formula. The apostrophe stays visible after import. Supplier names that start with a tab or carriage return, or hold a line break, are refused at approval instead.
- Number cells are never quoted: whole numbers, money with 2 decimals, or unit prices with 4 decimals. No thousands separators.
- File name: `synthetic-rfq-comparison-<first 8 characters of the output hash>.csv`, built from hex only.
- Shaped for an ERP import (NetSuite was the example asked about). The exact import format NetSuite expects is UNVERIFIED.

| Column | Kind | Source | Provenance |
| --- | --- | --- | --- |
| rfq_id | text | the RFQ id, read once at approval | from the RFQ |
| quote_id | text | the ranked quote | from quote |
| supplier_name | text | the quote's supplier, read once at approval | from quote |
| award | text | YES on the awarded row, NO elsewhere | the approval |
| landed_rank | whole number | engine ranking | computed |
| sticker_rank | whole number | engine ranking | computed |
| incoterm | text | the quote | from quote |
| currency | text | the quote | from quote |
| order_qty | whole number | engine (need, MOQ and pack multiple) | computed |
| sticker_unit_price_usd | 4 decimals | quoted unit price converted to USD | computed |
| landed_unit_cost_usd | 4 decimals | total landed divided by order qty, half up | computed |
| total_landed_usd | money | sum of the ten cost lines | computed |
| goods_usd | money | cost line Goods | computed |
| freight_usd | money | cost line Freight | computed |
| insurance_usd | money | cost line Insurance | computed |
| duty_usd | money | cost line Duty | computed (rates illustrative) |
| mpf_usd | money | cost line MPF | computed (rates illustrative) |
| hmf_usd | money | cost line HMF | computed (rates illustrative) |
| broker_fee_usd | money | cost line Broker fee | computed (user assumption) |
| tooling_nre_usd | money | cost line Tooling / NRE | computed |
| payment_terms_usd | money | cost line Payment terms | computed |
| in_transit_carrying_usd | money | cost line In-transit carrying | computed |
| excess_moq_memo_usd | money, or the text NEEDS INPUT | memo, outside the landed total; NEEDS INPUT when annual qty is blank | computed |
| flags | text | the quote's flags, joined with "; " | computed |
| rfq_flags | text | flags on the whole RFQ, same on every row (Lakshya L2a) | computed |
| decision_date | text | the decision date the run used | user assumption |
| approved_by | text | the reviewer name as typed | as typed |
| reason_codes | text | 1 to 7 of the 7 reason codes, in the fixed list order, joined with a semicolon and a space | as ticked |
| approval_note | text | the reviewer's optional note, one line, at most 200 characters (required when OTHER is ticked); empty when none | as typed |
| override | text | YES when the award is not landed rank 1 | the approval |
| approved_at | text | the approval time | time reported by the browser |
| ledger_head | text | hash of the APPROVAL event (the head after the export cannot be inside the file it hashes) | the ledger |
| data_label | text | SYNTHETIC for the seed quotes; USER ENTERED for a quote typed into the Add a quote form (ids U1, U2, ...) | from the quote id |

## What the checks prove
- The engine reads its own CSV back with a small parser before releasing it, and refuses (EXPORT_MISMATCH, nothing logged) if any cell differs. This proves the file parses back to the cells the engine meant to write.
- The harness (evals/csv-check.mjs, which imports nothing from the engine or the page) compares the seed export to a hand-typed golden file and checks every cell's kind and the apostrophe rule. This proves the cells are the right numbers in the right columns.

## The one-page summary
Plain text lines, logged as an export with format `summary`: the disclaimer, the RFQ and decision date, the run summary sentence, one line per ranked quote, any quote that needs input, RFQ-level flags, the award and reason, the reviewer and time, and the approval event hash.

## When an approval counts (for anyone reading a run record by hand)
An APPROVAL entry counts only if:
1. The chain verifies through it.
2. The latest COMPARE_RUN before it has the same outputHash, and only FLAG_ACKNOWLEDGED, OVERRIDE, APPROVAL and EXPORT entries lie between them.
3. The FLAG_ACKNOWLEDGED and OVERRIDE entries directly before it name the awarded quote, carry the same time, list exactly its acknowledged flags in order, and there is an OVERRIDE only when the award is not landed rank 1.
4. No later APPROVAL for the same run supersedes it.

An EXPORT counts only if its approvalSeq points at an APPROVAL that counts and only EXPORT entries lie between them. exportCsv() refuses an approval that is not in the given ledger (APPROVAL_NOT_IN_LEDGER) or has any later event other than an export (STALE_APPROVAL).

## The run record download
The whole session ledger as JSON Lines, one event per line, named `synthetic-ledger-<first 8 characters of the head>.jsonl`. Downloading it is not itself logged. Paste the full head shown on the page into the check panel to catch entries cut off the end.
