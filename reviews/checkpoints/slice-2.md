# Checkpoint: slice 2

Written by build-interviewer, 2026-12-18. Status: waiting for Lakshya (section 5). The builder does not start any MUST ANSWER item until the Answers section at the bottom is filled in.

Read for this checkpoint: CLAUDE.md, PROJECT_MEMORY.md, spec sections 6, 9, 11, specs/evals-and-harness.md, features/rfq-quote-comparison.feature, evals/CASES.md (E2 and E3 lists), evals/cases.mjs, evals/gen.mjs, evals/run.mjs, evals/floors.json, data/seed.json, src/engine/index.mjs, and the slice 1 reliability, security and audit reviews plus the slice 1 checkpoint. I did not run the harness or any code in this session; every number below is hand arithmetic and is marked where it matters.

Standing rule used throughout: when the spec is silent, follow real US customs practice. Any trade or customs statement I did not verify against a source in this session is marked UNVERIFIED and gets "verify with a customs broker".

Note on audit numbering: the slice 1 audit file numbers the notes N1 to N6 as follows. N1 selfTest not wired, N2 no answer-key check, N3 provenance label outside the four values, N4 usmcaQualifies class, N5 the independence regex only catches static imports, N6 floors and gating. The request that launched this checkpoint called the label item N4 and the USMCA item N5; this file uses the audit file's numbers.

## 1. What this slice will build (confirm this is what you want)
Slice 2 turns the presence check in validateQuote into full validation and adds the flags from spec section 6: each ranked quote gets its flags (EXPIRED, LATE RISK, EXCESS MOQ, DDP CHECK, FX EXPOSURE), each abstained quote gets NEEDS INPUT, and the RFQ as a whole gets SINGLE VALID QUOTE when only one quote ranks, all from a separate flag step that reads the inputs and never changes a number, with date checks counted from one decision date handed to the engine so a run never depends on the system clock. It also adds the refusal paths for approve() and exportCsv() (refuse a comparison that has an unacknowledged EXPIRED flag or was never approved) without building the approval success path, which stays in slice 6, so E2.4 and E2.10 can pass honestly. It finishes E3.2 (raising a cost input never lowers landed cost, in exact cents) and wires the slice 1 audit leftovers into the harness (the exact calculator self-test, an answer-key versus cases check, the import check), so E2 (10 of 10) and E3 (7 of 7) can become gating after the audit passes.

Where it stands today (from the slice 1 review, not re-run here): E2 is 4 of 10 because E2.1, E2.6, E2.7 and E2.8 pass as side effects of the presence check; E2.2, E2.3, E2.4, E2.5, E2.9 and E2.10 are red; E3 is 6 of 7 with E3.2 a TODO.

## 2. Questions for Lakshya (4 MUST ANSWER, 1 not blocking, most important first)

### Q1. MUST ANSWER: flag names, where flags live, and what shape they have
- Question: Which flag strings does the engine emit, in what structure, and does a flag carry an explanation text?
- Why it matters: Flag strings are public output. The frozen cases already read `compare().flags[id]` as an array of strings (`includes('DDP CHECK')`) and `flags._rfq`. The slice 5 screen, the CSV in slice 6 and the "acknowledged flags" list in `approve()` all key on these exact strings. Renaming later means editing frozen cases.
- Proposal. Seven names come from spec section 6 and must exist: NEEDS INPUT, EXPIRED, LATE RISK, EXCESS MOQ, DDP CHECK, FX EXPOSURE, SINGLE VALID QUOTE. Four more are needed to make "validation flags, never fixes" true for cases the spec rules create (each is an additive name, so you can drop any one):
  - INPUT CONFLICT: a value was entered that this quote's Incoterm ignores (freight on DAP or DDP, a freight line the Incoterm does not need, a duty rate on DDP or USMCA, intlFreightInsuranceInPrice on EXW, FCA or FOB, or an unknown freight key). The engine already ignores these values and says so in the Freight line note; this is the flag the slice 1 reliability review said slice 2 would add. Spec section 12 phase 10 wants conflicts to show both values; the full both-values display is the slice 3 ledger, so slice 2 only flags.
  - MODE MISMATCH: an Incoterm that only makes sense by sea (FOB, CIF) with mode air or truck. Slice 0 reliability row 7 said slice 2 would flag this.
  - VALIDITY UNKNOWN: the quote has no validUntil, so EXPIRED cannot be checked. Does not abstain (spec section 6 does not list the date as required).
  - On the RFQ (`flags._rfq`): NO VALID QUOTE when zero quotes rank, and DATE CHECKS SKIPPED when the decision date or need-by date is missing, so EXPIRED and LATE RISK were not evaluated.
