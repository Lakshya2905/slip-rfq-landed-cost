# Reliability review: slice 2 (plan, before code)

Reviewer: reliability-architect, 2026-12-18. Model: Opus (claude-opus-5-5). Branch slice-2, uncommitted doc changes. I read every file named in the brief. I did not run the harness or any code in this session. Every number below is hand arithmetic, shown in full where it matters. I did not edit src/, specs/, evals/ or data/. PRIVATE_NOTES.md was not opened.

## Verdict: BLOCKED (3 items, each clears with one answer from Lakshya)

- B1. E2.14 in the frozen CASES.md conflicts with the approved checkpoint default on unknown freight keys (abstain vs flag and ignore).
- B2. As planned, approve() could refuse every call and still pass E2.4 and E2.10, and so could a crash. A stricter refuses() and one differential check are needed. Both change case code, so they need Lakshya's OK.
- B3. Date inputs have three gaps that would lead to a silent guess: fractional lead times, rolled-over calendar dates such as 2027-02-30, and a malformed rfq.today or needBy.

Each one has a recommended answer below, so a single "yes to the recommendations" clears all three. Everything else in the plan is sound. The items marked SHOULD are builder details that need no spec change.

---

## 1. Plan review (builder's plan, item by item)

| Plan item | Assessment | Cite |
| --- | --- | --- |
| Separate flags step that returns strings only | Sound. Run it after `ranked` is built, over frozen inputs and frozen results. The EXCESS MOQ note quotes the memo amount, so the step reads results but must never write to them. E3.8 is the mechanism that proves it. | spec 11 line 125; src/engine/index.mjs:202, 227-232 |
| rfq.today from the harness | Sound (see answer Q-a below). It fails closed: if the copy is missing, E2.4 and E2.5 go RED, never false green. | evals/run.mjs:10, 14; seed.json:3 |
| Full validation with currency and freight key allow-lists | Sound, but freight keys conflict with frozen E2.14 (B1). For currency, the needs path today echoes user text: `fx.${quote.currency}` (index.mjs:63). The regex check must run before any string is built. | index.mjs:62-63, 114 |
| Refusal-only approve() and exportCsv() | Not enough as planned (B2). | evals/cases.mjs:31, 97-101, 117-118 |
| Provenance labels cleaned to the four values | Sound. The seed labels at seed.json:16-17 stay untouched, and the engine maps them to "default (illustrative)" plus a note. Also tighten the CASES.md E3.4 wording, which lists three values and leaves out "computed" (CASES.md:168). | index.mjs:42; CASES.md:168 |
| E3.2 monotonicity over exact cents | Sound for the 17 inputs (proof in section 2). One guard cannot pass as designed: MPF min never binds on generated quotes. The fix is below. | checkpoint slice-2.md:99-102; gen.mjs:10, 14 |
| E3.8 date invariance | Sound. Make it stronger at no extra cost: deep-equal `results` and `ranked` (not only totals), equal abstained ids, add a fourth run with no rfq.today, and require that the flags differ between runs. | CASES.md:171 |
| E2.11 to E2.15 | E2.11, E2.12 and E2.13 are pure. E2.14 is blocked (B1). E2.15 needs exact assertions written down (section 3). | CASES.md:158-162 |
| selfTest wiring, answer-key vs cases check | Sound. A selfTest fail must count as a gate fail, not only print a line. | evals/exact.mjs:114; audit slice-1 N1, N2 |
| Floors E2 15, E3 8, gating after PASS | Sound and consistent with specs/evals-and-harness.md:33-34. floors.json:4-5 still reads 10 and 7, so raise both only after the audit PASS. | evals/floors.json:4-5 |

---

## 2. Answers to the brief's five checks

### Q-a. How rfq.today reaches E2.4 and E2.5. Recommendation: option (a), copy it in evals/run.mjs.
- E2.4 and E2.5 pass `s.rfq` unchanged (cases.mjs:99, 104). run.mjs gives every case `structuredClone(seed)` (run.mjs:14). One line after the parse at run.mjs:10, `seed.rfq.today = seed.today`, reaches every case, including E1.5's spread `{ ...s.rfq, needQty }` (cases.mjs:44).
- Why (a) beats (b):
  - It fails closed. If the copy is missing, the engine sets DATE CHECKS SKIPPED, E2.4 finds no EXPIRED, and E2.5 finds no LATE RISK. Both go RED. Nothing can go false green.
  - Seed bytes stay the same, the generator check (data/generate.mjs --check) is unaffected, and no CASES.md edit is needed.
  - Option (b) would duplicate `today` in two places in seed.json and would also need PLANTED and CASES.md changes, for no gain in behavior.
