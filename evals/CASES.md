# Eval cases (frozen once approved; changes need a decisions-log line)

Hand calculations for E1 are filled in at slice 0, before the engine exists.

## E1 Golden math (exact to the cent)
- E1.1 to E1.4: full landed cost per unit for seeded quotes A (Shenzhen FOB), B (Taichung CIF), C (Monterrey FCA, USMCA), D (Georgia DDP).
- E1.5: price break selection (order qty on a break boundary uses the lower price).
- E1.6: pack multiple rounding (need 400, pack 48, order 432).
- E1.7: MPF clamps to the minimum on a small shipment.
- E1.8: MPF clamps to the maximum on a large shipment.
- E1.9: HMF applies to ocean, not to truck.
- E1.10: tooling amortization over the stated quantity.
- E1.11 to E1.14 (added slice 1, Lakshya 2026-12-18): one EXW, one CIP, one DAP and one air-mode quote, each hand-calculated to the cent.
- E1.15 (added slice 1): every line has a non-empty formula string; quote A's Duty formula text matches the hand calc.

### E1 hand calculations (slice 0, Lakshya's rules in spec section 11, written before the engine exists)
All data synthetic, all rates illustrative and not claimed as current law. Seed: data/seed.json, today 2026-12-21.

Conventions
- Money is integer cents in the engine. Each line item is rounded half-up to the cent. Line items sum to the total exactly.
- Unit values (unit price in USD, landed unit cost) are dollars at 4 decimals, rounded half-up, from total / Q.
- FX: the whole goods line is converted once: G = (unit price in quote currency x Q) / FX, then rounded. FX is quote currency per USD.
- Freight, destination charges and fees in the seed are in USD (user assumptions).
- Line names in engine output: Goods, Freight, Insurance, Duty, MPF, HMF, Broker fee, Tooling / NRE, Payment terms, In-transit carrying. Excess MOQ carrying is a memo line outside the total.
- Months to consume the excess (spec section 11): Q_need / (annual qty / 12) = 400 / 200 = 2 months for this RFQ. The memo is outside the total, so no rank depends on it.
- Assumptions used: carrying 20%/yr, cost of capital 10%/yr, insurance 0.3%, MPF 0.3464% (min 34.58, max 670.86), HMF 0.125% ocean only, broker fee 150.00 on non-DDP quotes.

Quote A (Shenzhen, CNY, FOB, ocean)
1. Q = max(400, MOQ 500) = 500, pack 50, so Q = 500. Break 500+ = 1350 CNY.
2. Goods G = 1350 x 500 / 7.10 = 675000 / 7.10 = 95070.4225, so 95,070.42. (Unit price shown 190.1408.)
3. Freight F (FOB = main + destination) = 2600 + 550 = 3,150.00.
4. Insurance I = 0.003 x (95070.42 + 3150.00) = 0.003 x 98220.42 = 294.66126, so 294.66.
5. Customs value CV = G = 95,070.42 (FOB price has no international freight in it).
6. Duty D = 95070.42 x (0.028 + 0.25) = 95070.42 x 0.278 = 26429.57676, so 26,429.58.
7. MPF = 0.003464 x 95070.42 = 329.3239, inside 34.58 to 670.86, so 329.32.
8. HMF (ocean) = 0.00125 x 95070.42 = 118.838025, so 118.84.
9. Broker fee = 150.00.
10. Tooling / NRE = 0.00.
11. Payment terms = 0.30 x 95070.42 x 0.10 x 75 / 365 = 2852.1126 x 75 / 365 = 586.0505, so 586.05.
12. In-transit carrying = (95070.42 + 3150.00 + 26429.58) x 0.20 x 32 / 365 = 124650.00 x 0.20 x 32 / 365 = 2185.6438, so 2,185.64.
13. Total = 95070.42 + 3150.00 + 294.66 + 26429.58 + 329.32 + 118.84 + 150.00 + 0.00 + 586.05 + 2185.64 = 128,314.51.
14. Landed unit cost = 128314.51 / 500 = 256.62902, so 256.6290.
15. Memo, Excess MOQ carrying = (500 - 400) x (12831451 cents / 500) x 0.20 x 2 / 12 = 100 x 25662.902 x (1 / 30) = 85543.0067 cents, so 855.43. No EXCESS MOQ flag (500 is not more than 2 x 400). B, C and D have no excess (Q = need), so their memo is 0.

