# Security review, slice 0 (whole tree as first public commit)

Verdict: FAIL until items H1 and M1 to M3 are fixed. No secrets, no real data, no network calls found.
Method: grep and find over the tree (excluding PRIVATE_NOTES.md and node_modules), file reads of gate.yml, vercel.json, public/index.html, data/seed.json, .gitignore. No git repo exists, so there is no history to scan.

## HIGH (blocks the first public push)
- H1. Contact is still identifiable from public files. No personal name appears (grep for the private names, quotes, email times found 0 name hits). But PROJECT_MEMORY.md:6, :12, :16, :41, :48, docs/ROADMAP.md:9 and CLAUDE_CODE_PROMPTS.md:39 pair the employer and the contact's role with a dated call, a promised follow-up send date and a summary of what Slip's sourcing team is building internally (PROJECT_MEMORY.md:16). The role is a single seat at a small firm, so the title identifies the person. The call summary is non-public information shared in conversation. Fix: remove the employer plus role plus date combination and the internal-plans summary from committed files, or move them to PRIVATE_NOTES.md. Keep only "a sourcing contact" without company or dates. Also remove "sourcing lead" send-date tracking (PROJECT_MEMORY.md:12, :41, :65, :74).

## MEDIUM (fix before the send)
- M1. .github/workflows/gate.yml:37 runs `npx --yes vercel@latest` with the deploy token. An unpinned package that receives a secret is a supply-chain risk. Pin an exact version (research/skills-and-libraries.md:107 already recommends one).
- M2. gate.yml:37 interpolates `${{ secrets.VERCEL_TOKEN }}` directly in the script text. Pass it through `env:` and reference `$VERCEL_TOKEN` instead (also removes shell-injection surface and avoids the token appearing in the rendered command).
- M3. vercel.json sets no headers. Add at least Content-Security-Policy (default-src 'self'; the inline module script in public/index.html:15 needs moving to a file or a hash), X-Content-Type-Options nosniff, Referrer-Policy no-referrer, X-Frame-Options DENY, and Permissions-Policy. Matters before slice 5 adds user-editable fields.
- M4. Actions are pinned to major tags (actions/checkout@v4, actions/setup-node@v4), not commit SHAs. Acceptable for first-party actions in a demo, but pin by SHA if branch protection is relied on.

## LOW (noted)
- L1. Fork safety is fine: triggers are push and pull_request (no pull_request_target), top-level permissions is contents: read, the deploy job runs only on push, and secrets are not passed to fork PRs. Residual: any collaborator or branch push in the repo triggers a preview deploy. Add a GitHub Environment with required reviewer for production if collaborators are ever added. Also set fork PR approval to "require approval for all outside collaborators".
- L2. data/seed.json:6 `shipTo: "Norcross, GA"` may hint at a real facility. Consider a neutral synthetic city.
- L3. evals/results/history.csv and latest.json are committed run output ("uncommitted" commit field). Harmless, but consider ignoring them so the repo is not noisy.
- L4. README.md, scripts/serve.mjs: localhost only, no issue. serve.mjs normalizes paths but serves the whole repo root (including PRIVATE_NOTES.md) on localhost:5173 if run locally. Restrict its root to public/ plus needed dirs.
- L5. Placeholder page fetches '/version.json' (same origin, rendered through textContent, safe).

## Evidence by check
1. Privacy. Command: grep -rnIiE for the private contact's name parts, the call quote phrases, email time, and an internal product term across the tree excluding PRIVATE_NOTES.md. Result: no name or verbatim quote hits. Only role and date hits listed in H1. .gitignore (lines 1 to 6) contains node_modules/, .vercel/, .env*, .DS_Store, public/version.json, PRIVATE_NOTES.md: all three required entries are covered. Lakshya Jain as author appears in README, package.json, banner: fine. No /Users/ paths or local username in any file.
2. Secrets. Command: grep -rnIEi '(api[_-]?key|secret|token|passw|bearer|sk-|ghp_|AKIA|BEGIN .*PRIVATE|prj_|team_|orgId|projectId)'. Result: only variable NAMES (VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID in gate.yml:2,24,25,37), documentation text, and "design tokens". No values. No .env, .vercel or .claude/settings.local.json present. Email and phone regex: 0 hits.
3. Trademark. find for *logo*, *.svg, *.png, *.ico: none. public/index.html:9 banner: "Concept prototype by Lakshya Jain. Synthetic data. Not built by or for Slip Robotics. Rates illustrative, verify with your customs broker." No endorsement claim. public/index.html:13 mentions "Slip's look" in a placeholder sentence: make sure the final page does not imply endorsement. data/seed.json:2 `_note` labels data SYNTHETIC and suppliers are named "Example ...".
4. CI. See M1 to M4, L1. Deploy stamps public/version.json from GITHUB_SHA only.
5. Runtime. grep for fetch, XMLHttpRequest, WebSocket, sendBeacon, innerHTML, eval, script src, http in public/, src/, scripts/, evals/*.mjs: only the same-origin version.json fetch (public/index.html:16) and localhost in serve.mjs. No external scripts, fonts, CDNs, analytics. evals/run.mjs:4,37 uses execSync for `git rev-parse` only (fixed string). vercel.json has outputDirectory, empty buildCommand, git deploys disabled: good, but no headers (M3).
6. Real data. data/seed.json has fictional "Example" suppliers and illustrative prices. MPF rate and min/max are public CBP figures labeled "illustrative, verify with broker". Nothing in evals/ looks like real supplier or price data. External URLs in research/*.md are public references (about 70 links, no private or tokenized URLs).
No em-dashes found in any file.

## Must fix before first public push
H1, M1, M2, M3 (M3 can ship as vercel.json edit with the push). M4 and the LOW items can wait.
