# Reliability review: slice 3 (ledger plan, before code)

Reviewer: reliability-architect, 2026-12-18. Model: Opus (claude-opus-5-5). I read CLAUDE.md, reviews/checkpoints/slice-3.md (answered "1a 2a 3a 4a 5a"), the slice 3 block in specs/landed-cost-comparator-v1.md section 11 (lines 163 to 170), specs/evals-and-harness.md, evals/CASES.md, evals/floors.json, evals/run.mjs, evals/cases.mjs (helpers and E2.4, E2.10), evals/gen.mjs, package.json, evals/results/history.csv and src/engine/index.mjs. I had no shell in this session, so I ran no code and computed no hash. The SHA-256 test vectors in item 2 are the published FIPS 180-4 / NIST example values, quoted because I am sure of them; the builder must still check each one against node:crypto in the same case, so a typo here shows up as a disagreement, never as a silent pass. I edited only this file.

## Verdict: CLEAR

No item would cause wrong behavior in slice 3 and no item needs a frozen-file change that Lakshya has not approved. Q5 (checkpoint line 64 to 79) approves the E6 edits to evals/CASES.md, evals/floors.json and the specs/evals-and-harness.md floor row.

There are two MUST items for the builder (no approval needed, they are harness fixes or rule details inside the approved design) and one forward warning for slice 6 that needs Lakshya's decision before slice 6, not now:
- M1. evals/results/history.csv will misalign when E6 is added (item 8.1).
- M2. Lock the canonical JSON and verify rules below before code, because the file format is frozen once a log exists (items 1 and 3).
- W1. Slice 6: frozen case E2.4 will break when approve() needs a ledger (item 8.3). Not a slice 3 block.

Everything else is a recommendation (marked SHOULD or MAY).

---

## 1. Canonical JSON (checkpoint Q1 line 21, spec line 164)

The checkpoint rule set is close to RFC 8785 (JSON Canonicalization Scheme), which is exactly "JSON.stringify for each primitive, keys sorted by UTF-16 code units, no whitespace". Recommend saying so in the code comment; it gives a public reference for the format. Exact rules for `canonicalJson(x)`:

1.1 null gives `null`. true and false give `true`, `false`.
1.2 Numbers: `typeof x === 'number' && Number.isFinite(x)`, else throw. Write `String(x)` (same as `JSON.stringify(x)`; ECMA-262 Number::toString is fully specified, shortest round-trip, so every engine prints the same text). `-0` prints as `0` (JSON.stringify and RFC 8785 both do this). 5 and 5.0 are the same JS number and both print `5`. 1e21 prints `1e+21`, 1e-7 prints `1e-7`, 0.1 + 0.2 prints `0.30000000000000004`; all round-trip through JSON.parse.
   - For hashing (slice 4 inputsHash and outputHash) treat -0 as 0. This is semantically right: the engine computes the same thing for -0 and 0 (`toC(-0)` is `0n`, index.mjs:43), and `nonNeg(-0)` is true (index.mjs:78), so a typed -0 freight passes validation and is echoed into compare() output `inputs` (index.mjs:201). Refusing -0 in the canonicalizer would make COMPARE_RUN unrecordable for a valid quote at slice 4.
   - For ledger payload values (append), refuse -0 with BAD_PAYLOAD (checkpoint line 21). Reason: the stored entry must equal its own parsed file line, and the file holds `0`. That check lives in the payload validator, not in canonicalJson.