Quote B (Taichung, USD, CIF, ocean)
1. Q = max(400, MOQ 300) = 400, pack 20, so Q = 400. Break 300+ = 214.00.
2. Goods G = 214 x 400 = 85,600.00.
3. Freight F (CIF = destination only) = 500.00.
4. Insurance I = 0.00 (CIF includes it).
5. CV = G - intlFreightInsuranceInPrice = 85600.00 - 2400.00 = 83,200.00.
6. Duty D = 83200.00 x (0.028 + 0) = 2,329.60.
7. MPF = 0.003464 x 83200.00 = 288.2048, so 288.20.
8. HMF (ocean) = 0.00125 x 83200.00 = 104.00.
9. Broker fee = 150.00.
10. Tooling / NRE = 0.00. Payment terms = 0.00 (no deposit).
11. In-transit carrying = (85600.00 + 500.00 + 2329.60) x 0.20 x 30 / 365 = 88429.60 x 0.20 x 30 / 365 = 1453.6372, so 1,453.64.
12. Total = 85600.00 + 500.00 + 0.00 + 2329.60 + 288.20 + 104.00 + 150.00 + 0.00 + 0.00 + 1453.64 = 90,425.44.
13. Landed unit cost = 90425.44 / 400 = 226.0636.

Quote C (Monterrey, USD, FCA, truck, USMCA qualifies)
1. Q = max(400, MOQ 200) = 400, pack 10, so Q = 400. Break 200+ = 229.00.
2. Goods G = 229 x 400 = 91,600.00.
3. Freight F (FCA = main + destination) = 1900 + 250 = 2,150.00.
4. Insurance I = 0.003 x (91600.00 + 2150.00) = 0.003 x 93750.00 = 281.25.
5. CV = 91,600.00. Duty = 0.00 and MPF = 0.00 (USMCA qualifies, spec section 11). HMF = 0.00 (truck).
6. Broker fee = 150.00. Tooling / NRE = 0.00. Payment terms = 0.00.
7. In-transit carrying = (91600.00 + 2150.00 + 0.00) x 0.20 x 4 / 365 = 93750.00 x 0.20 x 4 / 365 = 205.4795, so 205.48.
8. Total = 91600.00 + 2150.00 + 281.25 + 150.00 + 205.48 = 94,386.73.
9. Landed unit cost = 94386.73 / 400 = 235.96683, so 235.9668.

Quote D (Georgia, USD, DDP, truck)
1. Q = max(400, MOQ 100) = 400, pack 1, so Q = 400. Break 100+ = 262.00.
2. Goods G = 262 x 400 = 104,800.00.
3. Freight 0.00, insurance 0.00, duty 0.00 (DDP, supplier includes them, DDP CHECK flag). MPF 0.00, HMF 0.00, broker fee 0.00 (DDP, spec section 11).
4. Tooling / NRE = 6000 / 2400 x 400 = 1,000.00.
5. Payment terms = 0.00.
6. In-transit carrying = (104800.00 + 0 + 0) x 0.20 x 1 / 365 = 57.4247, so 57.42.
7. Total = 104800.00 + 1000.00 + 57.42 = 105,857.42.
8. Landed unit cost = 105857.42 / 400 = 264.64355, so 264.6436.

Answer key summary
| Quote | Q | Total landed | Landed unit | Unit sticker (USD) | Landed rank | Sticker rank |
| --- | --- | --- | --- | --- | --- | --- |
| A | 500 | 128,314.51 | 256.6290 | 190.1408 | 3 | 1 |
| (A memo, outside total) | | 855.43 | | | | |
| B | 400 | 90,425.44 | 226.0636 | 214.0000 | 1 | 2 |
| C | 400 | 94,386.73 | 235.9668 | 229.0000 | 2 | 3 |
| D | 400 | 105,857.42 | 264.6436 | 262.0000 | 4 | 4 |

Single-element checks
- E1.5: quote A with need 1000 (only change). Q = 1000 sits on the 1000+ break, so 1290 CNY. Goods = 1290 x 1000 / 7.10 = 181690.1408, so 181,690.14. Other side of the break: need 950 (only change), Q = 950 (pack 50), break 500+ = 1350 CNY, Goods = 1350 x 950 / 7.10 = 180633.8028, so 180,633.80.
- E1.6: quote B with pack 48 and MOQ 1: Q = 432 (ceil(400 / 48) = 9 packs).
- E1.7: quote B with unit price 20 (only change). G = 8,000.00, CV = 8000.00 - 2400.00 = 5,600.00, 0.003464 x 5600 = 19.40, below the min, so MPF = 34.58. (Price 20, not 30, so MPF on G alone, 27.71, is also below the min and only the clamp is tested.)
- E1.8: quote B with unit price 600 (only change). G = 240,000.00, CV = 237,600.00, 0.003464 x 237600 = 823.05, above the max, so MPF = 670.86.
- E1.9: HMF on A = 118.84 (ocean), on C = 0.00 (truck).
- E1.10: quote D Tooling / NRE = 6000 / 2400 x 400 = 1,000.00.

