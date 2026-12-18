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

## Builder response (2026-12-18)
- H1: partly fixed in 9d2c838 (role, employer pairing, dates and plans summary removed from PROJECT_MEMORY.md:6, 12, 16, 17, 36, 41, 48, docs/ROADMAP.md:9, CLAUDE_CODE_PROMPTS.md:39; originals in git-ignored PRIVATE_NOTES.md). Remaining part (generic "sourcing contact", no send tracking) not done: Lakshya accepted "the sourcing lead" and send tracking as an exception, logged in the PROJECT_MEMORY.md decisions log. Reason: the repo and spec name the company throughout.
- H1 follow-up: this report and research/existing-tools.md carried an internal product term and two call quotes into the first public commit. Removed, and history rewritten (e1c890b to 9d2c838, Lakshya's OK). Logged in the decisions log.
- M1: fixed in 9d2c838, gate.yml pins vercel@69.5.0. Node raised to 22 in both jobs on branch slice-0-audit-fixes (vercel 69.5.0 requires Node 22; CI showed EBADENGINE).
- M2: fixed in 9d2c838, token passed through env VERCEL_TOKEN and used as "$VERCEL_TOKEN".
- M3: not done. Deferred to slice 7 by Lakshya (decisions log), the planned slice for headers and CSP. The page is a placeholder with no data.
- M4: not done. Accepted for now for first-party actions; revisit at slice 7 with the deploy hardening.
- L1: no action needed (confirms fork safety).
- L2: not done. "Norcross, GA" is the spec's ship-to (spec section 8, frozen); changing it needs Lakshya's OK.
- L3: not done. Results files stay committed on purpose: specs/evals-and-harness.md section 4 asks for history.csv so movement is visible over time.
- L4: not done. Local-only dev server; PRIVATE_NOTES.md never leaves the machine. Revisit if serve.mjs is ever exposed.
- L5: no action needed.

## Re-review (2026-12-18)
Scope: commit 9d2c838 (origin/main) plus the uncommitted diff on branch slice-0-audit-fixes and untracked reviews/audit/slice-0.md.

Verdict: PASS. Nothing blocks slice 0. Items still open are MEDIUM and LOW and are scheduled (see "Still open").

### Builder response, verified
- H1 role, employer, dates, plans summary: confirmed. `git grep` over tracked files for the contact's name parts, the call quote phrases, the internal product term, the job-posting source, the email time and the word "transcript" returns one hit: PROJECT_MEMORY.md:36, the phrase "an earlier thank-you email" (generic, no date or person). No send date appears in PROJECT_MEMORY.md, docs/ or CLAUDE_CODE_PROMPTS.md; they say "the planned send date (PRIVATE_NOTES.md)". PROJECT_MEMORY.md:6 says "a sourcing lead at a robotics company".
- Branch diff (`git diff`, added lines only) and reviews/audit/slice-0.md: 0 hits for the same terms and for any email pattern.
- History: `git log --all` shows one commit (9d2c838). `git log -p --all` has 0 hits for the name or quote terms.
- PRIVATE_NOTES.md: `git ls-files | grep -c PRIVATE` is 0 and `git check-ignore -v` matches .gitignore:6. Untracked and ignored.
- M1 and M2: confirmed in .github/workflows/gate.yml. Line 37 is `npx --yes vercel@69.5.0 deploy public $PROD --yes --token "$VERCEL_TOKEN"`, and VERCEL_TOKEN is set from secrets in the job-level `env:` (lines 22 to 24). No `${{ secrets.* }}` in script text.
- Node 22: both setup-node steps (evals job line 14, deploy job line 29) use `node-version: 22` in the uncommitted diff. This is on the branch only, not yet on origin/main. package.json engines says ">=20", which is compatible.
- M3 and M4: not done, deferred to slice 7 by Lakshya (decisions log, PROJECT_MEMORY.md:49). Accepted as scheduled, not as closed. M3 still MUST land before any user-editable field ships (slice 5) and before the send.
- L2 to L5: agree with the builder's reasons. L2 is a frozen spec value. L3 is required by the harness spec.
- No em-dashes in any tracked file or in reviews/audit/slice-0.md (grep for the character: none).

### H1 judged against the accepted exception
Lakshya's logged decision (PROJECT_MEMORY.md:50) keeps "the sourcing lead" and the planned-send tracking. Against that decision, H1 is resolved: no personal name, no verbatim quote, no internal term, no call date, no send date, no employer-plus-title pairing in the tracked files or branch diff. Residual note (accepted, LOW): the spec and repo name the company (README and banner disclaim it), so a reader can infer the audience is a sourcing person there, and PROJECT_MEMORY.md:12 and :41 still show that a send is planned. That is the exception Lakshya chose.
- Residual risk, history rewrite: the first commit e1c890b is unreferenced but still fetchable by its SHA from GitHub until GitHub purges it, so the removed quotes and term remain exposed to anyone who has or guesses the SHA. Lakshya accepted this.
- LOW, new: the commit author email (a personal address) is in public git history by design of git. Use a GitHub noreply address for future commits if that matters.

### Checklist items blank last time
4. Input handling: not applicable at slice 0 with one caveat. `git grep` for innerHTML, insertAdjacent, document.write, eval( and new Function in public/, src/, scripts/ returns 0 hits. The only page script sets text via textContent (L5). There are no user-editable fields and exportCsv is a stub that throws NotImplemented (src/engine/index.mjs:52). Carry-forward requirement for slice 6: exportCsv must neutralize cells starting with =, +, -, @ (and tab or CR), and a harness case must prove it. Slice 5 must render user text with textContent only.
5. Dependencies: none. package.json has no dependencies or devDependencies, there is no lockfile and no node_modules tracked. `npm audit` has nothing to scan. Tooling pulled at CI time: actions/checkout@v4, actions/setup-node@v4 (major-tag pinned, M4) and vercel@69.5.0 (exact pin, via npx). I did not run an advisory check against vercel@69.5.0 (no network audit possible without a lockfile); it runs only in the deploy job and holds the token.
7. Human gate: not yet testable at slice 0. In the engine, approve (src/engine/index.mjs:49) and exportCsv (:52) are both stubs that throw NotImplemented, so export is unreachable today, but only because nothing is built. Required at slice 6, to be checked then: exportCsv must throw or refuse unless it receives an approval object that approve() produced, with the engine (not the UI button) enforcing it, and a harness case that calls exportCsv on an unapproved comparison and expects refusal.
Runtime recheck: `git grep` for http(s) URLs in public/, src/, scripts/ finds only localhost in scripts/serve.mjs. No external scripts, CDNs or analytics.

### Still open (none blocking slice 0)
- MEDIUM: M3 headers and CSP (slice 7, but before slice 5 ships user fields, and before the send).
- MEDIUM: Node 22 change is uncommitted. Commit and push it so CI matches (vercel 69.5.0 needs Node 22).
- LOW: M4 SHA pinning, L2, L3, L4, the author email, and the e1c890b residual exposure.
