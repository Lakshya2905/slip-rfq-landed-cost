# Checkpoint: slice 3

Written by build-interviewer (model: sonnet, as set by the builder), 2026-12-18. Status: answered 2026-12-18 (section 5). The builder does not start any MUST ANSWER item until the Answers section at the bottom is filled in.

Read for this checkpoint: CLAUDE.md, PROJECT_MEMORY.md, spec sections 9, 11 (slice 0 to 2 rules), 11b and 12, evals/CASES.md (E3 to E5 lists), evals/floors.json, evals/run.mjs (floor loop), src/engine/index.mjs, reviews/checkpoints/slice-2.md, reviews/security/slice-2.md and reviews/audit/slice-2.md. I did not run the harness or any code. Any trade or compliance statement I could not check against a source is marked UNVERIFIED.

## 1. What this slice will build (confirm this is what you want)
Slice 3 builds `createLedger()` in src/engine: an append-only list of frozen events where each event carries the SHA-256 hash of the one before it, so that changing, removing, inserting or reordering any event is detected by a `verify()` function. The ledger can write itself out as a JSON Lines text (one event per line) and a standalone function can verify such a text, but the download button and the page that fills the ledger come later (slices 5 and 6). It also defines the closed list of event types and their allowed fields now, so slices 4 to 6 record into a fixed format, and adds a new eval set E6 (ledger) that is seen red first and becomes gating after the audit passes. It does not change compare(), landedCost(), approve() or exportCsv(), so no number and no existing case changes.

## 2. Questions for Lakshya (5 MUST ANSWER, most important first)

### Q1. MUST ANSWER: how the hash is made, and what the downloaded file looks like
- Question: Which hash method and file format do we freeze?
- Why it matters: The file format is public (the downloaded log is what the sourcing lead could receive and re-check) and the genesis value, field order rules and line format cannot change later without breaking every log already saved. It also decides whether the engine stays synchronous: `crypto.subtle.digest` is async only, `node:crypto` exists only in Node, and the engine runs in both Node (harness) and the browser (page).
- Options:
  - (a) A small pure-JS SHA-256 (about 40 lines, no dependency) in src/engine, synchronous. Checked in the harness against the official test values ("", "abc", the 56-character two-block message, one million "a") and against `node:crypto` on 200 random inputs, including non-ASCII text. The harness may use `node:crypto` because it is not the engine.
  - (b) `crypto.subtle` everywhere. No hand-written crypto, but `append()` becomes async, and so does anything that must "record before act" (approve, export, pipeline stages). That spreads `await` through the engine.
  - (c) `node:crypto` in Node and `crypto.subtle` in the browser behind one wrapper. Two code paths, and the browser path is untested by the harness.
- Recommendation: (a). Real practice is to use a vetted library, but the rule here is no dependencies, and SHA-256 is a fixed published algorithm that the harness can check against the platform implementation on every run, so a mistake cannot hide.
- Format I will build with (a), for you to confirm:
  - Hashed text: the canonical JSON of `{ v, seq, at, type, payload, prev }`. Canonical means keys sorted at every depth, no spaces, strings escaped by `JSON.stringify`, numbers must be finite (no NaN, no Infinity, no `-0`), no undefined, no functions, no lone surrogate characters (they would encode to the same bytes as a replacement character and let two different strings hash the same), plain objects and arrays only. Encoded as UTF-8, hash written as 64 lowercase hex characters.
  - Genesis: `prev` of the first event (seq 0) is 64 zeros. `v` is the format version, 1.
  - File: JSON Lines. Each line is the canonical JSON of `{ v, seq, at, type, payload, prev, hash }`, lines end with `\n`, no header line. `verifyJsonl(text)` recomputes each hash and also requires each line to equal its own canonical form, so a reformatted or hand-edited file fails even if the values look the same.
  - Known limit written down: the chain proves the log was not edited, reordered or cut in the middle. It does not prove who wrote it (no signature, no key), and someone who rewrites the whole file and recomputes every hash cannot be detected from the file alone. Removing the last events also verifies unless you compare against the head hash shown at download time. `verifyJsonl(text, expectedHead)` takes the head hash as an optional second argument for that. This goes in LIMITS.md.