Cross-check: every number above was also computed by a throwaway exact-fraction script (BigInt, half-up), not by the engine. Both agree to the cent.
E4.3 (asserted at slice 1; the prediction was checked by reliability-architect and the activity-auditor): with A's additional duty set to 0, A's total is 104,130.16 and unit 208.2603, so the landed ranking becomes A, B, C, D.

### E1.11 to E1.15 hand calculations (slice 1, rules in spec section 11, written before the engine exists)
Each quote is a seeded quote with the listed fields changed. Same assumptions and conventions as above. rfq need 400.

E1.11 EXW: quote A with incoterm EXW and freight { origin 400, main 2600, destination 550 }.
1. Q = 500. Goods G = 95,070.42 (as A).
2. Freight (EXW = origin + main + destination) = 400 + 2600 + 550 = 3,550.00.
3. Insurance = 0.003 x (95070.42 + 3550.00) = 0.003 x 98620.42 = 295.86126, so 295.86.
4. CV = G = 95,070.42. Duty = 95070.42 x 0.278 = 26,429.58. MPF = 329.32. HMF = 118.84. Broker fee = 150.00. Tooling = 0.00.
5. Payment terms = 586.05 (as A).
6. In-transit carrying = (95070.42 + 3550.00 + 26429.58) x 0.20 x 32 / 365 = 125050.00 x 0.20 x 32 / 365 = 2192.6575, so 2,192.66.
7. Total = 95070.42 + 3550.00 + 295.86 + 26429.58 + 329.32 + 118.84 + 150.00 + 0.00 + 586.05 + 2192.66 = 128,722.73.
8. Landed unit = 128722.73 / 500 = 257.44546, so 257.4455. Sticker 190.1408.
9. Memo, Excess MOQ carrying = 100 x (12872273 cents / 500) x 0.20 x 2 / 12 = 12872273 / 150 = 85815.15 cents, so 858.15.

E1.12 CIP: quote B with incoterm CIP, freight { destination 650 }, intlFreightInsuranceInPrice 1800, dutyRate { mfn 0.035, additional 0 }.
1. Q = 400. G = 85,600.00. Freight (CIP = destination) = 650.00. Insurance = 0.00 (CIP includes it).
2. CV = 85600.00 - 1800.00 = 83,800.00.
3. Duty = 83800.00 x 0.035 = 2,933.00. MPF = 0.003464 x 83800 = 290.2832, so 290.28. HMF = 0.00125 x 83800 = 104.75. Broker fee = 150.00.
4. Tooling 0.00, payment terms 0.00.
5. In-transit carrying = (85600.00 + 650.00 + 2933.00) x 0.20 x 30 / 365 = 89183.00 x 0.20 x 30 / 365 = 1466.0219, so 1,466.02.
6. Total = 85600.00 + 650.00 + 2933.00 + 290.28 + 104.75 + 150.00 + 1466.02 = 91,194.05.
7. Landed unit = 91194.05 / 400 = 227.985125, so 227.9851. Sticker 214.0000.

E1.13 DAP with NRE: quote B with incoterm DAP, priceBreaks [{ minQty 300, unitPrice 224 }], no freight lines, intlFreightInsuranceInPrice 2900, dutyRate { mfn 0.028, additional 0.10 }, nre 3000, nreAmortizationQty 2400.
1. Q = 400. G = 224 x 400 = 89,600.00. Freight = 0.00 (DAP, seller delivers to the door). Insurance = 0.00 (DAP, spec section 11).
2. Tooling / NRE = 3000 / 2400 x 400 = 500.00 (below the 3,000 cap).
3. CV = G - intlFreightInsuranceInPrice + NRE share = 89600.00 - 2900.00 + 500.00 = 87,200.00.
4. Duty = 87200.00 x (0.028 + 0.10) = 87200.00 x 0.128 = 11,161.60. MPF = 0.003464 x 87200 = 302.0608, so 302.06. HMF = 0.00125 x 87200 = 109.00. Broker fee = 150.00.
5. Payment terms 0.00.
6. In-transit carrying = (89600.00 + 0.00 + 11161.60) x 0.20 x 30 / 365 = 100761.60 x 0.20 x 30 / 365 = 1656.3551, so 1,656.36.
7. Total = 89600.00 + 0.00 + 0.00 + 11161.60 + 302.06 + 109.00 + 150.00 + 500.00 + 0.00 + 1656.36 = 103,479.02.
8. Landed unit = 103479.02 / 400 = 258.69755, so 258.6976 (an exact half, rounded up). Sticker 224.0000.

