# Reliability review: slice 0

Written by reliability-architect, 2026-12-18. I did every E1 number below by my own arithmetic. I did not use the builder's cross-check script (evals/CASES.md:95). I did not edit src/, specs/, evals/ or data/. Spec changes appear only as proposed text for the builder and Lakshya.

## Verdict (short)
- I agree with every E1 hand-calculated number in evals/CASES.md:26-96 to the cent, and with E4.3's prediction.
- **BLOCKED (1 item): do not freeze the excess MOQ memo value (213.86, evals/CASES.md:41) into an E1 assertion yet.** The "months to consume" rule is not in spec section 5 (specs/landed-cost-comparator-v1.md:45) and the builder made it up. The arithmetic is right, but I do not think the rule is sound (see 2.6). Lakshya picks the rule, it goes into spec section 11, and only then is it asserted.
- READY: the builder can turn E1.1 to E1.5, E1.7, E1.8 into assertions now (totals, units and every line, but not the memo) and fix E1.10.
- Before slice 1 (not blocking slice 0): decide on DAP insurance, NRE in customs value, the in-transit carrying base, and the missing required-field list (sections 1.3 and 1.5).

---

## Section 1. Slice plan review

### 1.1 Plan and output contract
Plan as stated: the harness was seen RED (reviews/audit/slice-0-strict-red.txt:54-56, `Gate: FAIL`, `EXIT=1`), the seed is updated (data/seed.json:16 MPF 34.58 / 670.86, data/seed.json:30 B `intlFreightInsuranceInPrice: 2400`), the E1 hand calcs are written, and assertions come next.

Findings on the plan:
1. **The RED is weak.** All 37 failures say either TODO or "not implemented" (slice-0-strict-red.txt:16-52). That proves the gate can fail. It does not prove the new E1 assertions read the right fields in the right units. Recommendation (idea 1 in 1.7): before committing, run the new E1 assertions against a 20-line fixture engine that returns the hand-calc answer key. It must PASS. Then change one line by 1 cent. It must FAIL. Keep the fixture under evals/ (for example evals/fixtures/), never in src/.
2. **Assert every line, not just the total.** E1.1 to E1.4 should check orderQty, every line's name and cents, totalLanded and unitLanded. Checking only the total lets two errors cancel out (for example insurance too high and carrying too low).
3. **The line list should be fixed.** All 10 lines should always be present, with a 0 amount and a reason where they do not apply ("DDP, supplier includes", "USMCA", "truck, no HMF"). Then E1.4 can show a sourcing lead why D's freight is 0. E2.2 (evals/cases.mjs:42) still works because it sums by prefix.
4. **E1.9** (evals/cases.mjs:29) only checks `> 0`. Since a hand calc exists, tighten it to `11884` cents for A and `0` for C.

Output contract (amounts and totalLanded in integer cents; unitLanded and unitSticker in dollars at 4 decimals; memo in results[id].memo): **safe, with four conditions. No change of shape needed.**
- (a) Compute unit values with integer math. Get ten-thousandths of a dollar by half-up integer division of (totalCents x 100) by Q, then divide by 10000 once at the end. Do not use `toFixed` or `Math.round(total / Q * 10000)` on floats. E1.4 is a real exact-half case: 105857.42 / 400 = 264.64355 exactly (evals/CASES.md:77), so a float path can land on 264.6435 instead of 264.6436.
- (b) Convert dollar inputs to cents at the input boundary with `Math.round(x * 100)`, and rates to millionths with `Math.round(x * 1e6)`. Never truncate: 34.58 x 100 = 3457.9999999999995 in floats.
- (c) Rank on exact cost per unit. Compare totals by cross-multiplying (totalA x Q_B vs totalB x Q_A), not by comparing 4-decimal unit values. Otherwise rounding can create a tie or hide one in E4.5 (evals/cases.mjs:100-102).
- (d) Write the units into the JSDoc contract (src/engine/index.mjs:32 says only `amount`) and have the UI use one formatting helper, so cents never appear on screen as dollars. If Lakshya wants it to be impossible to misread, rename the fields to `amountCents` and `totalLandedCents`. That is cheap now and expensive after slice 1.

