# Spec of record: Landed Cost Comparator v1

Status: DRAFT, awaiting Lakshya's approval. Tier 2 (Lakshya, Dec 18 2026). This spec covers Feature 1 only (docs/ROADMAP.md); later features get their own spec. Builder proposes against this spec and flags any deviation before making it. Deviations and reasons are recorded in section 11.

## 1. Problem
A small sourcing team is automating RFQs. When supplier quotes come back, they must be compared on full landed cost, not sticker price, before going to purchasing. Quotes arrive in different currencies, Incoterms, MOQs, price breaks, lead times and payment terms, so a fair comparison today is a manual spreadsheet. Manual cost (assumption to confirm with the sourcing lead): about 30 to 60 minutes per RFQ with 3 to 5 quotes.

## 2. User and job
- Primary user: sourcing lead reviewing returned quotes for one RFQ line.
- Job: "Show me which quote is cheapest landed at my volume, why, and what I should worry about, so I can award with confidence and hand purchasing a clean record."

## 3. Scope (v1 does)
1. Load one synthetic RFQ (part, annual volume, order quantity, need-by date, ship-to Norcross GA) with 4 synthetic supplier quotes.
2. Let the user edit any quote field and any assumption (FX, freight, duty rates, carrying cost) and see results recompute.
3. Compute landed cost per unit for each quote with a line-item waterfall (section 5).
4. Rank valid quotes, show sticker-price rank next to landed-cost rank.
5. Flag risks (section 6). Abstain from ranking a quote missing a required input.
6. Human gate: "Approve award" button with reviewer name and reason code; only an approved comparison can be exported.
7. Export the approved comparison as CSV (shaped for a NetSuite import, field names documented) and as a one-page printable summary.
8. A visible audit log of edits, approvals and exports for the session.
9. Banner: "Concept prototype by Lakshya Jain. Synthetic data. Not built by or for Slip Robotics. Rates illustrative, verify with your customs broker."

## 4. Out of scope (v1 does NOT)
- Parse supplier PDFs or emails (LLM extraction). Shown on the roadmap panel only.
- Send RFQs or contact suppliers.
- Connect to NetSuite or any live system.
- Look up live tariff rates or live FX. All rates are user inputs with labeled defaults.
- Multi-line RFQs (one part per comparison in v1).
- Supplier scorecards beyond a simple reliability field.
Riskiest assumption: that the sourcing lead's "landed cost" means the same cost elements as section 5. Test first: the line items are shown and editable, and the note to him asks which elements he would add or remove.

## 5. Landed cost model (deterministic, plain functions in src/engine)
For each quote, at order quantity Q_need:
- Order qty Q = max(Q_need, MOQ), rounded up to the pack multiple.
- Unit price p = price at the break that Q falls in, converted to USD with the FX input.
- Goods G = p x Q.
- Freight F by Incoterm: EXW = origin handling + main freight + destination; FOB/FCA = main freight + destination; CIF/CIP = destination only (insurance included); DAP = 0 freight to door, duty still owed; DDP = 0 freight and 0 duty (supplier includes them; flag to verify).
- Insurance I = insurance rate x (G + F) unless CIF/CIP/DDP.
- Customs value CV = G (transaction value, excludes international freight and insurance).
- Duty D = CV x (MFN rate + additional duties such as Section 301 or 232). Rates are per-quote inputs keyed by HTS code and origin. USMCA-qualifying origin may set 0 when the user ticks "qualifies".
- Fees: MPF = clamp(MPF rate x CV, MPF min, MPF max); HMF = HMF rate x CV for ocean only; broker fee flat. Defaults labeled illustrative.
- Tooling / NRE amortized = NRE / amortization quantity (user input) x Q.
- Payment terms cost = deposit % x G x cost of capital x days paid early / 365.
- In-transit carrying cost = (G + F + D) x annual carrying rate x transit days / 365.
- Excess MOQ cost = (Q - Q_need) x landed unit cost x annual carrying rate x months to consume / 12, shown separately.
- Landed unit cost = (G + F + I + D + fees + NRE share + payment cost + carrying) / Q.
Every value carries provenance: "from quote", "user assumption", or "default (illustrative)".

## 6. Flags (validation flags, never fixes)
- NEEDS INPUT: any required field blank (price, currency, Incoterm, MOQ, lead time, duty rate unless DDP or USMCA ticked). Quote is not ranked.
- EXPIRED: quote validity date before today. Ranked but marked.
- LATE RISK: quote date + lead time + transit days after need-by date.
- EXCESS MOQ: MOQ more than 2x Q_need.
- DDP CHECK: DDP quote, reminder to confirm the supplier priced current duties.
- FX EXPOSURE: non-USD quote.
- SINGLE VALID QUOTE: only one quote ranked, no real comparison.