- Two additions make (a) trustworthy:
  1. Print one harness line, "Decision date: 2026-12-21 (seed.today copied to rfq.today)", so the evidence sits in the pasted table.
  2. E3.8 must include a run with no rfq.today and assert that DATE CHECKS SKIPPED is in `_rfq`, with no EXPIRED and no LATE RISK on any quote. Add a static check that src/engine contains no `Date.now(` and no `new Date()` with empty parentheses (the same style as the E3.7 regex at cases.mjs:138). Together these prove the engine has no clock fallback. Without them, an engine that quietly read the clock would still pass E2.4, because 2026-12-01 is in the past either way.
- Frozen-result check (checkpoint question 5): adding rfq.today changes no E1 to E4 number. No case deep-compares `results` or reads `results.X.flags` (I checked every case in cases.mjs:35-169). E4.3's deepEqual is over ranked ids only (cases.mjs:163). The new date flags cannot change any total, as long as the flag step never throws. E3 runs it over 500 generated quotes, so a throw would show up there.

### Q-b. E3.2: which inputs are monotone through the rounding chain
Lemma. `divR(n, d) = floor((2n + d) / (2d))` (index.mjs:39) is non-decreasing in n for a fixed d > 0, and non-increasing in d for n >= 0. The clamp `x < lo ? lo : x > hi ? hi : x` (index.mjs:130) is the median of lo, x and hi when lo <= hi, which validation enforces (index.mjs:86). It is non-decreasing in all three. `min(a, b)` (the NRE cap, index.mjs:120-121) is non-decreasing in both. Compositions of non-decreasing functions are non-decreasing.

Structure of compute() (index.mjs:101-146):
- The only subtraction is `cv = G - ded + N` (index.mjs:123). `ded` depends only on intlFreightInsuranceInPrice and FX.
- The denominators are fxM, M, fxM x amortization qty, M x M x 365, M x 365, and Q.
- So an input is monotone if it is not FX, not intlFreightInsuranceInPrice, not nreAmortizationQty, and not something that changes Q or the price break.

| Input | Monotone? | Path (each step non-decreasing) |
| --- | --- | --- |
| Unit price | yes | G, then I, cv, D, MPF, HMF, P and C. The break is chosen by Q only (index.mjs:108). Bump the break that Q selects. |
| Freight origin, main, destination | yes | F, then I and C. A line the Incoterm does not need is not added (index.mjs:113), so the total stays equal. |
| Duty mfn, additional | yes | D, then C. DDP or USMCA stays equal (index.mjs:125). |
| nre | yes | nreTotal and the raw share both rise, so the capped N rises, then cv (non-DDP), D, MPF, HMF and C. Caveat: going from 0 to 1,000 needs nreAmortizationQty. Generated quotes always carry it (gen.mjs:18), but seed quotes A, B and C do not, so they would abstain. |
| Deposit % | yes | P (index.mjs:135). A cap at 1 gives equal. |
| Days paid early | yes | P. |
| Transit days | yes | C (index.mjs:137). |
| Carrying rate | yes | C. The memo is outside the total. |
| Cost of capital | yes | P. |
| Insurance rate | yes | I, on EXW, FCA and FOB only. |
| MPF rate, min, max | yes | The clamp is monotone in each of the three. |
| HMF rate | yes | HMF on ocean, non-DDP quotes. |
| Broker fee | yes | B on non-DDP quotes. |
| intlFreightInsuranceInPrice | no, reverse | ded rises, so cv falls, so D, MPF and HMF fall, so C falls. Total is non-increasing (a valid reverse property). |
| nreAmortizationQty | no, reverse | It is in the denominator, so N falls, then cv falls, and everything downstream falls. Total is non-increasing. |
| FX | neither direction under rounding | Counterexample below. Do not assert any property for FX. |
| MOQ, pack, need qty | no | Q can cross into a cheaper break (E1.5: 950 units cost 180,633.80, 1,000 units cost 181,690.14 at a lower unit price, CASES.md:91). |
| Lead time, validUntil | invariant | No cost effect. Add both as equality checks (cheap, and it ties into E3.8). |