### 1.2 Answers to the checkpoint's questions (reviews/checkpoints/slice-0.md:94-98)
1. **E1.10 float** (evals/cases.mjs:30-33). Under the cents contract the current assertion expects 1000 while the engine returns 100000, so it would fail. It also builds its expected value from the engine's own orderQty, which breaks the rule that the engine never computes its own answer key (specs/evals-and-harness.md:20). Replacement:
   `assert.equal(r.results.D.orderQty, 400); assert.equal(nre, 100000);`
   Rule for the engine: compute NRE x Q / amortQty once, then round half-up to the cent. Do not round the per-unit share first. With NRE 1000, amortQty 2400 and Q 400, computing once gives 166.67, but rounding the unit share to 4 decimals first gives 0.4167 x 400 = 166.68.
2. **E3.5 tolerance** (evals/cases.mjs:76). Yes, change it to exact: `assert.equal(sum, r.totalLanded)`, plus `Number.isInteger` on each line and on the total, and a check that no line is named like the memo. Since amounts are now cents, `<= 0.01` already means exact, so this tightens the rule without changing what passes. It also catches a float sneaking in.
3. **E3.1 DDP wording** (evals/CASES.md:111). The wording is stale. The property holds for every Incoterm because every line is 0 or more and the Goods line is the sticker price times Q. Proposed text: "E3.1 Landed unit cost is never below the USD unit price, for every Incoterm including DDP." Make the check exact with `totalLanded >= Goods cents`. The 4-decimal comparison at evals/cases.mjs:73 can be off by about 0.0001 on a CNY quote whose other lines are almost 0.
4. **Convert-once vs E4.2.** They are consistent. FX enters only through G on non-USD quotes (evals/CASES.md:20-21: freight and fees are USD). Everything downstream of G (insurance, duty, MPF, HMF, payment, carrying) changes only for A. B, C and D never touch FX, provided USD is treated as identity and not looked up in `fx`. Spot check at 7.30: A's G = 675000 / 7.30 = 92,465.75, so A moves and the others do not.
5. **E5 slice disagreement.** evals/floors.json:7 says slice 6, spec section 9 says E5 is green at slice 6 (specs/landed-cost-comparator-v1.md:84), and specs/evals-and-harness.md:36 says slice 4. **Slice 6 is right.** Slice 4 is the pipeline and has no page. The banner and DOM checks (E5.1, E5.2) arrive with slice 5, and approval and export (E5.3, E5.4) arrive with slice 6. Proposed spec text for specs/evals-and-harness.md:36: "| E5 | 0 of 6 | 6 of 6 (slice 6) |". This needs Lakshya's OK because it is a specs/ change. Also stale: specs/evals-and-harness.md:3 says "the rest stays Tier 1", and the project is now Tier 2 (PROJECT_MEMORY.md:6).

### 1.3 Math correctness beyond the seeded numbers (spec section 5, as changed by section 11)
- **Rounding order** (specs/landed-cost-comparator-v1.md:92). The hand calcs always build a line from the already-rounded cents of the lines it depends on, and never round in the middle of a line (for example payment terms at evals/CASES.md:37). Section 11 does not say this. Proposed text: "Each line is computed from the rounded cents of the lines it depends on, with no rounding inside a line, then rounded half-up once." Note that the E1 seeds do not test this. I recomputed A with unrounded G and got the same cents on every line.
- **FX direction.** Quote currency per USD, divide (evals/CASES.md:20). Correct. CBP uses its own certified rate for the export date, not the user's rate. Add this to LIMITS.md.
- **Customs value.** CV = G minus intlFreightInsuranceInPrice (specs/landed-cost-comparator-v1.md:93) is correct for CIF, CIP and DAP. Gaps:
  - On a DAP-to-door quote, US inland freight after import is also excluded from value. The field description should say "all freight and insurance after export that is inside the price". Verify with broker.
  - **NRE or tooling paid to a foreign supplier is generally part of the price paid or an assist, and so dutiable** (from general knowledge, UNVERIFIED, verify with broker). Spec section 5 is silent. The seed is not affected because only domestic D has NRE (data/seed.json:40). The generator does put NRE on imports (evals/gen.mjs:18). Under the standing rule (specs/landed-cost-comparator-v1.md:99), Lakshya should decide before slice 1 whether to add the NRE share to CV on non-DDP imports.