## 7. Asserted examples (headline cases; the full frozen set is evals/CASES.md, run by the harness in specs/evals-and-harness.md)
1. Planted insight: Shenzhen motor quote has the lowest sticker price but ranks 2nd or lower on landed cost once duty and freight are added.
2. Hand-calculated landed cost for each of the 4 seeded quotes matches the engine to the cent.
3. Trap, missing duty rate: blanking the duty rate on a non-DDP, non-USMCA quote shows NEEDS INPUT and removes it from the ranking (abstain, never guess 0).
4. Trap, DDP double count: a DDP quote never gets freight or duty added a second time.
5. Trap, MOQ: a quote with MOQ 5x need is costed at the MOQ quantity and shows EXCESS MOQ.
6. Trap, expired: an expired quote is flagged EXPIRED and the export is blocked until the reviewer acknowledges it.
7. Export is impossible before approval (button disabled and engine refuses).
8. Changing FX from 7.10 to 7.30 CNY/USD changes only the CNY quote's results.

## 8. Synthetic data
Part: 48V brushless drive motor with gearbox, 1.5 kW (motor category the sourcing lead named). Need 400 units, annual 2,400. Ship-to Norcross, GA.
Quotes (shape, not real suppliers; fictional names):
- A: Shenzhen, CNY, FOB Yantian, ocean, MOQ 500, lowest sticker price, 301 duty applies.
- B: Taichung, USD, CIF Savannah, ocean, MOQ 300.
- C: Monterrey, USD, FCA, truck, MOQ 200, USMCA qualifying, higher price, short transit.
- D: Georgia domestic, USD, DDP, MOQ 100, highest price, NRE charge.
Data generator knows the true answer it plants.

## 9. Slices (one at a time; each ends with harness green at its floors and activity-auditor PASS)
0. Repo, CLAUDE.md, CI on every push, main protected with the eval check required (enforced for admins). Harness built and seen RED with exit 1 against the empty engine. Hand calculations for E1 written.
1. Synthetic data generator with answer key written before messiness; engine math (section 5) with provenance. E1 and E4 green.
2. Validation and abstention, made structural with types (section 12). E2 and E3 green. E2 is the headline red metric.
3. Action ledger, built before anything that acts (record before act).
4. Pipeline stages with a ledger checkpoint per stage and a halt switch; eval scores identical through the direct path and the pipeline.
5. Review surface in Slip's look: worst-confidence quotes first, flags grouped by cause, line-item waterfall, sticker vs landed rank, banner, roadmap panel.
6. Human approval (named reviewer, reason code, overrides recorded) and exits by contract (CSV for a NetSuite import, printable summary, dry-run preview, every emitted row re-verified). E5 green.
7. Add your own quote through a form, and several approval reasons plus a note (renumbered, see section 11 slice 7).
8. docs/LIMITS.md published and tested in CI (set E8), GitHub Actions pinned to commit SHAs, old bugs P1 to P4 fixed, demo-live deploy, served commit matches main, stranger check in incognito, next red metric E5.12 written red (section 11 slice 8 rules).

## 10. Security and data rules
No real Slip, supplier or price data. No secrets in the repo. Static site, no backend, no tracking scripts, no external calls at runtime. No Slip logo or trademark use implying endorsement.

## 11. Deviations and exceptions
All approved by Lakshya on 2026-12-18 at the slice 0 checkpoint (reviews/checkpoints/slice-0.md).
- Rounding (clarifies section 5): money is integer cents, rounded half-up at each line item. Unit prices are held at 4 decimals. FX converts the whole goods line once (G in quote currency, then to USD), not each unit price.
- Customs value (changes section 5): new quote field intlFreightInsuranceInPrice. CV = G minus intlFreightInsuranceInPrice. On a CIF, CIP or DAP quote a blank value means NEEDS INPUT. Reason: US customs value excludes international freight and insurance, so CV = G overstated duty on CIF quotes.
- MPF defaults: FY2027 values (rate 0.3464%, min 34.58 USD, max 670.86 USD), labeled "default (illustrative, verify with broker)".
- Seed duty rates stay as seeded and are stated as illustrative inputs, not current law (CASES.md and LIMITS.md say so).
- USMCA: a quote with "qualifies" ticked pays 0 duty and 0 MPF.
- Broker fee: applies to non-DDP quotes (A, B, C), not to DDP (D).
- Excess MOQ cost: a separate memo line, not part of the landed unit total.
- Months to consume for the excess MOQ memo (approved 2026-12-18, rule (c) in reviews/reliability/slice-0.md): months = Q_need / (annual qty / 12), the time the extra units wait before steady demand reaches them. Memo = (Q - Q_need) x (total landed / Q) x annual carrying rate x months / 12, computed from total landed in cents (not the rounded unit value), rounded half-up once. Labeled "computed, assumes steady annual demand". The landed unit cost includes per-shipment fixed fees, which slightly overstates the marginal cost of the extra units; accepted and stated.
- Standing rule: when this spec is silent, follow real US customs practice, and record the choice here.