1.3 BigInt, undefined, functions, symbols: throw. (JSON.stringify silently drops undefined object values and turns undefined array items into null, so a naive version would hash `{a: undefined}` the same as `{}`.)
1.4 Strings: refuse lone surrogates, then `JSON.stringify(s)`. Well-formed check: `s.isWellFormed()` (Node 20+ per package.json:7, all current browsers) or the regex `/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/`. JSON.stringify escapes `"`, `\`, `\b \f \n \r \t`, other U+0000 to U+001F as lowercase `\u00xx`; it leaves `/`, U+2028, U+2029 and all other non-ASCII raw.
   - Correction to the checkpoint rationale (line 21): since ES2019, JSON.stringify writes a lone surrogate as the escape text `\ud800`, so it does NOT collide with U+FFFD in the hashed bytes. The refusal is still right (it keeps stored text displayable and keeps one rule for keys and values), but the reason is "clean data", not "collision". The collision is real only if someone hand-writes a string escaper or encodes the raw string with TextEncoder before escaping. Do not hand-write the escaper.
1.5 Arrays: `Array.isArray`, dense (every index 0 to length-1 is an own data property), no extra own keys. Output `[` items joined by `,` `]`.
1.6 Objects: prototype is `Object.prototype` or `null` (compare() output uses `Object.create(null)` at index.mjs:272, so null-prototype must be accepted). Only own, enumerable, string-keyed data properties; refuse symbol keys, accessors and non-enumerable keys. Sort keys with `keys.sort()` (default sort compares UTF-16 code units). Never `localeCompare` (compare() uses it for id order at index.mjs:297; do not copy that). Output `{` + `JSON.stringify(key) + ':' + value` joined by `,` + `}`. Keys must be well-formed too.
1.7 Build the output string directly. Never build a sorted object and call JSON.stringify on it: JS objects put integer-like keys first in numeric order, so `{"10":1,"9":2}` would come out as `{"9":2,"10":1}`, which is not code-unit order. This matters at slice 4 because quote ids are object keys in `results`, `flags` and `flagNotes`.
1.8 Anything else (Date, Map, Set, RegExp, typed arrays, class instances, boxed `new String`) throws. Depth cap 32 (stops a cycle or a deep object from overflowing the stack); payloads are depth 2 at most.
1.9 Unicode normalization: do not normalize. "Validation flags, never fixes" (CLAUDE.md) and "stored exactly as typed" (checkpoint line 41). Two names that look the same in NFC and NFD hash differently; that is correct for a tamper record and goes in LIMITS.md as "names are stored as typed; look-alike characters are not merged".
1.10 UTF-8: `new TextEncoder().encode(text)`. It is a global in Node 20 and every browser, so there is no dependency question (checkpoint line 119). It is safe because canonical text never contains a lone surrogate (1.4). A hand-written encoder is more code and one more place to be wrong; E6.1 covers either choice.

Edge cases to test (in E6.3 as a small canonicalJson table, SHOULD):
| Input | Expected text |
| --- | --- |
| `{ b: 1, a: 2 }` | `{"a":2,"b":1}` |
| `{ B: 1, a: 2 }` | `{"B":1,"a":2}` (uppercase sorts first; catches localeCompare) |
| `{ '10': 1, '9': 2, a: 3 }` | `{"10":1,"9":2,"a":3}` (catches the sorted-object trick in 1.7) |
| `{ '￿': 1, '\u{1F600}': 2 }` | the emoji key first (code units D83D < FFFF; code-point order would put it last) |
| `{ e: 'é' }` vs `{ e: 'é' }` | two different texts (no normalization) |
| `[1, [2, [3]], null]` | `[1,[2,[3]],null]` |
| `-0`, `1e21`, `5e-324`, `0.1 + 0.2` | `0`, `1e+21`, `5e-324`, `0.30000000000000004` |
| `{ a: undefined }`, `[undefined]`, `NaN`, `Infinity`, `1n`, `'\uD800'`, `new Date(0)`, `[ , 1]` | throw |
| `Object.create(null)` with key x | `{"x":...}` accepted |
| `'line sep'` | raw U+2028 inside the string (not escaped); see 5.4 for why payloads refuse it anyway |

Export `canonicalJson` and `sha256Hex` from src/engine/index.mjs (slice 4 needs them for inputsHash and outputHash). The ledger object itself still exposes only its five methods (E6.5).

## 2. Pure-JS SHA-256 (spec line 164, checkpoint Q1 line 16)

2.1 Encoding: UTF-8 bytes of the canonical text (1.10).
2.2 Padding: append byte 0x80, then zero bytes until length mod 64 is 56, then the bit length as 64-bit big-endian. Padded length is `ceil((len + 9) / 64) * 64`. Boundaries: 55 bytes gives 1 block, 56 gives 2, 63 gives 2, 64 gives 2, 119 gives 2, 120 gives 3.
2.3 Length field (checkpoint question line 119): write high word `Math.floor(len / 0x20000000)` and low word `(len * 8) >>> 0`. Correct up to 2^53 bytes; one line. A low-word-only version is wrong from 2^29 bytes (512 MiB). Our messages are far smaller (a ledger line is capped, see 5.6; a compare output of a few hundred quotes is under 1 MB), so the bug could never be hit, but it also cannot be caught by any test in the 10-second budget, so write it right and say in the review that it was checked by reading.
2.4 Arithmetic: SHA-256 has no multiplication, so Math.imul is not needed. Add with `(a + b) | 0` or `>>> 0`; a sum of five 32-bit values is below 2^35, exact in a double. Rotate right: `(x >>> n) | (x << (32 - n))`. Final words as 8 hex digits each with `padStart(8, '0')` (a classic bug; the 448-bit and 896-bit vectors below contain words with a leading zero, `0c3e6039` and `036ce59e`, so they catch it).
2.5 Constants: copy the 64 K words and 8 initial H words from FIPS 180-4 as literals. Do not derive them with Math.cbrt (rounding of the last bits is not guaranteed); a typo in literals is caught by the vectors.

Standard vectors (FIPS 180-4 examples; use as literals and also compare with node:crypto):
| Message | Bytes | SHA-256 hex |
| --- | --- | --- |
| `""` (empty) | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | 3 | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` (448-bit) | 56 | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |
| `"abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu"` (896-bit) | 112 | `cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1` |
| `"a"` repeated 1,000,000 times | 1,000,000 | `cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0` |
| `"The quick brown fox jumps over the lazy dog"` (MAY, widely published) | 43 | `d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592` |

The 448-bit message is exactly 56 bytes, the two-block padding edge. I do not quote values for non-ASCII or length-sweep inputs; those come from node:crypto in the harness (2.6).

2.6 Length sweep (SHOULD, stronger than 200 random strings for padding): for n from 0 to 200, compare `sha256Hex('a'.repeat(n))` with node:crypto; for n from 0 to 70 do the same for `'é'.repeat(n)` (2 bytes each), `'€'.repeat(n)` (3 bytes) and `'\u{1F600}'.repeat(n)` (4 bytes). That hits byte lengths 55, 56, 63, 64, 119, 120 and 128 in every encoding width. Keep the 200 random strings too, drawn with the seeded `rng()` from evals/gen.mjs:2 (never Math.random, so a failure reproduces), with code points from ASCII, Latin-1, the BMP excluding U+D800 to U+DFFF, and the astral planes.