- **Duty stacking.** The hand calc applies the summed rate as one line (evals/CASES.md:32). CBP reports Chapter 99 (Section 301) duty as its own line. I recommend two lines, "Duty (MFN)" and "Duty (additional)". For A that is 2,661.97 + 23,767.61 = 26,429.58, the same total, so E1 does not change. It makes E4.3 and the flip readout clearer, and E2.2's prefix sum still works. Whether different additional duties stack is a broker question, so the engine only sums user inputs.
- **MPF.** The clamp is right, and the base CV is right. Missing edge: an entry valued under about 2,500 USD is an informal entry with a different MPF (threshold and fee: verify with broker), so applying the formal-entry minimum there is wrong. Flag it (see 1.4).
- **HMF.** Ocean only, on CV. Correct (research/existing-tools.md:207).
- **Insurance base.** Rate x (G + F) matches the spec (specs/landed-cost-comparator-v1.md:38). In practice many cargo policies insure 110% of the CIF value, and F here includes US destination charges that cargo insurance does not usually cover (verify with broker). No change for v1, but add a LIMITS.md line. **Spec bug:** line 38 charges buyer insurance on DAP, where the seller carries the risk to the named place. Proposed section 11 text: "Insurance is 0 on CIF, CIP, DAP and DDP." This is not in E1, but the generator emits DAP (evals/gen.mjs:8), so decide it before slice 1.
- **In-transit carrying base G + F + D** (specs/landed-cost-comparator-v1.md:44). The spec states it outright, so the hand calcs are right to follow it. But duty is paid at entry, after the goods arrive, so carrying cost on duty during transit overstates cost. For A, the G + F base gives 98,220.42 x 0.20 x 32 / 365 = 1,722.25 instead of 2,185.64. Also, "days paid early" in the payment terms formula has no stated start date, so the deposit can be charged twice for the transit days. Recommendation: ask Lakshya before E1 is frozen. His approved formula stands until he says otherwise, so this does not block.
- **Price breaks and pack.** The order is max(need, MOQ), then round up to the pack multiple, then look up the break (specs/landed-cost-comparator-v1.md:34-35). The hand calcs follow this. Edge: pack rounding can push Q into a higher break (see 1.4).

### 1.4 Edge cases the asserted examples miss
| # | Input | Expected | New asserted example? |
| --- | --- | --- | --- |
| 1 | A with need 950 (pack 50, Q 950) | break 1350 CNY, Goods 950 x 1350 / 7.10 = 180,633.80 | Yes, add to E1.5 as a second assertion (just below the boundary) |
| 2 | A with need 999 | pack rounds to 1000, so 1290 CNY | Yes, inside E1.5 (pack pushes Q into the next break) |
| 3 | Q below the lowest break minQty | NEEDS INPUT: price at this qty, never extrapolate | Yes, E2 candidate |
| 4 | priceBreaks unsorted, or duplicate minQty with different prices | sort; a duplicate is a conflict, so abstain | Duplicates only |
| 5 | CIF quote with intlFreightInsuranceInPrice > G | negative CV, so abstain with a validation flag | Yes |
| 6 | FOB, FCA or EXW quote with intlFreightInsuranceInPrice entered | conflict flag, not deducted silently, show both values | Yes |
| 7 | CIF or FOB with mode truck or air (sea-only Incoterms) | flag mismatch, still cost | No, flag test at slice 2 |
| 8 | CFR, CPT or DPU Incoterm | abstain, unknown Incoterm (common on Asia ocean quotes) | Covered by E2.7 pattern; LIMITS line |
| 9 | CV under the informal entry threshold (verify with broker) | flag "CHECK ENTRY TYPE", do not apply the formal MPF min silently | No, flag |
| 10 | Q larger than nreAmortizationQty | NRE share capped at NRE, or a flag; the spec is silent | Lakshya decides |
| 11 | C with usmcaQualifies unticked | NEEDS INPUT: duty rate (C has no dutyRate, data/seed.json:35) | Yes, cheap and shows abstention |
| 12 | DDP quote with a duty rate entered | conflict flag, duty still 0, both values shown (spec section 12 row 10) | No |
| 13 | A at FX 7.30 | only A changes | Already E4.2 |
| 14 | Exact-half unit value | half-up to 4 decimals using integer math | Already E1.4 (264.64355), keep it |

