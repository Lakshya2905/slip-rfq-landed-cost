# Reliability review: slice 7 plan (model: opus)

Model: opus

Written by reliability-architect, 2026-12-19, before any slice 7 code. Reviewed: CLAUDE.md, PROJECT_MEMORY.md, reviews/checkpoints/slice-7.md (answered "1a 2a 3a 4a 5a, Other needs note yes"; ideas not chosen; defaults accepted), specs/landed-cost-comparator-v1.md (sections 3, 5, 6, 9 and all of 11, including the "Slice 7 rules" block at lines 208-214), evals/CASES.md, evals/cases.mjs, evals/csv-check.mjs, evals/ledger-golden.mjs, evals/pipeline-golden.mjs, evals/exact.mjs, evals/run.mjs (adapter lines), docs/export-fields.md, data/seed.json, src/engine/index.mjs, public/session.mjs, public/view.mjs, public/app.js, public/dom.mjs. I did not run code or the harness. I did not read PRIVATE_NOTES.md. Every number below is either a hand value already in the repo (data/answer-key.json, the E1 values at evals/exact.mjs:130-133) or checked by my own arithmetic in this file; nothing here is a tariff or fee value, and any rate named is a test input, not a real rate.

## Verdict: BLOCKED (two calls and one short written OK for Lakshya, L1 to L3; everything else the builder can do alone)

The math does not change in slice 7: compute() (src/engine/index.mjs:124-169) is untouched, and every new path (the form, added quotes, several reasons, the note) ends in engine code that the frozen E1, E3, E4 and E7 sets already cover. Three things in the approved plan cannot be built as written without a decision or a frozen-file OK:

- L1. Every CSV row is labeled `SYNTHETIC` (src/engine/index.mjs:500, docs/export-fields.md:46). After this slice a row can hold a quote someone typed, possibly a real one. The one file that goes to the sourcing lead would then carry a false label. Spec line 213 keeps data_label unchanged; nothing says what an added row is.
- L2. Spec line 210 says ids are "U1 to U8, never reused", and the checkpoint says "at most 8 added quotes (12 in all)" (checkpoint line 18). These read two ways: 8 adds per session in total (a remove does not give a slot back), or 8 added quotes at once (ids keep counting U9, U10 and are still never reused). The cap test in E5.10 and the ledger schema for quoteId depend on which.
- L3. A short written OK, no design choice: (a) the frozen-change list at spec line 214 misses three cases whose source must change because they share a fixture: E6.5 and E6.6 use `VALID.APPROVAL` and `VALID.OVERRIDE` (evals/cases.mjs:55, 57, 680, 704), and E7.3 uses `DECISION` (evals/cases.mjs:66, 799); no assertion of theirs changes. (b) USD money fields (the three freight lines) must allow at most 2 decimals, not the 6 in the checkpoint (line 16), because the engine turns them into cents with `Math.round(x * 100)` (src/engine/index.mjs:40, 136), which silently rounds a third decimal, and in float: `1.005 * 100` is `100.49999999999999` in JavaScript, so a typed 1.005 becomes 100 cents where half-up gives 101.

Options and my recommendation for each are in the Summary for Lakshya at the end. parseQuoteForm's grammar, the schema changes, the multi-reason approve() and the new cases (red first) can start now; data_label and the cap wait for L1 and L2.

Required changes for the builder (R1 to R21), short list:
- R1 (item 1): an add or remove runs a full preflight before its first append: clock guard, form parse, cap, FX rule, quote hash built, and free slots of `(FX edit ? 1 : 0) + 1 + 5`. Only then append.
- R2 (item 1): the FX edit is written with `old: null` explicitly. session.mjs `edit()` reads `o[k]`, which is `undefined` for a new currency (session.mjs:26-28), and `T.scalar(undefined)` is false (src/engine/index.mjs:613), so today's code would throw BAD_PAYLOAD.
- R3 (item 1): the error view keeps the list of added quotes with their remove buttons. buildView shows only the header and error panel on `data.error` (view.mjs:275), so a quote that breaks a run could never be removed without a reload.
- R4 (item 2): quoteHash is `sha256Hex(canonicalJson(q))` over the exact frozen object pushed into `input.quotes`, id included; parseQuoteForm returns plain data only (strings, finite numbers, booleans, null, plain arrays and objects; never undefined, never -0).
- R5 (item 3): `list(t, max, min = 0, order = null)`; every existing list keeps min 0 (rankedIds can be empty on NO VALID QUOTE, src/engine/index.mjs:320, 838).
- R6 (item 3): APPROVAL.reasonCodes must be in REASON_CODES order in the schema too (one set, one representation), and the OTHER-needs-a-note rule is checked on the cleaned list, never on the caller's raw array (cleanPayload passes `raw` to rules today, line 645).
- R7 (item 3): approve() refuses BAD_DECISION when the decision has any own key outside `reviewer, reasonCodes, note, awardQuoteId, acknowledgedFlags`, but a missing key falls through to its own check, so frozen E7.1 `approve(p.output, {})` still gets MISSING_REVIEWER (evals/cases.mjs:762).
- R8 (item 3): `note` must be a string in the decision (`''` when none typed); `undefined` is BAD_NOTE, never turned into `''`.
- R9 (item 4): parseQuoteForm takes a closed key list (an exported FORM_FIELDS), every key required, each a string except usmcaQualifies (boolean); an unknown or missing key is refused. app.js builds the fields from FORM_FIELDS and throws if an element is missing; it never uses `val()`'s `''` fallback for the form (app.js:34).
- R10 (item 4): a blank text is `null`, never `Number('')` (which is 0). Both duty halves blank is `dutyRate: null`, not `{ mfn: null, additional: null }`, or a DDP or USMCA quote typed through the form gets a false INPUT CONFLICT (src/engine/index.mjs:248).
- R11 (item 4): percent by text shift with BigInt, at most 4 decimals; the builder adds a self-check that `Math.round(parse(p) * 1e6)` equals the millionths integer for every percent from 0.0000 to 100.0000 (1,000,001 values) and for 10,000 random values up to the engine limit.
- R12 (item 4): a repeated minimum quantity is refused at parse. The engine does not refuse it: it sorts with a stable sort and takes the last break at or below Q (src/engine/index.mjs:131), so two rows with min 500 silently use the later one.
- R13 (item 5): QUOTE_ADDED and QUOTE_REMOVED quoteId use an id pattern in the schema (per L2), so a hand-built run record cannot add or remove a seed quote.
- R14 (item 5): removing a seed quote is NOT_REMOVABLE, an unknown id is UNKNOWN_QUOTE, both before any append; add and remove clear `approved`, `lastExport` and `summaryExport`, as select() does (session.mjs:41).
- R15 (item 6): the note uses nameOk(200) exactly, no new character list (the ellipsis U+2026 already passes; the no-break space stays refused).
- R16 (CSV): header and golden as in item 7; the hand-typed golden, the goldenHead text and the E6.3 head literal are recomputed with node:crypto only (evals/csv-check.mjs:65, evals/ledger-golden.mjs:14, evals/cases.mjs:651), committed before the writer.
- R17 (view): the "Add a quote" pane shows no landed number (ids, supplier, fingerprint only), or E5.2 completeness fails ("shown exactly once", evals/cases.mjs:141).
- R18 (view): no digit and none of `* % Number( Date` in any new static label in view.mjs (evals/cases.mjs:123, 482-483): so "per US dollar", "percent", no "Section 301", no "200 characters", no "4 rows"; counts and caps come from engine or session values with a `from` path.
- R19 (view): the hero names a tie. Today `best` is `ranked[0]` and `cheap` keeps the first lowest sticker (view.mjs:46), so a copied quote tying at rank 1 is hidden. Added quotes make a tie reachable on the page for the first time.
- R20 (app): a tab switch must not wipe a half-typed form. The tab handler calls show(), which replaces every node (app.js:50-51, dom.mjs:13). Toggle the pane class without re-rendering, or keep the form outside the re-rendered mount.
- R21 (view): the approval panel, the APPROVAL and OVERRIDE audit rows and the summary show each code by its own index path (`approved.reasonCodes.<i>`, `entries.<i>.payload.reasonCodes.<j>`) and the note by its path, never a joined string made on the page (view.mjs:162-163, 187, 196-198); the reason select becomes seven ticks with nothing pre-ticked.