### Q2. MUST ANSWER: what an event contains, the closed list of types, and what goes in the payload (privacy)
- Question: Which event types exist, which fields does each allow, and what may a reviewer's name touch?
- Why it matters: Event type names and payload field names are exported and downloaded. The list is closed: `append()` refuses any type or field not on the list (never a free-form note), so nothing sneaks in personal text. Because of the hash chain, a name written into an event cannot be removed later without breaking the chain.
- Proposal (option a): entry = `{ v, seq, at, type, payload, prev, hash }`. Six types for slice 3. All six are defined and validated now, but only the ledger itself is built now; who records which type is shown in the last column.

| Type | Allowed payload fields | Recorded by |
| --- | --- | --- |
| INPUT_EDITED | scope (quote, rfq or assumption), target (quote id, or the rfq or assumption field name), field, old, new | page, slice 5 |
| COMPARE_RUN | inputsHash, outputHash, rankedIds (list), flagCount | pipeline, slice 4 |
| FLAG_ACKNOWLEDGED | quoteId, flag | page, slice 6 |
| APPROVAL | reviewer, reasonCode, awardQuoteId, acknowledgedFlags (list), outputHash | approve(), slice 6 |
| EXPORT | format (csv, summary or dry-run), approvalSeq, rowCount, fileHash | export, slice 6 |
| OVERRIDE | quoteId, field, old, new, reasonCode | page, slice 6 (spec section 12, phase 9: "overrides recorded as signal") |

  Slice 4 will add its own stage and halt types (STAGE_CHECKPOINT, HALTED) with a checkpoint at that time. Adding a type later changes no earlier hash, so it is additive. "Assumption change" is not its own type: it is an INPUT_EDITED with scope assumption, so the audit log (E5.5) has one shape to render.
- Payload rules: every value is a string up to 120 characters (reviewer up to 80), a finite number, a boolean, null, or a list of those; no control characters; no nested free text; keys not on the list are refused. Old and new values are stored exactly as typed, so a conflict stays visible.
- Privacy: the only personal data is the reviewer name in APPROVAL, as typed, and it appears only there. No email, no free-text note, no browser details, no IP address. The log is in memory and downloaded only by the user (spec section 11b), and the page must say at the name field that the name goes into the downloadable log and cannot be removed from it (slice 6 text). All values are synthetic. The synthetic label goes in the file name, not in a comment line (a comment line would break the one-JSON-object-per-line rule). It goes in `synthetic-ledger-<head8>.jsonl` and on the page.
- Other options: (b) three coarse types (EDIT, DECISION, EXPORT) with open payloads: less to maintain, but the audit view cannot check shape, and free-form payloads are where personal text leaks in. (c) Any type string accepted: no closed list, which breaks "nothing changes without an event" being checkable.
- Recommendation: (a). Real audit-trail practice is to record who, what changed (old and new), when and why, using a user id rather than a full profile; a typed display name with a reason code covers that.

### Q3. MUST ANSWER: where an event's time comes from
- Question: The engine must not read the clock (slice 2 rule). How does an event get a time?
- Why it matters: `at` is in the hashed text and in the downloaded file, so its name and format are frozen. The feature file says approval "records who approved, when, and why" (features/rfq-quote-comparison.feature line 50), so sequence number alone does not meet it.
- Options:
  - (a) `append(type, payload, at)`, where `at` is a caller-supplied UTC text `YYYY-MM-DDTHH:MM:SSZ` (checked as a real date and time, whole seconds). The page passes `new Date().toISOString()` cut to seconds at the edge; the harness passes fixed values, so hashes are repeatable. `at` may not go backwards (equal is allowed). The page labels it "time reported by this browser", not a trusted time. Order is proven by `seq` and the chain; time is a claim.
  - (b) Sequence number only, no time in the file. Fully deterministic and simplest, but approval has no "when".
  - (c) `at` optional. A log where some events have a time and some do not is harder to verify and to read.
- Recommendation: (a).

