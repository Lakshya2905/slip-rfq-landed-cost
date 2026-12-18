# Reliability review: slice 1

Written by reliability-architect, 2026-12-18, before slice 1 code. I did every number below by my own arithmetic (long division and integer cents), not with the builder's cross-check script (evals/CASES.md:143). I did not edit src/, specs/, evals/ or data/. Spec changes appear only as proposed text. All fee and duty rates are the seeded illustrative values; none is claimed as current law (verify with broker).

## Verdict (short)
- I agree with every number in E1.11 to E1.14 (evals/CASES.md:104-139) to the cent and to 4 decimals. I agree with the E4.3 prediction under the slice 1 rules (evals/CASES.md:99). I agree with the checkpoint's Q5 table and the 250.05 overlap figure, and my slice 0 figure of 1,722.25 was wrong: the right value is 1,722.22.
- **BLOCKED (3 items, each small):**
  - **B1. Currency of `intlFreightInsuranceInPrice` and `nre` on a non-USD quote is not defined.** Blocks the evals/gen.mjs fix and E3.7 only. See 1.4.
  - **B2. E1.11 and E1.14 have no hand-calculated memo value, but the golden helper asserts the memo (defaulting to 0).** Blocks those two assertions only. My numbers are ready: 858.15 and 888.94 (section 2).
  - **B3. Provenance by field class has no place in the output contract and misses 7 fields.** Blocks the provenance part of the engine contract (a one-way door per Q1). See 1.5.
- READY: engine math, E1.1 to E1.10, E1.12, E1.13, E1.15 (as worded), all of E4 including E4.3, the floor changes, and data/generate.mjs (with the change in 1.3).
- Must-do in the build (not spec gaps): BigInt for all intermediate products (1.2 item 1), the formula number formatter (1.2 item 3), and the presence list additions (1.6).

---

## Section 1. Slice plan review

### 1.1 Math correctness against standard landed cost practice (spec section 5 as changed by section 11)
- **Incoterms.** EXW origin + main + destination, FOB and FCA main + destination, CIF and CIP destination only, DAP and DDP none (specs/landed-cost-comparator-v1.md:111). Matches who pays what under Incoterms 2020. One unstated case: a freight line entered on a DAP or DDP quote, or an origin line on FOB. Proposed rule in 1.4 row 2.
- **Customs value.** US value is the price paid, excluding international freight and insurance (specs/landed-cost-comparator-v1.md:93, 112). EXW and FOB: CV = G is right, because foreign inland freight the buyer pays separately is not part of the price paid (UNVERIFIED, verify with broker). DAP: the deduction must also cover US inland freight inside the price (slice 0 review 1.3 point, still open in the field description).
- **NRE in CV** (specs/landed-cost-comparator-v1.md:108). Direction is right (tooling paid to a foreign supplier is generally dutiable, as price paid or an assist, UNVERIFIED, verify with broker). Apportioning by the user's amortization quantity is one accepted method in practice; others exist (verify with broker). State it in LIMITS.md.
- **MPF clamp, HMF ocean only, broker fee non-DDP.** Correct as approved. Informal entry not modeled (specs/landed-cost-comparator-v1.md:113), fine with a LIMITS line.
- **Duty stacking.** One line, rates summed, detail split (specs/landed-cost-comparator-v1.md:103). Whether a given Section 232 and 301 layer stack is a broker question; the engine only sums user inputs. Correct for v1.
- **FX direction.** Quote currency per USD, divide (evals/CASES.md:22). Correct. Gap: section 11 says only "dollar inputs convert to cents" (specs/landed-cost-comparator-v1.md:109). It does not say how FX and rates are scaled. The checkpoint default table says rates to millionths (reviews/checkpoints/slice-1.md:86) but section 11 does not. Proposed text: "Rates and FX convert to millionths with Math.round(x * 1e6); quote-currency prices convert to minor units with Math.round(x * 100)."
- **Rounding.** Each line from rounded cents of its inputs, rounded half-up once (specs/landed-cost-comparator-v1.md:109). The hand calcs follow it.
- **Price breaks and pack.** Order: max(need, MOQ), round up to pack, then pick the break. Followed.
- **Domestic non-DDP quote** (for example a Georgia supplier quoting FCA): the engine would charge MPF, HMF and broker fee because every non-DDP quote is treated as an import. No origin-country field exists. Not in the seed; add a LIMITS.md line.

