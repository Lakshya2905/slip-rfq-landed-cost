# Slice 7 browser QA (builder hand pass)

Run by the builder (Claude Code, Opus 5.5) on 2026-12-19 in the Claude app's built-in Chromium browser, against a local static server on port 5174 serving `public/` at the slice-7 working tree. Lakshya's own timed run (E5.6) is separate and still open.

## Checked, with what was seen

| Step | Result |
| --- | --- |
| Add form refusal | A unit price of `1e3` was refused: "Refused: BAD_FORM ... Box: Third break: unit price. It must be a plain decimal ...". The typed values stayed in the form. |
| Typed values across tabs | Supplier name and MFN percent survived a switch to Compare and back. |
| Typed values across other actions (after e955f20) | A half-typed add form survived an approval, a dry run and a scenario switch; only a successful add cleared the add form. |
| Add a typed copy of quote A | Added as U1. Summary: "5 quotes in: 5 ranked, 0 need input. 4 flags." U1 total $128,314.51, the same as A. |
| Hero tie | "Tied for lowest sticker price: Example Motor Co. (Shenzhen) and Typed Copy of A". |
| User-entered tag (after 26f79cf) | "user entered, not synthetic" shown after the supplier name in the comparison row, the cost grid header and the cost detail card (3 places). |
| Several reasons and a note | LEAD_TIME, OTHER and LOWEST_LANDED ticked with no note: "Refused: NOTE_REQUIRED". With a note: approved; the audit row reads "B approved by QA Reviewer, reasons LOWEST_LANDED, LEAD_TIME, OTHER, note: Second source kept warm". |
| Dry-run CSV | 33 columns; the U1 row ends with "USER ENTERED"; reason_codes "LOWEST_LANDED; LEAD_TIME; OTHER"; approval_note shown. |
| Remove an added quote | QUOTE_REMOVED logged with the id and the short quote hash; the exports turned off (approval cleared). |
| Ticks never carried to a new run (after the audit F4 fix) | A ticked reason and the award choice survived a tab switch on the same run, and were cleared by a scenario switch (new run); the reviewer name stayed. |
| Caps from engine values (after the R18 fix) | "None yet. Up to 8 at a time." and "Note (optional, one line, up to 200 characters; ...)". |
| Phone, 390 px | No sideways overflow; tab row fades at the right edge; the chosen fifth tab scrolls into view. |

Screenshots (taken after all fixes): `slice-7-screens/compare-tie-desktop.jpg`, `slice-7-screens/add-desktop.jpg`, `slice-7-screens/add-phone-390.jpg`.

## Not checked
Safari, Firefox, a screen reader, a real CSV download and print in this slice (both unchanged paths, hand-checked by Lakshya in slice 6), production deploy headers.

## Checkpoint Q5 (a) hand pass, delegated by Lakshya (2026-12-19)

Lakshya handed the hand pass to the builder in chat, verbatim: "can you check for me". Run by the builder in the Claude app's built-in browser at HEAD aa549eb, with real clicks and typing for the actions below (some long number boxes were filled by script, then submitted with a real click). Lakshya's own timed run (E5.6) is not delegable and stays open.

| Width | Step | Result |
| --- | --- | --- |
| 1280 | Add a made-up EUR quote with no exchange rate | Refused FX_REQUIRED, box named; nothing logged. |
| 1280 | Type rate 0.92, add again | Added as U1. Log: INPUT_EDITED fx.EUR from blank to 0.92, then QUOTE_ADDED U1 with hash db0e7b43. Page width 1280, no box past the edge. |
| 1280 | Approve U1 (landed rank 3) with LEAD_TIME, DUAL_SOURCE, OTHER and the note "=Second source for EU plant, test only" | Approved as an override of landed rank; approval seq 13; exports turned on. |
| 1280 | Click Download CSV | Logged as EXPORT csv, 5 rows, file hash 41409867. The browser pane showed a save dialog to Lakshya that the builder cannot see or answer, so the file did not reach the Downloads folder. |
| 1280 | Open the CSV (as the dry run of the same approval) | Dry-run text hashes to 41409867, the same as the downloaded file. Parsed as CSV: 1 header and 5 rows, 33 fields each, CRLF endings; U1 row data_label USER ENTERED, seed rows SYNTHETIC; reason_codes "LEAD_TIME; DUAL_SOURCE; OTHER"; approval_note "'=Second source..." (apostrophe guard). U1 total 97761.24 and unit 244.4031 equal evals/exact.mjs for the same quote. |
| 1280 | Remove U1 | QUOTE_REMOVED U1 with the same hash db0e7b43; back to 4 quotes; exports off. |
| 390 | Add a made-up USD DDP quote with lead time left blank | Added as U2 (U1 not reused); listed under "Needs input, not ranked" with "Missing: leadTimeDays"; summary "5 quotes in: 4 ranked, 1 needs input. 4 flags, counting NEEDS INPUT."; page width 390, no overflow. |
| 390 | Remove U2 | QUOTE_REMOVED U2; back to 4 quotes. |

Not covered: opening the file in Excel or Google Sheets (the file was not saved, see above), Safari, Firefox, a screen reader.

## E5.6 timed run (Lakshya, 2026-12-19)
Lakshya re-timed the loop on the slice 7 approval screen, verbatim: "52 sec, chrome , 19 dec". Recorded in reviews/audit/stranger-loop.json (url assumed to be the local server he was pointed at, http://localhost:5174, since his message names none). The slice 6 record was 90 seconds.