Slice 1 rules, approved by Lakshya on 2026-12-18 (reviews/checkpoints/slice-1.md):
- Output contract: line amounts and totalLanded are integer cents; unitLanded and unitSticker are dollars at 4 decimals. Always 10 lines (Goods, Freight, Insurance, Duty, MPF, HMF, Broker fee, Tooling / NRE, Payment terms, In-transit carrying), with 0 and a note where a line does not apply. Duty is one line rounded once, with a detail of MFN and additional cents that adds up to it. Memo amount is null with a note when annual qty is blank. Every line carries a formula string built by the engine from the same numbers.
- Provenance by field class (no seed shape change): price, MOQ, pack, lead time, Incoterm, currency, intlFreightInsuranceInPrice are "from quote"; freight, duty rates and FX are "user assumption"; fee and rate defaults are "default (illustrative)"; derived lines are "computed".
- LATE RISK counts from today (the seed has no quote date), because lead time runs from the PO date in practice. Changes section 6 "quote date".
- Slice 1 validation is a presence check only (spec section 6 required fields plus the freight lines each Incoterm needs); flags arrive in slice 2.
- Insurance is 0 on CIF, CIP, DAP and DDP (corrects section 5 for DAP: the seller carries transit risk).
- Tooling / NRE share is added to customs value on non-DDP imports, and the share never exceeds the NRE total.
- Rounding order: each line is computed from the rounded cents of the lines it depends on and rounded half-up once. Unit values come from total cents and Q with integer math; dollar inputs convert to cents with Math.round(x * 100).
- Ranking compares exact cost per unit by cross-multiplying total cents and Q. Ties share a rank and the next rank is skipped (1, 1, 3). Sticker rank uses the exact USD unit price at the order quantity's break.
- Freight needed by Incoterm: EXW origin, main, destination; FOB and FCA main and destination; CIF and CIP destination; DAP and DDP none. A blank needed line means NEEDS INPUT.
- intlFreightInsuranceInPrice is deducted only on CIF, CIP and DAP. A customs value below 0 makes the quote abstain.
- MPF informal-entry case is not modeled in v1 (stated in LIMITS.md).
- In-transit carrying stays on G + F + D (approved). "Days paid early" means days before the goods arrive that the deposit leaves the bank. Known limits for LIMITS.md: duty is paid around arrival, so G + F + D slightly overstates carrying; the deposit and transit periods overlap.
- Currency (B1, approved 2026-12-18): intlFreightInsuranceInPrice and nre are in the quote's currency and convert to USD once with the same FX as the goods. Freight lines and fees are USD.
- Converted amounts (builder, 2026-12-18): deduction cents = round half-up(intlFreightInsuranceInPrice x 100 / FX). NRE share cents = round half-up(nre x 100 x Q / (FX x amortization qty)), rounded once, then capped at the NRE total converted on its own, round half-up(nre x 100 / FX). FX is 1 for USD.
- Provenance shown per input (B3, approved 2026-12-18): every line carries provenance "computed" plus an inputs list of { name, value, provenance } for each value it used. Field classes: from quote = unit price, MOQ, pack multiple, currency, Incoterm, mode, lead time, transit days, intlFreightInsuranceInPrice, nre, nreAmortizationQty, deposit %, days paid early, USMCA qualifies; user assumption = freight lines, duty rates, FX, RFQ need qty and annual qty; default (illustrative) = carrying rate, cost of capital, insurance rate, MPF, HMF, broker fee (their seed label is used).
- Engine details (builder, from reviews/reliability/slice-1.md): the NRE cap applies before the share is added to customs value; a freight line the Incoterm does not need is not added and the line note names it; an abstained quote has no entry in results; a required number that is missing, not a number, or a zero divisor (pack multiple, amortization qty, FX) abstains; an unknown mode abstains.
- Input limits (approved by Lakshya 2026-12-18, "ok"): moq, pack multiple, price break min qty, transit days, days paid early, amortization qty, need qty and annual qty must be whole numbers. Any number above 1,000,000,000 abstains. Rates, prices and FX must stay above 0 after conversion to millionths. A missing quote or one holding a non-data value (such as a function) abstains with "quote".
- Generator and seed (approved by Lakshya 2026-12-18, "ok"; changes Q4 option a): data/generate.mjs does not rewrite seed.json. It compares the parsed planted data with the parsed seed.json and fails on any difference, so seed formatting (7.10) is kept.
- Excess MOQ memo is always present; its amount is 0 when order qty equals need.
- Generator: data/generate.mjs plants the seeded quotes, writes data/answer-key.json, then adds messiness; seed.json stays byte-identical. evals/gen.mjs stays for E3 random quotes and gains a valid-or-abstain key.
- Spec text edit (approved by Lakshya 2026-12-18, "5 yes"): stale lines in specs/evals-and-harness.md fixed (Tier 2 wording, case counts, floors, E5 lands at slice 6).