### 1.2 The builder's plan, item by item
1. **Integer-cent math: use BigInt for every intermediate product.** Number is not enough. Payment terms in integer form is G cents x deposit millionths x cost-of-capital millionths x days: 9,507,042 x 300,000 x 100,000 x 75 = about 2.1 x 10^19, above 2^53 (about 9.0 x 10^15). A Number path silently loses cents. Carrying on a 1M USD order (10^8 cents x 200,000 x 365) is about 7.3 x 10^15, at the edge. Rule: BigInt inside, Number only for the final cents and the final 4-decimal value.
2. **Unit values.** unitLanded = (half-up of totalCents x 100 / Q, as an integer of ten-thousandths) / 10000, divided, never multiplied by 0.0001. IEEE division of two exact integers is correctly rounded, so 2566290 / 10000 equals the literal 256.629 that E1.1 asserts (evals/cases.mjs:31).
3. **Formula strings (E1.15).** The asserted literal "95,070.42 x (2.8% + 25%)" (evals/CASES.md:141) is exact and assertable. But a naive rate format is wrong: in JavaScript 0.028 * 100 is 2.8000000000000003. The formatter must work from millionths (28000 / 10000 = 2.8, trailing zeros stripped). Do not use toLocaleString (depends on the Node ICU build); format cents with a hand-written thousands grouping. Rule gaps that are not asserted, so not blocking, but should be pinned in CASES.md before code so the slice 5 screen does not drift:
   - Duty with additional 0: "83,200.00 x (2.8% + 0%)" or "83,200.00 x 2.8%"? Recommend always the parenthesized form, so the shape never changes.
   - A line that does not apply needs non-empty text for E1.15. Recommend the formula equals the note, for example "DDP, supplier includes".
   - The formula never includes "= result".
   - Percent style everywhere. The checkpoint example "0.003 x (95,070.42 + 3,150.00)" (reviews/checkpoints/slice-1.md:108) uses a decimal rate; E1.15 uses percent. Pick percent: "0.3% x (95,070.42 + 3,150.00)".
   - FX shows as typed with 2 decimals ("7.10"), not "7.1".
   - E1.15 asserts one string and "non-empty" for the rest, so a formula of "x" passes. Recommendation (cheap, since the A hand calc exists): assert all 10 A formula strings exactly, written into CASES.md first.
4. **Always 10 lines with note.** Fine with the harness: `amt` sums by prefix (evals/cases.mjs:13), E3.5 sums lines only (evals/cases.mjs:99), the memo is outside `lines`.
5. **Duty detail.** See answer 3 in section 3.
6. **Presence-only validation.** Enough for E1 and E4 with the additions in 1.6.
7. **Ranking 1, 1, 3 by cross-multiplying.** Correct. Totals up to about 10^9 cents x Q up to 10^4 stay under 2^53, but BigInt costs nothing here too. E4.5 (evals/cases.mjs:123-125) only proves equal ranks; it does not prove the skip to 3. Add a small self-check (three quotes, two tied) outside the frozen set.
8. **Floors.** E1 floor 10 to 15 gating, E4 5 gating, E3 6 to 7 not gating (evals/floors.json:3-5). Rising is allowed. Stale spec text to fix with Lakshya's OK: specs/evals-and-harness.md:11 ("4 seeded quotes plus 6 single-element checks"), :13 (E3 6 cases), :32 and :34 (floors 10 and 6).