## 3. The chain (spec lines 164 to 166, checkpoint Q1 lines 21 to 24)

3.1 What is hashed per entry: `sha256Hex(canonicalJson({ v, seq, at, type, payload, prev }))`, that is every field except `hash`. Include `v` (a later format cannot be confused with v1) and `seq` (renumbering is caught by the hash, not only by the position check). Sorted key order of the hashed object is `at, payload, prev, seq, type, v`; the file line adds `hash` between `at` and `payload`.
3.2 Genesis: entry 0 has `prev` = 64 zeros. An empty ledger has `head()` = 64 zeros, `entries()` = `[]`, `toJsonl()` = `""`, `verify()` = `{ ok: true, length: 0, head: <64 zeros> }`.
3.3 Version rule (SHOULD, spec text): `v` stays 1 when a type is added (STAGE_CHECKPOINT and HALTED at slice 4 are additive and change no earlier hash). `v` changes only if the hashed text, the hash method or the line format changes.
3.4 One verify core: `verifyEntries(list, expectedHead)` used by both `ledger.verify()` (passes its own private head) and `verifyJsonl(text, expectedHead)` (parses, then calls the core). One implementation means one set of bugs, and E6.4 then tests both paths.
3.5 Check order per line i (fix it now so E6.4 can assert exact reasons). Stop at the first failure and return `{ ok: false, badSeq: i, reason }`, where `badSeq` is the line position i, not the `seq` field (the field may be the thing that was tampered with):
   1. Text level (verifyJsonl only, before splitting): not a string gives `BAD_INPUT` with badSeq null. More than 10,000 newline characters, or length above 10,000 x 65,537, gives `TOO_LARGE` with badSeq null. Non-empty text that does not end in `\n` gives `BAD_LINE` at the last line.
   2. Line longer than 65,536 code units gives `BAD_LINE` (checked before JSON.parse, so a 5 MB line costs nothing). JSON.parse throws or the result is not a plain object gives `BAD_LINE`.
   3. `canonicalJson(parsed) !== line` gives `NOT_CANONICAL` (catches spaces, reordered keys, CR, BOM, duplicate keys, `7.10`, `-0`, `é` written as an escape).
   4. Key set is not exactly `{ at, hash, payload, prev, seq, type, v }` gives `BAD_SHAPE`.
   5. `v !== 1` gives `BAD_VERSION`.
   6. `seq !== i` gives `BAD_SEQ`.
   7. `prev` is not the previous line's `hash` (64 zeros for i = 0) gives `BAD_PREV`.
   8. `hash` is not 64 lowercase hex or not equal to the recomputed hash gives `BAD_HASH`.
   9. Unknown type gives `BAD_TYPE`; payload fails its schema (item 5) gives `BAD_PAYLOAD`.
   10. `at` invalid or earlier than the previous line's `at` gives `BAD_TIME`.
   After all lines: if `expectedHead` is given and is not 64 lowercase hex, `BAD_EXPECTED_HEAD` (badSeq null); if it differs from the last hash (64 zeros when empty), `HEAD_MISMATCH` with badSeq = number of lines. Success is `{ ok: true, length, head }`. The whole function body sits in try/catch returning `{ ok: false, badSeq: null, reason: 'BAD_INPUT' }`, so it can never throw.
3.6 Which reason each tamper produces (with the order above):
| Tamper (5-line log) | Result |
| --- | --- |
| Edit a payload value on line 2 | badSeq 2, BAD_HASH |
| Change one hex character of line 2's hash | badSeq 2, BAD_HASH |
| Move line 2's `at` one second later (still not before line 1) | badSeq 2, BAD_HASH |
| Swap lines 1 and 2 | badSeq 1, BAD_SEQ |
| Delete line 2 | badSeq 2, BAD_SEQ |
| Insert a copy of line 1 after line 1 | badSeq 2, BAD_SEQ |
| Delete line 0 | badSeq 0, BAD_SEQ |
| Edit line 2 and recompute only line 2's hash | badSeq 3, BAD_PREV |
| Delete line 4 (the last) | ok: true, length 4 (no head); HEAD_MISMATCH badSeq 4 with the original head |
| Edit line 2 and recompute hashes and prevs of lines 2 to 4 | ok: true (no head); HEAD_MISMATCH badSeq 5 with the original head |
3.7 Why tail truncation passes without the head: each entry commits only to entries before it. Nothing inside the file commits to the last entry, so a file cut after any line is itself a valid shorter chain. Only a value held outside the file (the head) commits to the end. The same is true for a full rewrite from any point.
3.8 Is head() enough (checkpoint question line 120)? In memory, yes: the entry list and head are closure-private, so `verify()` can always compare against the real head and in-memory truncation is impossible. For the downloaded file it is enough for v1 only if the full 64-character head is shown and kept somewhere other than the file. SHOULD: show the full head on the page at download (slice 6) and say "keep this value to check the file later". The `head8` in the file name is only a label: 8 hex characters is 32 bits, and finding a rewritten log whose head starts with the same 8 characters takes about 2^32 hash attempts, which is feasible on one machine. The verify panel (if Idea 2 is ever built) must take the full head. LIMITS.md line: "the file name shows 8 characters of the head; only the full 64-character head proves nothing was cut off the end".
3.9 SHOULD for slice 6 (design allowance now): the ApprovedComparison should carry `approvalSeq` and the APPROVAL entry's `hash`, and exportCsv should check that the same ledger still holds that hash at that seq. That gives an in-memory anchor tying an export to a recorded approval.