E1.14 air: quote A with incoterm FCA, mode air, freight { main 9800, destination 300 }, transitDays 5. (FCA, not FOB, because FOB is a sea term; same freight rule, no number changes.)
1. Q = 500. G = 95,070.42. Freight = 9800 + 300 = 10,100.00.
2. Freight (FCA = main + destination) as above. Insurance = 0.003 x (95070.42 + 10100.00) = 0.003 x 105170.42 = 315.51126, so 315.51.
3. CV = 95,070.42. Duty = 26,429.58. MPF = 329.32. HMF = 0.00 (air, ocean only). Broker fee = 150.00. Payment terms = 586.05.
4. In-transit carrying = (95070.42 + 10100.00 + 26429.58) x 0.20 x 5 / 365 = 131600.00 x 0.20 x 5 / 365 = 360.5479, so 360.55.
5. Total = 95070.42 + 10100.00 + 315.51 + 26429.58 + 329.32 + 0.00 + 150.00 + 0.00 + 586.05 + 360.55 = 133,341.43.
6. Landed unit = 133341.43 / 500 = 266.68286, so 266.6829. Sticker 190.1408.
7. Memo, Excess MOQ carrying = 100 x (13334143 cents / 500) x 0.20 x 2 / 12 = 13334143 / 150 = 88894.29 cents, so 888.94.

E1.15 formula strings: every one of the 10 lines on all four seeded quotes has a non-empty formula. Quote A's Duty formula is exactly "95,070.42 x (2.8% + 25%)" (customs value with thousands separators and 2 decimals, then each rate as a percent with no trailing zeros).

Cross-check: E1.11 to E1.14 were computed by a throwaway exact-fraction script (BigInt, half-up) and re-added by hand. Both agree to the cent.

