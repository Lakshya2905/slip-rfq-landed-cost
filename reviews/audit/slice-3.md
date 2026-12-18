# Activity audit: slice 3

Auditor: activity-auditor, 2026-12-18. Model: Opus (claude-opus-5-5). Branch slice-3, uncommitted. I edited nothing except this file. Mutation runs used a copy of the repo in my scratchpad (no .git, no PDF, no private notes). After the runs, `shasum` of the repo engine and the scratch engine both read 5147ce77b3c050ff92c346e0544685d42949779b, so the repo engine was not touched.

## Verdict: PASS

One-line reason: the harness, the golden script, 13 mutations and my own probes all match the approved slice 3 text and the reliability design, and every answer and builder choice is recorded. Nothing blocks.

Redo: nothing is blocking. The builder (main session) should handle N1 before slice 4 starts writing COMPARE_RUN events, and N2 to N6 when it updates PROJECT_MEMORY.md after this PASS. reliability-architect should note the conflict between its items 1.2 and 5.1 (N1).

## 1. Attendance

Due this slice (docs/PROJECT_STRUCTURE.md, CLAUDE.md workflow): build-interviewer, reliability-architect, security-reviewer and activity-auditor. tools-researcher and skills-advisor run once at kickoff, and their files are in research/.

| Agent | File | Present |
| --- | --- | --- |
| build-interviewer | reviews/checkpoints/slice-3.md | yes, answered |
| reliability-architect | reviews/reliability/slice-3.md (with Builder response) | yes |
| security-reviewer | reviews/security/slice-3.md (with Builder response) | yes |
| harness output, red | reviews/audit/slice-3-evals-red.txt | yes |
| harness output, green | reviews/audit/slice-3-evals.txt | yes |
| activity-auditor | this file | yes |

Attendance: PASS.

## 2. Evidence check

| File | With evidence | Without | Slack marks |
| --- | --- | --- | --- |
| checkpoints/slice-3.md (build-interviewer) | Every question cites files and lines. I checked one: features/rfq-quote-comparison.feature:50 reads "Then the audit log records who approved, when, and why", as Q3 says. | It says it ran no code. That is honest. | (a) The Q1 reason for refusing lone surrogates ("would encode to the same bytes as a replacement character") is wrong. Reliability 1.4 corrected it, and the refusal still stands for another reason. (b) "(empty)" is left above the two logged ideas. (c) No model stated in the header. |
| reliability/slice-3.md (reliability-architect) | Line-cited rules for canonical JSON, SHA-256, the chain, time and payloads. Exact tamper table, mutation table per case. Opus stated. I checked index.mjs:63 (COMPARISONS) and :317 (the approve blank check): both match. The six SHA-256 vectors it quoted from memory pass E6.1 against node:crypto. | It ran no code or hash, and says so. | Item 5.1 defines `count` so that it accepts -0. That conflicts with its own item 1.2 ("refuse -0 with BAD_PAYLOAD" for payload values) (N1). |
| security/slice-3.md (security-reviewer) | Commands with results, attack tables, a fuzz count, timings and a privacy sweep with counts only. I re-ran the runtime grep, the U+200B reviewer probe, the 10,000-append timing, the verify timing and the 5 MB line. All match (below). | The fuzz scripts are not kept, so the 14,029-input fuzz cannot be replayed from the file. | (a) It tested -0 only in old and new, not in the count fields (N1). (b) No model stated in the header, which the slice 2 audit asked for. |

Credit:
- The reliability review did strong design work. The 3.5 check order and the 3.6 tamper table are what make E6.4 assert exact reasons. 1.7, the sorted-object trick with keys "10" and "9", is a real trap, and E6.3 tests it.
- The builder found its own E6.6 bug. A default parameter turned `undefined` into a valid time. The fix is visible in cases.mjs (`rest.length ? rest[0] : atS(5)`), and history.csv shows the 9/10 run before the fix.
- The security review was thorough on getters, Proxies and refusal echo. Its LOW-1 (U+200B accepted as a reviewer name) is real: I reproduced it.

## 3. Re-verify by mechanism