### 1.5 Abstention: places the engine could silently guess
Spec section 6 (specs/landed-cost-comparator-v1.md:50) lists price, currency, Incoterm, MOQ, lead time and duty rate. These inputs are missing from that list, and each could silently become 0 or a default:
- `mode` blank: HMF silently becomes 0. Must be NEEDS INPUT.
- `transitDays` blank: carrying 0 and LATE RISK understated. NEEDS INPUT.
- `freight.main` or `freight.destination` blank on EXW, FCA or FOB: freight 0. NEEDS INPUT.
- `packMultiple` blank: treated as 1. The hard rule (CLAUDE.md "never a default guess") means NEEDS INPUT, unless Lakshya approves a labeled default in section 11.
- `depositPct` or `daysPaidEarly` blank: payment cost 0. NEEDS INPUT, or an explicit 0 from the quote.
- `nre` > 0 with `nreAmortizationQty` blank: NEEDS INPUT.
- `fx[currency]` missing for a non-USD quote: NEEDS INPUT, never 1.
- `intlFreightInsuranceInPrice` blank on CIF, CIP or DAP: already NEEDS INPUT (section 11).
- `annualQty` blank: the memo shows NEEDS INPUT. The ranking is unaffected.
- `validUntil` blank: EXPIRED cannot be checked, so flag "VALIDITY UNKNOWN".
- LATE RISK uses "quote date" (spec line 52), and the seed has no quote date (data/seed.json:22-40). Either add the field or state in section 11 that the start date is `today` (data/seed.json:3), labeled.
- `usmcaQualifies` absent is treated as false. That is safe, because it makes the duty rate required.

Harness gaps that let a silent guess pass (fix before E3 gates at slice 2):
- evals/cases.mjs:80 skips any quote that has no result (`if (!r) continue`) and uses `?.unitSticker ?? 0`. **An engine that abstains on everything passes all of E3.** Add a coverage check, for example that at least half the generated quotes are ranked.
- evals/gen.mjs never sets `intlFreightInsuranceInPrice`, so under the new rule about 3 of the 7 Incoterms (CIF, CIP, DAP) will abstain and E3 silently covers fewer quotes. The generator should set the field on those Incoterms.

Proposed spec section 6 text: "NEEDS INPUT also applies to: mode, transit days, freight lines required by the Incoterm, pack multiple, deposit % and days paid early, NRE amortization quantity when NRE > 0, FX for a non-USD currency, intlFreightInsuranceInPrice on CIF, CIP or DAP."

### 1.6 Provenance
- `assumptions.fx` has no provenance (data/seed.json:13), while the other assumptions do. Add `"provenance": "user assumption"`.
- Freight values (data/seed.json:25, 30, 35) are the buyer's estimates on FOB and FCA. Labeling them "from quote" would be false. Use "user assumption" unless the supplier quoted them.
- Duty rates are the buyer's classification, not something the supplier quoted. Use "user assumption (illustrative)", not "from quote".
- The MPF provenance string "default (illustrative, verify with broker)" (data/seed.json:16) does not match `PROVENANCE.DEFAULT` (src/engine/index.mjs:10). E3.4 (evals/cases.mjs:75) only checks that the field is truthy, so "unknown" would pass. Make the check require one of the PROVENANCE values, with any extra note in a separate field.
- Computed lines and the derived "months to consume" should carry "computed" plus the formula and input names. `COMPUTED` (src/engine/index.mjs:11) is not one of spec line 47's three labels, so add it to section 11.