- Where they live and the shape (three options):
  - (a) Flags live only in `compare().flags` (arrays of strings per quote id, plus `_rfq`). A new `compare().flagNotes` map, `{ [quoteId or "_rfq"]: { [FLAG]: "text built by the engine" } }`, carries the reason (for example EXCESS MOQ: "MOQ 2,000 is 5x the need of 400; memo carrying cost 1,234.56"). The empty `flags: []` inside each `landedCost()` result is removed so there is one home, not two. Abstained quotes get only NEEDS INPUT; the existing `needs` paths say what is missing, a zero or negative price or a bad currency abstains the same way (no separate INVALID VALUE name).
  - (b) Same as (a) without `flagNotes`; the page writes its own text from the flag name. Smaller, but the EXCESS MOQ number would have to come from somewhere other than a flag text.
  - (c) Flags become objects `{ code, text }`. Cleaner for the UI, but it breaks `includes('DDP CHECK')` in frozen cases E2.2, E2.3, E2.4, E2.5 and E2.9.
- Recommendation: (a) with all four extra names. One collision to accept: `_rfq` cannot be a quote id (a quote with id `_rfq`, a blank id, or a duplicate id abstains with needs `id`).
- Side effect to know about: the seeded quotes will show FX EXPOSURE (A) and DDP CHECK (D). No seeded quote is flagged EXPIRED, LATE RISK or EXCESS MOQ at the seed date (hand arithmetic in section 3).

### Q2. MUST ANSWER: what "today" is, how it reaches the engine, and the LATE RISK formula
- Question: Date checks need today. Today is 2026-12-18 on this Mac, but data/seed.json says `"today": "2026-12-21"`. Which one counts, and how does the engine get it?
- Why it matters: It decides whether the harness gives the same answer every day, a public input field name, and what a stranger sees on the live demo months from now. The frozen cases E2.4 and E2.5 call `compare(s.rfq, quotes, s.assumptions)` with three arguments, so a fourth argument for today cannot reach them without editing frozen cases.
- Facts:
  - The engine today has no date logic. `today` sits at the top of the seed, outside `rfq` and `assumptions`.
  - If the engine read the system clock, the seeded quotes would start to flag by themselves: by my arithmetic A becomes LATE RISK after about 2026-12-28 and B becomes EXPIRED after 2027-01-15. A stranger opening the demo in March 2027 would see every quote EXPIRED and LATE. The harness itself would not turn red (no frozen case asserts a clean seed), but the page would decay.
  - Real practice: a lead time runs from the day the purchase order is placed, so the decision date is the right start (already approved in slice 1: counts from today, not a quote date).