## 1. Add atomicity (checkpoint question 1)

### 1.1 One add, in order
1. `guard(at)` (session.mjs:19-23). Refuse BAD_TIME before anything; a backward clock still sets the halted state.
2. Cap check (per L2). Refuse ADD_LIMIT with nothing written.
3. `parseQuoteForm(fields, { fx: input.assumptions.fx })`. Any refusal: nothing written, the input unchanged, the form keeps what was typed (app.js:22-27 already does not redraw on a refusal).
4. FX rule: currency not USD and no own `fx[code]` with a rate above 0: the form's fxRate must be filled (else FX_REQUIRED). Currency USD or already rated: fxRate must be blank (else FX_NOT_ASKED). The rate is never guessed and never overwritten.
5. Build the stored quote `{ id, ...parsed }`, deep-freeze it, compute `quoteHash = sha256Hex(canonicalJson(q))`. A throw here is a bug; refuse before any append.
6. Slots: `entries().length + n <= 10000` with n = (FX edit ? 1 : 0) + 1 + 5. Else LEDGER_FULL.
7. Append INPUT_EDITED `{ scope: 'assumption', target: null, field: 'fx.<CODE>', old: null, new: rate }` if needed (R2), then set the rate.
8. Append QUOTE_ADDED `{ quoteId, quoteHash }`, then push the quote at the end of `input.quotes`.
9. Clear approved, lastExport, summaryExport (R14). Increment the id counter only after step 8.
10. `runPipeline(...)` as select() does (session.mjs:46-48).

### 1.2 Why the preflight is enough, and what happens if the run still fails
ledger.append can refuse for five reasons (src/engine/index.mjs:714-722): LEDGER_FULL (step 6), UNKNOWN_EVENT_TYPE (fixed types), BAD_PAYLOAD (fixed shapes: `fx.<CODE>` matches T.path at line 607, `null` and a finite rate pass T.scalar at line 613, a 64-hex hash and a session id pass), BAD_TIME (only the first append can hit it; the rest reuse the same `at`, and append allows an equal time, line 718), and a line over 65,536 characters (the longest of these events is about 300). runPipeline's own refusals (lines 801-803, 784, 788) cannot fire on plain, well-formed data with the slots reserved and no halt function. So either every event of the add is written or none.

If a run still throws after QUOTE_ADDED (a bug, or a stage throw on odd input, the known slice 4 limit at spec line 178), keep the slice 6 rule (reliability slice-6 4.1): the log is true, the working input matches the log, there is no run to approve, the page shows the error panel, and the next action runs again. Do not roll back with an automatic QUOTE_REMOVED: that writes an act nobody took, and it can fail too. R3 makes the remove button reachable from that error view.

### 1.3 Remove
guard, then NOT_REMOVABLE for A to D and UNKNOWN_QUOTE for any id not currently added (R14), then slots `1 + 5`, then QUOTE_REMOVED `{ quoteId, quoteHash }` with the stored quote's own hash (the same value its QUOTE_ADDED carried), then splice that index out of `input.quotes` (order of the rest kept), clear approval, run. The FX rate it brought stays in assumptions; a later add in that currency shows it and asks for nothing (state it next to the form).

### 1.4 Ledger slot limits
Add 6 events (7 with an FX edit), remove 6, scenario switch 5 plus its edits, approval 1 to 11, export 1. An add and remove pair costs 12 or 13 events, so the 10,000 cap allows about 770 to 830 pairs (10,000 / 13 = 769.2, 10,000 / 12 = 833.3); the cap in L2 binds long before that.

## 2. quoteHash: what is hashed (checkpoint question 2)

- View: the exact object stored in `input.quotes`, id included, as canonical JSON (keys sorted by UTF-16 code units, RFC 8785 as the slice 3 format detail, spec line 171). Including the id binds the content to that one add, so two adds of the same content get different hashes, and a QUOTE_REMOVED proves it removed what was added.
- It equals inputsHashOf's view of that quote: for plain data with no key starting with `~` (the form's keys are a closed list), `V()` returns the same keys and values (src/engine/index.mjs:744-753, 756-760), so the fingerprint and quoteHash agree on what a quote is. Hashing inputsHashOf's internal view separately is not needed and would need a new export.
- Independent recompute: the harness hashes its own literal of the expected quote with `nodeSha(canonWrite(q))` (evals/cases.mjs:43, evals/pipeline-golden.mjs:9-11). canonWrite sorts with `Object.keys().sort()` (UTF-16 order) and writes numbers with JSON.stringify, the same as canonicalJson for this data; key order cannot change it (the E6.3 reverse-order check, evals/cases.mjs:652, is the precedent). canonWrite would write `undefined` as text, which is why R4 forbids undefined in parse output; canonicalJson refuses it anyway (lines 572-574 and 589), so step 5 of 1.1 would catch it before any append.
- Why the typed text stays out of the chain: (1) the chain cannot forget (spec line 165), and a supplier name or price typed by a person may be real; (2) the approved exception to "no free text" is the note only (spec line 212); (3) the hash still binds the content: anyone holding the quote can prove it was the one added. Limits for LIMITS.md (slice 8): the run record alone cannot show what U1 held; and a hash is not anonymity, since anyone holding the same quote can confirm it was in the session (the COMPARE_RUN inputsHash has covered the supplier names in this way since slice 4).