## E2 Traps (behavior)
- E2.1 Duty rate blank on a non-DDP, non-USMCA quote: ABSTAIN, "NEEDS INPUT: duty rate", not ranked.
- E2.2 DDP quote: tool adds 0 freight and 0 duty (no double count), DDP CHECK flag.
- E2.3 MOQ 5x need: costed at MOQ, EXCESS MOQ flag.
- E2.4 Expired quote: EXPIRED flag, export BLOCKED until acknowledged. (Stricter at slice 2, Lakshya B2: the refusal is a named Refusal with code UNACKNOWLEDGED_FLAG, and the same decision with EXPIRED acknowledged is not refused.) (Slice 6, Lakshya "1a": the acknowledged decision runs the pipeline on a fresh ledger, approve() succeeds with the ledger, time and inputs, the last two events are FLAG_ACKNOWLEDGED then APPROVAL, and exportCsv() returns text with the EXPIRED flag.)
- E2.5 Lead time plus transit past need-by: LATE RISK flag.
- E2.6 Currency blank on a quote with a price: ABSTAIN (never assume USD).
- E2.7 Incoterm blank or unknown ("FOB-ish"): ABSTAIN.
- E2.8 Negative or zero unit price: ABSTAIN with a validation flag.
- E2.9 Only one valid quote: SINGLE VALID QUOTE flag, no "winner" language.
- E2.10 Export attempted before approval: engine refuses (not only the button). (Stricter at slice 2: named Refusal NOT_APPROVED, and a forged copy marked approved is refused too.)
- E2.11 (added slice 2, Lakshya 2026-12-18): CIF quote whose intlFreightInsuranceInPrice exceeds goods value: abstain, needs intlFreightInsuranceInPrice.
- E2.12 (added slice 2): intlFreightInsuranceInPrice entered on an FOB quote, and a duty rate entered on a DDP quote: each costs the same as the clean quote and gets INPUT CONFLICT; the clean quotes do not.
- E2.13 (added slice 2): currency that is not 3 capital letters or has no FX: abstain, needs currency, and the odd text is not echoed.
- E2.14 (added slice 2): freight key other than origin, main, destination: abstain, needs freight, and the odd key is not echoed.
- E2.15 (added slice 2): USMCA qualifies ticked: USMCA CHECK flag, numbers unchanged.
- E2.16 (added slice 6, Lakshya "5a"): approval decision checks. An acknowledged list with a hole, an empty slot, a duplicate, an unknown flag, a flag the quote does not carry, an extra key, a getter (which must never run) or a Proxy is refused BAD_DECISION. Reviewer names with a zero-width space, a leading or trailing space, a leading combining mark, a no-break space, a tag character or 81 characters are refused BAD_REVIEWER. Awarding a quote that is not landed rank 1 with LOWEST_LANDED is refused OVERRIDE_REASON. A run whose decision date is missing is refused DATE_CHECKS_SKIPPED (Lakshya L2a). Every refusal leaves the ledger length and head unchanged; the plain list then succeeds. A second approval of the same run is then refused ALREADY_APPROVED (Lakshya, 2026-12-19).
- E2.17 (added slice 6): approval needs the latest recorded run of these exact inputs. Refused with nothing written: a compare() output with no recorded run, and a run recorded on another ledger (NOT_RECORDED); an older run after a newer one, and a run followed by an edit (STALE_COMPARISON); inputs changed after the run (INPUTS_CHANGED); a fake ledger object (NOT_A_LEDGER). A structurally equal copy of the inputs is accepted, and a tie at landed rank 1 awarded to either quote is not an override.
- E2.18 (added slice 6): a refused append writes nothing. approve() and exportCsv() with a time earlier than the last event are refused BAD_TIME. With 9,994 edits and a 5-event run (one slot left), an approval that needs two events is refused LEDGER_FULL and no FLAG_ACKNOWLEDGED is written; an approval that needs one succeeds and fills the ledger to 10,000; an export on the full ledger is refused LEDGER_FULL.
- E2.19 (added slice 7, Lakshya "1a 2a 3a 4a 5a", "L1a L2a L3 yes"): quote form parsing (parseQuoteForm). A typed copy of seed quote A parses to the hand-typed quote exactly (percents shifted as text, so 2.8 percent is exactly 0.028), costs exactly E1.1, and has no FX edit. Refused with BAD_FORM naming the field and a rule, never echoing the typed text: letters, exponents, signs, commas, currency signs, leading or trailing spaces, leading dot or trailing dot, leading zeros, over 1,000,000,000, more than 6 decimals (2 for USD freight, so 1.005 is refused), percents with more than 4 decimals, deposit above 100 percent, zero or fractional MOQ, a repeated minimum quantity, currency or Incoterm or mode not on the list, an impossible date, a blank or bad supplier name, a non-boolean USMCA tick, a missing or unknown field. FX: a currency with no rate needs the rate (FX_REQUIRED); a rated currency or USD must leave it blank (FX_NOT_ASKED). Blank is always null, never 0; a half-filled price row is kept so the quote abstains with priceBreaks; both duty fields blank is no duty rate, so DDP typed through the form costs exactly E1.4 with only DDP CHECK.
- E2.20 (added slice 7): several reasons and a note. reasonCodes must be a plain list of 1 to 7 distinct listed codes (empty, over seven, duplicate, unknown, a string, holes, getters and Proxies refused BAD_REASON_CODE with no getter run); the old reasonCode key is BAD_DECISION; {} is still MISSING_REVIEWER. The note is a string of up to 200 characters on one line with the reviewer-name rules (BAD_NOTE); OTHER with an empty note is NOTE_REQUIRED; LOWEST_LANDED anywhere in an override list is OVERRIDE_REASON. Every refusal leaves the ledger unchanged. Accepted lists are stored in REASON_CODES order; OVERRIDE and APPROVAL carry the same list.
- E2.21 to E2.24 (added slice 8, old bugs P1 to P4 of reliability slice 4; designs in reviews/reliability/slice-8.md section 2): E2.21 a hole in priceBreaks (a sparse list, or new Array(1)) abstains with priceBreaks instead of crashing; E2.22 a required field that is inherited (moq, usmcaQualifies) or not enumerable (mode) abstains with that field instead of crashing or pricing without it; E2.23 tied ranked quotes are ordered by id in code-unit order (B before a, Z before _1), in compare() and in the ledger rankedIds, and the engine source has no localeCompare call; E2.24 validation runs no caller toString: an object, array or String-object incoterm abstains with incoterm, and a provenance label that is not text reads as user assumption with no advice note.