### 1.3 Generator (data/generate.mjs) and the answer key
- **Byte-identical seed cannot come from JSON.stringify.** data/seed.json uses hand wrapping and number literals that JSON.stringify rewrites: "7.10" becomes 7.1, "0.20" becomes 0.2, "0.0" becomes 0 (data/seed.json:13, 14, 30). A generator that "writes seed.json byte-identical" (reviews/checkpoints/slice-1.md:53) would have to hold the file as a text template, which proves nothing. Section 11 only says seed.json "stays byte-identical" (specs/landed-cost-comparator-v1.md:115), which does not require writing it. Recommendation: the generator does not write seed.json; a check asserts the parsed planted data deep-equals the parsed seed.json. Same proof, no fake.
- **One source of truth for E1 numbers.** The E1 answers in data/answer-key.json must be literals copied from evals/CASES.md, never computed by the engine or by the E3.7 calculator (specs/evals-and-harness.md:20). Add a check that answer-key.json E1 entries equal the frozen literals in evals/cases.mjs:30-37, so the two cannot drift.
- **Where messiness goes.** The plan does not say what file the messy output is or who reads it. seed.json cannot be messy. Recommendation: evals/gen.mjs returns `{ quote, expect }` where expect is "rank" or `{ abstain: [paths] }`; data/generate.mjs imports it and writes those expectations into answer-key.json. One generator owns the random quotes, one file holds the key.
- **Key-unchanged check.** Hash the key after step 2 and again after step 3; run it inside `npm run evals` so a failure shows in the printed output and the exit code, not only in a separate script.
- **seed.json `_note`** (data/seed.json:2) says "Slice 1 replaces this with the generator output". After slice 1 that is false. Changing it is a seed change, so it needs a matching CASES.md line. Low priority, but do not leave a false sentence in a public file at slice 7.

### 1.4 Rules in section 11 vs frozen cases, and gaps the plan misses
Frozen cases checked: E2 (evals/cases.mjs:59-92), E3 (95-108), E4 (111-125).
- **No conflict found** with E2, E3 or E4 under the slice 1 rules. Specifics: E2.4 and E2.10 stay RED because `refuses` rejects NotImplemented (evals/cases.mjs:26); E2.2, E2.3, E2.5, E2.9 stay RED (no flags in slice 1); E2.1, E2.6, E2.7 may pass early and are not counted; E2.8 stays RED (price 0 is present). E3.1, E3.5, E3.6 hold for integer cents. E4.2 works with FX as a plain number (provenance by class).
- **B1 (BLOCKED). Currency of `intlFreightInsuranceInPrice` and `nre`.** Section 11 says CV = G minus intlFreightInsuranceInPrice (specs/landed-cost-comparator-v1.md:93) where G is USD, and labels the field "from quote" (line 104), which implies quote currency. The seed only has it on a USD quote (data/seed.json:30), so E1 cannot tell. evals/gen.mjs emits CNY quotes on every Incoterm (evals/gen.mjs:8-9) and NRE 2000 or 6000 on CNY quotes (evals/gen.mjs:18). 6000 CNY and 6000 USD differ by a factor of 7.1. Engine and E3.7 calculator would each pick a reading. Proposed section 11 text: "intlFreightInsuranceInPrice and nre are in the quote currency. Each converts to USD once with the same FX, rounded half-up to the cent, before it is used. The NRE share is computed from the converted NRE cents." Alternative: "both are in USD" (simpler, but a supplier states both in its own currency). Lakshya picks.
- **NRE cap vs CV order.** Not stated in section 11 line 108. See answer 4.
- **Freight entered but not needed** (DAP or DDP with a freight line, origin on FOB). Not stated. Proposed section 11 text: "A freight line the Incoterm does not need is not added; the Freight line note names the ignored value. Slice 2 adds the conflict flag." Same pattern as the intl rule at line 112.
- **Abstained quotes in `results`.** Not stated. E3 skips missing results (evals/cases.mjs:103). Recommend: no `results` entry for an abstained quote, so no partial number can be shown for it.
- **gen.mjs intl value must keep CV positive.** If it is random, some CIF quotes get CV below 0 and abstain, and E3.7's "must rank" key would be wrong. Recommend intl = freight.main of the same quote in quote currency (bounded, plausible). Note adding RNG draws shifts every later generated quote; fine while E3 is not gating.
- **E3.7 coverage holes.** The generator never sets `usmcaQualifies`, and Q never exceeds nreAmortizationQty (Q at most 1000, amort 2400, evals/gen.mjs:11, 18), so USMCA and the NRE cap are never cross-checked. Add both to the generator.

