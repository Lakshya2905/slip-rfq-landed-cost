# Spec of record: Evals and harness

Status: DRAFT, awaiting Lakshya's approval. Applies to every slice. Lakshya asked for evals and a harness on Dec 18 2026, so this project carries a Tier 2 gate.

## 1. Purpose
Prove that every number on the page is right and that the tool abstains when it should, by mechanism, every run. No claim ("it works", "all green") is made before the harness has run in the same session and its output is shown.

## 2. Eval sets (frozen; cases listed in evals/CASES.md)
| Set | What it grades | Cases | Graded on |
| --- | --- | --- | --- |
| E1 Golden math | landed cost per quote vs a hand calculation | 15: 4 seeded quotes, 6 single-element checks, 4 Incoterm and mode checks, 1 formula check | exact to the cent |
| E2 Traps | the engine must flag or abstain, not guess | 24 (E2.11 to E2.15 added at slice 2, E2.16 to E2.18 at slice 6, E2.19 and E2.20 at slice 7, E2.21 to E2.24 at slice 8) | behavior: FLAG, ABSTAIN, BLOCK or RANK as expected |
| E3 Properties | rules that must hold for any input | 8 (E3.7 added at slice 1, E3.8 at slice 2) | checked over 500 generated random quotes |
| E4 Ranking | sticker rank vs landed rank on seeded and generated RFQs | 5 | exact rank order |
| E5 UI and exits | rendered page and exports | 12 (E5.7 to E5.9 added at slice 6, E5.10 and E5.11 at slice 7, E5.12 at slice 8, red on purpose) | view tree checks, CSV file checks, one hand-timed run |
| E6 Ledger | append-only hash-chained log (added at slice 3) | 11 (E6.11 added at slice 7) | exact hashes, tamper reasons, refusals |
| E7 Pipeline | stages with ledger checkpoints and a halt switch (added at slice 4) | 8 | same output as compare(), exact event sequences and hashes, halts and refusals |
| E8 Limits | docs/LIMITS.md is complete and honest, and the page links to a same-site copy (added at slice 8) | 5 | file rules, tag list both ways, numbers read from their sources, required sections |
Trap purity: each trap case changes one thing from a clean quote, so only one rule can catch it.

## 3. Answer keys
- The synthetic data generator (data/generate) knows the truth it plants and writes the answer key BEFORE it adds messiness.
- E1 answers are worked by hand in evals/CASES.md, line by line, and reviewed by reliability-architect. The engine never computes its own answer key.

## 4. The harness (evals/run)
- One command: `npm run evals` (or `node evals/run.mjs`), no network, under 10 seconds.
- Prints a table every run: set, passed / total, floor, baseline, status RED or GREEN, and each failing case with expected vs actual.
- Two paths (slice 4): E1 to E4 also run with compare() going through runPipeline. The table shows a Direct and a Pipeline score and how many cases reached the pipeline; the gate fails if any case or any output differs between the paths. Floors apply to both paths and history.csv keeps the lower score.
- Writes evals/results/latest.json and appends one line to evals/results/history.csv (date, commit, each set's score), so movement is visible over time.
- Exit code 0 only if every set is at or above its floor; otherwise 1. Pipefail on.
- Seen to fail first: slice 0 runs the harness against the empty engine, it must print RED and exit 1. That output is pasted into reviews/audit/slice-0.md. A harness that has only ever passed is not trusted.

## 5. Floors (rise, never lower)
| Set | Slice 0 baseline | Floor after the slice that makes it pass |
| --- | --- | --- |
| E1 | 0 of 10 | 15 of 15 (slice 1) |
| E2 | 0 of 10 | 15 of 15 (slice 2); 18 of 18 after the slice 6 audit; 20 of 20 after the slice 7 audit; 24 of 24 after the slice 8 audit (raised at slice 8 close) |
| E3 | 0 of 6 | 8 of 8 (slice 2) |
| E4 | 0 of 5 | 5 of 5 (slice 1) |
| E5 | 0 of 6 | 9 of 9 after the slice 6 audit (Lakshya "floor yes", 2026-12-18); 11 after the slice 7 audit; stays 11 with E5.12 red on purpose, 12 in the commit that makes E5.12 pass |
| E6 | 0 of 10 (slice 3) | 10 of 10 (slice 3); 11 of 11 after the slice 7 audit |
| E7 | 0 of 8 (slice 4) | 8 of 8 (slice 4) |
| E8 | 0 of 4 (slice 8) | 5 of 5 after the slice 8 audit (E8.5 added for the footer link) |
Until a set's slice lands, it prints RED with its baseline and does not fail the gate (deliberately red, published). Once it passes, its floor becomes gating. Lowering a floor needs Lakshya's written OK in the decisions log, with a reason.

## 6. Gate
- Local: the builder runs the harness before every commit and pastes the summary into the slice's review file.
- CI (GitHub Actions) runs the same command on every push; main is protected and needs the check. Deploy only from a green main.
- Host is Vercel (decided Dec 18). Vercel's automatic git deploys are turned off; the Action runs the harness, then deploys with the Vercel CLI only on exit 0 (preview for branches, production for main). A red harness can never reach the live URL.
- Served version check: the page footer shows the commit hash; the audit confirms it matches main after deploy.

## 7. What the harness does not prove (published in LIMITS.md)
- Real tariff, fee and freight values. Defaults are illustrative; correctness is about the math, not the rates.
- Whether these are the cost elements the sourcing lead uses. That is asked, not tested.
- Single rater: answer keys are written by Lakshya and reviewed by an agent, not by a customs broker.