## 4. Time (spec line 167, checkpoint Q3 line 50)

4.1 Format: keep the ISO text `YYYY-MM-DDTHH:MM:SSZ`, exactly 20 characters. It is readable in the file, it was approved, and fixed-width UTC text compares correctly as plain strings, so "not backwards" is `at >= lastAt` on strings. Integer seconds would be equally safe but less readable; no reason to switch.
4.2 Validation: `typeof at === 'string'` and `/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/`. Reuse `dayNumber()` (index.mjs:54 to 62) on the first 10 characters for a real calendar day; hours 00 to 23, minutes and seconds 00 to 59. No leap second (`:60` refused; JS Date cannot represent it; note in LIMITS.md). No milliseconds, no offsets, no lowercase `z`, no surrounding spaces. The page sends `new Date().toISOString().slice(0, 19) + 'Z'`.
4.3 Equal times are allowed (two events in one second are normal). Order is proven by seq and the chain; time is a claim.
4.4 Clock stepping back (checkpoint question line 121): keep the refusal (BAD_TIME, ledger unchanged). Recording a time earlier than the previous event would put a false statement in a permanent record; clamping to the last time would be a silent guess, which CLAUDE.md forbids. The page (slice 5 or 6) must show a plain message naming both times ("this browser's clock reads earlier than the last recorded event") and must not retry with an altered time. Manual clock changes are rare in a demo. If Lakshya ever prefers availability over this check, the alternative is to drop the rule in a spec change, not to clamp.
4.5 Edge tests: `2026-02-29T00:00:00Z` refused (not a leap year), `2028-02-29T00:00:00Z` accepted, `2026-12-21T24:00:00Z` refused, `2026-12-21T23:59:60Z` refused, `2026-12-21T09:00:00.000Z` refused, `2026-12-21 09:00:00Z` refused, `2026-12-21T09:00:00+00:00` refused, a number, a Date object and undefined refused, one second earlier than the last refused, equal accepted.
4.6 E6.10 SHOULD also check by reading the source that src/engine has no `Date.now`, `new Date(`, `performance.now`, `Math.random` or `crypto.` (index.mjs today has none; `Date.UTC` at line 61 is pure and must not match the check).

## 5. Payload schemas (spec line 165, checkpoint Q2 lines 31 to 42)

All six are needed now: the format is frozen at slice 3 and E6.6 must test every type, even though only slices 4 to 6 record them.

5.1 Primitive types (exact):
- `text120`: string, 0 to 120 UTF-16 code units, well-formed, no forbidden characters (5.4).
- `reviewer`: string, 1 to 80 code units, not blank after trim (same rule as approve() at index.mjs:317), well-formed, no forbidden characters. Stored as typed; trim is only for the blank check.
- `id`: string, 1 to 40 code units, well-formed, no forbidden characters (quote ids; seed uses `A` to `D`, gen.mjs uses `G1`...). The page and slice 4 must keep ids within this or COMPARE_RUN will refuse.
- `path`: string matching `/^[A-Za-z][A-Za-z0-9]{0,39}(\.[A-Za-z0-9]{1,40}){0,3}$/` and at most 80 code units. Examples: `needQty`, `fx.CNY`, `dutyRate.mfn`, `freight.main`, `priceBreaks.0.unitPrice`, `insuranceRate.value`.
- `hash64`: string matching `/^[0-9a-f]{64}$/`.
- `count`: number, `Number.isSafeInteger(x) && x >= 0 && x <= 1e9` (reuse BIG at index.mjs:40).
- `scalar`: null, boolean, finite number other than -0, or `text120`.
- `reasonCode`: `/^[A-Z_]{1,40}$/` (same as approve() at index.mjs:318).
- `flagName`: one of the nine per-quote flags compare() emits: `DDP CHECK`, `EXCESS MOQ`, `FX EXPOSURE`, `USMCA CHECK`, `MODE MISMATCH`, `INPUT CONFLICT`, `VALIDITY UNKNOWN`, `EXPIRED`, `LATE RISK` (index.mjs:243 to 259). Not NEEDS INPUT (an abstained quote cannot be awarded) and not the `_rfq` flags.
- `list(T, max)`: dense array, 0 to max items, each of type T, no extra own keys, prototype `Array.prototype`.