- Options:
  - (a) The engine never reads the clock. It reads `rfq.today` (a YYYY-MM-DD string). The loader copies `seed.today` into `rfq.today`: today that is evals/run.mjs (not a frozen file), later the page. Seed bytes do not change, so no CASES.md edit. The page (slice 5) shows "as of 2026-12-21 (synthetic)" and may offer a "use today's date" control, because the clock lives at the edge, not in the engine. A missing `rfq.today` skips the date checks and sets DATE CHECKS SKIPPED.
  - (b) Add `today` inside `rfq` in data/seed.json. Same behavior, but seed.json is a frozen path (needs a matching CASES.md change and the generator's planted data must change too).
  - (c) The engine reads the system clock, with an override. Real-use friendly, but the harness and the demo are no longer repeatable.
- Formulas I will build unless you change them:
  - LATE RISK: today + leadTimeDays + transitDays (calendar days) strictly after rfq.needBy. Landing on the need-by date itself is not late. No customs-clearance buffer is added; that limit goes in LIMITS.md.
  - EXPIRED: validUntil strictly before today. A quote valid until today is still valid today.
- Recommendation: (a). Record in spec section 11: "the engine reads rfq.today, never the clock; LATE RISK and EXPIRED rules as above".

### Q3. MUST ANSWER: how E2.4 and E2.10 pass in slice 2 without building slice 6
- Question: E2.4 (expired quote, approval refused until acknowledged) and E2.10 (export before approval refused) call `approve()` and `exportCsv()`, which are slice 6 stubs. The harness rejects a "not implemented" throw as a refusal on purpose (`refuses()` in evals/cases.mjs). Spec section 9 and floors.json put E2 at 10 of 10 in slice 2. How do both hold?
- Why it matters: It touches a frozen case rule, the E2 floor, and the slice order. It is also the easiest place to pass a trap by accident.
- Options:
  - (a) Build only the refusal paths now. `exportCsv(x)` throws a named `Refusal` error unless x is an ApprovedComparison, and no ApprovedComparison can exist until slice 6, so it always refuses for now. `approve(comparison, decision)` throws `Refusal` when the reviewer, reason code or award quote is missing or invalid, or when the awarded quote carries an EXPIRED flag that is not in `acknowledgedFlags`; if every check passes it still throws NotImplemented (success path is slice 6). Nothing creates an approved record, no ledger, no CSV. E2.4 and E2.10 go green on real refusals, and slice 6 must still make E5.3 (approve then export works) pass.
  - (b) Leave E2.4 and E2.10 red, E2 ends slice 2 at 8 of 10 with floor 8 gating. This lowers a written floor (10) so it needs your written OK, and spec section 9 says E2 green at slice 2.
  - (c) Move E2.4 and E2.10 into the slice 6 floor and keep E2 gating at 8 until then. Same floor problem as (b), plus a spec edit.
- Risks of (a) that the builder will handle: the case only checks "throws something that is not NotImplemented", so a crash (a TypeError from reading a missing field) would pass by accident. The refusal must be an explicit named error with a message that says why, and I will ask reliability-architect to try the accident cases (see section 4). Also the success path in `approve()` stays red under E5, so "approval works" is not claimed.
- Recommendation: (a).

### Q4. MUST ANSWER: provenance label for MPF, HMF and the USMCA claim
- Question: Two public output values need a decision: (1) MPF and HMF inputs currently show the seed label "default (illustrative, verify with broker)", which is not one of the four allowed values (from quote, user assumption, default (illustrative), computed). (2) Is "USMCA qualifies" a "from quote" or a "user assumption" value, and should the Duty and MPF lines list it as an input?
- Why it matters: Provenance strings are public output and E3.4 is meant to prove every value has one of the allowed labels, but the current check only tests that the label is non-empty, so it passes with any text (audit N3, N4). Strengthening E3.4 edits a frozen case.
- Real practice for (2): the supplier says the part is USMCA originating, but the importer is the one who must hold the certification of origin to claim duty-free treatment, and MPF is not charged on USMCA originating goods (both UNVERIFIED here, verify with a customs broker). So the claim starts as the supplier's word, which is "from quote", and it deserves a check reminder.
- Options for (1):
  - (a) The engine always emits the plain label "default (illustrative)" and moves the broker wording into a separate `note` on the input ("verify with broker"). The four-value set stays closed. The seed is untouched. This matches the slice 1 reliability advice (illustrative goes in a note, not in the label).
  - (b) Add a fifth allowed value. Changes the public set and spec section 5.
  - (c) Keep the label as is and loosen E3.4 to accept it. Weakens the check.
- Options for (2): (a) "from quote" (what spec section 11 already lists), shown as an input on Duty and MPF when USMCA zeroes them, plus a new USMCA CHECK flag (see Idea 3); (b) "user assumption" (what reliability proposed); (c) leave as is, hidden.
- Recommendation: (1) (a); (2) (a) without the flag unless you take Idea 3. Also tighten E3.4 so each `inputs[].provenance` must be one of the four values (needs your OK because it edits a frozen case; it only makes the check stricter).

### Q5. Not blocking: the stale lines in specs/evals-and-harness.md
- Question: May the builder fix the four stale lines? Line 3 says the evals spec applies while the rest stays "Tier 1" (the project is Tier 2); line 11 says "4 seeded quotes plus 6 single-element checks" (E1 now has 15); line 13 says E3 has 6 cases (7 now); lines 32 and 34 show floors E1 10, E3 6 and E5 at slice 4 (floors.json says 15, 7 and slice 6).
- Why it matters: specs/ changes only with your approval. It has waited since slice 0, and slice 2 changes the E2 and E3 rows again, so the next honest edit is a good time.
- Recommendation: yes, fix all of them in one edit and list it in section 11. I will not touch specs/ until you answer; code does not depend on it.

## Reversible defaults (proceeding with these unless you say otherwise)

| Item | Default | What real US practice says (UNVERIFIED unless noted) | Why reversible |
| --- | --- | --- | --- |
| Flags never change numbers | The flag step is a separate function that reads the same inputs and returns strings only; compute() never calls it, never sees a flag, and the ranker gets no flags. EXPIRED, LATE RISK and EXCESS MOQ quotes still rank, marked (spec section 6). A new check proves it (Idea 2). | A flag is a reminder to a person, not a price change; the award stays human (autonomy table). | Internal structure |
| Decision date format | `rfq.today`, `rfq.needBy` and `validUntil` must be real calendar dates written YYYY-MM-DD, compared as whole days with UTC date arithmetic (no time zones). A malformed `validUntil` abstains with needs `validUntil`; a blank one gives VALIDITY UNKNOWN. | Quote validity is usually stated as a date; whether the last day counts is a commercial habit, UNVERIFIED. | Parser only |
| LATE RISK math, seed check | Late if today + lead + transit is after needBy. Seed date 2026-12-21, need-by 2027-03-15 (day 74 of 2027). My hand arithmetic by day of year (not run): A 45+32 = 77 days lands 2027-03-08 (7 days of slack, not late); B 70 days lands 2027-03-01; C 29 days lands 2027-01-19; D 21 days lands 2027-01-11 (corrected by the builder: 1 + 20 = 21 days from 2026-12-21). E2.5 sets A's lead to 90: 122 days lands 2027-04-22, late. | Lead time is to ready-to-ship, then transit; customs entry and inland trucking add days the formula ignores (UNVERIFIED size), so LIMITS.md says LATE RISK is an optimistic check. | A buffer input could be added later |
| EXCESS MOQ threshold | Flag when MOQ is strictly more than 2 x need qty (spec section 6 words it on MOQ, not on the pack-rounded order qty). 800 against a need of 400 is not flagged, 801 is. The flag note quotes the engine's memo amount; when annual qty is blank it says the carrying cost needs annual qty. E2.3 uses MOQ 2000 vs 400 (5x). | The 2x figure is the spec's rule of thumb, not a standard; no source fetched. | One constant |
| DDP CHECK meaning | Shown on every DDP quote, always (it is a reminder, not a detection): confirm the supplier priced current duties, who is importer of record, and that no tariff surcharge clause can be added later. DDP never adds freight or duty (already true, E2.2). A DDP quote that also carries freight or a duty rate gets INPUT CONFLICT as well. | Under DDP the seller delivers cleared and duty paid; whether the seller or the buyer is the US importer of record varies and must be confirmed, UNVERIFIED. | Text and trigger |
| FX EXPOSURE | On every ranked non-USD quote; note names the currency and the FX rate used (engine value). | A price held in CNY moves with the exchange rate between quote and payment. | Text only |
| Customs value below 0 | Stays an abstain with needs `intlFreightInsuranceInPrice` (already built in slice 1). No new flag name. A frozen case is proposed in Idea 1. | The deduction cannot exceed the price paid; a bigger figure is an input error, UNVERIFIED as a customs rule. | Existing |
| Currency allow-list (security LOW-1) | Currency must be exactly three capital letters and be USD or a key of assumptions.fx. Anything else abstains with needs `currency` and the bad text is never echoed into engine strings. | ISO 4217 codes are three letters. | Validation only |
| Freight key allow-list (security LOW-1) | Only origin, main, destination are read. Other keys are never echoed in notes; the Freight note says "1 unrecognized freight field ignored" and INPUT CONFLICT is flagged. The UI still renders engine strings with textContent (slice 5). | Not applicable | Note text |
| Quote ids | A blank or duplicate id abstains (needs `id`), and `_rfq` is reserved. Today a blank id would collide in `results`. | Not applicable | Validation only |
| SINGLE VALID QUOTE | Exactly one ranked quote puts SINGLE VALID QUOTE in `flags._rfq`; zero ranked puts NO VALID QUOTE. The engine adds no winner wording; "no winner language" is a slice 5 text rule. | A one-quote comparison is not competitive bidding, which the sourcing role is about (public job posting in PROJECT_MEMORY.md). | Flag names covered by Q1 |
| Abstained quotes and flags | An abstained quote gets only NEEDS INPUT in `flags[id]`, never date or MOQ flags, and has no `results` entry (already true). | Not applicable | Output detail |
| E3.2 design (monotonicity) | See the E3.2 block below: exact cents, 17 inputs, 60 generated quotes, plus a "the bump actually changed something" guard so the check cannot pass by ignoring an input. | Not applicable | Harness code |
| Harness wiring (audit N1, N2, N5) | run.mjs runs `selfTest()` from evals/exact.mjs before the cases and prints one line "Exact calculator self-test: PASS or FAIL" (a fail counts as a gate fail). A second line "Answer key matches frozen literals" compares data/answer-key.json E1 entries with the literals in evals/cases.mjs; to do that without copying numbers, the E1 key objects in cases.mjs move into one exported constant that both `golden()` and the check read. That refactor changes no asserted value; if you want cases.mjs treated as frozen to the byte, say so and I will instead parse the literals. The E3.7 independence check also rejects `import(` and `require(` of src/. | Not applicable | Harness only |
| Generator | evals/gen.mjs gives every generated quote a validUntil and a need-by-compatible lead time so most rank without LATE RISK; flags on generated quotes do not change any exact-calculator number. Generated quotes carry all three freight keys even when the Incoterm does not need them, so INPUT CONFLICT will fire on many of them; harmless. | Not applicable | Test data |
| Floors | E2 floor stays 10 and E3 floor stays 7. E2 and E3 flip to `gating: true` only after activity-auditor PASS on slice 2, never before. Any E2 case that goes green early is reported as such and not counted until then. | Not applicable | Already the rule |
| Spec text | Section 11 gets one line for each answer and default above; the 2026-12-18 "quote date" to "today" change is cited, not re-asked. | Not applicable | Spec edit needs your OK anyway |

### E3.2 design (monotonicity), for your review
- Rule being tested: raising one cost input, with everything else unchanged, never lowers `totalLanded` (integer cents, compared with `>=`, no tolerance) or the exact unit cost.
- Inputs bumped, one at a time, per quote: unit price (+10%, rounded up to 2 decimals), freight origin, main and destination (+100 dollars each), duty mfn (+0.01), duty additional (+0.01), nre (+1,000), deposit % (+0.1, capped at 1), days paid early (+10), transit days (+10). Assumptions bumped for the whole set at once: carrying rate, cost of capital, insurance rate, HMF rate, broker fee (+25% each), and MPF rate, min and max (+25% each). That is 17 inputs. A bump that does not apply to the quote's Incoterm (origin freight on FOB) must leave the total equal, which `>=` allows.
- Inputs left out, with the reason: FX (a higher CNY per USD makes USD cost lower), intlFreightInsuranceInPrice (a bigger deduction lowers customs value and so duty), nreAmortizationQty (a bigger divisor lowers the share), MOQ, pack multiple and need qty (they can move the order into a cheaper price break, so total can fall), lead time (no cost effect).
- Size: 60 generated quotes (fixed seed, different from E3.7's seed 7) x 9 per-quote bumps plus 8 whole-set bumps, about 600 small compares, well inside the 10 second budget.
- Guard: for each of the 17 inputs, at least one of the 60 quotes must get strictly more expensive, so an engine that ignores an input cannot pass.
- Known limit, written down: price-break jumps are not covered because the generator has one break per quote; E1.5 covers the break boundary.

## 3. Ideas (3 maximum, none will be built unasked; each new case in a frozen set needs your OK)

### Idea 1. Four new E2 cases for traps the slice 2 rules create but no case covers
- The idea: (i) E2.11 customs value below 0 (a CIF quote whose in-price freight exceeds its goods value) abstains with needs `intlFreightInsuranceInPrice`; (ii) E2.12 INPUT CONFLICT on a DDP quote carrying a duty rate and on a FOB quote carrying intlFreightInsuranceInPrice, with the numbers unchanged; (iii) E2.13 an odd currency string (`<img src=x>`) abstains and the string never appears in any output; (iv) E2.14 a freight key with odd text is never echoed. E2 would be 14 cases with floor 14.
- Evidence it fits his flow: the slice 1 checkpoint logged two of these as ideas not built (currency and freight key allow-lists, customs value below 0), security slice 1 LOW-1 reproduced the echo, and reliability slice 1 line 224 says the customs value case "has no case". The public job posting (PROJECT_MEMORY.md) asks for import and compliance experience, so a CIF quote with a bad deduction is a realistic input mistake.
- Cost: about 2 hours (hand-built inputs, no new calculations).
- Eval case it needs: E2.11 to E2.14 as described; floors.json E2 floor 10 rises to 14.

### Idea 2. A check that flags never change numbers
- The idea: E3.8 runs `compare` on 100 generated quotes with `rfq.today` set to three different dates (early, in the middle, after every need-by) and asserts every total and every rank is identical in all three runs, while the flag sets differ. This proves "flags never change numbers" by mechanism, not by reading the code.
- Evidence: spec section 6 title "validation flags, never fixes" and CLAUDE.md hard rule; spec section 6 says EXPIRED is "ranked but marked"; the date source decision in Q2 is exactly where a number could start to depend on the date.
- Cost: about 1 hour.
- Eval case it needs: new E3.8; E3 floor 7 rises to 8.

### Idea 3. A USMCA CHECK reminder flag, like DDP CHECK
- The idea: on a quote with USMCA qualifies ticked, the flag USMCA CHECK reminds the reviewer to confirm the certification of origin is on file, because that tick zeroes duty and MPF and is the biggest single swing in quote C's cost.
- Evidence: it copies the pattern the spec already uses for DDP (spec section 6 DDP CHECK, feature file DDP scenario); C is the seeded USMCA quote (spec section 8). Real practice that the importer holds the certification is UNVERIFIED here, verify with a broker. I do not have a call quote on this and will not invent one.
- Cost: about 1 hour.
- Eval case it needs: new E2.15 (USMCA CHECK appears on C, the numbers are unchanged, and unticking the box produces the duty line again); E2 floor rises with the case.

## 4. Questions for the other agents

For reliability-architect (before code):
1. Please re-check my day-of-year arithmetic: seed date 2026-12-21 is day 355 of 2026; +77 gives 2027 day 67 (March 8); +70 gives day 60 (March 1); +122 gives day 112 (April 22); need-by 2027-03-15 is day 74. I did not run code.
2. Q3 option (a): `refuses()` accepts any throw that is not named NotImplemented. List the accidental passes you can think of (approve called with undefined, a decision missing its reviewer, exportCsv called with null) and confirm that an explicit named `Refusal` error with a reason is enough, or say what extra check E2.4 and E2.10 need so they cannot pass on a crash.
3. E3.2 list: is every one of the 17 bumped inputs truly monotone given the rounding chain (carrying uses the rounded duty, MPF is clamped, NRE share is capped, the cap applies before customs value)? Is any excluded input monotone after all, or any included one not?
4. Q1 structure: does `flagNotes` keyed by quote id plus `_rfq` risk a collision or a path where abstained quotes leak a number?
5. Q2 (a): any case in E1 to E4 where adding `rfq.today` changes a frozen result (E1.5 spreads `s.rfq`, which would carry it through)?

For security-reviewer (at the diff review): flag notes and `needs` strings must never contain raw user text (currency, freight keys, supplier name); please try an odd currency, an odd freight key, a `__proto__` key and a `validUntil` string with markup. Also confirm the date parser cannot throw on a non-string.

For activity-auditor: please check that E2.4 and E2.10 are reported as passing on refusal paths only, with approve success still unbuilt; that E2 and E3 are marked gating only after your PASS; and that the harness output shows the new self-test and answer-key lines.

## 5. Answers (Lakshya fills in)

Date: 2026-12-18 (Lakshya, in chat: "1a 2a 3a 4a 5 yes, ideas 1 2 3")

- Q1 flag names, home and shape (a / b / c, and which of the four extra names to drop): (a), keep all extra names.
- Q2 today and LATE RISK (a / b / c; confirm strictly after need-by, expired strictly before today): (a), confirmed.
- Q3 E2.4 and E2.10 without slice 6 (a / b / c): (a), refusal paths only.
- Q4 provenance label and USMCA class (1: a / b / c, 2: a / b / c, tighten E3.4 yes or no): (a); E3.4 tightened to the four allowed values.
- Q5 fix the stale lines in specs/evals-and-harness.md (yes or no): yes.
- Reversible defaults: any to change? None; all accepted.
- Ideas 1 to 3: later, no, or build at slice __: build all three in slice 2 (E2.11 to E2.14, E3.8, USMCA CHECK with E2.15).

## Ideas logged during the build (not built)

- Flag EXCESS units when the pack multiple, not the MOQ, forces the order above 2x need (reliability slice-2 edge case 5).
- Boundary assertions: MOQ exactly 2x need (no EXCESS MOQ) and arrival exactly on need-by (no LATE RISK).
- "What would flip the ranking" readout for the top two quotes (reliability idea 1, slice 5).
- E2.12 USMCA half: assert a duty rate on a USMCA quote also gets INPUT CONFLICT (re-audit note; needs Lakshya's OK, frozen set).