Slice 2 rules, approved by Lakshya on 2026-12-18 (reviews/checkpoints/slice-2.md, "1a 2a 3a 4a 5 yes, ideas 1 2 3"):
- Flags: compare().flags stays { [quoteId]: string[] } plus flags._rfq for RFQ-level flags; compare().flagNotes holds engine-built text per flag. landedCost() no longer returns flags. Flags never change a number. Names: the seven in section 6, plus INPUT CONFLICT, MODE MISMATCH, VALIDITY UNKNOWN, USMCA CHECK (per quote) and NO VALID QUOTE, DATE CHECKS SKIPPED (on _rfq). An abstained quote gets only NEEDS INPUT.
- Today: the engine never reads the clock. The decision date is rfq.today (the harness and page copy seed.today into it). Dates are YYYY-MM-DD, compared as whole UTC days. LATE RISK when today + lead + transit is strictly after needBy. EXPIRED when validUntil is strictly before today. No rfq.today means DATE CHECKS SKIPPED.
- Approval before slice 6: exportCsv refuses anything not approved; approve() throws a named Refusal for a missing reviewer, reason code or award quote, or an unacknowledged EXPIRED flag. Its success path stays for slice 6.
- Provenance: assumption labels are one of the four values; "verify with broker" moves to a note. usmcaQualifies is "from quote". E3.4 checks the four allowed values.
- New cases (ideas 1 to 3): E2.11 customs value below 0 abstains, E2.12 INPUT CONFLICT, E2.13 odd currency, E2.14 odd freight key, E2.15 USMCA CHECK, E3.8 totals and ranks do not change with rfq.today.
- Slice 2 reliability blocks (approved by Lakshya 2026-12-18, "B1a B2 yes B3 yes"):
  - B1: a freight key other than origin, main or destination abstains with needs "freight" and the key is never echoed. A known key the Incoterm does not need is ignored with a note and flags INPUT CONFLICT.
  - B2: a refusal is an error named Refusal with a string code. compare() output is branded and frozen; approve() refuses unbranded input (NOT_A_COMPARISON), a missing reviewer, a reason code that is not 1 to 40 capital letters or underscores, an award quote that is not ranked (AWARD_NOT_RANKED), and an unacknowledged EXPIRED flag on the award quote (UNACKNOWLEDGED_FLAG). exportCsv refuses anything approve() did not create (NOT_APPROVED). E2.4 and E2.10 check this strictly.
  - B3: leadTimeDays joins the whole-number list. Dates must be real calendar dates (YYYY-MM-DD that round-trip); a bad validUntil abstains with needs "validUntil". A missing or malformed rfq.today or rfq.needBy gives DATE CHECKS SKIPPED, with no abstention and no number change.
- Field classes for dates: rfq.today and rfq.needBy are user assumption; validUntil is from quote.
- INPUT CONFLICT triggers (approved in Q1 a and idea 1, recorded after the slice 2 audit): a freight line the Incoterm does not need (including any freight on DAP or DDP), a duty rate on a DDP or USMCA quote, and intlFreightInsuranceInPrice on any Incoterm other than CIF, CIP or DAP (EXW, FCA, FOB, DDP). Each value is ignored, never used, and named in the note. An unknown freight key abstains instead (B1).
- DDP CHECK note: confirm current duties are in the price, who is importer of record, and that no tariff surcharge clause can be added later. EXPIRED and LATE RISK notes mark the decision date as a user assumption.

## 12. Tier 2 doctrine applied (all 13 phases of the agent framework)
| Phase | How this project meets it | Slice |
| --- | --- | --- |
| 1 Classify and interrogate | PROJECT_MEMORY.md tier line, goal as numbers, manual cost question for the sourcing lead | done |
| 2 Scope by subtraction | Section 4, riskiest assumption named | done |
| 3 Autonomy placement | Autonomy table in PROJECT_MEMORY.md | done |
| 4 Red metric first | E2 traps frozen with answer keys, printed red with baseline 0 of 10 | 0 |
| 5 Synthetic data first | Generator knows the truth it plants | 1 |
| 6 Deterministic core | Plain engine functions, provenance on every value, no LLM | 1, 2 |
| 7 Eval harness and gate | specs/evals-and-harness.md, floors rise only, CI required | 0 |
| 8 Orchestration | Explicit stages (ingest, validate, cost, rank, review, export) with ledger checkpoints and a halt switch; identical scores on both paths | 4 |
| 9 Human surface | Review view worst-confidence first, grouped by cause, named reviewer, reason codes, overrides recorded as signal | 5, 6 |
| 10 Storage as governance | Append-only, hash-chained ledger; nothing changes without an event; conflicts show both values (for example DDP quote with a duty value entered) | 3 |
| 11 Exits by contract | Declared export shapes, dry-run separate from download, rows re-verified against the approved record | 6 |
| 12 LLM last | Not in Feature 1. Feature 2 (quote email reading) must freeze its own hallucination trap red before it ships | n/a |
| 13 Deploy and limits | Demo-live per D1, LIMITS.md tested in CI, next red metric named | 8 |

Structural safety (made unreachable, not forbidden):
- A quote with a missing required input cannot be built as a RankableQuote type, so the ranker cannot receive it.
- Export functions accept only an ApprovedComparison, which only approve() can create, and only with a reviewer name and reason code.
- Ledger entries are frozen objects; there is no update or delete function.