`npm run evals`, run by me this session, exit 0 (colour codes removed):
```
Decision date: 2026-12-21 (from data/seed.json)
Harness check: ok every case belongs to a set in evals/floors.json
Harness check: ok evals/exact.mjs selfTest against the E1 hand calcs
Harness check: ok data/answer-key.json matches the E1 literals in evals/cases.mjs

Set  Name            Passed  Floor  Baseline  Gating  Status
E1   Golden math     15/15   15     15        yes     GREEN
E2   Traps           15/15   15     15        yes     GREEN
E3   Properties      8/8     8      8         yes     GREEN
E4   Ranking         5/5     5      5         yes     GREEN
E5   UI and exits    0/6     6      0         no      RED
E6   Ledger          10/10   10     0         no      GREEN

Failing cases (6): E5.1 to E5.6 (all TODO)
Gate: PASS (0 gating set(s) below floor)
NORMAL_EXIT=0
```
`npm run evals:strict`, exit 1, fails on E5 only:
```
E1   Golden math     15/15   15     15        yes     GREEN
E2   Traps           15/15   15     15        yes     GREEN
E3   Properties      8/8     8      8         yes     GREEN
E4   Ranking         5/5     5      5         yes     GREEN
E5   UI and exits    0/6     6      0         yes     RED
E6   Ledger          10/10   10     0         yes     GREEN
Gate: FAIL (1 gating set(s) below floor)
STRICT_EXIT=1
```
- These match reviews/audit/slice-3-evals.txt and the tables in the reliability and security files.
- history.csv had 50 lines before my first run and 51 after. My next three runs brought it to 54. The new row is `2026-12-18T22:03:37.239Z,916da47,false,15/15,15/15,8/8,5/5,0/6,10/10`.

### E6 seen RED before code
- reviews/audit/slice-3-evals-red.txt shows E6 at 0/10:
  - E6.2 to E6.9 fail with "createLedger not implemented yet (slice 3)". That is the exact message of the main-branch stub `NotImplemented('createLedger', 3)` (index.mjs:20 builds "`${fn} not implemented yet (slice ${slice})`").
  - E6.1 fails with "e.sha256Hex is not a function" and E6.10 with "e.canonicalJson is not a function". Neither export existed on the stub.
  - So the red came from the stub, not from a wrong assertion.
- history.csv backs up the order:
  - line 41 is the new E6 header
  - line 42 (21:57:17Z) is `...,0/10`
  - then 9/10 at 21:58:38Z, then 10/10 at 21:59:09Z.
- The red file's mtime (21:59:40Z) is later than the run it shows. So it was saved after the fact, but history.csv records the red run itself.

### Golden independence (E6.3)
- `grep -n import evals/ledger-golden.mjs` shows one import, line 4, `import { createHash } from 'node:crypto'`. Line 28 is the `import.meta.url` main check, not an import.
- It has no canonicalizer: the texts are hand-typed with sorted keys.
- `node evals/ledger-golden.mjs` printed:
  ```
  hash 0: 594fc129cf5c91d2ae473e079eb5a471717076a0b559f142595e6876d2d0a717
  hash 1: fb131392c54a98417e56791f59f3a4290316583a8593f7914f4d5dc4163aac84
  hash 2: 2d309d3eee30f4d17f544f14c3d8e884568ba4362a2303fbde3065f6e8eec0f0
  ```
- The head equals the literal in E6.3 (evals/cases.mjs:310, `2d309d3e...eec0f0`). E6.3 also checks `toJsonl()` against the script's text, byte for byte.

### Mutations (scratch copy, full harness per mutation, failing E6 cases)
```
M1  drop the canonical check in verify        E6 9/10  fails E6.8
M2  skip the seq check                        E6 9/10  fails E6.4
M3  payload copy returned unfrozen            E6 9/10  fails E6.5
M3b payload stored by reference (return it)   E6 9/10  fails E6.5
M4  no hash recompute in verify               E6 9/10  fails E6.4
M5  skip the prev check                       E6 9/10  fails E6.4
M6  localeCompare key sort                    E6 9/10  fails E6.3
M7  expected head ignored                     E6 9/10  fails E6.9
M8  time may go backwards                     E6 9/10  fails E6.6
M9  no reviewer length cap                    E6 9/10  fails E6.7
M10 one module-level list shared by ledgers   E6 1/10  fails E6.2 to E6.10
M11 no padStart on hash words                 E6 3/10  fails E6.1 E6.2 E6.3 E6.4 E6.6 E6.8 E6.9
M12 genesis prev = hash of ""                 E6 7/10  fails E6.2 E6.3 E6.8
```
- All 10 E6 cases go red on at least one plausible broken ledger.
- This matches the builder's mutation list in the reliability Builder response.

