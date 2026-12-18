# PROJECT_MEMORY: Slip RFQ Landed Cost Comparator

Read this file first in every session. A decision not in this file was not made.

## Tier line
Tier 2 professional project (Lakshya, Dec 18 2026). Audience: a sourcing lead at a robotics company (contact details in PRIVATE_NOTES.md, git-ignored) and public portfolio readers. All 13 framework phases owed (spec section 12); exceptions in spec section 11b. Built one feature at a time (docs/ROADMAP.md).

## Goal as a number
- One RFQ with 4 supplier quotes compared on full landed cost, end to end, in under 2 minutes by a stranger with no instructions.
- 100% of shown numbers come from the engine (src/engine), labeled synthetic. 0 hard-coded display numbers.
- Eval harness green at every floor (specs/evals-and-harness.md): E1 10/10, E2 10/10, E3 6/6, E4 5/5, E5 6/6, after being seen RED at slice 0.
- Sent to the sourcing lead on the planned send date (PRIVATE_NOTES.md). Decided (Lakshya, Dec 18): send on that date with whatever slices are green and LIMITS.md honest about the rest. Nothing is sent without Lakshya's OK.

## Research (A4)
Use case evidence, with sources:
- Conversation notes with the sourcing lead: PRIVATE_NOTES.md only (git-ignored). The public use case is the one in spec section 1.
- A public sourcing job posting (stored copy Oct 2026): competitive bidding, supplier scorecards, should-cost models used in negotiation, mechanical / electrical / fabricated components, international supplier and import/compliance experience, ERP is NetSuite.
- FreightWaves, Dec 2026: $60M Series C (Dec 10) to expand production footprint and capacity; hundreds of robots deployed in the US and Mexico; carriers hold up to 20,000 lb.
The one insight the artifact demonstrates: the lowest quoted unit price is often not the lowest landed cost once Incoterms, freight, duty, MOQ excess, tooling and payment terms are counted, and the tool says so with every line of the math visible, plus it refuses to rank a quote that is missing an input.
Design tokens: NOT captured yet. Decided: use Slip's site colors and fonts; tools-researcher captures them before slice 5.

## Autonomy table (phase 3, this is the design)
Level = MIN(decision ceiling, earned ceiling). Earned ceiling for v1 is "recommends" at most, no track record.
| Judgment | Decision ceiling | v1 level | Why |
| --- | --- | --- | --- |
| Normalize a quote (currency, units, Incoterm) | executes | executes, every value shows its source | Mechanical, checkable |
| Compute landed cost per quote | executes | executes, line items visible | Deterministic math |
| Flag a missing or suspicious input | executes | executes (flags, never fixes) | Validation flags, never fixes |
| Rank quotes and suggest an award | recommends | recommends | Sourcing lead judges relationship, quality, risk |
| Rank a quote with a missing required input | informs | informs only, "needs input", not ranked | Abstention beats a defended guess |
| Award the RFQ | owned by human | never automated | The sourcing lead owns the award |
| Push comparison to purchasing | executes on approved records | executes only after the human approves | Exit by contract |
| Contact suppliers or send RFQs | owned by human | out of scope v1 | Outward-facing, irreversible |

