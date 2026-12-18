# How this project is built (project-creator method, applied)

This is the reusable structure. Copy the folder for the next outreach prototype and change the names.

## Folder layout
```
slip-rfq-landed-cost/
  PROJECT_MEMORY.md        read first; tier, goal, research, autonomy table, decisions, state, scars
  CLAUDE.md                standards: hard rules, workflow, frozen paths
  specs/                   one spec of record per feature; approved before code
  features/                Gherkin scenarios = acceptance tests in plain language
  evals/                   CASES.md (frozen cases), run.mjs (harness, slice 0), results/ (latest.json, history.csv)
  docs/                    this file; later LIMITS.md if promoted to Tier 2
  research/                tools-researcher and skills-advisor outputs
  reviews/                 one subfolder per agent, one file per slice
    checkpoints/ reliability/ security/ research/ skills/ audit/
  .claude/agents/          the six helper agents (Claude Code subagents)
  CLAUDE_CODE_PROMPTS.md   setup steps and the prompt to paste for each slice
  README.md                one-screen overview
  package.json             npm run evals, evals:strict, dev (no dependencies)
  vercel.json              static output, Vercel git deploys off
  .github/workflows/       gate.yml: evals on every push, then Vercel deploy only if green
  scripts/serve.mjs        local preview server
  public/index.html        page (placeholder until slice 5)
  src/engine/              engine contract with stubs; slices 1 to 6 fill it in
  src/ui/                  (slice 3) the page
  data/seed.json           synthetic RFQ and 4 quotes (answer key hand-calculated at slice 0)
  evals/cases.mjs, run.mjs, gen.mjs, floors.json   the 37 cases as code, the harness, the random quote generator, the floors
```

## The order a project moves (Parts A to D of the skill)
1. CLASSIFY. Answer the five tier questions. This project: the sourcing lead sees it, lives weeks, makes cost claims, synthetic data, could be promoted. Result: Tier 1, promotion condition written in PROJECT_MEMORY.md.
2. MEMORY FILE first, before any code (done).
3. RESEARCH the company (A4): same use case as the team, same UI as the company. Evidence goes into PROJECT_MEMORY.md before the spec is final.
4. SPEC on disk, then feature file. Scope by subtraction: the "does NOT" list and the riskiest assumption.
5. AUTONOMY TABLE before architecture (in PROJECT_MEMORY.md).
6. OFFICE HOURS checkpoint: assumptions into the open, Lakshya answers the open questions in one round.
7. BUILD in slices (spec section 9). Tier 1 owes phases 1, 2, 3, 5, 6 and a demo deploy, plus asserted examples.
8. QA: the eval harness (specs/evals-and-harness.md) prints every set red or green with floors and baselines every run, and was seen to fail once first; browser check of the rendered page; verify as a stranger in incognito.
9. SHIP: demo-live deploy with the synthetic banner; served version matches the latest commit.
10. SEND: draft the note, Lakshya approves, then log SENT in Session_Log.md and a decisions line here.
11. EXIT: record what the sourcing lead said, then archive or promote deliberately.

## The six agents and when they run
| Agent | Runs | Writes | Can block? |
| --- | --- | --- | --- |
| tools-researcher | kickoff, once; again if scope changes | research/existing-tools.md | no |
| skills-advisor | after tools-researcher | research/skills-and-libraries.md | no, proposes only |
| build-interviewer | start of each slice, and mid-slice on any unclear choice | reviews/checkpoints/slice-N.md | yes, on unanswered MUST ANSWER items |
| reliability-architect | before each slice's code | reviews/reliability/slice-N.md | yes, on spec gaps |
| security-reviewer | after each slice's code | reviews/security/slice-N.md | yes, on any HIGH finding |
| activity-auditor | last, every slice | reviews/audit/slice-N.md | yes, a slice is not done without PASS |

How to run them in Claude Code from this folder: "Use the tools-researcher agent on specs/landed-cost-comparator-v1.md", and so on in the order above. Agents never edit src/ or specs/; they write only to their own output files. The builder (main session) acts on their findings and records what it accepted or rejected, with a reason, in the same review file.

## Asking while building
The builder never fills a gap silently. Each slice opens with a build-interviewer checkpoint (what, questions, ideas). Mid-slice, any choice the spec and checkpoint do not cover becomes a question to Lakshya in the same file, with options and a recommendation. Ideas are logged there and only built after he says yes.

## Anti-slacking rules (enforced by activity-auditor)
- Every finding cites evidence: a file and line, a command and its output, or a URL.
- "Looks fine" with no evidence counts as not done.
- Every checklist item in an agent's file is answered: done with evidence, not applicable with a reason, or open.
- Claims that something passes must show the command output, seen in this session.