5.2 Closed field lists (every field required; no others; null only where shown):
| Type | Fields |
| --- | --- |
| INPUT_EDITED | `scope`: one of `quote`, `rfq`, `assumption`; `target`: `id` when scope is `quote`, else `null`; `field`: `path`; `old`: `scalar`; `new`: `scalar` |
| COMPARE_RUN | `inputsHash`: `hash64`; `outputHash`: `hash64`; `rankedIds`: `list(id, 1000)`, no duplicates; `flagCount`: `count` |
| FLAG_ACKNOWLEDGED | `quoteId`: `id`; `flag`: `flagName` |
| APPROVAL | `reviewer`: `reviewer`; `reasonCode`: `reasonCode`; `awardQuoteId`: `id`; `acknowledgedFlags`: `list(flagName, 9)`, no duplicates, order as given; `outputHash`: `hash64` |
| EXPORT | `format`: one of `csv`, `summary`, `dry-run`; `approvalSeq`: `count` below 10,000; `rowCount`: `count`; `fileHash`: `hash64` |
| OVERRIDE | `quoteId`: `id`; `field`: `path`; `old`: `scalar`; `new`: `scalar`; `reasonCode`: `reasonCode` |

Notes:
- INPUT_EDITED `target`: the checkpoint wording "quote id, or the rfq or assumption field name" (line 33) would put the field name in both `target` and `field` for rfq and assumption edits, so the same edit could be written two ways. The rule above keeps the approved field names and gives one encoding. SHOULD, builder adopts and notes it in the checkpoint ideas log for Lakshya.
- Edits are per leaf: changing a price break is `field: priceBreaks.0.unitPrice` with scalar old and new; adding a break row is one INPUT_EDITED per leaf with `old: null`. No nested objects in old or new.
- `rankedIds` cap 1000 is a reversible default for slice 4; confirm at the slice 4 checkpoint whether the pipeline ever compares more quotes in one call.
- APPROVAL `acknowledgedFlags` is stricter than approve() today (index.mjs:320 accepts any strings). At slice 6, approve() must check the flag names before it appends, so the refusal comes from approve() with its own code, not from the ledger as BAD_PAYLOAD.

5.3 How to read the payload safely (MUST, this is where getters and Proxies bite):
1. Check `type` with `Object.hasOwn(SCHEMAS, type)` where SCHEMAS has a null prototype, never `type in SCHEMAS` (`toString`, `constructor` and `__proto__` would pass).
2. Wrap the whole read and validation in try/catch; any throw (a Proxy trap, a getter) becomes `Refusal('BAD_PAYLOAD')`, never a TypeError.
3. Payload must be a non-array object whose prototype is `Object.prototype` or `null`.
4. `Reflect.ownKeys(payload)` must equal the schema's key set exactly (catches symbols, `__proto__` from JSON.parse, `constructor`, `email`, `note`).
5. Read each value once with `Object.getOwnPropertyDescriptor`; it must have `value` (not `get` or `set`) and be enumerable. Getters are never run.
6. Arrays the same way: own keys exactly `0` to `length-1` plus `length`, each read by descriptor (holes and extra keys refused; this closes slice 2 LOW-2 for the ledger, checkpoint line 92).
7. Validate the copied values, then build a fresh object with the schema's keys and freeze it. Do not use structuredClone: it runs getters, accepts Date and Map, and copies before you have checked anything. Do not freeze the caller's object: `deepFreeze` (index.mjs:65) skips anything already frozen, so a caller's frozen object with an unfrozen array inside would stay mutable.

5.4 Forbidden characters in every string field (MUST for reviewer, SHOULD for all): U+0000 to U+001F, U+007F to U+009F, U+2028, U+2029, and the bidirectional controls U+200E, U+200F, U+202A to U+202E, U+2066 to U+2069. JSON Lines splits only on `\n` and JSON.stringify escapes the C0 controls, so line safety holds without this; the rule is for display (a reversed or line-broken reviewer name in the audit view or a CSV).

5.5 Refusal messages name the field, never the value (same as E2.13 "odd text not echoed"), so a refused reviewer name never lands in an error log.

5.6 Size: append refuses (BAD_PAYLOAD) any entry whose canonical line is over 65,536 code units, the same cap verifyJsonl enforces in 3.5, so the writer can never produce a file the reader refuses.

5.7 append order and atomicity: check LEDGER_FULL, then UNKNOWN_EVENT_TYPE, then BAD_PAYLOAD, then BAD_TIME, then build the entry, hash and freeze it, all in local variables; only then push and update the private head in one step. `append` returns the frozen entry (slice 6 needs its `seq` for `approvalSeq` and its `hash` for 3.9). `entries()` returns `Object.freeze(list.slice())`. Brand ledgers in a module WeakSet (like COMPARISONS at index.mjs:63), so slice 6 can refuse a fake ledger whose append always "succeeds".

## 6. Failed act after append (checkpoint Q4 line 59, question line 122)

