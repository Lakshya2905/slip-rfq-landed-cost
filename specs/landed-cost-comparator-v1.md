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
7. LIMITS.md published and tested in CI, demo-live deploy, served commit matches main, stranger check in incognito, next red metric chosen.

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
| 13 Deploy and limits | Demo-live per D1, LIMITS.md tested in CI, next red metric named | 7 |

Structural safety (made unreachable, not forbidden):
- A quote with a missing required input cannot be built as a RankableQuote type, so the ranker cannot receive it.
- Export functions accept only an ApprovedComparison, which only approve() can create, and only with a reviewer name and reason code.
- Ledger entries are frozen objects; there is no update or delete function.

Look: Slip Robotics' public site palette, fonts and component shapes, captured by tools-researcher from sliprobotics.com into PROJECT_MEMORY.md (design tokens) before slice 5. No Slip logo or wordmark; banner says concept by Lakshya Jain.

## 11b. Exceptions to Tier 2 (written down so they are not re-litigated)
- No database. The demo-live state lives in the browser session and resets on reload (D1 demo-live: ephemeral state is a feature). The ledger is append-only in memory and can be downloaded. Reason: static page, synthetic data, no auth needed.
- No auth. Reason: demo-live with synthetic data only. Working-live would need both.