FX counterexample, hand-calculated: a CIF CNY quote with goods 300.00 CNY (30,000 CNY cents) and intlFreightInsuranceInPrice 100.01 CNY (10,001 cents).
- FX 2.000000: G = 30000 / 2 = 15000; ded = 10001 / 2 = 5000.5, which rounds half-up to 5001; cv = 9,999 cents.
- FX 2.000001: G = 14999.9925, which rounds to 15000; ded = 5000.4975, which rounds to 5000; cv = 10,000 cents.
- Raising FX raised customs value by 1 cent, so duty can rise by 1 cent. FX is not reliably monotone in either direction.

Two defects in the E3.2 design (checkpoint slice-2.md:99-102). Both are SHOULD fixes for the builder:
1. The MPF min guard can never pass. Generated goods are at least 120 x 400 = 48,000.00 (USD), or 800 x 400 / 7.10 = 45,070.42 (CNY), because Q >= need 400 (gen.mjs:10, 11). The deduction is at most 3,000 USD, or 21,000 / 7.10 = 2,957.75 for CNY (gen.mjs:22). So customs value is at least about 42,112. Raw MPF is then at least 0.003464 x 42,112 = 145.88, which is well above the bumped min of 34.58 x 1.25 = 43.23, so the min never binds on any generated quote. The MPF max guard is close to the edge as well: it binds only when customs value is above 670.86 / 0.003464 = 193,666, which needs MOQ 1000 and a high base price, about 7% of quotes. Fix: run both MPF clamp bumps against a test baseline of `mpf { rate 0.003464, min 100, max 200 }` (test values, not rates), so both clamps bind on many quotes. Any baseline is valid for a monotonicity check.
2. A bumped quote that abstains must fail the case, not be skipped. Assert that `results[id]` exists after every bump (the same rule as E3.7 at cases.mjs:141).

Also add the two reverse properties (intlFreightInsuranceInPrice and nreAmortizationQty: raising never raises the total). They cost about 20 minutes and cover the only two subtraction and denominator paths that E3.2 leaves out. Keep each bump small enough that customs value stays at or above 0.

### Q-c. Trap purity and expected outcomes
- E2.3 (cases.mjs:93-96): MOQ 2000 vs need 400. The rule is strictly more than 2 x 400 = 800, and 2000 > 800, so EXCESS MOQ fires. Q = max(400, 2000) = 2000, and pack 20 divides it, so orderQty is 2000. The break change to minQty 2000 is not needed (the 300+ break already covers it) but it is harmless. It is one idea, "MOQ 5x". Pure.
- E2.4 (cases.mjs:97-101): only validUntil changes. 2026-12-01 is before 2026-12-21, so EXPIRED. Pure. See B2 for the refusal half. The case's reasonCode is 'LOWEST_LANDED'. If slice 2 adds a reason-code allow-list without that code, approve() refuses for the wrong reason and the case passes on the wrong path. Slice 2 should check only that reasonCode is a non-empty string matching `^[A-Z_]{1,40}$` and leave the list to slice 6.
- E2.5 (cases.mjs:102-104): only lead time changes. 2026-12-21 is day 355 of 2026, which leaves 10 days in 2026. 90 + 32 = 122 days lands on 2027 day 112 = April 22 (Jan 31 + Feb 28 + Mar 31 = 90, plus 22). That is after March 15 (day 74), so LATE RISK. Pure.
- E2.12 (CASES.md:159): an FOB quote with intlFreightInsuranceInPrice. The engine deducts only on CIF, CIP and DAP (index.mjs:29, 122), so cost does not change. Required assertions:
  - (i) A's total equals the total from an unmodified A in the same run (12,831,451 cents, E1.1).
  - (ii) INPUT CONFLICT is on the modified A.
  - (iii) INPUT CONFLICT is NOT on the unmodified A. Without (iii), a flag that always fires passes the case.
  - Use a clearly positive value such as 2400. Define the trigger as "present and not 0". The freight filter at index.mjs:114 uses truthiness, so 0 is not a conflict. Keep the two rules the same.