Look: Slip Robotics' public site palette, fonts and component shapes, captured by tools-researcher from sliprobotics.com into PROJECT_MEMORY.md (design tokens) before slice 5. No Slip logo or wordmark; banner says concept by Lakshya Jain.

Slice 3 rules, approved by Lakshya on 2026-12-18 (reviews/checkpoints/slice-3.md, "1a 2a 3a 4a 5a"):
- Hash: SHA-256 in plain synchronous JavaScript, no dependency, same in Node and the browser; checked against the standard test values and node:crypto. Hashed text is canonical JSON (sorted keys, finite numbers only, no lone surrogates). Genesis prev is 64 zeros; format version v is 1. Download is JSON Lines, one canonical entry per line; the synthetic label is in the file name synthetic-ledger-<head8>.jsonl.
- Entry: { v, seq, at, type, payload, prev, hash }, frozen. Closed types: INPUT_EDITED (an assumption change is scope assumption), COMPARE_RUN, FLAG_ACKNOWLEDGED, APPROVAL, EXPORT, OVERRIDE; slice 4 adds STAGE_CHECKPOINT and HALTED. Payload fields are a closed list with no free text. The reviewer name as typed (up to 80 characters) in APPROVAL is the only personal data, and the chain means it cannot be removed later.
- Ledger API: append(type, payload, at), entries(), verify(), toJsonl(), head(); no update, delete or clear. A failed append throws a named Refusal and leaves the ledger unchanged; cap 10,000 events. verify() never throws.
- Time: at is supplied by the caller, UTC whole seconds, never going backwards; the engine never reads the clock. Shown as time reported by this browser.
- Record before act: approve() and exportCsv() are unchanged in slice 3. At slice 6 each appends its event first and acts only if the append succeeds. Not claimed as enforced until slice 6.
- Known limits for LIMITS.md (slice 8): entries are not signed; cutting entries off the end is caught only by comparing the head hash; time is what the browser reports.
- New eval set E6 (10 cases, floor 10, baseline 0), gating only after the slice 3 audit passes.
- Format detail (approved by Lakshya 2026-12-18, "Yes, add it", from reliability review, reviews/reliability/slice-3.md): Canonical JSON follows RFC 8785: keys sorted by UTF-16 code units, JSON.stringify for strings and numbers, -0 written as 0, no whitespace; undefined, non-finite numbers, lone surrogates, sparse arrays and non-plain objects are refused; text is not Unicode-normalized. Each hash is SHA-256 of the UTF-8 canonical JSON of { v, seq, at, type, payload, prev }. v stays 1 when an event type is added. verify() and verifyJsonl() stop at the first bad line and report its position with one of BAD_LINE, NOT_CANONICAL, BAD_SHAPE, BAD_VERSION, BAD_SEQ, BAD_PREV, BAD_HASH, BAD_TYPE, BAD_PAYLOAD, BAD_TIME, then HEAD_MISMATCH or BAD_EXPECTED_HEAD; verifyJsonl also returns BAD_INPUT (not text) and TOO_LARGE (more than 10,000 lines or too many characters) with no line position (added by Lakshya 2026-12-18, "Yes, add them"); they never throw. Lines are at most 65,536 characters. INPUT_EDITED target is the quote id for scope quote and null otherwise; old and new are single values. append() returns the stored entry. The full 64-character head is shown at download; the 8 characters in the file name are a label only.

Slice 4 rules, approved by Lakshya on 2026-12-18 (reviews/checkpoints/slice-4.md, "1a 2a 3a 4a"):
- Stages: compare() is rank(cost(validate(ingest(input)))) and writes no ledger events. runPipeline(rfq, quotes, assumptions, { ledger, at, halt }) runs the same four stages; exports added are runPipeline and STAGES only. compare() output must be byte-identical before and after the refactor (outputHash on the seed and the E3 random quotes).
- Ledger: event types STAGE_CHECKPOINT { stage, inHash, outHash } and HALTED { stage, reasonCode } are added; v stays 1 (a slice 3 verifier rejects them as BAD_TYPE). Each checkpoint is appended after its stage computes and before its result is used; COMPARE_RUN is the last append before the output is returned, so a full run is exactly 5 events. Ingest inHash is the inputsHash, each later inHash is the previous outHash, and the rank outHash is the COMPARE_RUN outputHash. rankedIds is in rank order, cap 1,000; flagCount counts every flag entry including NEEDS INPUT and RFQ flags. inputsHash uses a data view where non-data values get a fixed tag, so the pipeline accepts what compare() abstains on.
- Halt: halt(nextStage) returns null or a reason code and is checked before every stage. A halted run appends HALTED and returns a frozen { halted: true, stage, reasonCode, completed } with no ranking, which approve() refuses (NOT_A_COMPARISON). A halt function that throws halts with HALT_CHECK_FAILED. No resume. at is one caller-supplied time for the whole run, checked before the first stage.
- Ledger refusal mid-run: the stage result is withheld and the Refusal propagates; earlier checkpoints stay; no HALTED is written. Known divergence (E7.8): an id over 40 characters or more than 1,000 ranked quotes makes the pipeline refuse where compare() does not.
- Slice 4 reliability block and additions (approved by Lakshya 2026-12-18, "Yes, add them"; reviews/reliability/slice-4.md B1, D1 to D4): after each halt call the pipeline checks that the ledger head is the one it last saw and, from validate on, that the inputs hash is unchanged; if not it appends HALTED with LEDGER_CHANGED or INPUTS_CHANGED and returns the halted result. Preflight refusals before any halt call or append: NOT_A_LEDGER (missing or fake ledger), BAD_TIME (bad at, or earlier than the last event). INPUT_NOT_HASHABLE is thrown when the input view cannot be built (a Proxy trap throws, or more than 1,000,000 values), after halt('ingest') and before any append. NOT_RECORDABLE is thrown when a stage view cannot be hashed (for example a lone-surrogate id). Known divergence also covers ids with control, line separator or direction characters (COMPARE_RUN refuses with BAD_PAYLOAD). A halt that returns anything but null or a valid reason code halts with HALT_CHECK_FAILED. A completed run returns a frozen { halted: false, output }. LIMITS.md (slice 7): a stage can still throw on odd input, leaving an incomplete run. Fingerprint limit (approved by Lakshya 2026-12-18, "Yes, add it"; security slice-4 LOW-1): the inputsHash is a fingerprint of the data as read through property descriptors. An input built to show different data each time it is read (a getter, or a Proxy get trap) can make the recorded inputsHash differ from the data the stages computed on; the outputHash still records the real output.
- Evals: new set E7 Pipeline, 8 cases, floor 8, gating after the slice 4 audit. E1 to E4 also run through the pipeline; the table shows both paths and how many cases reached the pipeline; the gate fails if the paths differ. history.csv records the lower score.