### Probes against the repo engine (scratchpad script, read-only import)
- `Reflect.ownKeys(createLedger())` gives `append,entries,head,toJsonl,verify`, and the ledger is frozen. There is no update, delete or clear.
- Exports are the slice 2 set plus `canonicalJson`, `sha256Hex`, `createLedger` and `verifyJsonl`.
- Cap: the 10,001st append gives Refusal LEDGER_FULL and the length stays 10,000. 10,000 appends took 94 ms and verify() took 92 ms. Security reported 85 and 91.
- Verify codes:
  - `verifyJsonl(42)` gives BAD_INPUT, with badSeq null.
  - `'x'` with no final newline gives BAD_LINE at 0.
  - 10,001 newlines give TOO_LARGE.
  - `('', 'XYZ')` gives BAD_EXPECTED_HEAD.
  - v=2 gives BAD_VERSION.
  - An unknown type with a recomputed hash gives BAD_TYPE.
  - An extra key gives BAD_SHAPE.
  - A 5 MB line gives BAD_LINE.
- The security runtime grep (`https?://|eval\(|...|crypto|...|require\(` over src) has no hits (exit 1), the same as security reported.
- A U+200B reviewer is accepted. This reproduces security LOW-1.
- `exportCsv({})` gives NOT_APPROVED, the same as before.

Agents' claims re-run: security's grep, timings, LOW-1 and 5 MB line; reliability's line citations and SHA vectors (through E6.1); build-interviewer's feature-file citation. Nothing I ran disagrees with any agent's recorded output.

## 3b. Approved text against the code

The approved texts are: checkpoint Q1 to Q5 (a) and the reversible defaults ("1a 2a 3a 4a 5a"), and spec section 11 "Format detail" ("Yes, add it"). I also checked the reliability recommendations the builder said it built.

| Item | Approved or recommended | Code (src/engine/index.mjs) | Match |
| --- | --- | --- | --- |
| Hashed fields | { v, seq, at, type, payload, prev } | `entryHash` and the `body` in append, about lines 466 and 512 | yes |
| Genesis and version | prev 64 zeros, v 1 | `ZERO_HASH`, `FORMAT_V = 1` | yes |
| Canonical rules | RFC 8785 style, code-unit sort, -0 written as 0, refuses undefined, non-finite numbers, lone surrogates, sparse arrays and non-plain objects, no normalization | `canonicalJson`: `<` sort, `JSON.stringify` for numbers, `isWellFormed`, descriptor reads, depth cap 32 (reliability 1.8) | yes; E6.3 table and mutation M6 |
| Verify order and codes | BAD_LINE, NOT_CANONICAL, BAD_SHAPE, BAD_VERSION, BAD_SEQ, BAD_PREV, BAD_HASH, BAD_TYPE, BAD_PAYLOAD, BAD_TIME, then HEAD_MISMATCH or BAD_EXPECTED_HEAD; never throws | `verifyLines` checks in exactly this order and wraps everything in try/catch | yes. BAD_INPUT and TOO_LARGE come from reliability 3.5 step 1 and are recorded in the Builder response, but they are not in the spec list (N2) |
| Line cap | 65,536 | `LINE_MAX`, checked in verify and in append | yes |
| Time | caller-supplied UTC whole seconds, not backwards, equal allowed, no clock | `validAt` with `dayNumber`, `at < lastAt` refused; the E6.10 source check has no clock calls | yes; mutation M8 |
| Payload schemas | six closed types; INPUT_EDITED target is the quote id or null; reviewer 1 to 80 characters; reliability 5.1 to 5.4 | `SCHEMAS` (null prototype), `T`, `FORBIDDEN_CHARS`, `cleanPayload` with descriptor reads and fresh frozen copies | yes, see N1 for -0 |
| Cap | 10,000 | `LEDGER_MAX` | yes (probe) |
| API | five methods, no update or delete, append returns the stored entry | the frozen object literal | yes (probe and E6.5) |
| Branding | ledgers in a WeakSet (reliability 5.7) | `LEDGERS` | yes. Nothing reads it until slice 6, as planned |
| Record before act | approve() and exportCsv() unchanged | see section 6 below | yes |

Build behavior that is in neither the approved text nor the reliability recommendations:
- None that changes results.
- Two harmless extras, recorded here so they are not silent:
  - `verifyLines` re-checks for -0 in top-level payload values after the canonical check. It can never fire, because a `-0` in the text already fails NOT_CANONICAL.
  - `.gitignore` gains `.vercel`. Only the security review mentions it, and no builder record does (N4).

Builder choices recorded:
- The reliability Builder response lists the M1 header fix, the 8.2 set check, the 8.5 table rows, items 1 to 5, the target rule, the red-then-green order, the golden output, the mutations and the E6.6 helper bug.
- The security Builder response answers LOW-1 to LOW-4.

## 4. Builder follow-through

- Reliability: 0 BLOCKED.
  - M1 (history header): fixed in evals/run.mjs, about lines 61 to 64. history.csv has exactly one new header at line 41, and the 13 runs since did not add another. The fix works.
  - M2 (lock the format): done through the approved "Format detail".
  - 8.2 (set check): added to the harness and printed as "ok".
  - 8.5 (both tables): done in specs/evals-and-harness.md.
  - W1 (E2.4 at slice 6): logged in the checkpoint ideas.
- Security: 0 HIGH, 0 MEDIUM.
  - LOW-1: carried to Lakshya before slice 6, logged in the checkpoint.
  - LOW-2: carried to slices 5 and 6 in PROJECT_MEMORY.md next steps.
  - LOW-3: known limit, in spec section 11.
  - LOW-4: the accepted slice 1 exception.
- Each has a recorded response. Follow-through: PASS.

## 5. Spec drift

- Section 9 slice 3: "Action ledger, built before anything that acts (record before act)."
- Built: the ledger only. compare(), landedCost(), approve() and exportCsv() are unchanged, and slices 4 to 6 will use it. That matches the scope.
- The spec section 11 slice 3 rules and the format detail are reflected in the code, as the table in 3b shows.
- Unrecorded deviations: none that block. N1 and N2 are wording gaps.

## 6. Frozen paths and floors

- `git diff main --quiet -- data/ evals/exact.mjs evals/gen.mjs public scripts features` is empty: all unchanged.
- src/engine/index.mjs against main: one hunk at line 328. The only removed lines are the two-line `createLedger` stub. approve() and exportCsv() have no diff lines.
- evals/cases.mjs against main: three hunks. The only removed line is the old `import { randomQuotes } from './gen.mjs'`, replaced by one that also imports `rng`. The rest is new helper lines and the E6 block. No E1 to E5 case was edited.
- evals/CASES.md: one added E6 section, nothing removed.
- floors.json: only adds `"E6": { floor 10, baseline 0, gating false, slice 3 }`. E1 to E4 keep floors 15, 15, 8 and 5, all gating, and E5 is unchanged. Nothing was lowered.
- specs/: only additions (the slice 3 block, and the E6 rows in both evals tables). Both are covered by "1a 2a 3a 4a 5a" and "Yes, add it".
- After this PASS, set E6 gating to true (CLAUDE_CODE_PROMPTS.md step 8). E6 floor stays 10.

## 7. House rules

- Em-dashes (U+2014):
  - 0 hits in all 63 tracked and untracked non-ignored files, PDF excluded.
  - 0 hits in the changed and new file list on its own.
  - Positive control: a scratch file containing U+2014 gives 1 hit.
  - I checked this file after writing it.
- Hard-coded display numbers: src/ui does not exist yet (slice 5). Refusal messages in the ledger are fixed text and show no numbers, except the LEDGER_FULL message, which uses the `LEDGER_MAX` constant.
- Privacy sweep against PRIVATE_NOTES.md terms (16 terms: the name parts, the product term, the role title, the posting site, the call and send date forms, the email time, and call quote phrases). Counts only:
  - 15 terms: 0 hits.
  - One generic phrase: 2 hits, in PROJECT_MEMORY.md and reviews/security/slice-0.md. These are the same two that were accepted at slices 0 and 2, with no person or date in them.
  - The new slice 3 files have 0 hits.
- Resume PDF: untracked, `git diff --cached --name-only` lists 0 files, and `git ls-files | grep -ci pdf` is 0. I did not open it.
- PRIVATE_NOTES.md is git-ignored (`git check-ignore` confirms it).

## 8. Questions and ideas

- The checkpoint exists. All five MUST ANSWER items are answered: "1a 2a 3a 4a 5a", dated 2026-12-18.
- The order holds up:
  - The reliability review read the slice 3 spec block (its header cites spec lines 163 to 170), so the answers were in the spec before the review.
  - The review then proposed the format text, and the spec line says it was approved with "Yes, add it".
  - history.csv shows E6 at 0/10 before any ledger code ran.