### 1.7 Feature ideas that raise reliability (two recommended)
1. **Answer-key wiring check (recommend, slice 0).** A fixture engine returns the CASES.md answer key, so E1 must PASS against it. A copy with one line off by 1 cent must FAIL. Value to the sourcing lead: the golden numbers are proven to be checked in the right units before any engine exists. Cost: about 1 hour. Fits the timebox.
2. **"What would flip the ranking" readout (recommend, slice 5 checkpoint).** For the top two quotes, show the additional duty rate or FX rate at which their ranks swap. Example from my arithmetic (approximate, not for an assertion): A's unit cost rises about 193.47 USD per 1.0 of additional duty rate (95,070.42 x (1 + 0.20 x 32 / 365) / 500). A drops below B's 226.0636 when the additional duty is under about 9.2%. Value to the sourcing lead: very high in a year when tariff layers moved several times (research/existing-tools.md:216), and it is a negotiation number. Cost: about 4 to 6 hours (bisection over the engine, plus one E4 case). It fits Tier 2 at slice 5 and is not a slice 0 item.
Not recommended now: a quote completeness score (abstention already covers it).

---

## Section 2. E1 hand calculation check (evals/CASES.md:14-96)

I worked each line independently. "Agree" means my value matches to the cent, or to 4 decimals for unit values.

### Quote A (evals/CASES.md:26-41)
| Line | My arithmetic | CASES value | Verdict |
| --- | --- | --- | --- |
| Q | max(400, 500) = 500, pack 50 | 500 | Agree |
| Unit sticker | 1350 / 7.10 = 190.140845 | 190.1408 | Agree |
| Goods | 675000 / 7.10 = 95070.422535 | 95,070.42 | Agree (convert-once) |
| Freight | 2600 + 550 | 3,150.00 | Agree |
| Insurance | 0.003 x 98220.42 = 294.66126 | 294.66 | Agree |
| CV | G, FOB | 95,070.42 | Agree |
| Duty | 95070.42 x 0.278 = 26429.57676 (split: 2661.97 + 23767.61) | 26,429.58 | Agree |
| MPF | 95070.42 x 0.003464 = 329.32393 | 329.32 | Agree |
| HMF | 95070.42 x 0.00125 = 118.838025 | 118.84 | Agree |
| Broker | 150 | 150.00 | Agree |
| Payment | 0.30 x 95070.42 x 0.10 x 75 / 365 = 213908.445 / 365 = 586.05053 | 586.05 | Agree |
| Carrying | 124650.00 x 0.20 x 32 / 365 = 797760 / 365 = 2185.64384 | 2,185.64 | Agree (base G+F+D per spec; see 1.3) |
| Total | running sum 98220.42, 98515.08, 124944.66, 125273.98, 125392.82, 125542.82, 126128.87, 128314.51 | 128,314.51 | Agree |
| Unit | 128314.51 / 500 = 256.62902 | 256.6290 | Agree |
| Memo | 100 x 256.62902 x 0.20 x 0.5 / 12 = 213.85752 | 213.86 | Arithmetic agrees. **BLOCKED as an assertion** (2.6) |
| EXCESS MOQ flag | 500 is not > 800 | none | Agree |

### Quote B (evals/CASES.md:43-56)
| Line | My arithmetic | CASES value | Verdict |
| --- | --- | --- | --- |
| Q | max(400, 300) = 400, pack 20 | 400 | Agree |
| Goods | 214 x 400 | 85,600.00 | Agree |
| Freight | destination only | 500.00 | Agree |
| Insurance | CIF | 0.00 | Agree |
| CV | 85600 - 2400 | 83,200.00 | Agree |
| Duty | 83200 x 0.028 | 2,329.60 | Agree |
| MPF | 83200 x 0.003464 = 288.2048 | 288.20 | Agree |
| HMF | 83200 x 0.00125 | 104.00 | Agree |
| Broker | 150 | 150.00 | Agree |
| Carrying | 88429.60 x 0.20 x 30 / 365 = 530577.6 / 365 = 1453.63726 | 1,453.64 | Agree |
| Total | 86100.00, 88429.60, 88717.80, 88821.80, 88971.80, 90425.44 | 90,425.44 | Agree |
| Unit | 90425.44 / 400 = 226.0636 | 226.0636 | Agree |