Slice 5 rules, approved by Lakshya on 2026-12-18 (reviews/checkpoints/slice-5.md, "1b 2a 3a floor b 4a"):
- Design tokens: one read-only fetch of Slip's public stylesheet; no fonts, logo or images copied; a value is used only when seen in two places; all colors, fonts and radii live in public/tokens.css.
- Page: read-only review page in public/ with no build step, run through runPipeline with a fresh in-page ledger per run. Three fixed "what if" scenarios (clear the Shenzhen duty rate, CNY at 7.30, decision date past the Taichung validity), each a new run that writes INPUT_EDITED events; no free-text field; no approve or export buttons. Engine text rendered with textContent only; an error panel shows a refusal or halt.
- Evals: E5.1 checks the exact banner text in the static HTML; E5.2 checks every number token on the rendered page against a set built from a fresh engine run, data/answer-key.json and the hand calcs, with a one-cent mutation that must fail. No browser library; one hand pass in a real browser at 1280 and 390 px with screenshots in the audit. Floor option (b): after the slice 5 audit PASS, E5.1 and E5.2 gate case by case; the rest of E5 waits for slice 6.
- Formatting: a page-local formatter using integer math only; each shown amount must parse back to the engine's cents; no engine change in slice 5.
- Slice 6 rules (approved by Lakshya 2026-12-18, "1a 2a 3a 4a 5a", ideas "all three"; reviews/checkpoints/slice-6.md):
  - Record before act: approve() and exportCsv() append their ledger events first and act only if every append succeeds. approve() requires the run's COMPARE_RUN entry with a matching output hash and inputs hash. Order inside approve: FLAG_ACKNOWLEDGED, OVERRIDE, APPROVAL last. E2.4 passes a ledger; new trap cases E2.16 (sparse acknowledged list), E2.17 (no matching COMPARE_RUN), E2.18 (append refused, nothing returned); E2 floor rises to 18 after the audit.
  - CSP and security headers move from slice 7 into slice 6 (vercel.json and scripts/serve.mjs, no unsafe-inline), checked by the harness, because the reviewer name is the first free-text field.
  - Reviewer name: 1 to 80 characters, at least one letter or digit, refused (never trimmed) if it holds control, invisible or format characters or leading or trailing spaces. Reason codes (engine REASON_CODES): LOWEST_LANDED, SUPPLIER_RELIABILITY, LEAD_TIME, QUALITY_OR_FIT, EXISTING_RELATIONSHIP, DUAL_SOURCE, OTHER. Awarding a quote that is not landed rank 1 is an override, recorded as an OVERRIDE event (field award, old rank 1 id, new awarded id); LOWEST_LANDED is refused for it. Only EXPIRED must be acknowledged.
  - CSV contract: one row per ranked quote, the column list in reviews/checkpoints/slice-6.md Q4 (a), documented in docs/export-fields.md and exported as EXPORT_COLUMNS; money as dollar strings from integer cents; every text cell quoted, and a text cell starting with = + - @, tab or carriage return gets a leading apostrophe; UTF-8, no BOM, CRLF. exportCsv parses its own output back and refuses with EXPORT_MISMATCH on any difference. NetSuite import details are UNVERIFIED and labeled so.
  - Tests: E5.3 to E5.5 run on public/session.mjs and the view tree in Node; E5.6 is Lakshya's own timed run recorded in reviews/audit/stranger-loop.json (120 seconds or less). New E5.7 (ledger download and check panel), E5.8 (phone card layout), E5.9 (one summary sentence per run). After the audit E5 gates as a set at its floor.