- Ideas 1 to 3 were not chosen and not built. I found no INPUT CONFLICT value note, no verify panel and no SNAPSHOT_LOADED type.
- The two ideas logged during the build (W1, LOW-1 widening) are not built. The probe shows U+200B is still accepted.

## 8b. Memory

- Decisions log: the slice 3 answers line is present (PROJECT_MEMORY.md:55).
- Current state still reads "slice 2 done", and Next steps still says "Slice 3 ...". Under CLAUDE.md step 8 these update after PASS, so they do not block (N3).

## 9. Models

- Verifiable:
  - I run on Opus (claude-opus-5-5), from my own runtime.
  - reviews/reliability/slice-3.md line 3 states "Model: Opus (claude-opus-5-5)".
- Not verifiable from files:
  - No file in .claude/agents/ has a `model:` field (grep for `^model` gives no hits).
  - The checkpoint and security files state no model.
  - The memory rule says build-interviewer and security-reviewer run on sonnet, but no file in the repo shows it.
- Second slice running: each agent should write its model in its header, as reliability does (N5).

## Non-blocking notes

- N1. -0 is accepted in the count fields. This should be fixed before slice 4.
  - Probe: `append('COMPARE_RUN', {..., flagCount: -0})` is accepted, and so are `EXPORT` with `approvalSeq: -0` and `rowCount: -0`.
  - The stored entry keeps -0 while its file line says 0. `Object.is(entries()[0].payload.flagCount, JSON.parse(line).payload.flagCount)` is false. The hash and verify are fine: `verifyJsonl(toJsonl(), head())` is ok.
  - Reliability 1.2 says to refuse -0 in ledger payload values, because "the stored entry must equal its own parsed file line". Reliability 5.1 defines `count` in a way that admits -0, and the builder followed 5.1. `T.scalar` does refuse -0.
  - Since the code follows one of the reliability texts and the approved spec text ("-0 written as 0") allows it, this is not an unapproved behavior. But the builder's "items 1 to 5 built as written" is only true for 5.1, not 1.2.
  - Fix: add `!Object.is(v, -0)` to `T.count`, add flagCount -0 to the E6.6 bad list (stricter), and drop the dead -0 check in verifyLines. This stays inside the approved Q1 (a) "no -0" text, so record it in one line. Ask Lakshya if in doubt.
- N2. The spec section 11 verify code list leaves out BAD_INPUT and TOO_LARGE, which the code returns (reliability 3.5 step 1, E6.8). With Lakshya's OK, add "or BAD_INPUT and TOO_LARGE for input that is not text or is over 10,000 lines" so the frozen format text lists every code. Slice 2 failed its re-audit on this kind of gap, so close it before the format is used.
- N3. PROJECT_MEMORY.md after PASS:
  - Update the current state.
  - Add a decisions line for "Yes, add it" (the format detail). Today only the spec records it.
  - Add W1 and LOW-1 as open items for slice 6.
- N4. Record the `.gitignore` `.vercel` line in the decisions log or the Builder response. It is harmless, but no builder record mentions it.
- N5. Add a model line to the checkpoint and security headers, and remove the "(empty)" placeholder in the checkpoint ideas log.
- N6. E6.1's random strings use a 19-character pool. Reliability 2.6 suggested drawing from Latin-1, the full BMP without surrogates, and the astral planes. The length sweep over 1-, 2-, 3- and 4-byte characters already covers the encodings, so this is optional.

## Builder response (2026-12-18)
- N1: T.count now refuses -0, so flagCount, approvalSeq and rowCount cannot store -0; E6.6 gained the input flagCount -0; the -0 check in verify that could never fire is removed. This matches the approved checkpoint rule (-0 refused in payloads). Harness after: E6 10/10.
- N2: the verify codes BAD_INPUT and TOO_LARGE are missing from the spec list; asked Lakshya in chat to add them (specs/ is frozen).
- N3: PROJECT_MEMORY.md current state, decisions log and next steps updated (W1 and LOW-1 listed for slice 6).
- N4: the .vercel line in .gitignore came from `vercel link` (a .vercel folder was created at 16:22); kept, folder not committed; recorded in the decisions log.
- N5: model lines added to the checkpoint and security headers; "(empty)" removed.
- N6: not changed (E6.1 also runs the full length sweeps and node:crypto comparison).
- Floors: E6 floor 10, baseline 10, gating true.
