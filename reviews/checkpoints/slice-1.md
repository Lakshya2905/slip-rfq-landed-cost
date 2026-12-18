# Checkpoint: slice 1

Written by build-interviewer, 2026-12-18. Status: waiting for Lakshya (section 5). The builder does not start any MUST ANSWER item until the Answers section at the bottom is filled in.

Read for this checkpoint: CLAUDE.md, PROJECT_MEMORY.md, spec sections 5, 6, 8, 9, 11, 12, specs/evals-and-harness.md, evals/CASES.md, evals/cases.mjs, evals/gen.mjs, evals/floors.json, data/seed.json, src/engine/index.mjs, research/existing-tools.md (landed cost sections), and the slice 0 reliability, security and audit reviews (including the Builder response and the audit's non-blocking items).

Standing rule used throughout: when the spec is silent, follow real US customs practice. Every customs or trade statement below that I did not verify against a source in this session is marked UNVERIFIED and gets "verify with a customs broker".

## 1. What this slice will build (confirm this is what you want)
Slice 1 builds the engine math in src/engine (spec section 5 as changed by section 11): order quantity, price break, FX once on the goods line, freight by Incoterm, insurance, customs value, duty, MPF, HMF, broker fee, tooling, payment terms and carrying cost, all in integer cents, with a provenance label on every value and a fixed list of 10 line items plus the excess MOQ memo. It also builds the synthetic data generator (data/generate.mjs) that plants the four seeded quotes and their expected outcomes (the answer key) before any messiness is added, and fixes the random generator in evals/gen.mjs so E3 can no longer pass by abstaining on everything. E1 (10 cases) and E4 (5 cases) must go green and their floors become gating; E2 and E3 stay for slice 2, and the only validation in slice 1 is a presence check that makes a quote with a missing required input abstain, because E4.4 already needs that.

## 2. Questions for Lakshya (5, most important first)

### Q1. MUST ANSWER: the output contract (public field names and shapes)
- Question: Which names and shapes does `compare()` return? Slice 1 fixes them, and slices 2 to 6, the UI and the CSV are all built on them.
- Why it matters: This is a one-way door. The frozen assertions in evals/cases.mjs already read `amount`, `totalLanded`, `unitLanded`, `unitSticker`, `orderQty`, `lines[].name`, `memo`, `abstained[].needs`, `flags[id]`, `flags._rfq`, `ranked[].landedRank`. Renaming any of them means editing the frozen cases.
- Proposed contract (all four points are in the options below):
  1. Money: `amount` and `totalLanded` are integer cents; `unitLanded` and `unitSticker` are dollars at 4 decimals (already in the JSDoc). `unitSticker` is documented on `ranked[]` entries, which fixes the JSDoc nit from the audit.
  2. Lines: always exactly 10 lines in this order: Goods, Freight, Insurance, Duty, MPF, HMF, Broker fee, Tooling / NRE, Payment terms, In-transit carrying. A line that does not apply has `amount: 0` and a `note` with the reason ("DDP, supplier includes", "USMCA, MPF waived", "truck, no HMF"). Each line has `provenance` (one of the 4 values in `PROVENANCE`) and a `note`.
  3. Duty: one line named "Duty", rounded once, with a `detail` of { mfn, additional } cents where the additional part is the line minus the MFN part, so the parts always add up. (Rounding two separate duty lines can differ by 1 cent from one rounding of the sum, which would not match the frozen A total in other inputs.)
  4. Memo: `memo` holds the "Excess MOQ carrying" line, always present. When `annualQty` is blank its `amount` is `null` with note "NEEDS INPUT: annualQty" (never a silent 0). Abstained quotes list `needs` as quote field paths (`dutyRate`, `currency`, `incoterm`, `freight.main`), which is what E2.1, E2.6 and E2.7 already expect.
- Options:
  - (a) Keep the names above. Units live in the JSDoc and one formatting helper in the engine, so UI code never prints cents as dollars. CSV column names are chosen separately at slice 6 (for example `amount_usd`).
  - (b) Rename to `amountCents` and `totalLandedCents` now (reliability's option 1.1 d). Safer to misread-proof, but it edits about 15 frozen assertions and needs your OK.
  - (c) Split Duty into "Duty (MFN)" and "Duty (additional)" as two lines (11 lines in total). Clearer on screen, but it changes the line count and the frozen rounding story.
- Recommendation: (a). The frozen cases already agree with it, the prefix match in the harness copes with a later split, and the slice 5 screen can show `detail` without another contract change.

### Q2. MUST ANSWER: do the seed and input shapes change? (fx provenance, freight and duty labels, quote date)
- Question: Slice 0 reliability asked for FX provenance (seed has none), honest labels on freight and duty rates (they are the buyer's estimates, not "from quote"), and a date for LATE RISK (spec says "quote date", seed has none). Do we add fields to data/seed.json, or have the engine assign labels by field type?
- Why it matters: Seed shape is public, feeds the CSV later, and any seed change needs a matching CASES.md update. Also a trap: evals/cases.mjs E4.2 sets `assumptions.fx.CNY = 7.30` as a plain number, so wrapping FX as `{ value, provenance }` would break a frozen case.
- Real practice: lead time is counted from the day the purchase order is placed, not from the day a supplier sent a quote (commercial practice, UNVERIFIED as a rule, not a customs item). So "today" (the decision date, `today` in the seed) is the honest start for LATE RISK, and a quote date mainly tells you whether the quote is stale, which EXPIRED already covers.
- Options:
  - (a) No seed shape change. The engine labels by field class: price breaks, MOQ, pack, lead time, transit, deposit, NRE are "from quote"; freight, duty rates and FX are "user assumption"; the assumptions block keeps its own labels. LATE RISK starts from `today`, labeled. Seed stays byte-identical, so regenerating it must give the same file.
  - (b) Add per-value provenance objects to the seed. More explicit, but breaks E4.2 as written and needs a CASES.md and cases.mjs edit.
  - (c) (a) plus a new per-quote `quoteDate` field for LATE RISK as the spec words it.
- Recommendation: (a). Record "LATE RISK starts from today, not a quote date" as a section 11 deviation (the spec text says quote date). When the UI lets a user edit a quote value in slice 5, an edited value takes the label "user assumption" there, so no seed field is needed now. Provenance labels must be one of the 4 `PROVENANCE` values; "illustrative" goes in a separate `note`, not in the label (reliability 1.6).

### Q3. MUST ANSWER: how much validation does slice 1 include (E4.4 forces some)
- Question: E4.4 blanks a quote's currency and expects it abstained and never ranked, and E4 is slice 1. Spec section 9 puts validation in slice 2. Where is the line?
- Why it matters: It decides what `compare()` does with a bad quote while E2 is still red, and whether E2 cases go green by accident. Saying "E2 passes" before slice 2 would break the rule that nothing passes without the harness output.
- Options:
  - (a) Presence check only. A small internal function lists missing required inputs: price at the order quantity (no extrapolation below the lowest break), currency, incoterm (one of the 7 known; "FOB-ish" is unknown), mode, MOQ, pack multiple, lead time, transit days, the freight lines the Incoterm needs, duty rate unless DDP or USMCA, deposit % and days paid early, NRE amortization quantity when NRE is above 0, FX for a non-USD currency, `intlFreightInsuranceInPrice` on CIF, CIP and DAP (reliability 1.5 list plus spec section 6). A quote that fails it goes to `abstained` with `needs`. No flags are computed in slice 1 (`flags` is present with empty arrays), no value checks beyond "unknown Incoterm" and "no price at this quantity", no RankableQuote type. Slice 2 replaces it with `validateQuote`, the structural type, value checks (E2.8) and every section 6 flag.
  - (b) Check only currency, enough for E4.4. Smallest, but the engine would still compute NaN or a guessed 0 on other blanks, which the hard rules forbid.
  - (c) Build full validation now. That is slice 2 and mixes two slices.
- Recommendation: (a). A few E2 cases (E2.1, E2.6, E2.7 and probably E2.8) may go green as a side effect. The slice review will say so, E2 stays non-gating, and the floor does not rise until slice 2. This choice is reversible, so I will proceed with (a) unless you say otherwise. It is listed here (and not in the table) because it changes what the harness prints.

### Q4. MUST ANSWER: the generator, "answer key before messiness", and whether seed.json becomes generator output
- Question: Where does the generator live, what does "answer key written before messiness" mean in code, and is data/seed.json regenerated by it?
- Why it matters: seed.json is a frozen path (changes need a matching CASES.md update) and the answer key file would be a new public data shape. The spec says `data/generate`; the repo already has evals/gen.mjs, which only makes random quotes for E3.
- What the key means concretely (proposal): `data/generate.mjs` runs in three fixed steps. Step 1, plant: a plain table of the clean truth (the four quotes, the planted insight that A has the lowest sticker price and is not the cheapest landed). Step 2, key: write `data/answer-key.json` before any defect exists. For the seeded RFQ the key is the hand calculation in evals/CASES.md as data (cents, units, ranks, memo). For generated quotes the key states the expected outcome: "rank this one" or "abstain, needs X". Step 3, mess: a function adds defects (blank a field, expire a quote, change FX) and records which key entry each defect belongs to; it can never edit the key. A test fails if the key file changes after step 3 runs, and one check fails an engine that abstains on a clean quote (the E3 gap reliability found at evals/cases.mjs:103).
- The engine never computes its own key. Exact cents on generated quotes are not part of this slice (E1 covers the seed). See Idea 3 for a second, independent exact calculator.
- Options:
  - (a) `data/generate.mjs` writes `data/seed.json` and `data/answer-key.json`. Seed output must be byte-identical to today's file, so no CASES.md edit is needed and a test proves it. evals/gen.mjs stays for E3 random quotes and is fixed (set `intlFreightInsuranceInPrice` on CIF, CIP, DAP; add the coverage check; EXW gets an `origin` freight value or abstains).
  - (b) Generator only makes random RFQs; seed.json and its key stay hand-written. Smallest, but then spec section 12 row 5 ("generator knows the truth it plants") is only half true.
  - (c) Merge everything into evals/gen.mjs. Fewer files, but the spec path `data/generate` is not met.
- Recommendation: (a). No dependencies, no network, output deterministic (same seed, same files).

### Q5. MUST ANSWER: in-transit carrying base, and what "days paid early" counts from
- Question: Spec section 5 charges in-transit carrying on G + F + D. Do we keep that, or charge it on G + F only, because duty is paid after the goods arrive? And what does "days paid early" mean in the payment terms line?
- Why it matters: Changing the base changes E1.1 and E1.2 (the hand calcs are not frozen as approved yet, CASES.md is still DRAFT). The approved formula stands unless you say otherwise.
- Real practice: US duty is paid at entry, not while the goods are at sea. Entry and payment normally come around arrival, and a broker can use a monthly statement that defers payment further (timing UNVERIFIED, verify with broker). So duty barely sits in transit, and G + F + D overstates carrying a little. On the other side, the buyer does carry the duty money from payment until the part is used, but that is a different, later period that this formula does not model.
- My arithmetic for the alternative (G + F only), not yet checked by an independent script:

| Quote | Carrying now (G+F+D) | Carrying if G+F | Total now | Total if G+F | Unit now | Unit if G+F |
| --- | --- | --- | --- | --- | --- | --- |
| A | 2,185.64 | 1,722.22 | 128,314.51 | 127,851.09 | 256.6290 | 255.7022 |
| B | 1,453.64 | 1,415.34 | 90,425.44 | 90,387.14 | 226.0636 | 225.9679 |
| C, D | unchanged (C has no duty, D is DDP) | | | | | |

  The landed order stays B, C, A, D either way. Note: reliability's slice 0 review quoted 1,722.25 for A; I get 1,722.22 (98,220.42 x 0.20 x 32 / 365 = 1,722.2211). The builder must recompute before asserting anything. The B alternative unit, 225.96785, is another exact half (rounds half-up to 225.9679), so it needs integer math too.
- "Days paid early" start date: the spec gives no start. The seed uses 75 days for A's 30% deposit, longer than A's 32-day transit, so part of the deposit period is also charged by the carrying line (the deposit portion for the 32 transit days: about 0.30 x 95,070.42 x 0.10 x 32 / 365 = 250.05, my arithmetic). That overlap is a double charge of the capital part.
- Options:
  - (a) Keep the approved formula (G + F + D). Define "days paid early" in the UI and LIMITS.md as "days before the goods arrive that the deposit leaves the bank". State the known overlap and the duty-timing overstatement as limits. No E1 number moves.
  - (b) Switch to G + F. E1.1 and E1.2 change to the table values; the overlap stays as a limit.
  - (c) Switch to G + F and also charge the deposit only for days before shipment (days paid early minus transit days when positive). Most accurate, changes the payment line (A: 586.05 down to about 336.00 by my arithmetic, UNVERIFIED), and it is a new rule to hand-calculate.
- Recommendation: (a). It is the formula you approved, it keeps the frozen numbers, and the limit is written down. If you pick (b) or (c), the hand calcs in CASES.md change first, then reliability re-checks, then code.

### Reversible defaults (proceeding with these unless you say otherwise)

| Item | Default | What real US practice says (UNVERIFIED unless noted) | Why reversible |
| --- | --- | --- | --- |
| DAP insurance | Insurance is 0 on CIF, CIP, DAP and DDP. Spec section 5 charges DAP; this is a spec correction to record in section 11. | Under DAP the seller carries the goods and the risk to the named place, so the buyer has no transit cargo risk to insure. Incoterms 2020 text not fetched here. | No seeded quote is DAP, so no E1 or E4 number moves |
| NRE in customs value | On non-DDP imports, add the NRE share line to customs value (so it also lifts duty, MPF, HMF). | Tooling or NRE paid to a foreign supplier, in or outside the price, is generally part of the dutiable value (price paid, or an assist if the buyer supplies the tooling). Source not fetched. Verify with broker. | Only the generator quotes carry NRE on imports; seed D is DDP |
| NRE share cap | The NRE share never exceeds the NRE total (when Q is above the amortization quantity). | Tooling is paid for once; charging more than its cost makes no sense. Spec is silent. | One clamp, one E1 edge case |
| Rounding order | Each line is computed from the rounded cents of the lines it depends on, with no rounding inside a line, then rounded half-up once (reliability proposed text, matches the hand calcs). Record in section 11. | Not a customs rule; an arithmetic convention so a person can re-add by hand | Seed numbers do not change |
| Integer math | Unit values (4 decimals) come from total cents and Q with integer half-up division; dollar inputs convert to cents with `Math.round(x * 100)`, rates to millionths. | Not applicable | Internal. Needed for the exact-half cases D (264.64355) and B in Q5 |
| Ranking | Rank by cross-multiplying total cents and Q (exact cost per unit), not by the rounded 4-decimal values. Sticker rank uses the exact USD unit price at the order quantity's break. | Not applicable | Internal |
| Ties (E4.5) | Equal exact cost gets the same rank and the next rank is skipped (1, 1, 3). Never broken silently by input order. | Not applicable | One line in the ranker; the frozen E4.5 only needs equal ranks |
| Excess memo | Memo amount is rounded half-up once from total cents (rule (c), already approved), `null` plus note when `annualQty` is blank. | Not applicable | Already in section 11 |
| EXW freight | EXW needs `freight.origin`, `freight.main`, `freight.destination`; any blank means NEEDS INPUT. FOB and FCA need main and destination. CIF, CIP need destination. DAP and DDP need none. | Origin handling is the buyer's cost under EXW, loading is not included in the price | No seeded quote is EXW |
| Customs value deduction | `intlFreightInsuranceInPrice` is deducted only on CIF, CIP, DAP. If it is entered on EXW, FCA or FOB it is not deducted and no silent fix happens (the conflict flag is slice 2). A result below 0 makes the quote abstain. | Customs value excludes freight and insurance after export that are inside the price | Slice 2 adds the flag |
| MPF clamp and entry type | Apply the MPF min and max as already approved. The "informal entry" case (low value shipments) is not modeled; a CHECK ENTRY TYPE flag is a slice 2 candidate. | A small entry (about 2,500 USD in value, threshold UNVERIFIED) can be an informal entry with different handling. | Flag only; no E1 case is that small (E1.7 is 5,600 USD customs value) |
| Broker fee | Applies to non-DDP quotes, including USMCA quote C (already approved) | Importer of record pays a broker; DDP supplier clears customs | Already in section 11 |
| Generator files | data/generate.mjs and data/answer-key.json (Q4 option a); evals/gen.mjs stays for E3 randoms. | Not applicable | Location only |
| E3 edits | The E3.5 exact-sum and E3.1 wording changes from reliability stay in slice 2 with E3's floor, not slice 1. Only the coverage fix lands now. | Not applicable | E3 is not gating until slice 2 |
| Floors | In slice 1 only E1 and E4 flip `gating: true`; no floor value changes. | Not applicable | Floors rise, never lower |
| Spec text edits | Section 11 gets one line for each default above and each answer here. The stale lines in specs/evals-and-harness.md (Tier 1 wording, E5 at slice 4 vs 6) are not needed by slice 1 and still wait for your OK. | Not applicable | specs/ changes need your approval anyway |

## 3. Ideas (3 maximum, none will be built unasked)

### Idea 1. Three more hand-calculated checks for the Incoterms the seed never uses
- The idea: add hand calculations for one EXW quote (origin handling plus main plus destination), one CIP quote (insurance 0, customs value deducts freight and insurance) and one DAP quote (insurance 0 per the default above), plus an air-mode quote (no HMF). These become E1.11 to E1.14.
- Evidence it fits his flow: spec section 5 lists seven Incoterms and the generator emits all seven, but the four seeded quotes only exercise FOB, CIF, FCA and DDP. The public job posting (PROJECT_MEMORY.md, Research) asks for international supplier and import experience, so a sourcing lead can plausibly send an EXW or DAP quote next. Also research/existing-tools.md section 2 item 1 (customs value on CIF and DAP).
- Cost: about 2 hours (hand calcs, reliability check, four assertions).
- Eval case it needs: new E1.11 to E1.14. Adding to a frozen set needs your OK, and the E1 floor would rise from 10 to 14.

### Idea 2. A formula string next to every line ("0.003 x (95,070.42 + 3,150.00)")
- The idea: each line carries `formula` text built by the engine from the same integers, so the page can show the math line by line without any number being typed by hand.
- Evidence: PROJECT_MEMORY.md says the artifact's point is "every line of the math visible"; research/existing-tools.md section 1b (Zonos Landed Cost) names "show the rate formula string next to each duty line" as a borrowable idea. It also serves the rule that every displayed number comes from src/engine.
- Cost: about 3 hours (strings for 10 lines, one formatting helper, tests).
- Eval case it needs: new check "every line has a non-empty formula and the formula's inputs match the line's inputs", for example E1.1 asserts A's Duty formula text. A new case in a frozen set needs your OK.

### Idea 3. A second, independent exact calculator, run as a cross-check on generated quotes
- The idea: keep an independent exact-fraction calculator (BigInt, half-up) in evals/ that never imports src/engine, and compare its totals with the engine on about 200 generated valid quotes (all seven Incoterms, air, price breaks). Reported as its own line in the harness output, not mixed into the frozen counts.
- Evidence: reviews/audit/slice-0.md shows the auditor's independent calculator reproduced every hand calc and caught a 1-cent change, and reviews/reliability/slice-0.md section 1.7 idea 1 recommended keeping the fixture. Without it, the engine's math on Incoterms outside the four seeded quotes is checked only by properties, not by exact cents.
- Cost: about 4 hours. Risk: two implementations written from the same spec can share a misreading, so Idea 1's hand calcs are the anchor and this is the breadth check.
- Eval case it needs: new E3.7, "engine total equals the independent calculator total, to the cent, on 200 generated quotes that the answer key says must rank". A new case in a frozen set needs your OK.

## 4. Questions for the other agents

For reliability-architect (before code):
1. Please recompute A's carrying on G + F: I get 1,722.22, your slice 0 review says 1,722.25. Please also confirm the Q5 table (totals 127,851.09 and 90,387.14, units 255.7022 and 225.9679) and the 250.05 overlap figure.
2. Is the presence-only check in Q3 (a) enough to keep NaN and silent zeros out of E1 and E4, or is a required field missing from the list?
3. Duty `detail` rule in Q1 point 3 (MFN rounded, additional = line minus MFN): any case where this misleads, such as a zero MFN rate?
4. Is the default "NRE share added to customs value" better placed after the NRE share cap, or before? (Order matters when Q exceeds the amortization quantity.)

For security-reviewer (at the diff review): the generator writes files from a script with no network and no dependencies; please confirm nothing in `data/` can carry private terms, and that the answer key file holds only synthetic values.

For activity-auditor: please check the slice 1 review shows the harness table from this session with E1 and E4 gating, and that any E2 cases that go green early are stated as not counted.

## 5. Answers (Lakshya fills in)

Date: 2026-12-18 (Lakshya, in chat: "1a 2a 3a 4a 5 keep", ideas "build these as well")

- Q1 output contract (a / b / c, or other): (a). Keep amount, totalLanded, unitLanded; always 10 lines with 0 and a note; Duty one line with an MFN / additional detail.
- Q2 seed and input shapes, LATE RISK start (a / b / c): (a). No seed change; provenance by field class; LATE RISK counts from today.
- Q3 validation in slice 1 (a / b / c): (a). Presence-only check, no flags; early E2 passes are not counted.
- Q4 generator and answer key (a / b / c): (a). data/generate.mjs writes seed.json (byte-identical) and data/answer-key.json; plant, key, then mess.
- Q5 carrying base and days paid early (a / b / c): (a) keep G + F + D; define days paid early; limits go in LIMITS.md.
- Reversible defaults: any to change? None; all accepted.
- Ideas 1 to 3: later, no, or build at slice __: build all three in slice 1 (E1.11 to E1.14 hand calcs, E1.15 formula strings, E3.7 independent exact calculator).

## Ideas logged during the build (not built)
- Allow-list currency (3 uppercase letters, and a key of assumptions.fx) and freight keys (origin, main, destination) in slice 2 validation, so engine strings never carry odd text (security slice-1 LOW-1).
- A case for a CIF quote whose deduction makes customs value below 0 (engine abstains today, no case covers it).