### 1.5 Provenance (B3, BLOCKED)
- Section 11 (specs/landed-cost-comparator-v1.md:104) assigns labels by field class, and says "derived lines are computed". Every one of the 10 lines is derived (Goods is price x Q / FX). So every line is "computed" and the field-class labels have nowhere to appear. The sourcing lead cannot see that the duty rate and FX are user assumptions, which is the most important label in the tool.
- Missing from the field-class list: transitDays, depositPct, daysPaidEarly, nre, nreAmortizationQty, mode (all "from quote" per the checkpoint, reviews/checkpoints/slice-1.md:33), usmcaQualifies (the user ticks it: "user assumption"), and rfq needQty and annualQty ("user assumption").
- Seed MPF and HMF provenance strings ("default (illustrative, verify with broker)", data/seed.json:16-17) are not a PROVENANCE value (src/engine/index.mjs:10). Map to `default (illustrative)` and put "verify with broker" in the note.
- Proposed section 11 text: "Each line has provenance 'computed' and an `inputs` list of { name, value, provenance } for every input its formula uses, with value in the same units as the formula. Field classes: from quote = price, MOQ, pack, lead time, transit days, mode, Incoterm, currency, deposit %, days paid early, NRE, NRE amortization quantity, intlFreightInsuranceInPrice; user assumption = freight, duty rates, FX, USMCA qualifies, need qty, annual qty; default (illustrative) = fee and rate defaults."
- With `inputs`, the formula string, the note and E3.4 all hang off one list, and E1.15 could later check that the formula is built from `inputs`.

### 1.6 Abstention: places the engine could still silently guess
Required by the approved Q3 (a) list (reviews/checkpoints/slice-1.md:42) but not in section 11 line 106 text, or missing from both. Each must be NEEDS INPUT, never 0 or a default:
| Input | Silent guess if not checked | Needs path |
| --- | --- | --- |
| dutyRate.mfn or dutyRate.additional blank (object present) | additional becomes 0, which is exactly the Section 301 case | `dutyRate.additional` |
| nre blank | NRE 0 | `nre` |
| any assumption blank (carrying, cost of capital, insurance, MPF rate / min / max, HMF on ocean, broker fee on non-DDP) | line 0 on every quote | `assumptions.carryingRateAnnual` and so on |
| rfq.needQty blank | Q becomes NaN | `rfq.needQty` (whole RFQ abstains) |
| mode not one of ocean, air, truck ("sea") | HMF 0 | `mode` (same rule as unknown Incoterm) |
| packMultiple, nreAmortizationQty or FX equal to 0 | division by zero, Infinity | treat a non-positive divisor as missing (a guard, not a flag) |
| a numeric field given as text ("214") | string concatenation | presence means "finite number" |
| annualQty blank | memo 0 | memo null with note (already approved, line 103) |
Note: the golden helper reads the memo with `reduce((a, l) => a + l.amount, 0)` (evals/cases.mjs:22), so a null memo adds as 0 in the assertion. Harmless for the seed; do not reuse that pattern for a memo check.

### 1.7 Edge cases the asserted examples miss
| # | Input | Expected | New asserted example? |
| --- | --- | --- | --- |
| 1 | DAP USD quote, NRE 3,000, amort 200, Q 400 | share 6,000 capped to 3,000; CV adds 3,000 | Yes, small self-check now; E1 candidate later |
| 2 | DAP quote with freight.destination 500 entered | not added, note names it | Yes, self-check, after the rule is written |
| 3 | FOB quote with intlFreightInsuranceInPrice 1,000 | not deducted, CV = G | Yes, self-check (rule is in section 11 line 112) |
| 4 | CIF quote with intl above G | abstain, CV below 0 | Yes, self-check |
| 5 | three quotes, two exactly tied | ranks 1, 1, 3 | Yes, self-check |
| 6 | C with usmcaQualifies false | NEEDS INPUT dutyRate (C has none) | Yes, cheap |
| 7 | A with dutyRate.additional deleted | NEEDS INPUT dutyRate.additional | Yes |
| 8 | CNY CIF quote with intl in CNY | depends on B1 | After B1 |
| 9 | exact-half sticker on CNY | half-up via BigInt | Covered by E3.7 breadth |