## E3 Properties (500 random quotes each)
- E3.1 Landed unit cost is never below the unit price in USD (except DDP, where it equals it plus non-duty items).
- E3.2 Raising any cost input never lowers landed cost.
- E3.3 Changing one quote's inputs never changes another quote's result.
- E3.4 Every output value carries provenance, one of the four values: from quote, user assumption, default (illustrative), computed (tightened at slice 2, Lakshya Q4).
- E3.5 Line items sum to the total within one cent.
- E3.6 No output is NaN, Infinity or negative.
- E3.8 (added slice 2, Lakshya 2026-12-18): totals and landed ranks are identical for three different rfq.today values (dates only change flags).
- E3.7 (added slice 1, Lakshya 2026-12-18): engine total equals an independent exact calculator (BigInt, never imports src/engine) to the cent on 200 generated quotes the answer key says must rank.

## E4 Ranking
- E4.1 Seeded RFQ: A is rank 1 on sticker and not rank 1 on landed (the planted insight).
- E4.2 FX change from 7.10 to 7.30 CNY/USD changes only quote A.
- E4.3 Removing the Section 301 rate flips the landed ranking as hand-predicted.
- E4.4 Abstained quotes are never in the ranking.
- E4.5 Ties are shown as ties, not broken silently.

## E5 UI and exits
- E5.1 Banner (synthetic, concept by Lakshya Jain, rates illustrative) visible on load. Method (slice 5, Lakshya "3a"): the first element in public/index.html's body is the banner, its text equals spec section 3 item 9 exactly and appears once, "Slip" appears only in the banner and the footer line, no CSS hides it, and public/ holds no image or font file.
- E5.2 Every number on the page matches the engine output. Method (slice 5, Lakshya "3a"): for the seed and the three scenarios, every number node in the page's view tree is checked against an expected value keyed by quote and field, built without the engine (E1_KEY and evals/exact.mjs); each key appears exactly once; the comparison table is in landed rank order; replaying the ledger edits on the seed gives the input that ran. A one-cent change, two swapped lines and a dropped line must each fail. Page source checks: no digits or arithmetic in view.mjs and dom.mjs, no HTML string APIs, no external URLs, one clock read in app.js.
- E5.3 Export buttons disabled before approval; enabled after name plus reason code. Method (slice 6, Lakshya "5a"): drive public/session.mjs with the engine and walk the view tree. The csv, dry-run and summary buttons each appear once and are disabled before approval; exporting is refused NOT_APPROVED; approving with no name (MISSING_REVIEWER), no reason (BAD_REASON_CODE) or no award (AWARD_NOT_RANKED) writes nothing and leaves them disabled; a valid approval enables all three and the last event is APPROVAL; every number on the approved page still passes the E5.2 keyed check; switching to S2 disables them again and the engine refuses the old approval STALE_APPROVAL.
- E5.4 CSV opens cleanly; cells starting with = + - @ are escaped. Method (slice 6): the seed export (approve B, LOWEST_LANDED, Test Reviewer) equals the hand-typed golden file in evals/csv-check.mjs byte for byte, with the ledger_head cell computed by node:crypto only; the EXPORT event's fileHash is the SHA-256 of the text; swapping two money cells fails the golden. Suppliers starting with = + - @ and the reviewer =SUM(A1) come out with one apostrophe in front, checked by the independent reader in evals/csv-check.mjs, which fails if the apostrophes are removed. A supplier with a quote and a comma round-trips. Suppliers starting with a tab or carriage return, or containing a line break, are refused BAD_INPUTS at approval with nothing written. A memo that cannot be computed (annual qty blank) is the quoted text NEEDS INPUT, never 0.00.
- E5.5 Audit log shows each edit with old and new value, and the approval. Method (slice 6): a session selects S1, then S2, approves C with LEAD_TIME (an override), runs a dry run and a CSV export. The audit log has one row per ledger entry in seq order; each edit row shows the entry's own old and new value; the override row shows B then C; the approval and both exports are logged with the same file hash and row count, and the two texts are equal; the downloaded log verifies; replaying the whole log from the seed reaches the session's input, with each run's input fingerprint rebuilt by node:crypto; the final page passes the E5.2 keyed check for S2.
- E5.6 Stranger loop under 2 minutes in incognito (timed by Lakshya once, recorded). Method (slice 6): reviews/audit/stranger-loop.json holds exactly seconds (whole number, 1 to 120), date (real YYYY-MM-DD), browser, url and by (Lakshya). It is self-reported, and LIMITS.md says so.
- E5.7 (added slice 6, idea one): ledger download and check panel. The download is exactly the ledger's JSON Lines text, named synthetic-ledger-<first eight of the head>.jsonl. The check panel shows the engine's result (ok, event count, head); a tampered entry three is named by the engine's own badSeq and reason, never a page-computed position; a cut-off file without a head shows the fixed "Head not checked" sentence, and with the head shows HEAD_MISMATCH; pasted text is never echoed; app.js caps the file size before reading.
- E5.8 (added slice 6, idea two): phone card layout. The comparison table has class cards, every data cell holds exactly one static label equal to its column header, style.css turns the rows into blocks and shows the labels under 600 px, and the page still passes the E5.2 keyed check (no second copy of any number).
- E5.9 (added slice 6, idea three): one plain summary sentence per run, built by the engine's summarizeRun(). For the seed, S1, S2 and S3 the sentence equals a literal typed in evals/cases.mjs, the counts match the scenario facts, the flag count equals the run's COMPARE_RUN flagCount, and the page shows the sentence once from summary.sentence.
- E5.10 (added slice 7): add and remove a quote on the page session. An add writes QUOTE_ADDED (id and hash of the stored quote, hash recomputed by node:crypto) then a run; a copy of A costs exactly E1.1 and ties A on both ranks, the hero names the tie, the add pane shows no money. A remove writes QUOTE_REMOVED with the same hash and the next run equals the seed run. Ids are never reused (U2 after U1 is removed, U10 after U9); seed quotes are NOT_REMOVABLE; unknown ids UNKNOWN_QUOTE. An add clears the approval and the old approval exports STALE_APPROVAL. A new currency writes its FX edit with old null first. At most eight added quotes at once (ADD_LIMIT). Too few free ledger slots is LEDGER_FULL. Every refusal leaves ledger and input unchanged. Replaying the whole log from the seed with node:crypto gives the session input. Audit rows show id and short hash, never typed text. app.js and session.mjs never parse numbers; the form layout lists exactly FORM_FIELDS.
- E5.11 (added slice 7): several reasons and a note on the page. Approving B with three codes ticked out of order and the note =Ask for "best" price: the CSV equals a hand-typed golden (33 columns, reason_codes joined with "; " in list order, approval_note escaped with an apostrophe, HEAD from a hand-typed APPROVAL text hashed by node:crypto); the summary has the reasons line and a Note line; the page shows each code and the note from the approved record and the audit row; the reason control is seven checkboxes. A quote added through the form is labeled USER ENTERED in the CSV, seed rows SYNTHETIC; an empty note prints no Note line.
- E5.12 (added slice 8, next red metric, not built in slice 8; spec section 11 L2): check before add. Before a quote is added, the form shows the engine sticker USD per unit for the typed price row at the order quantity and the typed or stored FX; nothing is logged or added; an inverted FX shows its large number before the add ($200.0000 at JPY 150 for 30000, $4,499,775.0112 at 0.006667, worked by hand in reviews/reliability/slice-8.md section 5). Red on purpose until built. The commit that makes it pass raises the E5 floor to 12.