## 3. Reasons, note and payload shapes (checkpoint questions 3 and 5)

### 3.1 cleanPayload list change (R5, R6)
- `const list = (t, max, min = 0, order = null) => ({ list: t, max, min, order })`. In cleanPayload after the length check (line 646) add `v.length < rule.min`; after the item loop, when `order` is set, require each item's index in `order` to be strictly increasing (this also implies distinct, already enforced at line 650).
- Safe for every frozen E6 and E7 fixture: the two existing lists (COMPARE_RUN.rankedIds, APPROVAL.acknowledgedFlags, lines 620, 622) keep min 0 and no order; E6.6's list traps (sparse, extra key, duplicate, evals/cases.mjs:696) are unchanged; E7.7 has no list (lines 883-890).
- Cross-field rules: give rules the cleaned `out` built so far, not `raw` (line 645), and list reasonCodes before note in the schema so `out.reasonCodes` exists when note is checked. INPUT_EDITED's target rule reads `p.scope`, a string either way, so it is unaffected.
- E6.4 needs no new line: tamper detection is by hash and is generic (evals/cases.mjs:661-675). Note tampering goes in E6.11 (item 8).

### 3.2 Payload shapes (all fields required, no others)
| Type | Fields |
| --- | --- |
| APPROVAL | reviewer (nameOk 80), reasonCodes (list of REASON_CODES members, 1 to 7, in REASON_CODES order), note (`''` or nameOk 200; must not be `''` when reasonCodes holds OTHER), awardQuoteId (id), acknowledgedFlags (FLAG_NAMES, 0 to 9, unique), outputHash (hash64) |
| OVERRIDE | quoteId (id), field (path), old (scalar), new (scalar), reasonCodes (list of T.reasonCode format, 1 to 7, distinct, no order rule) |
| QUOTE_ADDED | quoteId (session id pattern, R13), quoteHash (hash64) |
| QUOTE_REMOVED | quoteId (session id pattern), quoteHash (hash64) |

Canonical key order of the new APPROVAL (UTF-16 order): acknowledgedFlags, awardQuoteId, note, outputHash, reasonCodes, reviewer ("reasonCodes" before "reviewer" because "a" (97) is below "v" (118) at the third character).

- OVERRIDE stays format-only (checkpoint agent question 5): yes. VALID.OVERRIDE uses SUPPLIER_CONFIRMED (evals/cases.mjs:57), which is not in REASON_CODES, and E6.6 appends it (line 704). The fixture becomes `reasonCodes: ['SUPPLIER_CONFIRMED']`, nothing else. approve() writes the same ordered list into OVERRIDE and APPROVAL. Add to the reader rule in docs/export-fields.md (after line 59): "an OVERRIDE counts only if its reasonCodes equal its APPROVAL's reasonCodes".
- No note in OVERRIDE (spec line 212 names the APPROVAL payload only).

### 3.3 approve() check order (after slice 6 item 1.2)
1. NOT_A_COMPARISON. 2. BAD_DECISION (not an object). 3. BAD_DECISION when an own key is outside the five names, including the old `reasonCode` (R7), read with Reflect.ownKeys inside try (a Proxy trap becomes BAD_DECISION). 4. MISSING_REVIEWER. 5. BAD_REVIEWER. 6. BAD_REASON_CODE: not a plain list (reuse plainList, src/engine/index.mjs:352-361, so holes, getters, Proxies and duplicates are refused with no getter run), length 0 or above 7, or any member outside REASON_CODES. Sort into REASON_CODES order here. 7. BAD_NOTE: not a string, or not `''` and not nameOk(200) (R8). 8. NOTE_REQUIRED: OTHER ticked and note `''`. 9. AWARD_NOT_RANKED, then the rest of the slice 6 order unchanged, with OVERRIDE_REASON reading "LOWEST_LANDED is in the list" (line 392).
The approved record gains frozen `reasonCodes` and `note` and drops `reasonCode` (line 431).

### 3.4 Note rule (checkpoint agent question 6)
nameOk(200) as written (src/engine/index.mjs:601-602) is right for a one-line note: it refuses CR, LF, U+2028 and U+2029 (one line), tab, zero-width and bidi characters, and leading or trailing spaces. Checked against the list: U+2026 (ellipsis) is not in NAME_BAD (the ranges are U+2000 to U+200F and U+2028 to U+202F), so it already passes, as do curly quotes U+2018 to U+201D. U+00A0 (no-break space) is refused; keep that: it looks like a space and breaks search. Costs for LIMITS.md: emoji typed with U+FE0F are refused (U+FE00 to U+FE0F), and some Persian and Indic text needing ZWNJ or ZWJ is refused (reliability slice-6 2.1). The OTHER rule lives in approve() (NOTE_REQUIRED) and in the APPROVAL schema, so a hand-built run record with OTHER and no note fails verifyJsonl.

## 4. parseQuoteForm grammar (checkpoint question 4)

