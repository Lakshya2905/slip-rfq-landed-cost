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
Design tokens: captured 2026-12-18 (Lakshya "1b": one read-only fetch, no fonts, logo or images copied). Source: the public home page https://sliprobotics.com/ and its two linked stylesheets (e42b62e77c5a51cb.css, 389ed7267aeb1440.css), fetched once at 18:15 local time into the session scratchpad, not into the repo. A value is used only if seen in at least two places in that CSS:
- background #0a0a0b (--color-background, 13 places); surface #141416 (--color-surface, 4); surface 2 #1c1c1f (--color-surface-elevated, 5)
- text #fafafa (--color-text-primary, 7); muted text #8a8a8f (--color-text-secondary, 4)
- accent #4f5ee8 (--color-accent, 13); accent text #6a76f0 (--color-accent-hover, 5); red #ef4444 (color and border-color, 3)
- radii 0.5rem (2), 0.75rem (5), 1rem (3)
- Fonts on the site: Switzer (--font-body, --font-display) and JetBrains Mono (--font-mono). Not copied; the page uses system font stacks.
- Changed for contrast on #0a0a0b: muted text uses #8a8a8f (5.76:1) instead of the site's tertiary #717175 (4.07:1, fails 4.5:1); accent used as text uses #6a76f0 (5.15:1) instead of #4f5ee8 (3.86:1). #4f5ee8 stays as a button fill with #fafafa text (4.91:1).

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
- 2026-12-18: Accepted exception to security finding H1 (Lakshya): public files keep "the sourcing lead" and the planned-send tracking. Reason: the repo and spec name the company throughout, so hiding the company is not possible; no personal name, quote or date of contact is public.
- 2026-12-18: Slice 1 checkpoint answers (Lakshya): Q1 to Q4 option (a), Q5 keep G + F + D. All reversible defaults accepted. Ideas 1 to 3 to be built in slice 1: new cases E1.11 to E1.15 and E3.7 (E1 floor rises 10 to 15, E3 floor 6 to 7). All recorded in spec section 11 and evals/CASES.md.
- 2026-12-18: Slice 1 reliability blocks resolved (Lakshya, "Take both"): B1 intlFreightInsuranceInPrice and nre are in quote currency, converted once with the goods FX; B3 every line carries an inputs list with per-value provenance. B2 (missing memos for E1.11, E1.14) fixed by the builder: 858.15 and 888.94. E1.14 is FCA, not FOB. Recorded in spec section 11.
- 2026-12-18: Slice 2 checkpoint answers (Lakshya, "1a 2a 3a 4a 5 yes, ideas 1 2 3"): flags as string lists plus flagNotes, engine never reads the clock (rfq.today), refusal-only approve and export, provenance cleanup with E3.4 tightened, stale evals spec lines fixed, new cases E2.11 to E2.15 and E3.8 (E2 floor 10 to 15, E3 floor 7 to 8). Recorded in spec section 11 and evals/CASES.md.
- 2026-12-18: Slice 2 reliability blocks (Lakshya, "B1a B2 yes B3 yes"): unknown freight key abstains; strict named Refusal checks in E2.4 and E2.10 (stricter case code); whole-day lead time, real calendar dates, bad decision date gives DATE CHECKS SKIPPED. Recorded in spec section 11.
- 2026-12-20: Slice 8 closed: security PASS, activity audit PASS on re-audit 1; floors raised (E2 20 to 24, E8 new at 5, gating). LIMITS.md, pinned actions, P1 to P4 fixed.
- 2026-12-20: Footer link to the limits (Lakshya, "Add the link", then "Same-site copy"): ./limits.txt, a staged copy of docs/LIMITS.md; E8.5 added; E5.2 unchanged.
- 2026-12-19: Slice 8 reliability L1a L2a (Lakshya, "L1a L2a"): E8.1 checks generic patterns only, manual private-term sweep stays; E5.12 is the twelfth E5 case at floor 11. Recorded in spec section 11.
- 2026-12-19: Slice 8 answers (Lakshya, "1a 2try to fix max 3b 4a 5a"): docs/LIMITS.md with set E8 floor 4; fix as many of P1 to P4 as is safe (option c), the rest published as limits; next red metric E5.12 check before add; drafts in git-ignored DRAFTS_PRIVATE.md, builder sends nothing; plan (a). Recorded in spec section 11.
- 2026-12-19: E5.6 re-timed on the slice 7 page (Lakshya, "52 sec, chrome , 19 dec"), under the 2 minute limit; merge condition C2 met.
- 2026-12-19: Slice 7 closed: activity audit PASS on re-audit 2; floors raised as approved in answer 5a (E2 18 to 20, E5 9 to 11, E6 10 to 11, baselines the same). Merge waits for Lakshya's E5.6 re-timing.
- 2026-12-19: Slice 7 hand pass (checkpoint Q5 a) delegated to the builder (Lakshya, "can you check for me"); done at 1280 and 390 px, recorded in reviews/audit/slice-7-qa.md. The timed run E5.6 stays Lakshya's.
- 2026-12-19: Slice 7 security LOW-5 (Lakshya, "Keep them filled"): the reviewer name and the note stay filled in across runs; reason and acknowledgement ticks and the award choice are cleared on every new run.
- 2026-12-19: Slice 7 L2 record corrected (Lakshya, "Yes, correct both"): the builder showed the reliability review's option (b) labeled "(a)". What Lakshya chose and what is built: at most 8 added quotes at once, ids count on (U9 and up), never reused. Spec line for Q1 and the L2 line updated to match.
- 2026-12-19: Slice 7 reliability blocks (Lakshya, "L1a L2a L3 yes"; L2 means review option (b), see the correction above): USER ENTERED label on added quotes, 8 added quotes at once with ids never reused, freight 2 decimals, E6.5 E6.6 E7.3 data-only edits. Recorded in spec section 11.
- 2026-12-19: Slice 7 answers (Lakshya, "1a 2a 3a 4a 5a, Other needs note yes"): own-quote form and several reasons plus a note; old slice 7 renamed slice 8. Recorded in spec section 11.
- 2026-12-19: Next feature asks (Lakshya): several approval reasons plus a note; let a user add their own quotes "a form or the pdf he submit". Plan proposed: the form and several reasons as the next slice after slice 6; reading a submitted PDF is roadmap F2 and comes after Feature 1, since Feature 1 makes no LLM calls. Not built yet.
- 2026-12-19: Light theme recorded in spec section 11 (Lakshya, "Yes, record it").
- 2026-12-19: One approval per run (Lakshya, "Yes, refuse it"): approve() refuses ALREADY_APPROVED; E2.16 tests it; spec section 11 line added.
- 2026-12-19: Page redesign (Lakshya: "still looks messy should have good ui ... use examples of the competitors"). Patterns taken from research/existing-tools.md: a lowest-landed vs lowest-sticker call-out (Keelvar named scenarios side by side), a cost-line by supplier grid (Ariba Bid Transformation cost terms), formulas folded under each quote, a sticky sidebar for scenario and RFQ facts, the audit log as a table. Supplier names only in the call-out, so every number still appears exactly once. New tokens: line, accent soft, good, warn and their soft shades, all text pairs 4.5:1 or better (lowest 4.98).
- 2026-12-19: Page split into tabs (Lakshya: "it is too messy to use ... either make different pages or better sectioning"). Chose tabs on one page, not separate pages, because the session ledger and approval live in memory and a page load would lose them. Tabs: Compare, Cost details, Approve and export, Audit log; the scenario picker stays above them. Panes are hidden with CSS only, so every number stays in the tree the harness checks. Tab switches are page navigation and are not logged.
- 2026-12-18: Light theme (Lakshya: "the theme and color scheme doesnt look right use lighter theme"). public/tokens.css now uses light neutrals chosen here (bg #f7f7f8, surface #ffffff, surface 2 #ebebef, text #16161a, muted #5b5b63, accent text #3d4ad6, danger #c4261d); Slip's accent #4f5ee8 and radii stay. All text pairs checked at 4.5:1 or better (lowest 4.85, danger on surface 2).
- 2026-12-18: Slice 6 reliability blocks (Lakshya "L1a L2a floor yes"): new exact dom.mjs pin for the form; rfq_flags CSV column and approve() refuses DATE CHECKS SKIPPED; E5 floor 6 to 9 and gatingCases removed from E5 once it gates. Recorded in spec section 11.
- 2026-12-18: Slice 6 answers (Lakshya "1a 2a 3a 4a 5a", ideas "all three"): record before act with matching COMPARE_RUN, E2.4 edit and E2.16 to E2.18 (E2 floor to 18); CSP pulled into slice 6; name rule and 7 reason codes, overrides recorded; CSV contract with formula escaping and self re-verify; E5 tests in Node, E5.6 timed by Lakshya; build ledger download and check panel, phone card layout, summary sentence (E5.7 to E5.9). Recorded in spec section 11.
- 2026-12-18: Slice 5 security PASS (0 HIGH, 0 MEDIUM). LOW-1 and LOW-3 fixed; LOW-4 (check ids before they go into view paths) and the phone table clipping carried to slice 6 or 7.
- 2026-12-18: Slice 5 reliability additions approved (Lakshya, "Yes, do both"): leaf-edit rule, page computes no displayed number, review order, committed engine and seed copy with a byte check (replaces the git-ignored copy default). Recorded in spec section 11.
- 2026-12-18: Slice 5 answers (Lakshya, "1b 2a 3a floor b 4a"): fetch Slip stylesheet once for tokens, read-only page plus 3 fixed what-if scenarios, E5.1 and E5.2 as string and DOM-tree checks gating case by case, page-local formatter. Recorded in spec section 11. Ideas 1 to 3 not chosen.
- 2026-12-18: Slice 4 closed after activity-auditor re-check PASS (N1 assertions added); E7 floor 8, gating.
- 2026-12-18: Fingerprint limit for inputs that show different data on each read (security slice-4 LOW-1) added to spec section 11 (Lakshya, "Yes, add it"); goes in LIMITS.md at slice 7 with LOW-6.
- 2026-12-18: Slice 4 reliability B1 and D1 to D4 approved (Lakshya, "Yes, add them"): halt checks ledger head and inputs hash, codes LEDGER_CHANGED, INPUTS_CHANGED, NOT_A_LEDGER, INPUT_NOT_HASHABLE, NOT_RECORDABLE. Existing defects P1 to P4 (reliability slice-4) logged for later.
- 2026-12-18: Slice 4 answers (Lakshya, "1a 2a 3a 4a"): compare() as four stages, runPipeline with checkpoints and halt, STAGE_CHECKPOINT and HALTED types, E7 set (8 cases), two-path harness. Recorded in spec section 11. Ideas 1 to 3 not chosen.
- 2026-12-18: Spec verify code list gained BAD_INPUT and TOO_LARGE (Lakshya, "Yes, add them"; audit slice-3 N2).
- 2026-12-18: Slice 3 ledger format detail added to spec section 11 (Lakshya, "Yes, add it"). Slice 3 closed after activity audit PASS; E6 floor 10, gating. A .vercel folder now exists (vercel link was run); .gitignore keeps it out of the repo.
- 2026-12-18: Slice 3 answers (Lakshya, "1a 2a 3a 4a 5a"): pure-JS SHA-256 chain, JSON Lines, closed event types, caller-supplied time, approve/export unchanged until slice 6, new E6 set (10 cases, floor 10). Recorded in spec section 11. Ideas 1 to 3 not chosen.
- 2026-12-18: Slice 2 closed after audit re-check PASS. E2 floor 15 and E3 floor 8, both gating (floors rise only).
- 2026-12-18: Slice 1 audit F1 deviations approved (Lakshya, "ok"): whole-number quantity and day fields with a 1,000,000,000 upper limit; generator checks seed.json instead of rewriting it. Recorded in spec section 11.
- 2026-12-18: Resume PDF in the repo root (Lakshya, "Don't add resume"): never committed, .gitignore not changed. Accepted exception to security slice-1 HIGH-1. Commits stage files by name and the staged list is checked for any .pdf before each commit.
- 2026-12-18: An internal product term from the call and two call quotes reached the first public commit. History rewritten (Lakshya, "Yes, rewrite"): main moved from e1c890b to 9d2c838 the same day. The old commit is unreferenced but stays fetchable by its SHA on GitHub until GitHub purges it; only GitHub Support can force that.

## Current state (2026-12-20, slice 8 done: security PASS, activity-auditor PASS on re-audit 1; PR open; production checks and the stranger check on production after merge)
| Piece | Built | Green |
| --- | --- | --- |
| PROJECT_MEMORY.md | yes | n/a |
| CLAUDE.md standards | yes | n/a |
| Spec v1 | draft; slice 0 to 8 rules, the ledger format detail and the light theme approved and recorded in section 11 | n/a |
| Feature file | draft | awaiting Lakshya |
| Agents (6) | yes | all six run every slice (reviews/) |
| Evals spec and cases | E1 to E8 in evals/CASES.md; slice 8 added E2.21 to E2.24, E5.12 (red on purpose) and E8.1 to E8.5 | n/a |
| Harness (evals/run.mjs) | yes; also checks the page copies of engine, seed and limits, the vercel.json security headers, and the deploy copy step | E1 15/15, E2 24/24, E3 8/8, E4 5/5, E5 11/12 (E5.12 red on purpose, floor 11), E6 11/11, E7 8/8, E8 5/5, all gating |
| Engine | yes; slice 8 fixes old bugs P1 to P4 (holes, inherited or hidden fields, tie order, caller toString), output byte-identical otherwise | green |
| Page / UI | yes; light theme, sidebar, five tabs (Compare, Cost details, Approve and export, Audit log, Add a quote), add and remove up to 8 typed quotes, reason ticks and a note, user-entered tags, tie-aware hero, typed values kept across redraws; CSP and four headers in vercel.json | E5 11/11 |
| Demo-live deploy | production live at https://slip-rfq-landed-cost.vercel.app from main 99f9eb7 via CI (secrets set); /version.json matches main | yes; all five security headers verified with curl -sI on production 2026-12-19 (security delta LOW-7 closed) |
| Sent to the sourcing lead | no | no |

## Open questions (awaiting Lakshya)
- Optional: save one CSV and open it in a spreadsheet (slice 7 hand pass could not answer the browser save dialog).

## Next steps
0. After the slice 8 merge: production checks (version.json, headers, /limits.txt), then Lakshya's stranger check on production and the send (drafts in DRAFTS_PRIVATE.md). Then E5.12 check before add. Done at slice 8, kept for history: LIMITS.md (include security LOW-1 accessor note, the run record keeping the note as typed, audit N9 on the R11 check), pin GitHub Actions to SHAs, stranger check on production. Done at slice 7, kept for history: add your own quote and several reasons plus a note. Reading a submitted PDF is roadmap F2, after Feature 1. Old item: LIMITS.md (add the isWellFormed browser floor, audit N3), production deploy and curl -sI of production headers (security delta LOW-7), pin actions to SHAs (LOW-8).
1. Done at slice 6, kept for history: Slice 6 (approval and exits): build-interviewer checkpoint first. Carried from slice 5: CSP before or with any free-text editor (security slice-5, reliability slice-5 item 8); check ids before they go into view paths if ids become editable (security slice-5 LOW-4); a phone card layout for the 6-column table (idea, not built); Safari, Firefox and screen-reader checks not done. Open ideas for Lakshya: E2.12 USMCA half (checkpoint slice-2); slice 3 ideas 1 to 3; slice 4 ideas 1 to 3; reliability slice-4 8.6 (preflight for 5 free ledger slots). Existing defects P1 to P4 (reliability slice-4 8.5) each need a new E2 case and his OK.
2. Slice 6 needs Lakshya: E2.4 must pass a ledger once approve() records first, and approve() should require a COMPARE_RUN with a matching outputHash (reliability slice-3 W1, slice-4 5.7, security slice-4 LOW-2); refuse invisible characters in reviewer names (security slice-3 LOW-1).
3. Slice 5 UI must render every engine string with textContent and wrap compare() in try/catch (security slice-1 LOW-1, slice-2 LOW-1, LOW-3). Slice 6: reject sparse acknowledgedFlags, escape CSV cells (slice-2 LOW-2, LOW-3).
3. Slice 7 LIMITS.md adds the slice 4 limits (stage crashes leave an incomplete run, fingerprint limits LOW-1 and LOW-6). Security headers and CSP landed at slice 6.
3. Build slices 1 to 7 with activity-auditor PASS on each, deploy, verify as a stranger, draft the note to the sourcing lead for Lakshya's OK.

## Scars
- 2026-12-18: Private call details reached the first public commit through review and research files written by agents (a search term listed in a report, quotes in a research table). Rule: sweep every tracked file against PRIVATE_NOTES.md terms right before each commit, including agent-written reviews.