- E2.15 (CASES.md:162): "numbers unchanged" needs a baseline. Seeded C already has USMCA ticked and has no dutyRate (seed.json:35). The checkpoint idea "unticking the box produces the duty line again" (checkpoint slice-2.md:123) is impossible as one change, because unticked C abstains with needs dutyRate. Write the case as:
  - (i) USMCA CHECK is in flags.C.
  - (ii) C's total equals 9,438,673 (E1.3).
  - (iii) B has no USMCA CHECK.
  - (iv) Unticked C abstains with needs including dutyRate. This shows the tick is the only reason C needs no rate, and it is pure.
- E2.11 (CASES.md:158): B with intlFreightInsuranceInPrice 90000. cv = 85,600 - 90,000 = -4,400.00, so B abstains with needs intlFreightInsuranceInPrice (already built, index.mjs:91). Also assert there is no `results.B` entry. A deduction exactly equal to goods gives cv 0, which ranks with 0 duty. That is allowed by the rule "below 0 abstains" (spec 11 line 112).
- E2.13 (CASES.md:160): two sub-checks, each pure.
  - `<img src=x>` abstains with needs 'currency', and `JSON.stringify(compare output)` does not contain the text. Today it would leak through `fx.${currency}` (index.mjs:63).
  - 'EUR' with no FX abstains with needs including 'currency'. SHOULD: emit `['currency', 'fx.EUR']` when the code matches `^[A-Z]{3}$`, so the reviewer learns the fix is an FX rate (a user assumption), not the quote. Echoing a code that passed the regex is safe. The frozen case uses includes, so both entries pass.
- E2.14: blocked (B1).

### Q-d. Refusal design (checkpoint question 2)
Accidental passes under `refuses = (fn) => assert.throws(fn, (err) => err.name !== 'NotImplemented')` (cases.mjs:31):
1. approve() that always throws Refusal. This passes E2.4 forever, because the success path is unbuilt and nothing distinguishes the two. This is the main hole.
2. A TypeError from `decision.acknowledgedFlags.includes` when the list is undefined, from `comparison.flags[id]` on a missing id, or from `decision.reviewer.trim()`.
3. exportCsv(null) or exportCsv(undefined) throwing a TypeError before any brand check.
4. A refusal for the wrong reason: a reason-code list without LOWEST_LANDED, or the awarded quote missing from the comparison.
5. A forged comparison. Whoever calls approve() with `flags.B` stripped of EXPIRED gets past the check, because compare() output is a plain mutable object (index.mjs:232).
6. exportCsv refuses everything in slice 2 by construction. That is honest, but E2.10 is then trivially green until slice 6. Report it as "refusal path only".

A named Refusal on its own is necessary but not enough. Recommend all three of the following (B2):
- (i) Tighten refuses() to `err.name === 'Refusal' && typeof err.code === 'string'`. This can only turn a pass into a fail, never the reverse. The precedent is the approved E3.4 tightening (checkpoint slice-2.md:145). It catches holes 2 and 3.
- (ii) A differential check: the same E2.4 decision with `acknowledgedFlags: ['EXPIRED']` must NOT throw a Refusal. In slice 2 it throws NotImplemented, which is the success stub. Also assert that the refusal in the unacknowledged run has `code === 'UNACKNOWLEDGED_FLAG'`. This proves the flag caused the refusal and catches holes 1 and 4.
  - Option 1 (recommended): add it inside E2.4 as a stricter edit.
  - Option 2: add it as E2.16, which raises the E2 floor to 16.
  - Either way, it needs Lakshya's OK.
  - In slice 6, E2.4's acknowledged branch will start returning a record instead of throwing NotImplemented, and the assertion still holds.
- (iii) Brand both objects with WeakSets, as RANKABLE already does (index.mjs:45). compare() registers its output in a COMPARISONS WeakSet and deep-freezes it, and approve() refuses unbranded input (code 'NOT_A_COMPARISON'). exportCsv checks an APPROVED WeakSet first, before reading any property. Brand checks are needed because a check like `x.approved === true` can be forged. Add `exportCsv({ ...r, approved: true })` refuses to E2.10 as a stricter assertion. This closes holes 3 and 5. Freezing breaks no case, because no case mutates compare output (cases.mjs:35-169).