### 4.1 Shape
`parseQuoteForm(fields, { fx })` returns frozen `{ quote, fx }` where quote has every key of the seed shape (no id) and fx is `null` or `{ code, rate }`; or it throws Refusal with a code, a `field` from FORM_FIELDS and a `rule` from a closed list, and a fixed sentence that never contains the typed text (R9). Closed field list (29 keys, names are the builder's): supplier, currency, incoterm, mode, four rows of minQty and unitPrice, moq, packMultiple, leadTimeDays, transitDays, freightOrigin, freightMain, freightDestination, dutyMfnPct, dutyAdditionalPct, usmcaQualifies, intlFreightInsuranceInPrice, nre, nreAmortizationQty, depositPct, daysPaidEarly, validUntil, fxRate.

### 4.2 Text rules (every numeric field)
- `''` is blank: stored as `null` (R10). A text of only spaces, or any leading or trailing space, is refused (never trimmed). `'0'` is the number 0 where 0 is allowed.
- Whole numbers: `/^(0|[1-9][0-9]*)$/`, at most 1,000,000,000 (compare as BigInt). moq, packMultiple, nreAmortizationQty must be above 0 (the engine's posInt, src/engine/index.mjs:77, 92-93, 105); minQty, leadTimeDays, transitDays, daysPaidEarly may be 0.
- Decimals: `/^(0|[1-9][0-9]*)(\.[0-9]{1,k})?$/`, at most 1,000,000,000. k = 6 for unitPrice, nre, intlFreightInsuranceInPrice and fxRate (the engine converts them to millionths, toM, line 39, used at lines 127, 133, 140, 145); k = 2 for the three freight lines (cents, toC, line 136; L3 b). unitPrice and fxRate above 0 (line 76 `pos`).
- Refused by the pattern: `-5`, `+5`, `1e3`, `1,000`, `$5`, `.5`, `5.`, `007`, `0x10`, full-width digits (the class is ASCII `[0-9]`), any letter.
- Percent (dutyMfnPct, dutyAdditionalPct, depositPct): `/^(0|[1-9][0-9]*)(?:\.([0-9]{1,4}))?$/`. Shift with BigInt: `n = BigInt(I + (F ?? '').padEnd(4, '0'))` is the value in millionths of 1; the stored number is `Number(`${n / 1000000n}.${String(n % 1000000n).padStart(6, '0')}`)`. depositPct must have n at most 1,000,000 (100 percent; the engine abstains above 1, line 106). Duty: n at most 10^15 (the engine's 1,000,000,000 limit on the fraction).

Hand checks of the shift: "2.8" gives I "2", F "8000", n 28,000, text "0.028000", value 0.028. "25" gives n 250,000, value 0.25. "100" gives n 1,000,000, value 1. "33.3333" gives n 333,333, value 0.333333. "2.85" gives n 28,500, value 0.0285.

### 4.3 Shift against toM (no disagreement)
toM is `BigInt(Math.round(x * 1e6))` (line 39). For x the nearest double to n / 10^6, the relative error of x is at most 2^-53, and the product x * 10^6 adds at most another 2^-53, so the absolute error of the product is below n * 2.3e-16. For n up to 10^15 that is below 0.23, less than the 0.5 that would change the rounding, so `toM(x) === n` for every value the grammar accepts. The same bound covers k = 6 decimals up to 1,000,000,000 (n up to 10^15) and toC with k = 2 (n up to 10^11). So 2.85 becomes exactly 28,500 millionths; on quote A's customs value of 9,507,042 cents the duty at that rate would be 9,507,042 x 28,500 / 1,000,000 = 270,950.697, rounded half-up to 270,951 cents ($2,709.51). I checked: 9,507,042 x 0.03 = 285,211.26 and 9,507,042 x 0.0015 = 14,260.563; 285,211.26 - 14,260.563 = 270,950.697.

Why "no float" still matters even though toM would absorb the error: the stored value is what the hash, the fingerprint and the line's inputs list show (line 204 lists `q.dutyRate.mfn` as stored). In JavaScript `2.8 / 100` prints as 0.027999999999999997, not 0.028 (the builder confirms this in Node when writing the case; any percent whose `/ 100` result differs from the shifted text works as the catcher). A float parser would change quoteHash and the Duty inputs while every total stayed the same, so only a strict-equality check on the parsed value catches it (E2.19).

### 4.4 Values
- Duty above 100 percent: accept, no refusal and no new flag. Real US practice (spec line 100, standing rule) has rates above 100 percent (for example some trade-remedy duties); the rate shows in the Duty formula (line 205). A warning needs a new flag name and Lakshya's OK; not in this slice.
- Deposit above 100 percent: refused at parse with "deposit cannot be above 100 percent" (the engine would abstain anyway).
- Price breaks: up to 4 rows; a fully blank row is dropped; a half-filled row is kept with `null` in the blank half, so the quote abstains with `priceBreaks` (lines 89-91) rather than losing the row. No rows: `priceBreaks: []`, which abstains. Repeated minQty refused (R12). Rows are stored in typed order; the engine sorts a copy (line 131).
- Freight: always `{ origin, main, destination }`, each a number or `null`. A needed blank line abstains (line 98); a typed nonzero line the Incoterm ignores gets INPUT CONFLICT (lines 137, 247); `null` and `0` on an ignored line do not (both falsy in `fIgnored`).
- Duty: both blank is `dutyRate: null`; one blank is the object with a `null` half, which abstains naming that half on a quote that owes duty (line 101) and gets INPUT CONFLICT on DDP or USMCA (R10). The label says "type 0 if none" for the additional rate: blank is not 0.
- Supplier: nameOk(120), required (blank refused; approve() would refuse it later with BAD_INPUTS, line 417, so refusing at add time is earlier, not new). Keep approve()'s check as is: the engine path still feeds suppliers to approve directly (E5.4, evals/cases.mjs:533-535).
- Currency: one of USD, CNY, EUR, MXN, TWD, JPY, KRW, CAD (an exported constant), or blank (abstains with `currency`). Lower case `usd` or anything else is refused. Incoterm: the seven keys of FREIGHT_NEEDED (lines 26-29) or blank. Mode: ocean, air, truck or blank. The three selects start on an empty option, as the approval form does (spec line 203).
- validUntil: blank is `null` (VALIDITY UNKNOWN flag, line 252, not an abstention, as today); else a real YYYY-MM-DD (dayNumber, lines 51-59); 2027-02-30 refused.
- usmcaQualifies: a boolean from the checkbox. Unticked means "does not qualify", which makes duty required: the safe direction.
- FX: `fxRate` decimal k = 6 above 0. The label must give the direction the engine uses, units of the quote currency per US dollar (G = price x Q / FX, line 134). Hand example with a test rate: a JPY unit price of 30,000 at 400 units is 12,000,000 JPY; at a test rate of 150 per USD, G = 80,000 USD; if the inverse 0.0066667 is typed by mistake, G = 12,000,000 / 0.0066667, about 1,800,000,000 USD (12,000,000 x 149.99925 = 1,799,991,000). Not silent (the sticker per unit and the FX EXPOSURE note show the rate, line 242), but wrong. LIMITS.md says so.

## 5. Ids and removal (checkpoint question 5)
- Ids come only from a session counter: `U` then the next integer, never from typed text, never reused after a remove (the counter only rises). This closes security slice-5 LOW-4; still add the `Object.hasOwn` guard in view.mjs `at` (line 6) as the checkpoint says.
- Cap per L2. Option (a): ids U1 to U8 only, 8 adds per session; option (b): at most 8 added at once, ids U9 and up after removes. The schema pattern follows: `/^U[1-8]$/` for (a), `/^U[1-9][0-9]{0,8}$/` for (b) (R13). Ties in the ranked list sort by `localeCompare` (line 317); "U10" sorts before "U2", which only affects the order of tied rows.
- Seed quotes are not removable (R14), in the session and in the ledger schema.
- Add and remove clear the current approval and the export state; the earlier approval and exports stay in the log; exportCsv on the old approval is refused STALE_APPROVAL by the engine because QUOTE_ADDED is not an EXPORT (line 466); approve() on the old run is refused STALE_COMPARISON because QUOTE_ADDED is not in AFTER_RUN (lines 339, 402). Both rules already exist; no engine change.

## 6. Name rule on the note and OTHER (checkpoint question 6)
Covered in 3.4. One more point: the length counts UTF-16 units (`v.length`), so an emoji outside the BMP costs 2 of the 200; the page must not claim "200 characters" in static text (R18) and should not add `maxlength` (not in the dom.mjs pin, and its number would be a digit in view.mjs).

## 7. CSV: exact 33-column header and the golden

Header line (every cell quoted, CRLF):
```
"rfq_id","quote_id","supplier_name","award","landed_rank","sticker_rank","incoterm","currency","order_qty","sticker_unit_price_usd","landed_unit_cost_usd","total_landed_usd","goods_usd","freight_usd","insurance_usd","duty_usd","mpf_usd","hmf_usd","broker_fee_usd","tooling_nre_usd","payment_terms_usd","in_transit_carrying_usd","excess_moq_memo_usd","flags","rfq_flags","decision_date","approved_by","reason_codes","approval_note","override","approved_at","ledger_head","data_label"
```
Counted: 23 through excess_moq_memo_usd, then flags 24, rfq_flags 25, decision_date 26, approved_by 27, reason_codes 28, approval_note 29, override 30, approved_at 31, ledger_head 32, data_label 33.

- evals/csv-check.mjs: COLUMNS (lines 5-8) is retyped with the two names; `kind()` (line 12) already treats both as text (neither ends in `_usd`). ROW (line 57) tail becomes `"Test Reviewer","LOWEST_LANDED","","NO",...`: the seed golden keeps one code and an empty note, so every money cell of the four rows is the slice 6 golden unchanged (answer key lines; reliability slice-6 3.4).
- goldenHead (line 65) hand-typed text becomes:
  `{"at":"2026-12-21T09:05:00Z","payload":{"acknowledgedFlags":[],"awardQuoteId":"B","note":"","outputHash":"${outputHash}","reasonCodes":["LOWEST_LANDED"],"reviewer":"Test Reviewer"},"prev":"${prev}","seq":5,"type":"APPROVAL","v":1}`
- Writer: `reason_codes: csvText(approved.reasonCodes.join('; '))`, `approval_note: csvText(approved.note)`; an empty note is `""` (csvText of `''`, line 438). Codes never contain `;`, so the join is reversible.
- data_label per L1.
- E6.3 (evals/ledger-golden.mjs:14, evals/cases.mjs:649, 651): the APPROVAL payload text becomes the new shape (I suggest note `He said "ok" a\b`, written `"He said \"ok\" a\\b"` in the hand-typed text, to keep escape coverage); the head literal at line 651 is replaced by the value `node evals/ledger-golden.mjs` prints, never by the engine's head.

## 8. Test designs (all with fixed `at` text, never the clock)

### E2.19 bad form input (engine only, both paths; the piped adapter passes parseQuoteForm through, evals/run.mjs:65)
- A fixture `F` with every key, all valid, typed from seed quote A (CNY, FOB, ocean, rows 500 / 1350 and 1000 / 1290, moq 500, pack 50, lead 45, transit 32, freight main 2600 destination 550, duty 2.8 and 25, nre 0, deposit 30, days 75, valid 2027-01-31, other fields blank). Positive: parse(F).quote deep-strict-equals a hand-typed literal (`mfn: 0.028`, `additional: 0.25`, `depositPct: 0.3`, `freight.origin: null`, `intlFreightInsuranceInPrice: null`, `nreAmortizationQty: null`, `usmcaQualifies: false`), and `fx` is null.
- Refused, each with the field named, a rule from the closed list, and no typed marker in the message: price `abc`, `1e3`, `-5`, `0`, `1,000`, `$5`, ` 5`, `5 `, `.5`, `007`, `1000000001`; freight `1.005` (L3 b); percent `2.80001`; deposit `100.0001`; moq `0`, `1.5`; a repeated minQty; currency `usd` and `XYZ`; incoterm `FOB-ish`; mode `boat`; date `2027-02-30`; supplier `''`, `'\tX'`, `'A\u200BB'`, `'Q'.repeat(121)`; an unknown key, a missing key, a fifth price row key; FX `0`, `-1`, FX typed on USD, FX typed on CNY (already rated), EUR with FX blank.
- Blank means blank: for every numeric key, `''` gives `null` in the quote (walk the result; never 0). A blank price row with min qty filled: compare() on `[parsed with id]` abstains with `priceBreaks` in needs and the quote has no result.
- DDP via the form (seed D's values, duty blank): `dutyRate` is `null`, compare gives totalLanded 10,585,742 (E1 value for D) and flags exactly `['DDP CHECK']`.
- Mutations that must fail it: `Number(text)` (blank becomes 0, `1e3` accepted); `parseFloat` (`5abc` accepted); trimming; `/ 100` for percent (strict-equal on 0.028 fails); a parser that rounds extra decimals; duplicate minQty accepted; a message that echoes the text; both-blank duty as an object (DDP flags fail).

### E2.20 approval reasons and note (engine, ledger unchanged on every refusal via `unchanged`, evals/cases.mjs:71)
- On the seed run (B is rank 1): reasonCodes `[]`, 8 entries, `['LEAD_TIME', 'LEAD_TIME']`, `['NOPE']`, `'LOWEST_LANDED'` (a string), `['LOWEST_LANDED', , ]`, a list with a counted getter (count stays 0), a Proxy list: BAD_REASON_CODE. Decision with the old `reasonCode` key beside `reasonCodes`: BAD_DECISION. `{}` still MISSING_REVIEWER. Note `undefined`, `5`, `'N'.repeat(201)`, `'a\nb'`, `'a\tb'`, `'a\u200Bb'`, `' a'`, `'a '`, `'a\u00A0b'`: BAD_NOTE. `['OTHER']` with note `''`: NOTE_REQUIRED.
- Override (award C): `['LOWEST_LANDED', 'LEAD_TIME']`: OVERRIDE_REASON.
- Positive: all 7 codes ticked in reverse order on B with a note of exactly 200 units succeeds, the APPROVAL payload lists them in REASON_CODES order; note `=SUM(A1)` is stored as typed; an override with `['LEAD_TIME', 'SUPPLIER_RELIABILITY']` writes OVERRIDE and APPROVAL with equal reasonCodes `['SUPPLIER_RELIABILITY', 'LEAD_TIME']`.
- Mutations: `every()` over the list (passes the sparse one); storing tick order (order assert); checking only the first code for LOWEST_LANDED; trimming the note; missing OTHER rule; translating the old `reasonCode`.

### E5.10 add and remove on the page session
Needs a test-only option `createSession(engine, base, scenarios, { ledger })` so a nearly full ledger can be passed in; the page never passes it (record as a builder choice).
1. Fresh session, select seed. Add F (item E2.19): last 6 types are QUOTE_ADDED then 5 run events; payload `{ quoteId: 'U1', quoteHash: nodeSha(canonWrite(literalU1)) }`; U1 totalLanded 12,831,451 and unitLanded 256.629 (E1 value for A, hand-typed); ranked ids `['B', 'C', 'A', 'U1', 'D']` (A and U1 tie at landed rank 3, order by id, line 317); landed ranks B 1, C 2, A 3, U1 3, D 5; sticker ranks A 1, U1 1, B 3, C 4, D 5; summary sentence `5 quotes in: 5 ranked, 0 need input. 4 flags.` (A and U1 FX EXPOSURE, C USMCA CHECK, D DDP CHECK; no LATE RISK: 2026-12-21 plus 45 plus 32 days is 2027-03-08, before need-by 2027-03-15). checkTree with a new SCEN entry holding that ranked list (expectedKeys' non-seed path uses exact.mjs for every id, evals/cases.mjs:97).
2. The hero says A and U1 tie on sticker (R19).
3. Remove U1: QUOTE_REMOVED with the same hash; the new COMPARE_RUN's inputsHash and outputHash equal the seed run's (seq 4).
4. Add again: id U2, not U1. Removing `A`: NOT_REMOVABLE; `U1` again: UNKNOWN_QUOTE; both with the ledger and input unchanged.
5. Approve B, then add an EUR quote with a test FX rate: entries INPUT_EDITED `fx.EUR` old `null`, QUOTE_ADDED, 5 run; the exits are disabled; the old approved record exports STALE_APPROVAL. A second EUR add with fxRate typed: FX_NOT_ASKED, nothing written. A KRW add with fxRate blank: FX_REQUIRED, nothing written, input deep-equal before and after.
6. Blank price add: the quote is added, abstains with `priceBreaks`, shows no number (checkTree's abstained check, evals/cases.mjs:134), and the sentence reads "... 1 needs input. ... counting NEEDS INPUT."
7. Cap per L2: the add past the cap is ADD_LIMIT with nothing written.
8. Slots: a ledger with 9,994 edits passed in, select seed (9,999 events), add: LEDGER_FULL, ledger and input unchanged (one fill of 10,000 pure-JS hashes, like E2.18; watch the 10-second budget in specs/evals-and-harness.md).
9. Replay from the seed: INPUT_EDITED as today, except `old: null` matches an absent key only for a `fx.<CODE>` field; QUOTE_ADDED takes the case's own literal by id, asserts its nodeSha hash, pushes it; QUOTE_REMOVED asserts the hash and splices by id; each COMPARE_RUN inputsHash matches (evals/cases.mjs:566 pattern); final state deep-strict-equals the session input.
10. Audit rows: QUOTE_ADDED and QUOTE_REMOVED rows show `entries.i.payload.quoteId` (raw) and the 8-character quoteHash (fmt hash), and no supplier text.
11. Source check: app.js and session.mjs contain no `Number(`, `parseFloat`, `parseInt` or `/ 100` (all parsing is in the engine).
Mutations: input pushed before the slot check (step 8 leaves the input changed); id counter reset on remove (step 4); approval kept across an add (step 5); FX edit written with `old` undefined (BAD_PAYLOAD, step 5); hash without the id or with unsorted keys (step 1); remove not logged (replay fails at the next COMPARE_RUN).

### E5.11 several reasons and a note on the page
Session on seed, approve B with `['LEAD_TIME', 'SUPPLIER_RELIABILITY', 'LOWEST_LANDED']` (ticked out of order) and note `=Ask for "best" price`. Checks: the CSV parses with evals/csv-check.mjs to 33 cells per row, header equal to the typed list; on every row reason_codes is `LOWEST_LANDED; SUPPLIER_RELIABILITY; LEAD_TIME` and approval_note is `'=Ask for "best" price` (raw cell `"'=Ask for ""best"" price"`); the file equals a second hand-typed golden (the seed ROW with those two cells) with a hand-typed APPROVAL text for its HEAD:
`{"at":"2026-12-21T09:05:00Z","payload":{"acknowledgedFlags":[],"awardQuoteId":"B","note":"=Ask for \"best\" price","outputHash":"<o>","reasonCodes":["LOWEST_LANDED","SUPPLIER_RELIABILITY","LEAD_TIME"],"reviewer":"Test Reviewer"},"prev":"<prev>","seq":5,"type":"APPROVAL","v":1}`.
The summary lines equal literals: one line with the codes, one `Note: ...` line; a second session with note `''` has no Note line. Approving with no code ticked: BAD_REASON_CODE, exits disabled, ledger unchanged. The view shows the codes from `approved.reasonCodes.i` and the note from `approved.note`, and the audit APPROVAL row from the entry payload (R21). Mutations: join with `,` (golden fails); 32 cells (reader fails); a Note line printed for an empty note; the note shown from the input box, not the record (from path fails).

### E6.11 closed payloads for the new and changed types
- VALID gains QUOTE_ADDED and QUOTE_REMOVED fixtures; VALID.APPROVAL and VALID.OVERRIDE take the new shape (L3 a). E6.6 line 704 then appends all eight types, and E6.7 line 714 checks that a `reviewer` key on each non-APPROVAL type is refused, which covers "no free text in QUOTE_ADDED".
- BAD_PAYLOAD, ledger unchanged: QUOTE_ADDED missing quoteHash, extra `supplier`, quoteHash upper case or 63 characters, quoteId `A` or outside the pattern; APPROVAL reasonCodes `[]`, 8, a duplicate, `NOPE`, out of order, a string; note 201, with LF, with a leading space, missing; OTHER with `''`; the old `reasonCode` key present; OVERRIDE reasonCodes `[]`, `['stop']`, a duplicate, the old key. A getter on note never runs. Mutating the passed reasonCodes array after append leaves the stored one unchanged and frozen.
- Tamper: a session with an add and an approval with a note, downloaded; change one note character: BAD_HASH at that line; rehash that line: BAD_PREV at the next line, or HEAD_MISMATCH with the head if it is the last; change a QUOTE_ADDED quoteHash: BAD_HASH.
- One-way door, pinned: a slice 6 shaped APPROVAL line (with `reasonCode`), correctly chained and hashed by node:crypto, gives BAD_PAYLOAD.
- Mutations: no `min` (an empty list accepted); a function rule that stores the raw array (the freeze check fails); the OTHER rule reading the raw array (getter count).

## 9. Frozen cases, floors and pins

| Item | Effect | Weakened? |
| --- | --- | --- |
| DECISION (evals/cases.mjs:66) and E2.4's own decision (line 228) | `reasonCodes: ['LOWEST_LANDED'], note: ''`; every refusal code they expect stays | no |
| E2.16 (line 295) | OVERRIDE_REASON with the one-code list; E2.20 adds the "beside others" case | no |
| E2.17, E2.18 | rename only | no |
| E5.3 (line 505) | `reasonCodes: []` gives BAD_REASON_CODE, same code | no |
| E5.4 | 33-column golden, new goldenHead text; all slice 6 escapes kept | no |
| E5.5 (line 545) | `['LEAD_TIME']`; to add a quote to its replay without breaking the final S2 keyed check (line 569), add U1 and remove it before approving | no; the replay gains two event types |
| E6.3 (lines 649, 651; ledger-golden.mjs:14) | new payload text and a new head literal from node:crypto | no |
| E6.5 (line 680) | shared VALID.APPROVAL changes shape; assertions unchanged | no, but not on the approved list (L3 a) |
| E6.6 (line 704) | iterates VALID, so it also appends the two new types | stronger; not on the list (L3 a) |
| E6.7 (line 710; CASES.md:202) | replace `note` in the extra-field list with `remark` and add `reasonCode`; title becomes "only the reviewer name and the note as free text" | no |
| E7.3 (line 799) | uses DECISION; refused NOT_A_COMPARISON first, so behavior is identical | no; not on the list (L3 a) |
| E7.1 (line 762) | `{}` must still give MISSING_REVIEWER | R7 |
| E5.2 number completeness | holds: runScenario builds a fresh session with no added quote (evals/cases.mjs:454); it would break only if the add pane showed landed numbers (R17) or a test checked a session with added quotes against SCEN.seed | no |
| E5.2 dom.mjs pin (lines 489-490) | no change needed: the fifth tab is a `button` with `data-action` and `value`; the form needs `input` (text, checkbox), `select`, `option`, `label`, `fieldset`, `legend`, `button`, and `id`, `for`, `name`, `value`, `type`, `data-action`, `data-quote`, `aria-describedby`, `autocomplete`, `spellcheck`, `disabled`, all already pinned. Not needed and not to be added without Lakshya: `checked`, `selected`, `placeholder`, `inputmode`, `maxlength`, `required`, `aria-invalid`. inputmode would help phone entry; that is a future ask, not a need | no |
| E5.2 source scans (lines 123, 482-483, 485) | R18; still one `new Date(` in app.js | no |
| Floors | E2 18 to 20, E5 9 to 11, E6 10 to 11, after the audit (spec line 214) | rise only |

Spec text still to edit (approved in Q5 (a), builder may make them): section 3 item 6 (line 18, "a reason code"), section 9 item 7 and a new item 8 (line 85), the "Look:" paragraph note (line 161), the slice 3 "no free text ... only personal data" sentence (line 165).

Proposed spec text for section 11, "Slice 7 reliability decisions" (for Lakshya; I did not edit specs/):
- "parseQuoteForm(fields, { fx }) takes a closed list of string fields (usmcaQualifies a boolean); blank is null, never 0; whole numbers, decimals with at most 6 places (2 for USD freight lines), percents with at most 4 places shifted to a fraction in text; refusals name the field and rule, never the text. Both duty fields blank is no duty rate. A repeated minimum quantity is refused."
- "An add or remove checks clock, cap, form, FX and free slots before its first append. The FX edit is written with old null. A run that fails after the add leaves the add in the log; nothing is rolled back."
- "quoteHash is the SHA-256 of the canonical JSON of the stored quote, id included."
- "approve() refuses a decision key outside reviewer, reasonCodes, note, awardQuoteId, acknowledgedFlags (BAD_DECISION); BAD_NOTE and NOTE_REQUIRED are new codes. APPROVAL.reasonCodes are in REASON_CODES order and OTHER needs a note, in approve() and in the payload check. OVERRIDE.reasonCodes is format only and equals its APPROVAL's."
- The L1 and L2 answers.

## 10. Role checklist

### 10.1 Correctness of the math
No formula changes (src/engine/index.mjs:124-169). Incoterm freight, insurance, customs value with the intlFreightInsuranceInPrice deduction, MPF clamp, HMF ocean only, duty stacking (MFN plus additional, line 149), FX direction (quote currency per USD, line 134), half-up rounding per line, price breaks and pack multiples are as reviewed in slices 0 to 2, and E1, E3 and E7 keep checking them. New arithmetic is only parsing (4.2 to 4.3, shown exact) and the FX direction label (4.4 hand example). Two silent-rounding traps found and closed: three-decimal USD freight (L3 b, 1.005 example) and five-decimal percents (refused). Duty and fee values stay illustrative, "verify with broker".

### 10.2 Edge cases the asserted examples miss
| Input | Expected | New assertion? |
| --- | --- | --- |
| Copy of a seed quote typed through the form | same totals as the seed quote, tie shown | yes, E5.10 steps 1 and 2 |
| DDP typed with duty blank | no INPUT CONFLICT | yes, E2.19 |
| Two price rows with the same min qty | refused at parse | yes, E2.19; the engine-level gap (line 131) is an existing defect for later, needs Lakshya's OK to change validateQuote |
| Half-filled price row | quote abstains, priceBreaks | yes, E2.19 |
| FX typed as USD per unit instead of units per USD | wrong but visible numbers | no; LIMITS.md |
| A scenario that changes fx.CNY after a CNY quote was added | the added quote's numbers move with it (FX is per currency) | no; say so next to the form |
| Remove then re-add the same content | new id, new hash | yes, E5.10 step 4 |
| Run fails after QUOTE_ADDED | error view keeps remove buttons | R3; one view test in E5.10 with a forced error |
| Tab switch while typing | typed values kept | R20; hand pass |
| Emoji with U+FE0F in a note | refused BAD_NOTE | no; LIMITS.md |
| Pre-slice-7 run record with an APPROVAL | BAD_PAYLOAD | yes, E6.11 |

### 10.3 Abstention: places the plan could silently guess, each now a refusal, a flag or NEEDS INPUT
`Number('')` as 0 (R10); a select starting on a real value (empty first option); both-blank duty as an object (R10); a missing form element read as `''` (R9); a missing decision note read as `''` (R8); the old reasonCode translated (R7); extra decimals rounded (4.2, L3 b); a repeated min qty picked by input order (R12); an FX rate guessed or overwritten (1.1 step 4); a tie at rank 1 shown as one winner (R19); a typed row labeled SYNTHETIC (L1); blank validity (VALIDITY UNKNOWN, unchanged); unticked USMCA (duty required, the safe direction).

### 10.4 Provenance
- Added quote values keep the slice 1 field classes (spec line 117): price and terms "from quote", freight and duty rates "user assumption". No new label: E3.4 pins the four values (evals/cases.mjs:336-338). The quote id prefix U says "typed in this session"; docs/export-fields.md should say "quote ids starting with U were typed into the form in this session; A to D are the synthetic seed".
- A new FX rate: INPUT_EDITED `fx.<CODE>`, "user assumption" (line 188).
- The note and the codes: "as typed" and "as chosen" in docs/export-fields.md (line 42 is to be rewritten for the plural).
- The run record carries a hash, not the typed values (item 2); the page and the CSV carry the values. data_label per L1.

## 11. Ideas (at most two)
The slice is already 38 to 44 hours (checkpoint line 105) and Lakshya chose no ideas. None fits now. For later:
1. A "check before add" line under the form showing the engine's sticker per unit in USD for the typed price and FX, so an inverted rate (4.4) is seen before the quote is added. About 2 hours plus an E5 case; it reuses parseQuoteForm and compute. Value: catches the largest silent-input error the form allows.
2. "What would flip the ranking" (break-even FX or duty rate per quote), carried from slice 6: about 4 to 6 hours with an engine function and an E4 case; the number a sourcing lead takes into a negotiation.

## Summary for Lakshya

Verdict: BLOCKED on two calls and one short OK. Everything else is for the builder.

L1. What the CSV calls a row someone typed in.
- (a) data_label stays `SYNTHETIC` on seed rows (A to D) and becomes `USER ENTERED` on added rows (U ids); the summary line for an added quote says the same. Recommended: the file then never calls a typed, possibly real, quote synthetic.
- (b) Keep `SYNTHETIC` on every row and put "for synthetic or test values only" next to the form. Smaller, but the label is only true if people follow the sentence.
- (c) No label change and no sentence. Not recommended.

L2. What "U1 to U8" means.
- (a) Eight adds per session in total; ids U1 to U8 only; after that, reload to start over. Matches the spec text exactly; simplest.
- (b) At most eight added quotes at once; ids keep counting (U9, U10) and are never reused. Recommended: a person who mistypes and removes a few quotes is not locked out; the 10,000-event cap still bounds a session.

L3. One written OK, no design choice: (a) add E6.5, E6.6 and E7.3 to the frozen-change list (they share the VALID and DECISION fixtures; none of their assertions change); (b) USD freight lines take at most 2 decimals instead of 6, because the engine rounds them to cents and a third decimal would be rounded silently.

The builder can fix alone: R1 to R21, the goldens and parser changes written before the writer, the five new cases seen red first, the spec text lines named in item 9, and docs/export-fields.md.

## Builder response (2026-12-19, after audit F3)

| Item | Status | Where |
| --- | --- | --- |
| R1 preflight before the first append | Done. Clock guard, cap, form parse with FX rule, id, quote hash and free slots all run before any append (hash moved ahead of the first append after the audit). | public/session.mjs addQuote, removeQuote |
| R2 FX edit with old null | Done. | public/session.mjs addQuote; E5.10 step 5 |
| R3 error view keeps remove buttons | Done; test added after the audit (E5.10 builds a halted view and expects the U1 remove button). Mutation: removing the add pane from the error view fails E5.10. | public/view.mjs buildView |
| R4 hash over the stored quote, id included | Done. The stored object is a plain copy that is never mutated after the add (not frozen, because the session's working input is not frozen anywhere). | public/session.mjs |
| R5 list min and order, existing lists min 0 | Done. | src/engine/index.mjs list() |
| R6 reasonCodes in REASON_CODES order in the schema; OTHER rule on the cleaned list | Done (rules now receive the cleaned fields). | src/engine/index.mjs SCHEMAS, cleanPayload; E6.11 |
| R7 unknown decision key is BAD_DECISION, missing key falls through | Done. | src/engine/index.mjs approve; E2.20 |
| R8 note undefined is BAD_NOTE | Done. | E2.20 |
| R9 closed form key list; app never sends a silent blank | Engine done; app.js fixed after the audit: a missing box throws instead of reading as an empty string. | public/app.js formFields |
| R10 blank is null; both duty halves blank is dutyRate null | Done. | E2.19 |
| R11 percent by text shift, self-check | Done. Self-check added to E2.19 after the audit: every percent from 0.00 to 100.00 in 0.01 steps (10,001 values) plus 2,000 random four-decimal values up to the engine limit. Deviation: not all 1,000,001 four-decimal values, to keep the harness under its 10 second budget; the auditor ran the full million once with 0 mismatches. | evals/cases.mjs E2.19 |
| R12 repeated minimum quantity refused | Done. | E2.19 |
| R13 session id pattern in the schema | Done. | E6.11 |
| R14 NOT_REMOVABLE, UNKNOWN_QUOTE before any append; add and remove clear the approval | Done. | E5.10 |
| R15 note uses the name rule | Done (nameOk(NOTE_MAX), NOTE_MAX = 200 exported). | src/engine/index.mjs |
| R16 CSV header and goldens from node:crypto | Done. | evals/csv-check.mjs, evals/ledger-golden.mjs |
| R17 add pane shows no landed number | Done; caught by the gate (audit confirmed). | E5.10 |
| R18 no digit or cap in words in view labels | Fixed after the audit: the "eight" and "two hundred" caps now come from session values limits.added and limits.note; the two refusal sentences no longer state a number. | public/view.mjs, public/session.mjs |
| R19 hero names a tie | Done. | E5.10 |
| R20 tab switch keeps a half-typed form | Done by keeping and restoring typed values around the redraw (not by toggling panes without a redraw). Since e955f20 every action redraw does the same. | public/app.js |
| R21 codes by index path; nothing pre-ticked | Paths done (E5.11). Nothing pre-ticked: fixed after audit F4; an action redraw now drops reason and acknowledgement ticks and the award choice, so a new run starts with nothing ticked or chosen. A tab switch on the same run still keeps them. Checked in the browser. | public/app.js act() |

### Decisions L1 to L3 (audit N7)

| Block | Lakshya's answer | What is built |
| --- | --- | --- |
| L1 CSV label for typed quotes | "L1a" | data_label SYNTHETIC on seed rows, USER ENTERED on added rows; the printed summary says the same. |
| L2 meaning of the id range | "L2a", given to the builder's description, which was this review's option (b) shown labeled "(a)". Confirmed on 2026-12-19: "Yes, correct both". | At most 8 added quotes at once; ids count on (U9 and up) and are never reused. Spec section 11 and the decisions log corrected in e261067. |
| L3 written OK | "L3 yes" | E6.5, E6.6 and E7.3 edited for shared fixtures only; USD freight lines take at most 2 decimals. |