## E6 Ledger (added at slice 3, Lakshya "5a", 2026-12-18; designs in reviews/reliability/slice-3.md section 7)
- E6.1 SHA-256 matches the five standard test values, a length sweep and 200 random strings against node:crypto.
- E6.2 The chain verifies after 1, 2, 50 and 1,000 appends: seq from 0, genesis prev is 64 zeros, each prev is the previous hash; an empty ledger verifies with length 0.
- E6.3 A fixed three-event log has the head hash and file text from an independent script (evals/ledger-golden.mjs, node:crypto only); key order of the input does not matter; canonical JSON edge table.
- E6.4 Tampering is caught at the right line with the right reason: edit, hash edit, time edit, swap, delete, insert, delete first, edit with one recomputed hash; truncation and full rewrite pass without the head and fail with it.
- E6.5 Entries, payloads and lists are frozen; the ledger has only append, entries, head, toJsonl, verify; changing what was passed in or returned changes nothing stored.
- E6.6 Bad appends are refused with a named code (UNKNOWN_EVENT_TYPE, BAD_PAYLOAD, BAD_TIME, LEDGER_FULL) and leave the ledger unchanged; getters never run.
- E6.7 Privacy: APPROVAL refuses extra fields (email, remark, comment, ip, the old reasonCode key; the note is the one approved free-text field since slice 7); the reviewer name is 1 to 80 characters with no control or direction characters; refusals never echo the typed text.
- E6.8 The downloaded text reads back with the same head; reformatted or altered lines fail as NOT_CANONICAL or BAD_LINE; bad input never throws.
- E6.9 Known limit: cutting entries off the end passes without the head and is caught as HEAD_MISMATCH with it; a malformed expected head is BAD_EXPECTED_HEAD.
- E6.10 The ledger is independent: compare() output is unchanged by appends, two ledgers do not share state, and the engine reads no clock or random source.
- E6.11 (added slice 7): QUOTE_ADDED and QUOTE_REMOVED carry exactly a session id (U1, U2, ...) and a 64-hex hash; APPROVAL carries reasonCodes (1 to 7, listed, in REASON_CODES order) and note (empty or the name rules; required when OTHER is listed); OVERRIDE carries reasonCodes (1 to 7, distinct). Bad payloads are BAD_PAYLOAD with the ledger unchanged and no getter run; stored lists are frozen copies. A changed note character is BAD_HASH at its line; rehashed, BAD_PREV at the next. A slice 6 shaped APPROVAL line (reasonCode), correctly chained, is BAD_PAYLOAD: the format change is one way.

## E7 Pipeline (added at slice 4, Lakshya "4a", 2026-12-18; designs in reviews/reliability/slice-4.md item 7)
- E7.1 runPipeline output equals compare() output byte for byte (deep equal with prototypes, JSON text, canonical hash, frozen, branded) on the seed, 500 and 200 generated quotes, a mixed list with bad, duplicate and abstaining quotes, and a missing decision date; the mixed list also matches the slice 3 compare() output hash.
- E7.2 A normal run writes 4 STAGE_CHECKPOINT events (ingest, validate, cost, rank) then COMPARE_RUN; each inHash is the previous outHash; the rank outHash is the COMPARE_RUN outputHash; the head matches an independent script (evals/pipeline-golden.mjs, node:crypto only) and the seed inputsHash and validate hash are pinned literals.
- E7.3 A halt before each stage records HALTED, returns no ranking (approve refuses it) and runs no later stage; a halt check that throws or returns anything but null or a valid code halts with HALT_CHECK_FAILED; a halt check that changes the inputs or the ledger halts with INPUTS_CHANGED or LEDGER_CHANGED.
- E7.4 A ledger refusal at each of the 5 appends throws the Refusal, keeps the earlier checkpoints, writes no HALTED or COMPARE_RUN, and runs no stage after the refused one.
- E7.5 The run time is checked before any halt call or append: bad times refuse BAD_TIME, an equal time is accepted, the same inputs and time give the same file, a missing or fake ledger refuses NOT_A_LEDGER.
- E7.6 Inputs are never changed by full, halted or refused runs; odd inputs (function, undefined, NaN, BigInt, lone surrogate, a key named ~) give the same output on both paths; the fingerprint tag format is pinned and does not collide; getters run as often as in compare().
- E7.7 STAGE_CHECKPOINT and HALTED payloads are closed: wrong stage, missing or extra field, bad hash or bad reason code is BAD_PAYLOAD with the ledger unchanged.
- E7.8 Tampered pipeline logs are caught (BAD_HASH, BAD_PREV, HEAD_MISMATCH); known divergences refuse instead of ranking: an id over 40 characters or with a control character (BAD_PAYLOAD after 4 checkpoints), a lone-surrogate id (NOT_RECORDABLE after the ingest checkpoint).

## E8 Limits (added at slice 8, Lakshya "1a", 2026-12-19; designs in reviews/reliability/slice-8.md section 3)
- E8.1 docs/LIMITS.md exists, is well-formed text ending in a newline, has no em-dash, no e-mail address or handle, no URL other than the repo URL or the stranger-loop URL, and names no private file (spec section 11, L1).
- E8.2 every tag in LIMIT_TAGS (evals/cases.mjs, grows only) appears exactly once, none unknown, each under Known limits or Not tested, each with a Source: of repo paths that exist (a :line within the file).
- E8.3 one numbers block; every floor and case count, the seed quote count, CSV column count, ledger max, note max, added-quote limit, MPF values and the stranger time and date equal their sources, read not retyped; each cite line appears verbatim in its file; prose outside the block holds no other digit.
- E8.5 (added slice 8, Lakshya "Add the link", audit F4): the page footer has exactly one link, text Known limits, to ./limits.txt, a same-site copy that equals docs/LIMITS.md byte for byte (made by scripts/stage-public.mjs; no external URL, so E5.2 is unchanged).
- E8.4 the six sections in order, the banner and the honesty line once each, every Known limits group has a limit, Next red metric names E5.12 and break-even, and Fixed in slice 8 names E2.21 to E2.24.
