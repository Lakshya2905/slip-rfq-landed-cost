# Checkpoint: slice 0

Written by build-interviewer, 2026-12-18. Status: answered by Lakshya on 2026-12-18 (section 5). The builder does not start any MUST ANSWER item until the Answers section at the bottom is filled in.

## 1. What this slice will build
Slice 0 builds no product code. It proves the eval harness can fail (`npm run evals:strict` prints RED for all 5 sets and exits 1), and it writes the line-by-line hand calculations for quotes A to D in evals/CASES.md, which become real assertions in evals/cases.mjs in place of the matching TODO cases (E1.1 to E1.4, E1.5, E1.7, E1.8, plus E4.3's hand prediction if the numbers allow). It also puts the repo on GitHub with main protected (check "gate / evals" required, enforced for admins) and confirms the Action runs on a push.

Facts checked today: there is no `.git` folder yet (only `.gitignore`), so git init, the GitHub repo, the Vercel link and the three secrets are all still to do. The seed file uses the FY2026 MPF numbers (min 33.58, max 651.50); the research found FY2027 numbers (see Q3).

## 2. Questions for Lakshya (5, most important first)

Q1 to Q5 are the real questions. A short list of reversible defaults follows them; those are not questions.

### Q1. MUST ANSWER: rounding rule for the hand calculations
- Question: How do we round money, so "exact to the cent" means one thing?
- Why it matters: Every E1 answer depends on it, and the frozen cases cannot change after approval. One real fork: quote A is priced in CNY. Converting the unit price to USD first (190.1408 at 4 decimals, times 500 = $95,070.40) differs from converting the whole goods line once (1350 x 500 / 7.10 = $95,070.42). That is a 2 cent gap before duty is even applied.
- Options:
  - (a) Integer cents, each line item rounded half-up at the line. Unit prices stored at 4 decimals. Rates and FX stored as scaled integers (millionths). Goods line for a foreign quote is converted once from the whole CNY amount (Q x price / FX), not from a rounded unit price. Landed unit cost = total cents / Q, shown to the cent, with the total also shown.
  - (b) Same, but convert the unit price first, then multiply by Q (matches the spec wording "G = p x Q" literally).
  - (c) Carry fractions to the end and round once.
- Recommendation: (a). Each line is something a person can re-add by hand, and converting once avoids a rounding step that exists only for the tool. It is a small clarification of spec section 5, so I will log it in spec section 11 once you agree.

### Q2. MUST ANSWER: customs value for CIF and DAP quotes (possible spec section 5 bug)
- Question: Spec section 5 says customs value = goods G. For a CIF price, the international freight and insurance are inside the price, and US transaction value excludes them (research/existing-tools.md section 2 item 1, 19 U.S.C. 1401a(b)(4), UNVERIFIED because the statute was not fetched). Do we deduct them before duty?
- Why it matters: It changes Taichung quote B's duty, MPF and HMF base, so it changes E1.2 and possibly the ranking. It also adds a field to the quote (data shape, exported in the CSV), and seed quote B has no field today for how much of the CIF price is freight and insurance. Adding a field to data/seed.json needs a matching CASES.md update, and a spec change needs your approval.
- Options:
  - (a) Keep CV = G as written. Label on the page that CIF duty is overstated. Simplest, but the planted insight for B is then slightly wrong in a way a customs-literate reader would spot.
  - (b) Add one optional per-quote field, `intlFreightInsuranceInPrice` (USD, provenance "from quote", blank on CIF/CIP/DAP means NEEDS INPUT, not zero), deducted from CV. Seed B gets an illustrative value. Spec section 11 gets the deviation.
  - (c) Keep (a) for v1, put (b) on the roadmap, and ask the sourcing lead.
- Recommendation: (b). It follows the project's own rule (missing input abstains, never guesses) and the sourcing lead's team will care about import compliance (job posting: "import/compliance experience"). Field name to confirm: `intlFreightInsuranceInPrice`. Say if you prefer a different name; it is public in the CSV.

### Q3. MUST ANSWER: seeded rates, and the MPF defaults
- Question: Do we state plainly that seed duty rates are illustrative inputs, not current law, and do we update the MPF defaults to the FY2027 values?
- Why it matters: 2026 tariff facts moved a lot (research section 6): a new Section 301 action at 12.5% on China from Jul 24 2026 with unverified stacking against the old 301 rates; a 10% floor for Taiwan; IEEPA tariffs struck down Feb 20 2026. If we try to match current law, E1 A and B answers depend on facts the research itself marks UNVERIFIED. The seed (A: 2.8% MFN + 25% additional; B: 2.8% + 0%) is already labeled illustrative, and the banner says "verify with your customs broker". MPF in the seed is FY2026 (0.3464%, min 33.58, max 651.50); the secondary source (Livingston, verified in part) gives FY2027 as min 34.58, max 670.86.
- Options:
  - (a) Keep seed duty rates as they are, state in CASES.md and LIMITS.md that rates are illustrative and not claimed as current law. Update MPF to FY2027, labeled "default (illustrative, verify with broker)".
  - (b) Keep everything in the seed unchanged, including FY2026 MPF.
  - (c) Re-derive A and B rates from the 2026 rules (needs broker-level facts we do not have).
- Recommendation: (a). The point of the artifact is the math and the abstention, not the rate table. Changing MPF now is free (no hand calcs exist yet), and a stale fee would look careless to the sourcing lead. Only the MPF min and max are affected by E1.7 and E1.8.

### Q4. MUST ANSWER: three spec gaps that move the E1 numbers
- Question: Spec section 5 is silent on three things. Which rule do we hand-calculate with?
  1. Does a USMCA-qualifying quote (C) pay MPF? The spec zeroes duty only. In real practice MPF is waived for originating goods (from general knowledge, UNVERIFIED, verify with broker).
  2. Is the flat broker fee charged on every quote, or only on quotes where we are importer of record (A, B, C, not DDP quote D)?
  3. Is the "excess MOQ cost" (A orders 500 for a need of 400, so 100 extra) added into landed unit cost, or only shown as a separate memo line? The spec says "shown separately" but the landed unit cost formula lists only the other items.
- Why it matters: Each choice changes E1.1, E1.3 and E1.4 to the cent, and E2.3 and E3.5 depend on whether the memo line sums into the total. Wrong choice, frozen wrong answer key.
- Options and recommendation:
  1. MPF: (a) waive for USMCA qualifying, show "MPF waived (USMCA)" as a 0 line with provenance; (b) charge as the spec literally reads. Recommend (a).
  2. Broker fee: (a) charge on A, B, C, not D; (b) all four. Recommend (a), because DDP means the supplier clears customs.
  3. Excess MOQ: (a) memo line, not in the total; (b) in the total. Recommend (a), and the page says "not included in the landed unit cost" next to it. This matches the spec words and keeps E3.5 (lines sum to total) simple. The ranking therefore does not punish a big MOQ, which is why EXCESS MOQ is a flag; say if you want it ranked on.
- All three get logged in spec section 11 as clarifications.

### Q5. MUST ANSWER: public or private repo, and what goes in it
- Question: Public repo or private, and what do we do about PROJECT_MEMORY.md?
- Why it matters: Anything public is a one-way door. CLAUDE_CODE_PROMPTS.md recommends public because branch protection with required checks on a free personal account needs a public repo. But PROJECT_MEMORY.md names the sourcing lead, quotes him from a call, and records the Slip Series C and the hiring posting. Publishing that, before he has even seen the prototype, is a call only you should make. Also: the repo has no `.git` yet, and the GitHub, Vercel and secrets steps need your logins, so those are yours to run (the builder will not handle tokens).
- Options:
  - (a) Public repo, but first move the call quotes and the sourcing lead's name out of PROJECT_MEMORY.md into a git-ignored private notes file, leaving only the tier line, goals, autonomy table and decisions.
  - (b) Private repo on a plan that supports required checks for private repos (for example GitHub Pro). Nothing needs redacting.
  - (c) Public repo with PROJECT_MEMORY.md as is.
- Recommendation: (a) if you are on the free plan, (b) if you already have Pro. Do not choose (c). Tell me which plan you are on, and whether you want me to write the exact git and gh commands for you to paste.

### Reversible defaults (proceeding with these unless you say otherwise)
| Item | Default I will use | Why it is reversible |
| --- | --- | --- |
| E5 browser check | String and DOM-free render checks in the harness (gate), plus a hand-run browser pass with a screenshot in reviews/ before slice 6. No Playwright. | Can add one devDependency later; not needed until slice 4 to 6 |
| Types | Plain JS with factories that throw and frozen objects, plus JSDoc. No tsc. | Can add `tsc --noEmit` later without changing runtime code |
| CSP | `Content-Security-Policy: default-src 'self'; connect-src 'none'` plus nosniff and no-referrer in vercel.json at slice 7 | Header text only; I will verify key names against Vercel docs then |
| Design tokens | Not a slice 0 item. Before slice 5, the builder does one read-only `curl` of Slip's public stylesheet and records page, element and value in PROJECT_MEMORY.md; if you would rather paste DevTools output, say so then | Nothing is built on it until slice 5 |
| "As of" date on duty rates, and showing a known subtotal for a NEEDS INPUT quote | Not built in slice 0. Both appear as ideas below and get decided at their own slice | Each adds a field or a UI choice later, not now |

## 3. Ideas (3 maximum, none will be built unasked)

### Idea 1. Rate "as of" date, entry date and a stale flag
- The idea: each duty rate carries an "as of" date. The RFQ has an entry date. A STALE RATE flag appears when the rate date is older than the entry date or a set age. Adds fields (spec deviation, record in section 11 if you approve).
- Evidence: research/existing-tools.md section 3 idea 3 and section 6, where 2026 tariff layers changed in Feb, Jul and a proposed Dec action; Flexport's simulator asks for entry date. The sourcing lead's posting asks for import/compliance experience, so he will know rates move.
- Cost: about 3 hours (seed field, one flag, one test, CSV column). Decide at the slice 1 checkpoint, because it changes the seed shape.
- Eval case it needs: new E2.11, "duty rate dated before the entry date shows STALE RATE and still ranks", frozen red first. Adding a case to a frozen set needs your OK.

### Idea 2. Show a NEEDS INPUT quote's known subtotal, clearly not ranked
- The idea: when a quote abstains, show "known so far: $X, missing: duty rate", visibly not a total.
- Evidence: research section 3 idea 4 (free calculators do this, source UNVERIFIED); fits the human review step of the target flow because the reviewer sees what is missing and how much is already known. It stays inside the "abstention beats a defended guess" rule.
- Cost: about 2 hours at slice 5 (UI only, engine already has the line items).
- Eval case it needs: new E4.6, "a NEEDS INPUT quote shows a subtotal label and no rank number", plus a check that the subtotal is never used in sorting.

### Idea 3. A 10-line "no network" guard in CI
- The idea: a plain script that fails the build if `src/` or the page contains `fetch(`, `XMLHttpRequest` or an `http(s)://` link that is not on an allowed list.
- Evidence: spec section 10 and CLAUDE.md ("no runtime network calls"), and research/skills-and-libraries.md section 6, where any in-house app builder is unverified and a strict sandbox is the safe assumption.
- Cost: about 1 hour. Run it as a CI step first, so no frozen set changes.
- Eval case it needs: a negative test, a temp file containing `fetch('https://x')` must make the guard exit 1 (seen red first, same rule as the harness).

## 4. Questions for the other agents

For reliability-architect (review before the hand calcs are frozen):
1. E1.10 in evals/cases.mjs currently asserts `(6000 / 2400) * orderQty` as a float. Once Q1 is answered it must become integer cents. Please confirm the replacement.
2. E3.5 allows "within one cent" for lines summing to total. With integer cents per line the sum should be exact. Should the tolerance drop to 0? (It would be a tightening, which floors allow.)
3. E3.1 text in evals/CASES.md says "except DDP, where it equals it plus non-duty items", but the assertion in cases.mjs has no DDP exception. Landed unit cost is never below unit price either way, so is the exception wording just stale?
4. Please check my claim in Q1 that converting once from the CNY total is internally consistent with E4.2 (FX 7.10 to 7.30 changes only quote A).
5. Mismatch to fix: evals/floors.json says E5 lands in slice 6, specs/evals-and-harness.md section 5 says slice 4, spec section 9 says E5 green at slice 6. Which one is right? Floors may only rise, so this should be settled now.

For the builder, a note: the TODO cases that need no hand calc are E1.5, E1.7, E1.8 (they need their own small inputs, so their hand calcs go in CASES.md too), E3.2, E4.3, E5.1 to E5.6. Only E1.1 to E1.4 use the four seeded quotes. Slice 0 should turn E1.1 to E1.5, E1.7, E1.8 and E4.3 into assertions; E3.2 and E5 stay RED until their slices.

## 5. Answers (Lakshya fills in)

Date: 2026-12-18 (Lakshya, in chat)

- Q1 rounding rule (a / b / c, or other): convert once (whole CNY goods line converted to USD once). Integer cents, half-up per line, unit prices at 4 decimals, as recommended. Log the clarification in spec section 11.
- Q2 customs value for CIF and DAP (a / b / c), and field name OK?: (b). Add intlFreightInsuranceInPrice, deducted from CV before duty; blank on CIF, CIP or DAP means NEEDS INPUT. Field name OK.
- Q3 seeded rates and MPF values (a / b / c): MPF to FY2027 (0.3464%, min 34.58, max 670.86), labeled illustrative. Duty-rate wording: keep seed rates, state illustrative, not current law (confirmed).
- Q4 USMCA MPF waiver, broker fee scope, excess MOQ in total or memo (1 / 2 / 3): all three as recommended: USMCA qualifying pays 0 duty and 0 MPF; broker fee on A, B, C, not D; excess MOQ is a memo line outside the total. Standing rule: when the spec is silent, follow real US customs practice.
- Q5 repo public or private, and what happens to PROJECT_MEMORY.md; GitHub plan: public, after moving the sourcing lead's name and the call quotes into a git-ignored private notes file. GitHub plan not needed for public.
- Reversible defaults: any to change?:
- Ideas 1 to 3: later, no, or build at slice __:
