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

4. High (found while publishing). The deployed preview served none of the five security headers: the deploy uploads public/ only and vercel.json sits at the repo root. Fix (commit 33ed7b0): gate.yml copies vercel.json into public/ before deploying, public/vercel.json is git-ignored, and the harness fails if gate.yml drops the copy. Verified on preview https://slip-rfq-landed-cost-6jbyauhlk-lakshya-jains-projects-05564aa5.vercel.app with vercel curl -sI: / and /version.json both return the CSP, nosniff, no-referrer, DENY and the permissions policy; /vercel.json returns 404. This also closes security review LOW-3 for previews; production is checked again after the first deploy from main.

Harness after fixes: npm run evals exit 0, gate PASS (reviews/audit/slice-6-evals-green.txt).

## Hand pass by Lakshya (audit F3, approved Q5 (a)), 2026-12-19

On the slice 6 preview in Chrome, signed in to Vercel, after approving quote B: Download CSV, Print one-page summary and Download run record all worked, and the CSV opened cleanly in a spreadsheet (Lakshya, chat: "all three worked, csv opened fine"). The 90 second timed run (stranger-loop.json) was in an incognito window (Lakshya: "yes incognito"). Its url was recorded by the builder; Lakshya did not name it.

Fresh screenshots after the QA fixes (audit N5): slice-6-screens/final-desktop-compare.jpg and final-phone-390.jpg. On the phone the tab row scrolls sideways, so the last tab is cut at the screen edge; this is a scroll, not lost content.

## Not covered

Safari, Firefox, screen reader, a real ledger file in the check panel, an Excel or NetSuite import beyond opening the CSV.