### Q-e. Section 11 rules that conflict with a frozen case
- Conflict (B1). CASES.md:161 says E2.14 "freight key other than origin, main, destination: abstain, needs freight". The approved defaults say an unknown key is ignored, with a note, and INPUT CONFLICT (checkpoint slice-2.md:22, 87). Spec 11 line 129 names the case without saying which behavior applies.
- Wording drift, not a behavior conflict. CASES.md:168 E3.4 lists "(quote, user assumption, default)", but spec 11 line 128 and the PROVENANCE constant (index.mjs:7-12) have four values, including "computed".
- Superseded row. The checkpoint default "E2 floor stays 10 and E3 floor stays 7" (checkpoint slice-2.md:94) was overtaken by ideas 1 to 3. The evals spec (lines 33-34) is right. No action is needed beyond the floors.json raise after PASS.
- No other conflict found. "landedCost() no longer returns flags" (spec 11 line 125) breaks nothing, because no case reads `results.X.flags`. "An abstained quote gets only NEEDS INPUT" is consistent with E2.1, E2.6 and E2.9. The answer-key messy entries (data/generate.mjs:48-49) expect needs ['dutyRate'], ['currency'] and ['intlFreightInsuranceInPrice'], and slice 2 validation adds nothing to those three.

---

## 3. Edge cases the asserted examples miss

| # | Input | Expected behavior | New asserted example? |
| --- | --- | --- | --- |
| 1 | validUntil '2027-02-30' | Abstain, needs validUntil. A plain `Date.UTC` rolls it over to March 2 without warning. Parse Y, M and D, build the date, and check that the UTC year, month and day round-trip. | Yes, as part of B3; it can go in E2.4's family or a parser self-test |
| 2 | leadTimeDays 45.5 | Abstain, needs leadTimeDays. Today it is accepted (`nonNeg`, index.mjs:73), and lead time is missing from the whole-number list in spec 11 line 119. The date math would otherwise have to round silently. | Yes (B3) |
| 3 | rfq.today 'tomorrow' or rfq.needBy '2027-13-01' | DATE CHECKS SKIPPED with a note naming the field (never its value). Numbers and ranking unchanged. No quote abstains, because cost does not depend on dates. | Yes (B3), inside E3.8 |
| 4 | Quote id '_rfq', '__proto__' or '(no id)', or two blank ids | Abstain with needs id, and no `flags`, `flagNotes` or `results` key is written for that quote. Today `flags[id] = []` runs before validation (index.mjs:220-221), so an abstained `_rfq` would write into RFQ-level flags, and `__proto__` would set the object's prototype. SHOULD: build flags, flagNotes and results with `Object.create(null)` and list a bad-id abstention under `id: null`. | No, builder detail plus the security review |
| 5 | MOQ 300, pack 1000, need 400 (Q = 1000, 2.5x need) | Spec section 6 tests MOQ only, so no EXCESS MOQ, although the memo shows the cost. A pack multiple that forces excess is a real gap. Logged as an idea for Lakshya (flag on order qty, not MOQ), not built. | No (spec choice; log it in the checkpoint ideas) |
| 6 | MOQ exactly 800, need 400 | No EXCESS MOQ (strictly more than 2x). | Optional one-line assertion beside E2.3 |
| 7 | today + lead + transit exactly equals needBy | Not late (strictly after). A as seeded becomes late from 2026-12-29: Dec 28 is day 362, and 362 + 77 - 365 = 74 = March 15, which is equal and so not late. | Optional, cheap in E3.8 |
| 8 | Awarded quote is abstained, or awardQuoteId is not in the comparison | Refusal, code 'AWARD_NOT_RANKED'. | Covered by the B2 differential if listed |
| 9 | Currency 'usd' (lowercase) | Abstain, needs currency. Never assume USD. | Optional sub-check in E2.13 |
| 10 | assumptions.fx.USD present and not 1 | USD always uses 1 (index.mjs:103). Flag INPUT CONFLICT. Do not silently prefer either value. | No |

Day-of-year check (checkpoint question 1): confirmed. 2026-12-21 is day 355 (Nov 30 ends day 334, plus 21). +77 is 2027 day 67, March 8. +70 is day 60, March 1. +122 is day 112, April 22. Need-by 2027-03-15 is day 74. Also C: 29 days lands on January 19, and D: 21 days lands on January 11.