### Q4. MUST ANSWER: how "record before act" is enforced, and whether approve() and exportCsv() change now
- Question: Does slice 3 change the signatures of approve() and exportCsv(), or only build the ledger?
- Why it matters: Both are exported. Frozen cases E2.4 and E2.10 call `approve(comparison, decision)` and `exportCsv(x)` with the current arguments and check for a named Refusal. A new required argument could make them pass for the wrong reason (a "no ledger" refusal instead of the expired-flag refusal), which is the same accident the slice 2 checkpoint warned about.
- Options:
  - (a) Slice 3 changes neither function. The ledger exists and is tested alone. At slice 6, `approve(comparison, decision, ledger)` appends the APPROVAL event first and mints the ApprovedComparison only if that append succeeded, and the approved record carries its `approvalSeq`; `exportCsv(approved, ledger)` appends the EXPORT event first, returns rows only after, and verifies the ledger head before writing. The ledger check comes last in `approve()`, after every existing refusal, so E2.4 keeps failing for its real reason. At slice 4 each pipeline stage appends its checkpoint before the stage runs.
  - (b) Add an optional third argument now and refuse when it is absent. Gates sooner, but it breaks the two-argument calls in frozen cases or forces edits to them.
  - (c) Make the engine append events itself through a module-level ledger. Hidden global state, bad for tests and for replay.
- Recommendation: (a). "Record before act" is then a property of the order of two steps inside approve and export, and slice 6 carries an E5 case for it (export refuses when the append fails, and no ApprovedComparison exists without an APPROVAL event). I will not claim record-before-act is enforced until slice 6.

### Q5. MUST ANSWER: the new eval set E6 and its floor (edits frozen evals/CASES.md and floors.json)
- Question: Approve a new set E6 "Ledger" with the 10 cases below, floor 10, seen red first, gating only after the activity-auditor passes slice 3?
- Why it matters: CASES.md and floors are frozen; slices 0 to 2 added cases only with your approval. A separate set keeps ledger results from hiding inside E2 or E3, and the E5.5 audit-log case stays at slice 6.
- Proposed cases:
  1. E6.1 SHA-256 matches the official test values and `node:crypto` on 200 random strings (including multi-byte characters and the empty string).
  2. E6.2 Chain verifies after 1, 2, 50 and 1,000 appends; seq is 0 to N-1 with no gaps; each prev equals the previous hash; the first prev is 64 zeros.
  3. E6.3 Deterministic: 3 fixed events produce a fixed head hash, compared to a literal produced by `node:crypto` in an independent script; the same events with payload keys in another order produce the same hash.
  4. E6.4 Tamper detection: changing one payload value, one hash character or `at`, swapping two lines, deleting a middle line, or inserting a line makes verify fail and names the first bad seq.
  5. E6.5 Frozen and no update or delete: every entry and payload is deeply frozen; the ledger object exposes only append, entries, verify, toJsonl and head; the array from `entries()` and the payload object passed to `append()` cannot change a stored entry.
  6. E6.6 Closed list and validation: unknown type, missing or extra field, wrong value type, NaN, a lone surrogate, a `__proto__` key, an over-length string, a sparse list, a bad or backwards `at` all throw a named Refusal and leave the ledger unchanged.
  7. E6.7 Privacy: a payload with an unlisted field such as `email` or `note` is refused; reviewer longer than 80 characters or with control characters is refused.
  8. E6.8 JSON Lines round trip: `verifyJsonl(toJsonl())` passes; a reformatted line (extra space, reordered keys) fails; a trailing blank line or CRLF fails.
  9. E6.9 Truncation limit documented by test: dropping the last event passes without the head hash and fails with `verifyJsonl(text, expectedHead)`.
  10. E6.10 The ledger does not touch the engine: the same compare() on the seed gives the same output (and the same COMPARE_RUN `outputHash`) with and without ledger activity; ledger code imports nothing from outside src/engine.
- Floor and gating: `floors.json` gets `"E6": { floor: 10, baseline: 0, gating: false, slice: 3 }`, set to gating after PASS, rises only. E6 is printed red against the stub first (phase 4, red metric first). Nothing in E1 to E4 changes.
- Recommendation: approve as listed. The builder does not write E6 into CASES.md or cases.mjs until you answer.

## Reversible defaults (proceeding with these unless you say otherwise)