- Slice 6 reliability decisions (approved by Lakshya 2026-12-18, "L1a L2a floor yes"; reviews/reliability/slice-6.md):
  - L1 (a): the E5.2 pin of public/dom.mjs grows to an exact new list: tags input, label, select, option, textarea, pre, fieldset, legend added; attributes disabled, id, for, name, value, readonly, autocomplete, spellcheck, data-action, aria-live, aria-describedby added. href, src, style and on* stay banned; the download link lives only in app.js.
  - L2 (a): the CSV gains an rfq_flags column after flags (same value on every row), and approve() refuses when the RFQ carries DATE CHECKS SKIPPED.
  - E5 has 9 cases. After the slice 6 audit it gates as a set at floor 9 and gatingCases is removed from E5.
  - The design detail (approve check order, reader rule for an approval, name rule code points, CSV writer rules, ledger_head is the APPROVAL entry hash, a null memo is the text NEEDS INPUT, downloading the ledger is not logged, session reverts, CSP values) follows reviews/reliability/slice-6.md items 1 to 6. Supplier names starting with a tab or carriage return are refused at approval (note N1).
- Slice 6 builder choices inside the approved rules (no new rule; listed so the audit can check them):
  - The CSV has 32 columns: the 31 in the checkpoint list plus rfq_flags. An earlier chat summary said 34; that was a miscount.
  - approve() refuses DATE_CHECKS_SKIPPED as its own code, right after OVERRIDE_REASON (L2a).
  - STALE_COMPARISON is one check: only FLAG_ACKNOWLEDGED, OVERRIDE, APPROVAL and EXPORT may follow the matching COMPARE_RUN. A separate "is it the latest run" test was dropped because a mutation showed it can never fire on its own (a newer run always writes stage checkpoints first).
  - A scenario switch writes no INPUT_EDITED for a value already at its target, so re-clicking the current scenario records only a new run.
  - The page renames the verify result's length to eventCount, because the frozen E5.2 refuses any shown path ending in .length (its guard against page-made counts).
  - The approval form starts the award and reason on an empty choice; nothing is pre-selected.
  - New engine names: REASON_CODES, EXPORT_COLUMNS, exportSummary, summarizeRun. New refusal codes: BAD_REVIEWER, OVERRIDE_REASON, DATE_CHECKS_SKIPPED, NOT_RECORDED, STALE_COMPARISON, BAD_INPUTS, BAD_FORMAT, APPROVAL_NOT_IN_LEDGER, STALE_APPROVAL, EXPORT_MISMATCH.
  - Refusal codes added after the audit-time list: ALREADY_APPROVED (engine) and NOTHING_TO_CHECK (page only, an empty log check).