## 4. Abstention: places the planned engine could guess silently
- The freight key typo 'mian' next to a real 'main' is the B1 case. If it is ignored, an extra cost the user typed is dropped and the quote ranks cheaper than the user meant. Abstain is the only behavior that does not guess.
- A fractional lead time or a rolled-over date is B3.
- An approve() that refuses for an unrelated reason is B2.
- The EXCESS MOQ note when annual qty is blank must say the memo needs annual qty, never quote "0.00" (checkpoint slice-2.md:82). The memo amount is null in that case (index.mjs:142), so the note builder must branch on null.
- An FX EXPOSURE note must quote the FX value the engine used (c.fx), not the seed text.
- A NEEDS INPUT note on an abstained quote must hold only engine-built path names, never an amount. For example, the E2.11 note must not print "-4,400.00". `money()` also formats negative BigInts wrongly: -440050n becomes "-4400.-50" (index.mjs:40).

## 5. Provenance
- Lines and inputs are covered by B3 from slice 1 (index.mjs:166-194). Q4 (a) moves "verify with broker" into a note.
- New values without a class: rfq.today and rfq.needBy (user assumption) and validUntil (from quote). SHOULD: add them to the field classes in spec 11 line 117, and have LATE RISK and EXPIRED notes say "as of 2026-12-21 (decision date, user assumption)".
- usmcaQualifies is "from quote" (spec 11 line 128). It must appear as an input on the Duty and MPF lines when it zeroes them. Today those lines have `inputs: []` (index.mjs:179, 181), so the biggest swing in C's cost has no visible source. Make this part of the E3.4 tightening: every line with amount 0 and a reason note carries the input that caused the 0.

## 6. Feature ideas (two at most; none to build unasked)
1. "What would flip the ranking" readout. For the top two ranked quotes, show the single input change that would swap them (for example, the A additional duty rate at which A ties B). The value to the sourcing lead is high, because it turns the planted insight into a negotiation number. Cost is about 4 hours, because the engine is already linear per input and can solve for the break-even exactly. It fits slice 5, not slice 2.
2. Require acknowledgement of every flag on the awarded quote at approval, not only EXPIRED (LATE RISK, DDP CHECK, USMCA CHECK, INPUT CONFLICT). The value is that the approval record proves the reviewer saw each reminder. Cost is about 1 hour in slice 6. It does not fit slice 2, and it is a spec change.

---

## BLOCKED items with recommended answers

B1. E2.14: unknown freight key (CASES.md:161 vs checkpoint slice-2.md:22, 87)
- Choice:
  - (a) Abstain with needs 'freight', as frozen CASES.md says.
  - (b) Ignore the key and flag INPUT CONFLICT, as the checkpoint default says. This needs a CASES.md edit.
- Recommend (a). Reasons:
  - An unrecognized key may be a real cost the user expects to count (drayage, exam fee).
  - Ignoring it ranks the quote on a number the user did not intend, which breaks "missing input means abstain, never a default guess" (CLAUDE.md).
  - (a) keeps the frozen case.
- Spec line: "A freight key other than origin, main or destination abstains with needs 'freight'; the key is never echoed." Drop "an unknown freight key" from the INPUT CONFLICT triggers. A known key the Incoterm does not need stays INPUT CONFLICT, ignored with a note (spec 11 line 118). Generated quotes use known keys only (gen.mjs:16), so E3 is unaffected.

B2. Refusals that cannot pass by accident (cases.mjs:31, 97-101, 117-118)
- Recommend all of the following (OK needed because they edit case code; each is stricter only):
  - (i) refuses() requires `err.name === 'Refusal'` with a string `code`.
  - (ii) E2.4 adds the differential: an acknowledged EXPIRED does not throw Refusal, and the unacknowledged refusal has code 'UNACKNOWLEDGED_FLAG'.
  - (iii) E2.10 adds: a forged `{ ...r, approved: true }` is refused.
  - Builder side: WeakSet brands for comparisons and approvals, deep-frozen compare() output, and a reasonCode check that is format-only until slice 6.

B3. Date input rules (index.mjs:73; spec 11 lines 119, 126)
- Recommend these spec lines:
  - leadTimeDays joins the whole-number list.
  - Dates must round-trip as real calendar dates, or a quote's validUntil abstains.
  - A malformed or missing rfq.today or rfq.needBy gives DATE CHECKS SKIPPED, with no abstention and no number change.
- E3.8 covers the missing and malformed rfq.today runs.