| Item | Default | Real practice (UNVERIFIED unless noted) | Why reversible |
| --- | --- | --- | --- |
| Ledger API | `createLedger()` returns a frozen object with `append(type, payload, at)`, `entries()`, `verify()`, `toJsonl()`, `head()`. Exported alongside: `verifyJsonl(text, expectedHead?)`. No update, delete, clear or import function exists. | Append-only logs expose write-once and read, nothing else. | Names inside slice 3 only until slice 4 uses them |
| Failed append | Throws a named Refusal (UNKNOWN_EVENT_TYPE, BAD_PAYLOAD, BAD_TIME, LEDGER_FULL) and leaves the ledger as it was. | A rejected write must not leave a half-written record. | Error codes only |
| Size cap | 10,000 events per ledger, then LEDGER_FULL. | A browser session has no use for more; it bounds memory and the hashing time. | One constant |
| Verify result | `verify()` returns `{ ok: true, length, head }` or `{ ok: false, badSeq, reason }`. It never throws on bad data. | Auditors want the first broken record named, not just "invalid". | Output detail |
| Conflicts (spec section 12, phase 10, "conflicts show both values") | Slice 3 does not change compare(). The ledger keeps old and new for every edit (INPUT_EDITED), and COMPARE_RUN records only flag counts. The INPUT CONFLICT flag from slice 2 stays as is. Showing the entered value next to the value the engine used is Idea 1. | A DDP quote with a duty rate typed in is a conflict between what was entered and what the price terms imply; both values should be visible to the reviewer. | Display only |
| Hash of compare output | `inputsHash` and `outputHash` in COMPARE_RUN and APPROVAL are SHA-256 of the canonical JSON of the inputs and the compare output (it is already frozen data). | The record should point at exactly what the reviewer saw. | Slice 4 and 6 payload content |
| Download | Slice 3 builds the text producer `toJsonl()` and `verifyJsonl()`; the download button is slice 6 with E5.5 and the audit-log view. File name `synthetic-ledger-<first 8 of head>.jsonl`. | Format is frozen early so slices 4 to 6 record into it; the button is UI. | Button placement only |
| Carried security items | Slice 2 LOW-2 (sparse arrays) is handled in the ledger payload check now (a list is read by index and holes are refused); the same fix in `approve()` stays in slice 6. LOW-3 (user text in output) applies to the audit view at slice 5 (textContent). | Not applicable | Already planned |
| Spec and docs edits | After your answers: one block in spec section 11 for slice 3 rules; evals/CASES.md gets the E6 list; floors.json gets E6; specs/evals-and-harness.md floor table gets one E6 row (needs your OK, which Q5 covers); LIMITS.md items noted for slice 7: no signature, truncation, time is a claim. | Not applicable | Text only |

## 3. Ideas (3 maximum, none built unless you say so; each new case in a frozen set needs your OK)

### Idea 1. Show entered value and used value on INPUT CONFLICT
- The idea: the INPUT CONFLICT note names the field today but not the numbers. Make the engine-built note say, for example, "duty rate 25% entered, 0 used because the quote is DDP", so the reviewer sees both values. No change to any computed number.
- Evidence it fits his flow: spec section 12 phase 10 names this exact example ("conflicts show both values, for example DDP quote with a duty value entered"); slice 2 flagged the conflict but left the values out. I have no call quote for it and will not invent one.
- Cost: about 2 hours (note text in quoteFlags, nothing else).
- Eval case it needs: new E2.16: DDP quote with duty rate 0.25 gives a note containing both "0.25" (or 25%) and the used value 0, and every total and rank is unchanged. E2 floor 15 rises to 16.

### Idea 2. "Check a log" panel that verifies an uploaded ledger file
- The idea: a reader who receives a downloaded ledger can paste or pick the file and see "chain intact, N events, head abcd1234" or the first broken seq. `verifyJsonl` already exists after slice 3; this is only the page part, in slice 6.
- Evidence: spec phase 11 (rows re-verified against the approved record) and phase 10; the autonomy table says pushing to purchasing happens only after the human approves, so a receiver checking the record is the natural counterpart. No call quote used.
- Cost: about 2 hours at slice 6 (file read, call verifyJsonl, textContent output; no network).
- Eval case it needs: an E5 case at slice 6: a valid downloaded file shows intact, the same file with one edited character shows the first bad event number.