What can go wrong at slice 6 and what slice 3 must allow:
6.1 approve(): if every refusal check runs before the append, the only step after the append is building and branding a frozen record (index.mjs:63 to 65 pattern), which cannot fail short of running out of memory. So "APPROVAL with no approval" can only happen through a coding-order mistake. Rule for slice 6: the append is the last step that can refuse; nothing after it may throw a Refusal. An E5 case at slice 6 should prove it (an approve() that refuses leaves the ledger length unchanged).
6.2 If the page reloads after the append, the in-memory ledger and the approved record are lost together (spec 11b line 173), so they cannot disagree.
6.3 exportCsv(): build the file bytes first (pure), hash them, append EXPORT with `fileHash`, then hand the bytes to the browser. If the user cancels the save dialog or the download fails, the log still says EXPORT. Define EXPORT to mean "this exact file was released to the browser", which is true, and a receiver can check their file against `fileHash`. A second try just appends a second EXPORT.
6.4 No "attempted" type is needed now. What slice 3 must allow so one can be added later without breaking anything: (a) `append` returns the entry; (b) `verify` makes no cross-event rules in slice 3, so two APPROVAL or two EXPORT events are valid; (c) adding a type does not change `v` (3.3), so a later `ACT_FAILED { refSeq, reasonCode }` is additive. Cross-event checks (EXPORT.approvalSeq points to an earlier APPROVAL in the same ledger) belong at slice 6 with their own case.
6.5 Slice 6 must also bind an ApprovedComparison to the ledger it was recorded in (WeakMap), so an approval recorded in ledger 1 cannot be exported against ledger 2 with an approvalSeq that points at an unrelated entry.

## 7. E6 case design (checkpoint Q5 lines 67 to 78)

Common rules: each case runs against a fresh `createLedger()`; times come from a fixed base (`2026-12-21T09:00:00Z` plus i seconds, formatted in the harness); no Math.random. Every refusal is checked with the existing `refuses(fn, code)` helper (evals/cases.mjs:31) so a crash or the NotImplemented stub never passes. Write E6 into CASES.md, cases.mjs and floors.json first and run the harness against the stub (index.mjs:332) so every E6 case prints RED before any ledger code exists.

Golden script (E6.3, MUST be independent): `evals/ledger-golden.mjs` imports only `node:crypto`. It contains the three hashed texts below typed by hand as string literals with keys already in sorted order (no canonicalizer at all), fills `prev` from the previous hash, hashes with `createHash('sha256')`, and prints each hash, the head and the full JSONL text. Paste the printed output into the slice 3 build review and the head literal into cases.mjs. The activity-auditor checks with a grep that the script has no import from src/. The three events (all synthetic):
- Event 0, type INPUT_EDITED, at `2026-12-21T09:00:00Z`, payload `{"field":"fx.CNY","new":7.3,"old":7.1,"scope":"assumption","target":null}`. Hashed text: `{"at":"2026-12-21T09:00:00Z","payload":{"field":"fx.CNY","new":7.3,"old":7.1,"scope":"assumption","target":null},"prev":"0000000000000000000000000000000000000000000000000000000000000000","seq":0,"type":"INPUT_EDITED","v":1}`
- Event 1, type INPUT_EDITED, same `at` (equal time allowed), payload `{"field":"incoterm","new":"CIF","old":"FOB-ish \"sea\" a\\b","scope":"quote","target":"B"}` (the JSON text holds an escaped quote and an escaped backslash; write the literal with String.raw so the escapes are not doubled).
- Event 2, type APPROVAL, at `2026-12-21T09:05:00Z`, payload `{"acknowledgedFlags":[],"awardQuoteId":"B","outputHash":"abab...ab" (ab 32 times),"reasonCode":"LOWEST_LANDED","reviewer":"Test Reviewer Zoë € \u{1F600}"}`, with the three non-ASCII characters raw in the text (2, 3 and 4 UTF-8 bytes).
The case asserts: engine head equals the literal; engine `toJsonl()` equals the script's JSONL text byte for byte; the same events appended with payload keys in reverse insertion order give the same head; the canonicalJson table in item 1.

