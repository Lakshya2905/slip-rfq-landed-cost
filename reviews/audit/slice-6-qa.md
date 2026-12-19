# Slice 6 QA (/qa, Standard tier), 2026-12-19

Target: the redesigned page at http://localhost:5174 (scratch server serving this repo's public/ with the vercel.json headers). Browser surface only. Driver: the Claude app's built-in Chromium pane, not the skill's Aside or headless browser. Local target, so form submits were allowed. Downloads and print were not clicked (they save files or open a system dialog).

## Probes

| # | Contract | Result |
| --- | --- | --- |
| 1 | Page loads, all four tabs render, no errors except the local /version.json 404 | pass |
| 2 | Approval refusals show code and sentence, typed values stay; approval unlocks exports; a second approval is refused ALREADY_APPROVED; dry run shows the CSV and logs EXPORT | pass |
| 3 | Scenario switch clears approval and locks exports; expired quote needs its EXPIRED flag ticked; return to seed logs the reverse edit; S2 total for A is $124,891.23 (hand calc) | pass |
| 4 | Log check panel: "x" gives BAD_LINE at seq 0; tabs are focusable buttons | pass |
| 5 | Phone width 390: no card wider than the screen on any tab | fail, then pass after fix 3 |

## Findings and fixes (commit be2cca6)

1. Medium. A refusal rendered below the whole layout and could sit off-screen when the sidebar was taller than the form. Fix: #status is sticky at the bottom of the screen. Verified: refusal in view, position sticky.
2. Low. Checking an empty paste with no file said "Chain intact, events 0", which reads as a pass. Fix: the page refuses NOTHING_TO_CHECK before calling the engine. Verified in the browser. No native test: app.js DOM wiring has no test harness in this repo.
3. Medium. On a phone the one-column grid stretched to the audit log table, so cards and the paste box were cut off. Fix: .main and .side get min-width 0. Verified: zero cards wider than 390 px on all four tabs; desktop table still fits at 1024 px.

Harness after fixes: npm run evals exit 0, gate PASS (reviews/audit/slice-6-evals-green.txt).

## Not covered

Downloads (CSV, run record), print, Safari, Firefox, screen reader, a real ledger file in the check panel.