- One approval per run (Lakshya, 2026-12-19, "Yes, refuse it"): approve() refuses ALREADY_APPROVED when the ledger already holds an APPROVAL after the run's COMPARE_RUN. Checked after STALE_COMPARISON, before anything is appended. A new run (a scenario switch) can be approved again.
- Light theme replaces "Slip's look" (Lakshya, 2026-12-19, "Yes, record it"; asked 2026-12-18: "use lighter theme"). Light neutrals are chosen for the page (bg #f7f7f8, surface #ffffff, text #16161a, muted #5b5b63, line #e4e4e9, status colors good, warn and danger with soft shades). Slip's accent indigo #4f5ee8 and the radii stay from the slice 5 token read. The seen-twice rule of slice 5 now applies only to those kept values. Every text pair passes 4.5:1 (lowest 4.85). Supersedes section 9 item 5 for colors.
- Slice 7 rules (approved by Lakshya 2026-12-19, "1a 2a 3a 4a 5a, Other needs note yes"; reviews/checkpoints/slice-7.md):
  - Renumbering: slice 7 is now "add your own quote, several reasons plus a note". The old slice 7 (LIMITS.md, production checks, stranger check on production, pin actions to SHAs) becomes slice 8. Reading a submitted PDF stays roadmap F2 (needs a model; Feature 1 makes no model calls).
  - Q1 form: the full seed quote shape through a new engine export parseQuoteForm(fields). Blank means the quote is added and abstains NEEDS INPUT, never a default. Plain decimals only; a percent is converted by moving the decimal point in the text, no float. Ids are assigned by the session (U1, U2, ... counting on, never reused; at most 8 added quotes at once, see L2); typed text never becomes an id. Currency from a list of 8; a currency without a rate needs an FX value, logged as INPUT_EDITED on fx.<code>. Incoterms are the seven the engine knows. Supplier name is the only free-text field and uses the reviewer-name character rules, checked at add time.
  - Q2 ledger: new closed event types QUOTE_ADDED and QUOTE_REMOVED, payload exactly {quoteId, quoteHash}; one add or remove is one append. Added quotes can be removed, not edited in place; seed quotes cannot be removed. An add or remove clears the current approval. Nothing is stored or sent; a reload clears added quotes.
  - Q3 approval: reasonCodes replaces reasonCode, 1 to 7 distinct codes from REASON_CODES; on an override LOWEST_LANDED may not be ticked; OTHER requires a note. Optional note up to 200 characters, one line, reviewer-name character rules. The note is the one exception to the ledger's no-free-text rule; it appears in the APPROVAL payload. One-way door for the ledger format.
  - Q4 CSV: 33 columns; reason_code renamed reason_codes, joined with "; " like flags; approval_note follows it. The golden CSV is retyped by hand before the code.
  - Q5 tests: new E2.19, E2.20, E5.10, E5.11, E6.11, committed red before the code; floors rise to E2 20, E5 11, E6 11 after the audit. Frozen cases that change only by the reasonCode rename or the new payload: E2.4, E2.16 to E2.18, E5.3 to E5.5, E6.3 and its golden fixture, E6.7. Lakshya re-times the stranger loop (E5.6). The light theme line also supersedes the section 11 "Look:" paragraph (re-audit note 1).
- Slice 8 rules (approved by Lakshya 2026-12-19, "1a 2try to fix max 3b 4a 5a"; reviews/checkpoints/slice-8.md):
  - Slice 8 delivers docs/LIMITS.md with its CI test set E8 "Limits" (floor 4, gating after the audit PASS), GitHub Actions pinned to full commit SHAs, the production checks (served commit equals main, five headers, a stranger check in a private window by Lakshya) and the next red metric.
  - Old bugs P1 to P4 (reliability slice-4): fixed as far as can be done safely, each with a new E2 case seen red first; any not fixed is a published limit with the reason.
  - Next red metric: E5.12 "check before add" (the form shows the sticker USD per unit from the typed price and FX before the quote is added), written and seen failing, not built in slice 8. Break-even is listed in LIMITS.md and the roadmap as the question for the sourcing lead.
  - Outreach drafts live only in the git-ignored DRAFTS_PRIVATE.md and in chat; the builder never sends, posts or emails anything.
  - Footer link to the limits (Lakshya 2026-12-20, "Add the link", then "Same-site copy"; audit slice-8 F4): the footer has one link, Known limits, to ./limits.txt, a byte copy of docs/LIMITS.md made by scripts/stage-public.mjs and checked by the harness and E8.5. No external URL, so frozen E5.2 is unchanged. E8 has five cases; its floor becomes 5 at close.
  - Slice 8 reliability decisions (approved by Lakshya 2026-12-19, "L1a L2a"; reviews/reliability/slice-8.md): L1: E8.1 checks only generic patterns (no em-dash, no e-mail address or handle, only the repo or stranger-loop URL, no private file named as a source); the private-term sweep stays the manual pre-commit check. L2: E5.12 is the twelfth E5 case at floor 11 and stays red on purpose; the commit that makes it pass raises the E5 floor to 12.
- Slice 7 reliability decisions (approved by Lakshya 2026-12-19, "L1a L2a L3 yes"; reviews/reliability/slice-7.md):
  - L1: CSV data_label stays SYNTHETIC on the seed quotes and is USER ENTERED on quotes added through the form.
  - L2: at most 8 added quotes at once; ids count on (U1, U2, ... U9 and up) and are never reused after a removal. This is option (b) of reviews/reliability/slice-7.md; it was shown to Lakshya labeled "(a)", he answered "L2a" to that description, and confirmed it on 2026-12-19 ("Yes, correct both").
  - L3: E6.5, E6.6 and E7.3 may be edited only for the shared VALID and DECISION test data; none of their checks change. The three USD freight fields accept at most 2 decimals (JavaScript turns 1.005 x 100 into 100.49999999999999, so 6 decimals would round wrongly).
- Slice 5 reliability additions (approved by Lakshya 2026-12-18, "Yes, do both"; reviews/reliability/slice-5.md item 10 and R7):
  - Edits to a value that is not a scalar are recorded as one INPUT_EDITED per scalar leaf changed, in key order. new null means the field is blank (set to null, not deleted). Each scenario starts from the seed; the harness replays the recorded edits on the seed and must get the input that ran.
  - The page shows only engine numbers and engine text. It computes no displayed number: no counts, no subtotals, no per-unit lines, no rate conversions, no bar ratios in JavaScript. Rates are shown as entered; percents appear only in engine formula strings.
  - Review order: quotes that need input first, then ranked quotes by number of flags, most first, ties by landed rank. The comparison table stays in landed rank order.
  - The page loads a committed copy of the engine and seed (public/engine/index.js, public/seed.js); the harness fails if either differs from src/engine/index.mjs or data/seed.json.

## 11b. Exceptions to Tier 2 (written down so they are not re-litigated)
- No database. The demo-live state lives in the browser session and resets on reload (D1 demo-live: ephemeral state is a feature). The ledger is append-only in memory and can be downloaded. Reason: static page, synthetic data, no auth needed.
- No auth. Reason: demo-live with synthetic data only. Working-live would need both.