---

## Section 2. Check of the new hand calculations (evals/CASES.md:101-143)

### E1.11 EXW (evals/CASES.md:104-112)
| Line | My arithmetic | CASES | Verdict |
| --- | --- | --- | --- |
| Q, Goods | 500; 675,000 / 7.10 = 95,070.4225 | 95,070.42 | Agree |
| Freight | 400 + 2,600 + 550 | 3,550.00 | Agree |
| Insurance | 0.003 x 98,620.42 = 295.86126 | 295.86 | Agree |
| Duty, MPF, HMF, broker | as A | 26,429.58, 329.32, 118.84, 150.00 | Agree |
| Payment | as A | 586.05 | Agree |
| Carrying | 125,050.00 x 0.20 x 32 = 800,320; / 365 = 2,192.6575 | 2,192.66 | Agree |
| Total | 98,620.42; 98,916.28; 125,345.86; 125,675.18; 125,794.02; 125,944.02; 126,530.07; 128,722.73 | 128,722.73 | Agree |
| Unit | 128,722.73 / 500 = 257.44546 | 257.4455 | Agree |
| Sticker | 190.1408 | 190.1408 | Agree |
| Memo | not in CASES.md. 12,872,273 / 150 = 85,815.153 cents | missing | **B2: add 858.15** |
Exercises its rule: yes. An engine that treats EXW like FOB gets freight 3,150 and fails.

### E1.12 CIP (evals/CASES.md:114-121)
| Line | My arithmetic | CASES | Verdict |
| --- | --- | --- | --- |
| Q, Goods | 400; 214 x 400 | 85,600.00 | Agree |
| Freight, insurance | destination 650; CIP 0 | 650.00, 0.00 | Agree |
| CV | 85,600 - 1,800 | 83,800.00 | Agree |
| Duty | 83,800 x 0.035 | 2,933.00 | Agree |
| MPF | 83,800 x 0.003464 = 290.2832 | 290.28 | Agree |
| HMF | 83,800 x 0.00125 | 104.75 | Agree |
| Carrying | 89,183.00 x 0.20 x 30 = 535,098; / 365 = 1,466.0219 | 1,466.02 | Agree |
| Total | 86,250.00; 89,183.00; 89,473.28; 89,578.03; 89,728.03; 91,194.05 | 91,194.05 | Agree |
| Unit | 91,194.05 / 400 = 227.985125 | 227.9851 | Agree |
| Sticker, memo | 214; Q = need so 0 | 214.0000, 0 | Agree |
Exercises its rule: yes. Insurance on CIP would give 258.75; no deduction on CIP would give CV 85,600; requiring main freight would abstain. The MFN change to 3.5% is extra, harmless, and proves the rate is read from the quote.

### E1.13 DAP with NRE (evals/CASES.md:123-131)
| Line | My arithmetic | CASES | Verdict |
| --- | --- | --- | --- |
| Q, Goods | 400; 224 x 400 | 89,600.00 | Agree |
| Freight, insurance | DAP | 0.00, 0.00 | Agree |
| NRE | 3,000 x 400 / 2,400 | 500.00 | Agree (below the cap) |
| CV | 89,600 - 2,900 + 500 | 87,200.00 | Agree |
| Duty | 87,200 x 0.128 | 11,161.60 | Agree |
| MPF | 87,200 x 0.003464 = 302.0608 | 302.06 | Agree |
| HMF | 87,200 x 0.00125 | 109.00 | Agree |
| Carrying | 100,761.60 x 0.20 x 30 = 604,569.6; / 365 = 1,656.3551 | 1,656.36 | Agree |
| Total | 100,761.60; 101,063.66; 101,172.66; 101,322.66; 101,822.66; 103,479.02 | 103,479.02 | Agree |
| Unit | 103,479.02 / 400 = 258.69755 exactly, half-up | 258.6976 | Agree. Second exact-half case, good |
| Sticker, memo | 224; 0 | 224.0000, 0 | Agree |
Exercises its rules: yes, two at once, but the lines separate them. Without NRE in CV: duty 11,097.60, MPF 300.33, HMF 108.38. With insurance charged on DAP: 268.80. It does not test the cap (edge case 1.7 row 1). The case code must delete `freight` entirely ("no freight lines"); if it keeps B's destination 500, the result depends on the unwritten rule in 1.4.