## Decisions log
- 2026-12-18: Project started (Lakshya). Prototype = RFQ quote comparison on landed cost, the piece offered in an earlier thank-you email.
- 2026-12-18: Lakshya said do not build yet. First deliver spec, memory file, feature file, project structure, and five helper agents (reliability, security, research, skills advisor, activity auditor).
- 2026-12-18: Tier 1 proposed, then Lakshya chose Tier 2.
- 2026-12-18: Look = Slip's own color style (Lakshya).
- 2026-12-18: Lakshya will build in Claude Code on his Mac. Starter scaffold delivered: dependency-free Node ESM, engine contract stubs, 37 cases as code (22 real assertions, 15 TODO until hand calcs or UI exist), harness with --strict, GitHub Action that deploys to Vercel only after the gate. Trap fix: refusal checks reject a NotImplemented stub, so unbuilt functions cannot pass a trap.
- 2026-12-18: Send the sourcing lead whatever is green on the planned send date, with limits stated honestly (Lakshya). Draft still needs his OK before sending.
- 2026-12-18: Host = Vercel under his account (Lakshya). Git auto-deploy off; a GitHub Action deploys only after the eval gate passes; preview deploy per slice for his review; footer shows the commit hash (VERCEL_GIT_COMMIT_SHA or the Action's SHA) to confirm the served version matches main.
- 2026-12-18: No LLM quote-email reading in v1; it goes on the roadmap. Build one feature at a time (Lakshya).
- 2026-12-18: Lakshya asked for evals and a harness while building, and for the builder to ask questions and suggest ideas as it builds. Added specs/evals-and-harness.md, evals/CASES.md (37 cases in 5 sets) and the build-interviewer agent (sixth agent).
- 2026-12-18: All data synthetic and labeled. No Slip logo. Labeled "concept built by Lakshya Jain, not by Slip Robotics".
- 2026-12-18: Slice 0 checkpoint answers (Lakshya): FX converts the whole goods line once, integer cents, half-up per line, unit prices at 4 decimals. Customs value fix: add intlFreightInsuranceInPrice, deducted before duty, blank on CIF/CIP/DAP means NEEDS INPUT (spec section 5 change, to record in section 11). MPF defaults move to FY2027 (0.3464%, min 34.58, max 670.86), illustrative. Repo public, after moving the sourcing lead's name and call quotes into a git-ignored private notes file. Open: Q4 (USMCA MPF, broker fee scope, excess MOQ in total or memo) and confirmation of the illustrative duty-rate wording.
- 2026-12-18: Q4 and Q3 confirmed (Lakshya, "yes to all"): USMCA-qualifying quote pays 0 duty and 0 MPF; broker fee on A, B, C, not DDP D; excess MOQ cost is a memo line outside the landed unit total; seed duty rates stay, stated as illustrative, not current law. Standing rule: when the spec is silent, follow real US customs practice. All recorded in spec section 11.
- 2026-12-18: Public files name no individual: the contact is "the sourcing lead" (Lakshya). His name, employer role, call quotes, dates and email details live only in PRIVATE_NOTES.md, which is git-ignored. Sweep for the name before every commit.
- 2026-12-18: Excess MOQ memo uses months = Q_need / (annual / 12), rule (c), 855.43 for quote A (Lakshya). Security headers and CSP (security review M3) stay at slice 7 as planned (Lakshya).

## Current state
| Piece | Built | Green |
| --- | --- | --- |
| PROJECT_MEMORY.md | yes | n/a |
| CLAUDE.md standards | yes | n/a |
| Spec v1 | draft | awaiting Lakshya |
| Feature file | draft | awaiting Lakshya |
| Agents (6) | yes | not yet run |
| Evals spec + 37 cases | draft | awaiting Lakshya |
| Starter scaffold (engine stubs, seed data, CI to Vercel) | yes | n/a |
| Harness (evals/run.mjs, 37 cases as code) | yes | seen RED in the cloud check Dec 18 (strict exit 1); re-confirm in his repo at slice 0 |
| Research: existing tools | no | n/a |
| Engine + asserted examples | no | no |
| Page / UI | no | no |
| Demo-live deploy | no | no |
| Sent to the sourcing lead | no | no |

## Open questions (awaiting Lakshya)
- None. Waiting for his go to start slice 0.

## Next steps
1. Lakshya answers open questions 1 to 4 and approves the spec and feature file.
2. Run tools-researcher, then skills-advisor, then reliability-architect on the spec (see docs/PROJECT_STRUCTURE.md, phase order).
3. Build slices 0 to 4 (spec section 9): build-interviewer checkpoint first, harness seen red at slice 0, activity-auditor PASS on each slice.
4. Deploy, verify as a stranger, draft the note to the sourcing lead for Lakshya's OK, log SENT here and in Session_Log.md.

## Scars
- (none yet)