### Quote C (evals/CASES.md:58-67)
| Line | My arithmetic | CASES value | Verdict |
| --- | --- | --- | --- |
| Q | 400, pack 10 | 400 | Agree |
| Goods | 229 x 400 | 91,600.00 | Agree |
| Freight | 1900 + 250 | 2,150.00 | Agree |
| Insurance | 0.003 x 93750 | 281.25 | Agree |
| Duty, MPF | USMCA (spec line 96; MPF waiver for originating goods UNVERIFIED, verify with broker) | 0.00, 0.00 | Agree |
| HMF | truck | 0.00 | Agree |
| Broker | 150 | 150.00 | Agree |
| Carrying | 93750 x 0.20 x 4 / 365 = 75000 / 365 = 205.47945 | 205.48 | Agree |
| Total | 91600 + 2150 + 281.25 + 150 + 205.48 | 94,386.73 | Agree |
| Unit | 94386.73 / 400 = 235.966825 | 235.9668 | Agree |

### Quote D (evals/CASES.md:69-77)
| Line | My arithmetic | CASES value | Verdict |
| --- | --- | --- | --- |
| Q | 400, pack 1 | 400 | Agree |
| Goods | 262 x 400 | 104,800.00 | Agree |
| Freight, insurance, duty, MPF, HMF, broker | DDP (spec line 97) | 0.00 each | Agree |
| NRE | 6000 x 400 / 2400 | 1,000.00 | Agree |
| Carrying | 104800 x 0.20 / 365 = 57.42466 | 57.42 | Agree |
| Total | 104800 + 1000 + 57.42 | 105,857.42 | Agree |
| Unit | 105857.42 / 400 = 264.64355 exactly, half-up | 264.6436 | Agree. This is an exact-half case, so it must use integer math (1.1 a) |

### Answer key summary (evals/CASES.md:80-85)
Landed ranks B 226.0636 < C 235.9668 < A 256.6290 < D 264.6436, which gives B 1, C 2, A 3, D 4. Sticker ranks A 190.1408 < B 214 < C 229 < D 262, which gives 1, 2, 3, 4. Agree. E4.1 holds: A is 1st on sticker and 3rd on landed.

### Single-element checks (evals/CASES.md:87-96)
| Case | Pure (one change)? | My arithmetic | Verdict |
| --- | --- | --- | --- |
| E1.5 | Yes, only rfq.needQty = 1000 | Q 1000 on the 1000+ break, so 1290; 1290000 / 7.10 = 181690.140845; unit 181.6901 | Agree, 181,690.14. Add need 950 giving 1350 (1.4 row 1) so the case tests both sides of the boundary |
| E1.6 | Yes for the outcome (pack 48 and MOQ 1, two edits, but MOQ 1 only removes MOQ as a factor) | ceil(400 / 48) = 9, so 432 | Agree |
| E1.7 | One input change (price 30) | G 12,000.00, CV 9,600.00, 9600 x 0.003464 = 33.2544, clamp 34.58 | Lands at 34.58, agree. **Not pure in what it tests:** on a G base, 12000 x 0.003464 = 41.57, which is above the min. So the case also tests the CV deduction. Recommend price 20: G 8,000, CV 5,600 gives 19.40, and a G base gives 27.71. Both are below 34.58, so only the clamp is tested. CV is already tested by E1.2's duty line |
| E1.8 | Yes, price 600 | G 240,000.00, CV 237,600.00, 237600 x 0.003464 = 823.0464, clamp 670.86 (a G base gives 831.36, also above) | Agree, and pure |
| E1.9 | Yes | A 118.84, C 0.00 | Agree; tighten the assertion to 11884 and 0 cents |
| E1.10 | Yes | 6000 x 400 / 2400 = 1000.00 = 100000 cents | Agree; replace the assertion (1.2 item 1) |
| E4.3 note | One change (A additional 0) | Duty 2,661.97; carrying 100882.39 x 0.20 x 32 / 365 = 1768.89670, so 1,768.90; total 104,130.16; unit 208.26032 | Agree. Ranking A, B, C, D, agree |

### 2.6 The derived "months to consume" for the memo (BLOCKED for freezing)
The builder's rule (evals/CASES.md:23) is excess / (annual / 12) = 100 / 200 = 0.5 months, with the whole excess held for that time. Problems:
- The extra 100 units cannot start being used until the 400 needed units are used up. That takes 400 / 200 = 2 months.
- Charging the full excess for the whole period ignores that stock draws down over time.