### E1.14 air (evals/CASES.md:133-139)
| Line | My arithmetic | CASES | Verdict |
| --- | --- | --- | --- |
| Q, Goods | 500; 95,070.42 | 95,070.42 | Agree |
| Freight | 9,800 + 300 | 10,100.00 | Agree |
| Insurance | 0.003 x 105,170.42 = 315.51126 | 315.51 | Agree |
| Duty, MPF, broker, payment | as A | 26,429.58, 329.32, 150.00, 586.05 | Agree |
| HMF | air | 0.00 | Agree |
| Carrying | 131,600.00 x 0.20 x 5 = 131,600; / 365 = 360.5479 | 360.55 | Agree |
| Total | 105,170.42; 105,485.93; 131,915.51; 132,244.83; 132,394.83; 132,980.88; 133,341.43 | 133,341.43 | Agree |
| Unit | 133,341.43 / 500 = 266.68286 | 266.6829 | Agree |
| Sticker | 190.1408 | 190.1408 | Agree |
| Memo | not in CASES.md. 13,334,143 / 150 = 88,894.287 cents | missing | **B2: add 888.94** |
Exercises its rule: yes (HMF 0 on air). Recommendation: set incoterm FCA as well. FOB is a sea-only Incoterm, so this golden case bakes in a mode and Incoterm mismatch that slice 2 will flag (slice 0 review 1.4 row 7). FCA uses the same freight lines, so no number changes.

Memo check for B2: for A-based quotes the memo is total x (100 x 0.20 x 2) / (500 x 12) = total / 150. Quote A: 12,831,451 / 150 = 85,543.007, matching 855.43 (evals/CASES.md:43), so the shortcut is right.

### E1.15 formula text (evals/CASES.md:141)
"95,070.42 x (2.8% + 25%)" is exact and unambiguous as a literal. CV 95,070.42 and rates 2.8% and 25% are A's (data/seed.json:25). Assertable exactly, with the formatter caveats in 1.2 item 3.

### E4.3 under the slice 1 rules (evals/CASES.md:99)
A with additional 0: duty 95,070.42 x 0.028 = 2,661.97176, so 2,661.97. Carrying (95,070.42 + 3,150.00 + 2,661.97) = 100,882.39 x 0.20 x 32 = 645,647.296; / 365 = 1,768.8967, so 1,768.90. Total 98,220.42 + 294.66 + 2,661.97 + 329.32 + 118.84 + 150.00 + 586.05 + 1,768.90 = 104,130.16. Unit 208.26032, so 208.2603. Ranking A 208.2603, B 226.0636, C 235.9668, D 264.6436: A, B, C, D. **Holds.** No slice 1 rule touches it (NRE 0, FOB insurance charged, duty detail mfn 2,661.97 and additional 0). The case must set `dutyRate.additional = 0`, not delete it (deleting must abstain, 1.6). Assert ranks A 1, B 2, C 3, D 4 and A's total 10,413,016 cents.

### Case purity
Not required for golden cases (specs/evals-and-harness.md:16 applies to traps). Each of E1.11 to E1.14 still exercises the rule it names, shown above.

---

## Section 3. Answers to the checkpoint questions (reviews/checkpoints/slice-1.md:121-125)

