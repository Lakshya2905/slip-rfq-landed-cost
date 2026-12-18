# Claude Code prompts, in order

Paste one prompt per session step. Each prompt assumes Claude Code is opened in this folder, so it reads CLAUDE.md on its own.

## Setup (you, once, about 10 minutes)
1. Unzip to ~/slip-rfq-landed-cost and `cd` into it. Check Node 20 or newer: `node -v`.
2. `git init && git add . && git commit -m "Starter: spec, evals, agents, scaffold"`
3. Create the GitHub repo. Public is recommended (synthetic data, portfolio piece, and branch protection on a free personal account needs a public repo). The build-interviewer will confirm this at slice 0.
4. `npx vercel link` to create the Vercel project, then copy orgId and projectId from .vercel/project.json into the repo secrets VERCEL_ORG_ID and VERCEL_PROJECT_ID, and add a VERCEL_TOKEN (Vercel, Account Settings, Tokens).
5. Run `npm run evals:strict`. It must print RED for all 5 sets and exit 1. That is correct: it proves the harness can fail.

## Prompt 0: kickoff (no code)
```
Read PROJECT_MEMORY.md, CLAUDE.md, specs/landed-cost-comparator-v1.md, specs/evals-and-harness.md, features/rfq-quote-comparison.feature, evals/CASES.md and docs/ROADMAP.md. Do not write code.
1. Use the tools-researcher agent. It writes research/existing-tools.md and captures Slip's site colors and fonts.
2. Use the skills-advisor agent on that research. It writes research/skills-and-libraries.md.
3. Use the build-interviewer agent for slice 0. It writes reviews/checkpoints/slice-0.md.
Then show me the questions from the checkpoint and your top 3 ideas from the research, and wait for my answers.
```

## Prompt for each slice (change N; slices are listed in spec section 9)
```
We are on slice N. Follow the CLAUDE.md workflow exactly:
1. build-interviewer writes reviews/checkpoints/slice-N.md. Show me the questions and ideas, and wait for my answers on anything marked MUST ANSWER.
2. reliability-architect reviews the slice plan (reviews/reliability/slice-N.md). Show me any BLOCKED item.
3. Propose the change against the spec. Flag deviations before you edit. Then build only slice N.
4. While building, stop and ask me about any choice the spec and checkpoint do not cover. Log new ideas in the checkpoint file, do not build them.
5. Run `npm run evals` and paste the full table. Do not say anything passes without that output.
6. security-reviewer writes reviews/security/slice-N.md.
7. activity-auditor writes reviews/audit/slice-N.md with PASS or FAIL.
8. If PASS: update PROJECT_MEMORY.md (current state, decisions log), raise the floors in evals/floors.json for sets this slice made green (set gating to true), and commit. If FAIL: fix what it names and rerun from step 5.
```

## Slice 0 specifics (add to the slice prompt)
```
Slice 0: the scaffold already exists. Your jobs: confirm `npm run evals:strict` prints RED and exits 1, and paste that into reviews/audit/slice-0.md. Write the E1 hand calculations in evals/CASES.md for quotes A to D in data/seed.json, line by line, and have reliability-architect check them. Turn the matching TODO cases in evals/cases.mjs into real assertions using those numbers. Set up branch protection on main with the "gate / evals" check required, enforced for admins. Push and confirm the Action runs.
```

## Sending
```
Read PROJECT_MEMORY.md. Write docs/LIMITS.md for what is built and green today and what is not. Draft a short LinkedIn message and an email reply to the sourcing lead with the live link and one question: which landed cost elements would he add or remove. Do not send anything. Show me the drafts.
```