Three defensible rules give very different answers for A (my arithmetic, using exact unit 256.62902):
| Rule | Months | Memo |
| --- | --- | --- |
| (a) Builder: excess / monthly use, full excess held | 0.5 | 213.86 |
| (b) Same, with average stock during the draw-down (half) | 0.25 | 106.93 |
| (c) Incremental: with steady demand, the extra units are bought Q_need / monthly use earlier than needed | 2.0 | 855.43 |

The memo is outside the total and the ranking (specs/landed-cost-comparator-v1.md:98), so no rank moves. But a sourcing lead would read 213.86 as a fact, and the spread between rules is 8 times. My recommendation is (c), because it answers "what does buying the MOQ early cost me". Lakshya decides. Write the rule into section 11, label the months "computed, assumes steady annual demand", and assert it only after that. Two related points:
- Compute the memo from totalLanded cents and Q, not from the rounded 4-decimal unit value.
- The unit landed cost includes per-shipment fixed fees (broker fee), which overstates the true marginal cost of the extra units slightly. Accept this and state it.

---

## Proposed spec text for the builder (needs Lakshya's approval; specs/ is frozen)
1. Section 11: "Each line is computed from the rounded cents of the lines it depends on, no rounding inside a line, then rounded half-up once. Unit values are computed with integer math from total cents and Q. Ranking compares exact cost per unit, not rounded unit values."
2. Section 11: "Excess MOQ memo months = [Lakshya's choice from 2.6]."
3. Section 11: "Insurance is 0 on CIF, CIP, DAP and DDP."
4. Section 6: the NEEDS INPUT list in 1.5.
5. Section 11, decide: NRE share in CV on non-DDP imports (verify with broker); carrying base G + F + D or G + F; the start date for "days paid early"; the start date for LATE RISK.
6. specs/evals-and-harness.md:36, E5 at slice 6. Line 3, Tier 2.
7. evals/CASES.md:111, E3.1 wording (CASES.md is not approved yet, so this is allowed now with Lakshya's OK).

All fee and rate values above are illustrative and must be verified with a broker. I did not check them against current law.

## Builder response (2026-12-18)
- BLOCKED (excess MOQ months rule): resolved. Lakshya chose rule (c); spec section 11 records it; CASES.md step 15 shows 855.43; evals/cases.mjs E1.1 asserts memo 85543 cents (9d2c838).
- 1.1 rec 1 (RED is weak): accepted as a known limit of slice 0; the answer-key fixture (idea 1) gives the positive proof.
- 1.1 rec 2 (assert every line): done, E1.1 to E1.4 assert orderQty, all 10 lines, totalLanded, unitLanded and unitSticker (9d2c838).
- 1.1 rec 3 (fixed list of 10 lines): not forced; assertions accept a missing line as 0 so the engine contract can decide at slice 1. Carried to the slice 1 checkpoint.
- 1.1 rec 4 (E1.9 exact): done, 11884 and 0 cents (9d2c838).
- Output contract conditions (a) to (d): (d) done on branch slice-0-audit-fixes (units written into the src/engine/index.mjs JSDoc). (a) to (c) are engine rules for slice 1, carried to its checkpoint.
- 1.2 answers: E1.10 done (literal 400 and 100000 cents). E3.5 exact, E3.1 wording and E5 slice are outside slice 0; carried to the slice 1 and 2 checkpoints. The evals spec edit needs Lakshya's OK.
- E1.5 both sides of the break and E1.7 price 20: done (CASES.md and cases.mjs, 9d2c838).
- Idea 1 (answer-key fixture): run, not committed. It passed all E1 seeded cases and caught all 40 one-line one-cent changes plus the memo change; the activity-auditor re-ran an independent version. Reason not committed: it duplicates the slice 1 engine's job; it can go in evals/fixtures/ if Lakshya wants it kept.
- Idea 2 (what would flip the ranking): logged for the slice 5 checkpoint, not built.
- Items for slice 1 (DAP insurance, NRE in customs value, carrying base, days paid early start, missing required fields, E3 coverage gap, FX provenance): carried to the slice 1 checkpoint, not decided here.
