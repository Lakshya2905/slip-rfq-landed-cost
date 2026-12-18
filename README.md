# RFQ Landed Cost Comparator (concept)

Concept prototype by Lakshya Jain. Synthetic data. Not built by or for Slip Robotics.

Compares supplier quotes for one RFQ line on full landed cost (Incoterms, freight, duty, fees, tooling, payment terms, carrying cost), flags risks, refuses to rank a quote with a missing input, and exports only after a named human approves.

- Start here: PROJECT_MEMORY.md, then CLAUDE.md and CLAUDE_CODE_PROMPTS.md.
- Run the evals: `npm run evals` (gate) or `npm run evals:strict` (every set gating).
- Local preview: `npm run dev`, then open http://localhost:5173.
- Deploy: GitHub Action `gate` runs the evals, then deploys to Vercel only if they pass.