1. **Carrying on G + F for A:** 98,220.42 x 0.20 x 32 = 628,610.688; / 365 = 1,722.2211, so **1,722.22**. The builder is right and my slice 0 figure (1,722.25, reviews/reliability/slice-0.md:49) was wrong. Q5 table: A total 128,314.51 - 2,185.64 + 1,722.22 = 127,851.09, unit 255.70218 so 255.7022. B carrying 86,100 x 0.20 x 30 / 365 = 1,415.3425 so 1,415.34; total 90,387.14; unit 225.96785 exactly, so 225.9679 half-up. Overlap 0.30 x 95,070.42 x 0.10 x 32 / 365 = 250.0482, so 250.05. Option (c) payment, 43 days: 336.0023, so 336.00. **All agree.** Moot for now since Q5 is (a), but correct if revisited.
2. **Presence-only check:** enough to keep NaN and silent zeros out of E1 and E4, because the seed supplies every field. Not enough in general: add the rows in 1.6 (dutyRate subfields, nre, assumptions, needQty, known mode, positive divisors, finite numbers). All of these are presence-level, not slice 2 value checks.
3. **Duty detail (MFN rounded, additional = line minus MFN):** never negative (rounding is monotonic) and always sums. Zero MFN is fine (MFN 0, additional = line). Zero additional is fine (additional 0). It misleads by 1 cent when both fractional parts round down but the sum rounds up. Example: CV 10.16, MFN 2.5%, additional 2.5%: line 0.508 so 0.51, MFN 0.254 so 0.25, additional shown 0.26, while 2.5% of 10.16 rounds to 0.25. Fix in text, not math: the detail note says "additional = Duty line minus MFN part, rounded with the total". For A the split is 2,661.97 + 23,767.61 and matches a separate rounding (23,767.605 rounds half-up to .61), so the seed shows no gap.
4. **NRE cap vs CV:** cap first, then add the capped share to CV. CV must use the same amount the Tooling / NRE line shows; an uncapped share would charge duty on money never paid. Example: USD DAP quote, NRE 3,000, amort 200, Q 400: uncapped 6,000, capped 3,000, CV adds 3,000. Proposed section 11 text: "The NRE share is NRE x Q / amortization quantity, rounded half-up once, then capped at NRE. That capped amount is the Tooling / NRE line and the amount added to customs value."

### E3.7: still useful, and how to keep it independent
Useful, for a narrower reason than it sounds. Two implementations from one spec share any misreading of the spec (B1 is exactly that kind of risk), so E3.7 cannot catch a wrong rule. It does catch implementation faults the E1 seeds miss: float drift, Number overflow (1.2 item 1), wrong Incoterm branch, rounding order, wrong break, FX applied twice. That is the breadth the 14 hand calcs cannot give. Keep it independent:
- Lives in evals/, never imports src/. Add a harness check that fails if the calculator file contains "src/".
- Written from CASES.md conventions with the engine code closed, ideally in a separate session, in a different style (BigInt fractions, one rounding helper).
- Anchored to the hand calcs: it must reproduce E1.1 to E1.14 exactly as a self-test before it is trusted on generated quotes.
- Compares all 10 lines and the unit value, not just the total, so errors cannot cancel.
- A must-rank quote the engine abstains on is a failure, never skipped (unlike evals/cases.mjs:103).
- Covers what the generator currently does not: USMCA, the NRE cap, every Incoterm in both currencies (assert counts in the 200).
- Shown once to fail: run it against an engine with one line off by 1 cent and paste the RED in the slice review.

---

## Section 4. Feature ideas that raise reliability (two recommended)
1. **Formula re-evaluation check (recommend, slice 1 if Lakshya OKs).** The E3.7 calculator parses each formula string and `inputs` list and confirms it reproduces the line's cents. Value: proves the math shown to the sourcing lead is the math that was charged, not just non-empty text. Cost: about 2 hours on top of E3.7. Fits slice 1 because it reuses E3.7.
2. **What would flip the ranking (recommend, slice 5, already logged).** Updated with exact numbers: A beats B when the additional rate falls below about 9.2% (slice 0 estimate, not for assertion). Value: a negotiation number in a year of moving tariff layers. Cost: 4 to 6 hours. Not slice 1.
Not recommended: quote completeness score (abstention covers it); FX sensitivity table (E4.2 covers the behavior; display is slice 5).

## Proposed spec and case text for the builder (needs Lakshya's OK)
1. Section 11: currency of intlFreightInsuranceInPrice and nre (B1, text in 1.4).
2. Section 11: provenance `inputs` list and the complete field classes (B3, text in 1.5).
3. Section 11: NRE cap before CV (answer 4 text).
4. Section 11: freight line not needed is not added, note names it (1.4).
5. Section 11: rates and FX to millionths (1.1).
6. Section 11 line 106: replace "spec section 6 required fields plus the freight lines" with the approved Q3 (a) list plus the 1.6 rows.
7. evals/CASES.md: E1.11 memo 858.15 and E1.14 memo 888.94 (B2); E1.14 incoterm FCA; E1.15 formula grammar and, ideally, all 10 A formula strings.
8. specs/evals-and-harness.md:11, 13, 32, 34: case counts and floors after slice 1.

