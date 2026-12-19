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
