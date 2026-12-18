# CLAUDE.md: Slip RFQ Landed Cost Comparator (standards)

Read PROJECT_MEMORY.md first, then the specs of record: specs/landed-cost-comparator-v1.md and specs/evals-and-harness.md.

## Hard rules
- No em-dashes in any file or UI text. Plain language.
- Propose first: describe the change against the spec and flag deviations BEFORE editing. Record deviations in spec section 11.
- Every displayed number is computed by src/engine. No hard-coded display numbers.
- Synthetic data only, labeled. No real Slip, supplier or price data. No Slip logo.
- Validation flags, never fixes. Missing input means abstain ("NEEDS INPUT"), never a default guess.
- One feature at a time (docs/ROADMAP.md). No LLM calls in Feature 1. No backend, no runtime network calls, no tracking scripts, no secrets.
- Honesty line: Lakshya designs the logic and uses Claude Code to build it.

## Workflow per slice
1. tools-researcher and skills-advisor run once at kickoff (outputs in research/).
2. build-interviewer writes the slice checkpoint (reviews/checkpoints/): what will be built, questions for Lakshya, ideas. MUST ANSWER items wait for his answers.
3. reliability-architect reviews the slice plan before code (reviews/reliability/).
4. Build the slice. While building, stop and ask Lakshya whenever a choice is not covered by the spec or checkpoint, and suggest ideas as they come up (add them to the checkpoint file, never build them unasked).
5. Run the harness (npm run evals) and paste its table into the slice review. Never say "passes" without that output from this session.
6. security-reviewer reviews the diff (reviews/security/).
7. activity-auditor checks that every agent did its job with evidence and gives PASS or FAIL (reviews/audit/). A slice is not done without PASS.
8. Update PROJECT_MEMORY.md current state and decisions log.

## Frozen paths
- specs/ changes only with Lakshya's approval.
- data/seed.json changes only with a matching update to evals/CASES.md.
- evals/CASES.md and the floors in specs/evals-and-harness.md are frozen once approved. Floors rise, never lower, without Lakshya's written OK.