## Short recommendations for the builder (no spec change)
1. One line in run.mjs to copy seed.today into rfq.today, plus a printed "Decision date" line.
2. In E3.2, use the MPF test baseline (min 100, max 200), require that bumped quotes still rank, add the two reverse properties, and add lead time and validUntil as equality checks.
3. In E3.8, deep-equal results and ranked across four runs (three dates and none), keep abstained ids equal, require that the flags differ, and add the static no-clock check.
4. Use null-prototype maps for flags, flagNotes and results, and write no flags entry for a bad-id abstention.
5. In E2.12 and E2.15, add a baseline-without-the-flag assertion, so a flag that always fires cannot pass.
6. Fix the E3.4 wording in CASES.md to name all four values (needs OK, wording only).
7. A selfTest failure counts as a gate failure.

## Builder response (2026-12-18)

Blocked items (Lakshya, "B1a B2 yes B3 yes"):
- B1: an unknown freight key abstains with needs "freight" and is never echoed (E2.14). A known key the Incoterm does not need stays an ignored line with a note plus INPUT CONFLICT.
- B2: refuses() now requires a named Refusal with a string code. E2.4 checks code UNACKNOWLEDGED_FLAG and the differential (EXPIRED acknowledged is not refused). E2.10 checks code NOT_APPROVED and that a forged `{ ...r, approved: true }` is refused. compare() output is branded in a WeakSet and deep-frozen; exportCsv checks an APPROVED brand before reading anything; reasonCode is format-only (`^[A-Z_]{1,40}$`).
- B3: leadTimeDays is a whole number. dayNumber() checks the day against the month length, so 2027-02-30 abstains. A missing or malformed rfq.today or rfq.needBy gives DATE CHECKS SKIPPED with no number change (E3.8 runs both).

Recommendations:
1. run.mjs copies seed.today into rfq.today and prints "Decision date". Done.
2. E3.2: MPF test baseline is rate 0.001, min 100, max 200 (the review's min 100 with rate 0.003464 would still never bind, since raw MPF is at least about 145; a lower test rate makes both clamps bind). Bumped quotes must still rank. 18 raising inputs, each must strictly raise at least one quote; the two reverse properties; lead time and validUntil as equality checks. Done.
3. E3.8: five runs (seed date, 2027-03-01, 2026-01-01, none, "tomorrow"), results, ranked and abstained deep-equal; flags must differ; DATE CHECKS SKIPPED on the last two; static check for Date.now( and new Date(. Done.
4. Null-prototype maps for flags, flagNotes and results; a bad, blank, duplicate or "_rfq" id abstains under id null with needs "id" and writes no flags entry. Done.
5. E2.12 and E2.15 have a baseline-without-the-flag assertion. Done.
6. E3.4 wording in CASES.md names all four values. Done.
7. A selfTest failure fails the gate (harness check). Done. Also added: data/answer-key.json is checked against the E1 literals, which now live in one exported E1_KEY.
- EUR with no FX gives needs ['currency', 'fx.EUR']. USMCA and DDP appear as inputs on the zeroed Duty, MPF and Broker fee lines. FX EXPOSURE quotes the FX the engine used. NEEDS INPUT notes list field names only, never amounts.
- Not done: E2.3 boundary (MOQ exactly 800) and the exact-equal LATE RISK boundary are not asserted (frozen set; logged as ideas). The pack-multiple excess gap (edge case 5) is logged as an idea for Lakshya, not built.

Mutation runs this session (scratchpad, not committed), all caught: approve that always refuses (E2.4), approve that crashes (E2.4), export that crashes (E2.10), export that trusts approved:true (E2.10), INPUT CONFLICT always on (E2.12), USMCA CHECK always on (E2.15), a date that changes a total (E3.8), an engine that ignores the decision date (E3.8), transit days that lower cost (E3.2), a non-allowed provenance label (E3.4).

Harness output this session (`npm run evals`, exit 0; full text in reviews/audit/slice-2-evals.txt):

```
Decision date: 2026-12-21 (from data/seed.json)
Harness check: ok evals/exact.mjs selfTest against the E1 hand calcs
Harness check: ok data/answer-key.json matches the E1 literals in evals/cases.mjs
Set  Name            Passed  Floor  Baseline  Gating  Status
E1   Golden math     15/15   15     15        yes     GREEN
E2   Traps           15/15   10     0         no      GREEN
E3   Properties      8/8     7      6         no      GREEN
E4   Ranking         5/5     5      5         yes     GREEN
E5   UI and exits    0/6     6      0         no      RED
Gate: PASS (0 gating set(s) below floor)
```
`npm run evals:strict` exits 1 (E5 not built). E2 and E3 floors rise to 15 and 8 and turn gating only after the audit passes.