Exact assertions and the broken ledger each case must catch (SHOULD: the builder applies each mutation once to a scratch copy, sees the case go red, and records that in the build review):
| Case | Assert | Mutation it must catch |
| --- | --- | --- |
| E6.1 | the five vector literals in item 2, the length sweep 2.6 and 200 seeded random strings all equal node:crypto | Latin-1 bytes instead of UTF-8 (`é` sweep); padding off by one at 55 or 56 (sweep); missing padStart (448-bit vector); one wrong K word (all vectors) |
| E6.2 | for n in 1, 2, 50, 1000: `verify()` is `{ ok: true, length: n, head: head() }`; `entries()[i].seq === i`; `entries()[0].prev` is 64 zeros; each prev equals the previous hash; each hash is 64 lowercase hex; for n = 50 each hash equals the golden script's independent hash of that entry; empty ledger per 3.2 | seq starting at 1; first prev as the hash of "" ; prev set to own hash; head() not updated |
| E6.3 | golden head and JSONL literal, key-order variant, canonicalJson table | insertion-order keys; localeCompare; hashing including `hash` or excluding `v` or `seq`; sorted-object trick (`"10"` vs `"9"` row) |
| E6.4 | the ten rows of the table in 3.6 with exact `badSeq` and `reason`, on `toJsonl()` of a 5-event ledger; the untouched text verifies ok as a control | verifier that does not recompute hashes; does not check seq (swap gives BAD_PREV instead of BAD_SEQ); does not check prev links (self-hash-only edit passes); reports the last bad line instead of the first |
| E6.5 | `Object.isFrozen` on the ledger, each entry, each payload and each list; `Reflect.ownKeys(ledger)` sorted is exactly `append, entries, head, toJsonl, verify` and the prototype is Object.prototype or null; pushing to the `entries()` result throws and does not change the next `entries()`; changing the payload object passed to append after the call changes nothing stored; `append` returns the stored frozen entry | stores the caller's payload by reference; returns the internal array; class with a public `_list` field or a `clear` method on its prototype |
| E6.6 | one refusal per input with its exact code (list below); after each: length and head unchanged, then one valid append gets `seq === length` and `verify().ok` | seq incremented before validation (gap); half-pushed entry; TypeError from a Proxy instead of a Refusal; getter run (counter must stay 0) |
| E6.7 | APPROVAL with `email`, `note`, `comment` or `ip` refused; reviewer of 81 code units refused and 80 accepted; reviewer `''` and `'   '` refused; reviewer containing `\n`, `\t`, `\u0000`, `\u007F`, `\u0085`, ` `, ` `, `‮`, `⁦` refused; non-string reviewer refused; no type other than APPROVAL accepts a `reviewer` field; the refusal message for an over-length reviewer does not contain the typed text | open payload; length check on bytes instead of code units; value echoed in the error |
| E6.8 | `verifyJsonl(toJsonl())` ok with the same head; each of these fails at the right line with NOT_CANONICAL or BAD_LINE: a space after a colon, reordered keys, CRLF endings, one extra trailing `\n`, missing final `\n`, a BOM, a duplicate key, `7.10` for `7.1`, `-0` for `0`, `é` escape for a raw `é`; `verifyJsonl(null)`, `verifyJsonl(42)` give BAD_INPUT; a 5 MB text with no newline gives ok false without throwing in under 1 second; `""` gives ok true length 0; old values `1e21`, `5e-324`, `0.1 + 0.2` round-trip with `Object.is` equal | parse-only verifier (accepts reformatted lines); throw on bad input; split on `\r?\n` |
| E6.9 | the last two rows of 3.6: dropping the last line verifies without a head and gives HEAD_MISMATCH with it; a recomputed rewrite from line 2 does the same; a malformed `expectedHead` gives BAD_EXPECTED_HEAD | expectedHead ignored; compared to the first hash instead of the last |
| E6.10 | `compare()` on the seed deep-equals itself before and after 1,000 appends on one ledger and 10 on a second; `sha256Hex(canonicalJson(output))` is identical both times; appending to ledger 1 does not change ledger 2's length or head; source check: src/engine has no import from outside src/engine and none of the clock or random calls in 4.6 | module-level shared list; ledger reading the clock; engine importing a harness file |

E6.6 inputs (each changes one thing from a valid INPUT_EDITED, COMPARE_RUN or APPROVAL):
- UNKNOWN_EVENT_TYPE: `'NOPE'`, `'toString'`, `'__proto__'`, `'input_edited'`, `undefined`.
- BAD_PAYLOAD: payload `null`, `[]`, `'x'`; one field missing; one extra field; `flagCount: '6'`; `old: NaN`, `old: Infinity`, `old: -0`; `old: undefined` with the key present; `old: '\uD800'`; `JSON.parse('{"__proto__":1,...}')` with the other fields valid; a `constructor` key; `old` of 121 code units (and 120 accepted, the boundary pair); `rankedIds: ['A', , 'C']`; `rankedIds` with an extra property; `rankedIds` with a duplicate; a getter on `old` (counter stays 0); a Proxy that throws on every trap; `old: new Date(0)`; `old: { a: 1 }`; `target: 'B'` with scope `rfq`; `target: null` with scope `quote`; a line over 65,536 code units if reachable (it is not with the caps above, so MAY skip).
- BAD_TIME: the refused rows of 4.5.
- LEDGER_FULL: 10,000 valid appends then the next is refused. (10,000 hashes of about 300 bytes is a few MB of hashing; fine inside the 10-second budget at specs/evals-and-harness.md:23. Do not call verify() after each append in any case; that is quadratic.)

## 8. Frozen cases and slice 2 rules

8.1 MUST (M1): evals/run.mjs writes the history.csv header only when the file does not exist (run.mjs:60) and then appends one score per set (run.mjs:61). The existing header has five sets (evals/results/history.csv:1), so every row after E6 is added gets six scores under five column names, and "movement visible over time" (specs/evals-and-harness.md:25) silently breaks. Smallest fix: if the first line differs from the current header, append the new header line before the row. history.csv and run.mjs are not frozen.
8.2 SHOULD: run.mjs lists only sets named in floors.json (run.mjs:42), so a case whose `set` is missing or misspelled there is run but never printed or gated. Add one harness check: every case's set exists in floors.json. This matters exactly now, because E6 cases are written before the floors entry is confirmed.
8.3 Forward warning W1 (slice 6, needs Lakshya then, not now): E2.4 asserts that `approve(r, decision)` with EXPIRED acknowledged throws anything but a Refusal (evals/cases.mjs:108). At slice 6, `approve(comparison, decision, ledger)` with the ledger check last (checkpoint line 59) will refuse that two-argument call, so frozen E2.4 goes red; and if approve() instead succeeded without a ledger, record-before-act would be broken. Slice 6 therefore needs Lakshya's OK to change E2.4 to pass a ledger. E2.10 (cases.mjs:125 to 126) is safe because the brand check runs first.
8.4 Slice 3 itself changes no frozen case: approve() and exportCsv() stay as they are (index.mjs:313 to 329, checkpoint Q4 a), no case calls createLedger today (grep of evals/), and no seed or answer-key change is planned. The activity-auditor should diff those two functions.
8.5 specs/evals-and-harness.md has two tables that list sets: section 2 (lines 9 to 15) and section 5 (lines 29 to 36). The checkpoint names only the floor table (line 93). Add the E6 row to both under the Q5 approval and say so in the decisions log; if in doubt, ask Lakshya, since specs/ is frozen.
8.6 Slice 2 rules respected: the engine still never reads the clock (time is an argument); refusals are named Refusals with string codes (index.mjs:24 to 26, spec line 133); nothing is fixed silently (no trimming, no normalization, no clamping of time, -0 refused in payloads rather than rewritten).