### Idea 3. Replay check: rebuild the state from the events and compare
- The idea: add a SNAPSHOT_LOADED event holding the starting inputs, so the whole session can be replayed from the log alone; a `replay(entries)` function reapplies each INPUT_EDITED and checks that compare() gives the same `outputHash` as recorded. This makes "nothing changes without an event" testable, not just stated.
- Evidence: spec section 12 phase 10 wording; slice 2 already has the property that compare() is a pure function of its inputs, so replay is possible.
- Cost: about 4 hours (a seventh event type with a large payload, the replay function, size limit work). Better placed at slice 4 or 5 when edits exist.
- Eval case it needs: E6.11 (or slice 5): run 20 random edits, replay from the log, outputHash equals the live one; delete one edit from the log and the replay no longer matches.

## 4. Questions for the other agents

For reliability-architect (before code):
1. Canonical JSON: confirm the rule set in Q1 is enough for one input to have one byte string. In particular lone surrogates, `-0`, numbers like 1e21, integer-valued floats written as 5 or 5.0, and Unicode normalization (two visually equal names with different code points hash differently; I propose to leave that as typed and say so).
2. The pure-JS SHA-256 must pad and encode UTF-8 itself (no `TextEncoder` dependency questions in Node and browser?). Is a 32-bit-only implementation (`>>> 0` and `Math.imul`-free adds) correct for messages over 2^29 bytes, and is the 10,000-event cap plus the 120-character string limit enough that length never matters?
3. Tail truncation and full rewrite are not detectable from the file. Is "head hash shown at download and optional `expectedHead`" enough for v1, or does `verify()` need the head recorded somewhere else?
4. `at` may not go backwards. Is that check wise, given a browser clock can step back (daylight changes are not an issue in UTC, but a manual clock change is)? Alternative: allow equal or later only per ledger, refuse otherwise, and let the page handle the retry.
5. Q4 (a): any way a slice 6 ordering mistake (append, then act fails) leaves an APPROVAL event for an approval that never happened? I propose an EXPORT event only for a completed export and an APPROVAL event that is written before the record is minted; say if a separate "attempted" event type is needed.

For security-reviewer (at the diff review): try a payload with `__proto__`, `constructor`, an array with holes, a getter that throws, a very long string, a string with line separators U+2028 and U+2029 and a newline (JSON Lines safety), and a Proxy. Confirm `append()` copies the payload with `structuredClone`-like safety before checking it, and that `verifyJsonl` cannot throw on any text input, including a 5 MB file with no newlines.

For activity-auditor: please check that the E6 golden hash literal was produced independently of the engine (node:crypto in a separate script, printed in the review), that E6 is reported gating only after your PASS, that the harness output shows E6 red before the build and green after, and that approve() and exportCsv() in the diff are unchanged.

## 5. Answers (Lakshya fills in)

Date: 2026-12-18. Lakshya: "1a 2a 3a 4a 5a".

- Q1 hash method and file format (a / b / c, and confirm genesis 64 zeros, JSON Lines, sorted-key canonical JSON): (a), as listed.
- Q2 event types and payload fields (a / b / c, anything to add or drop, confirm the reviewer name as typed is the only personal data): (a), as listed.
- Q3 event time (a / b / c): (a).
- Q4 record before act, approve() and exportCsv() unchanged in slice 3 (a / b / c): (a).
- Q5 E6 set, 10 cases, floor 10 (approve as listed, change, or no): (a), approved as listed.
- Reversible defaults: any to change? none raised; accepted as listed.
- Ideas 1 to 3: later, no, or build at slice __: not chosen; not built.

## Ideas logged during the build (not built)

- E2.4 at slice 6 needs Lakshya's OK to pass a ledger (reliability slice-3 W1).
- Security slice-3 LOW-1: refuse invisible characters (U+200B, U+2060, U+00AD, U+180E, U+3164, U+FEFF, U+061C, tag characters) and require at least one letter or digit in a reviewer name. Needs Lakshya's OK (changes accepted ledger text); before slice 6.