## Verdict
**BLOCKED** on B1 (E3.7 and the gen.mjs fix), B2 (E1.11 and E1.14 assertions) and B3 (provenance in the output contract). Everything else is READY and can start now. Each blocker clears with one approved line of text; B2 needs no decision, only the two numbers above written into CASES.md.

## Builder response (2026-12-18)

Blocked items:
- B1 (currency of intlFreightInsuranceInPrice and nre): Lakshya chose quote currency, converted once with the goods FX ("Take both"). Spec section 11 records it, plus the conversion rounding rule (deduction and NRE total each converted and rounded on their own; NRE share rounded once from exact values, then capped).
- B2 (missing memos): added to evals/CASES.md. E1.11 memo 858.15, E1.14 memo 888.94, both match this review. Asserted in E1.11 and E1.14.
- B3 (provenance had nowhere to show): Lakshya chose option (a). Every line now carries `inputs: [{ name, value, provenance }]` with the field classes in spec section 11.

Recommendations:
1. BigInt for every intermediate product: done (src/engine/index.mjs, all money and rates are BigInt cents or millionths).
2. Do not rewrite seed.json: done. data/generate.mjs compares the parsed planted data with the parsed seed.json and fails on any difference.
3. Answer key literals: data/answer-key.json is computed by evals/exact.mjs, not by the engine. `npm run evals` runs `node data/generate.mjs --check` first and fails if the key is stale.
4. Rate formatter from millionths, no toLocaleString: done. Only A's Duty formula is asserted exactly (E1.15); all 10 lines on all four quotes must have a non-empty formula. Asserting all 10 of A's strings is not done (not in the approved case wording).
5. E1.14 changed to FCA: done, no number changed.
6. Extra self-checks outside the frozen set (ties 1,1,3, NRE cap, CV below 0, USMCA unticked): partly covered. E4.5 checks equal ranks. The generator now emits USMCA quotes and quotes that hit the NRE cap, and E3.7 compares them to the exact calculator. A CIF quote with customs value below 0 abstains in code but has no case. Not added as cases (frozen set).
7. Stale lines in specs/evals-and-harness.md: still waiting for Lakshya's OK.

Rules the plan missed: NRE cap before customs value, unneeded freight lines ignored with a note, abstained quotes have no results entry, and the extra required fields (each duty rate, needQty, unknown mode, zero divisors) are all in the engine and in spec section 11.

E3.7 independence: evals/exact.mjs was written by a separate agent that was told not to read src/ or evals/cases.mjs. E3.7 fails if exact.mjs imports src/. exact.mjs self-tests against every E1 hand calc. E3.7 compares all 10 lines, total, unit and memo, and a missing result counts as a failure. One-cent mutation runs (scratchpad, not committed) were caught by E1.11, E1.12, E1.13, E1.14, E4.3 and by E3.7 on Goods, HMF, Payment terms and In-transit carrying. An engine that abstains on everything now fails E3.5 and E3.7.

Harness output this session (`npm run evals`, exit 0; full text in reviews/audit/slice-1-evals.txt):

```
Set  Name            Passed  Floor  Baseline  Gating  Status
E1   Golden math     15/15   10     0         no      GREEN
E2   Traps           4/10    10     0         no      RED
E3   Properties      6/7     6      0         no      GREEN
E4   Ranking         5/5     5      0         no      GREEN
E5   UI and exits    0/6     6      0         no      RED
Gate: PASS (0 gating set(s) below floor)
```

E2 passes (E2.1, E2.6, E2.7, E2.8) are early side effects of the presence check and are not counted; E2 stays non-gating until slice 2. `npm run evals:strict` exits 1 (E2 and E5 not built). Floors and gating are raised only after the audit passes.