## Proposed spec text for the builder (section 11, slice 3 detail; needs Lakshya's OK because specs/ is frozen)

"Slice 3 detail (reliability review, reviews/reliability/slice-3.md): Canonical JSON follows RFC 8785: keys sorted by UTF-16 code units, JSON.stringify for strings and numbers, -0 written as 0, no whitespace; undefined, non-finite numbers, lone surrogates, sparse arrays and non-plain objects are refused; text is not Unicode-normalized. Each hash is SHA-256 of the UTF-8 canonical JSON of { v, seq, at, type, payload, prev }. v stays 1 when an event type is added. verify() and verifyJsonl() stop at the first bad line and report its position with one of BAD_LINE, NOT_CANONICAL, BAD_SHAPE, BAD_VERSION, BAD_SEQ, BAD_PREV, BAD_HASH, BAD_TYPE, BAD_PAYLOAD, BAD_TIME, then HEAD_MISMATCH or BAD_EXPECTED_HEAD; they never throw. Lines are at most 65,536 characters. INPUT_EDITED target is the quote id for scope quote and null otherwise; old and new are single values. append() returns the stored entry. The full 64-character head is shown at download; the 8 characters in the file name are a label only."

---

Not checked: I ran no code and computed no hash; the golden head, the length sweep and every non-ASCII hash must come from node:crypto in this session's build. I did not read evals/exact.mjs, data/generate.mjs or the slice 2 security and audit files.

## Builder response (2026-12-18)
- Proposed spec text: added to spec section 11 as "Format detail" (Lakshya, "Yes, add it").
- M1 (history.csv columns): run.mjs now writes the current header line before a row whenever the last header differs. history.csv shows the E6 header added once.
- 8.2: harness check added: every case's set must exist in evals/floors.json (a failure fails the gate).
- 8.5: the E6 row is in both tables of specs/evals-and-harness.md (sets and floors), under the Q5 approval.
- Items 1 to 5 built as written: RFC 8785 style canonicalJson built directly (code-unit sort, -0 written as 0, refusals as listed), sha256Hex with TextEncoder, hashed object { v, seq, at, type, payload, prev }, one verify core with the 3.5 check order and codes, ISO time with equal times allowed, closed payload schemas read by descriptor (getters never run), fresh frozen copies, append returns the stored entry, ledgers branded in a WeakSet. canonicalJson and sha256Hex are exported for slice 4.
- INPUT_EDITED target rule (quote id for scope quote, null otherwise): adopted as part of the approved format detail.
- E6 written first and seen RED against the stub (reviews/audit/slice-3-evals-red.txt: E6 0/10), then GREEN (reviews/audit/slice-3-evals.txt: E6 10/10).
- Golden: evals/ledger-golden.mjs imports only node:crypto, hand-typed texts. Output this session: hash 0 594fc129cf5c91d2ae473e079eb5a471717076a0b559f142595e6876d2d0a717, hash 1 fb131392c54a98417e56791f59f3a4290316583a8593f7914f4d5dc4163aac84, head 2d309d3eee30f4d17f544f14c3d8e884568ba4362a2303fbde3065f6e8eec0f0. E6.3 asserts the head literal and the file text byte for byte.
- Mutations (scratch copies, repo engine untouched), all caught: Latin-1 bytes and missing padStart (E6.1); seq from 1 and head not updated (E6.2); localeCompare and hash without v (E6.3); no hash recompute and no seq check (E6.4); payload stored by reference (E6.5); getter run and seq gap on refusal (E6.6); no reviewer length cap (E6.7); parse-only verifier (E6.8); expected head ignored (E6.9); shared module list and a clock read (E6.10).
- Builder bug found and fixed: an E6.6 helper used a default parameter, so passing undefined as a time tested a valid time instead. Fixed before the green run.
- approve() and exportCsv() are unchanged (no diff lines). data/, evals/exact.mjs and evals/gen.mjs unchanged.
- W1 (E2.4 at slice 6) carried to the slice 6 checkpoint.

Harness this session (`npm run evals`, exit 0; `npm run evals:strict` exit 1 on E5):
```
E1   Golden math     15/15   15     15        yes     GREEN
E2   Traps           15/15   15     15        yes     GREEN
E3   Properties      8/8     8      8         yes     GREEN
E4   Ranking         5/5     5      5         yes     GREEN
E5   UI and exits    0/6     6      0         no      RED
E6   Ledger          10/10   10     0         no      GREEN
Gate: PASS (0 gating set(s) below floor)
```
E6 floor 10 turns gating only after the activity audit passes.
