# Limits: what this prototype does and does not prove

Concept prototype by Lakshya Jain. Synthetic data. Not built by or for Slip Robotics. Rates illustrative, verify with your customs broker.

Lakshya designs the logic and uses Claude Code to build it.

This file is checked by the eval harness on every push (set E8): deleting a limit, letting a number drift or leaving a listed limit out makes the check fail. Set E8 blocks the build and the deploy once it gates, which starts when the slice 8 audit passes. The source code and the full review trail are in this repository, under src/, evals/ and reviews/.

## Numbers checked by CI

Every number this file relies on is in the block below. The harness reads each one from its source (the floors file, the engine, the seed, the timed-run record) and fails if any differs.

```numbers
E1 floor: 15
E1 cases: 15
E2 floor: 20
E2 cases: 24
E3 floor: 8
E3 cases: 8
E4 floor: 5
E4 cases: 5
E5 floor: 11
E5 cases: 12
E6 floor: 11
E6 cases: 11
E7 floor: 8
E7 cases: 8
E8 floor: 4
E8 cases: 4
seed quotes: 4
csv columns: 33
ledger max events: 10000
note max characters: 200
added quotes at once: 8
mpf rate: 0.003464
mpf min usd: 34.58
mpf max usd: 670.86
stranger seconds: 52
stranger date: 2026-12-19
cite: Chrome 111 | reviews/audit/slice-6.md
cite: Safari 16.4 | reviews/audit/slice-6.md
cite: Firefox 119 | reviews/audit/slice-6.md
```

## Built and green

- Landed cost engine: goods, freight, insurance, duty, MPF, HMF, broker fee, tooling, payment terms and in-transit carrying, in whole cents, each line with its formula and where every input came from (E1, E3).
- Ranking by landed cost next to the sticker price ranking, with exact ties sharing a rank (E4).
- Validation that flags and abstains instead of guessing: a missing input shows NEEDS INPUT and the quote is not ranked (E2).
- An append-only run record where each entry carries the fingerprint of the one before, so an edit, deletion or reorder is caught at its line (E6).
- A pipeline with a checkpoint after each stage and a halt switch, giving the same output as a direct comparison (E7).
- The page: compare, cost details, approve and export, audit log and add a quote, every number from the engine (E5).
- Approval by a named reviewer with one or more reasons and an optional note, recorded before it counts; a CSV export and a one-page summary, each recorded before release (E5).
- Production serves the commit on main, with the security headers checked by the harness and confirmed with curl on 2026-12-19; the curl check is repeated by hand after each deploy.

## Fixed in slice 8

- E2.21: a gap in the price breaks list now abstains instead of crashing the comparison.
- E2.22: a required field that is inherited or hidden now abstains instead of crashing or being priced without it. A getter that returns different values on each read can still make a stage throw; see the getter and stage limits under Fingerprints and halts.
- E2.23: tied quotes are ordered by plain character order, the same in every browser and in Node, instead of by locale rules.
- E2.24: validation never runs code hidden in an input's text conversion; an incoterm or label that is not text is not used.

## Known limits

### Rates and fees

- Duty rates are illustrative inputs, not current law, and real tariff, fee and freight values are not tested. Why it matters: the math can be right while the rate is wrong. [LIM-RATES-ILLUSTRATIVE] Source: specs/landed-cost-comparator-v1.md:96; specs/evals-and-harness.md:53
- MPF uses the FY2027 rate, minimum and maximum in the numbers block, labeled illustrative. Why it matters: verify the current values with a broker before relying on them. [LIM-MPF-VALUES] Source: specs/landed-cost-comparator-v1.md:95
- The MPF informal entry case is not modeled. Why it matters: a small shipment may pay a different fee than shown. [LIM-MPF-INFORMAL] Source: specs/landed-cost-comparator-v1.md:114
- A domestic quote that is not DDP is still charged MPF, HMF and a broker fee, because quotes have no origin field. Why it matters: a domestic quote can look more expensive than it is. [LIM-DOMESTIC-NON-DDP] Source: reviews/reliability/slice-1.md:27
- Customs value is the price less the typed freight and insurance included in the price on CIF, CIP and DAP. Why it matters: verify the deduction with a broker. [LIM-CV-BASIS] Source: specs/landed-cost-comparator-v1.md:94; specs/landed-cost-comparator-v1.md:113
- Tooling added to customs value is spread by the amortization quantity, which is one method of several. Why it matters: a broker may apportion it differently. [LIM-NRE-APPORTION] Source: reviews/reliability/slice-1.md:21; specs/landed-cost-comparator-v1.md:109
- The exchange rate is the one you type, not the certified customs rate. Why it matters: duty is assessed at the customs rate. [LIM-FX-NOT-CBP] Source: reviews/reliability/slice-0.md:41
- The exchange rate is units of currency per US dollar; a rate typed the other way round gives wrong but visibly large numbers. Why it matters: E5.12, the next red metric, is the fix. [LIM-FX-INVERSE] Source: reviews/reliability/slice-7.md:129; reviews/reliability/slice-7.md:239
- A rate is held per currency, so a scenario that moves a rate also moves added quotes in that currency, and a rate brought in by a removed quote stays. Why it matters: added quotes share the scenario's rate. [LIM-FX-SHARED] Source: reviews/reliability/slice-7.md:60; reviews/reliability/slice-7.md:240
- LATE RISK counts calendar days from the decision date with no customs clearance buffer. Why it matters: a quote can arrive late without a flag. [LIM-LATE-NO-BUFFER] Source: reviews/checkpoints/slice-2.md:45; specs/landed-cost-comparator-v1.md:106
- The excess MOQ memo assumes steady demand and uses a unit cost that includes per-shipment fees. Why it matters: it is a memo line, not part of the total. [LIM-MOQ-MEMO] Source: specs/landed-cost-comparator-v1.md:100

### Carrying cost

- In-transit carrying is charged on goods plus freight plus duty, which slightly overstates it because duty is paid around arrival. Why it matters: carrying is a little high on dutiable quotes. [LIM-CARRY-BASE] Source: specs/landed-cost-comparator-v1.md:115
- Days paid early and transit days can overlap. Why it matters: carrying on a deposit can be counted for part of the same period twice. [LIM-PAY-OVERLAP] Source: specs/landed-cost-comparator-v1.md:115

### Run record

- Entries are not signed, so a whole file rewritten with fresh fingerprints cannot be told apart from the file alone. Why it matters: keep the final fingerprint shown at download. [LIM-LEDGER-UNSIGNED] Source: specs/landed-cost-comparator-v1.md:170; reviews/checkpoints/slice-3.md:24
- Entries cut off the end are caught only by comparing the final fingerprint. Why it matters: a shortened file still checks out on its own. [LIM-LEDGER-TRUNCATION] Source: specs/landed-cost-comparator-v1.md:170
- Each time is what the browser reports. Why it matters: a wrong computer clock gives wrong times. [LIM-TIME-BROWSER] Source: specs/landed-cost-comparator-v1.md:168; specs/landed-cost-comparator-v1.md:170
- A leap second cannot be recorded. Why it matters: none in practice; it is stated for completeness. [LIM-NO-LEAP-SECOND] Source: reviews/reliability/slice-3.md:112
- Names are stored as typed, and look-alike characters are not merged. Why it matters: two names can look the same and differ. [LIM-NAMES-AS-TYPED] Source: reviews/reliability/slice-3.md:33
- A reviewer name is a claim, not a login, and one letter passes. Why it matters: the record says who was named, not who clicked. [LIM-NAME-CLAIM] Source: reviews/reliability/slice-6.md:115
- Some names and notes that need ZWNJ, ZWJ or U+FE0F are refused. Why it matters: a few real names in some scripts cannot be typed. [LIM-NAME-CHARS-REFUSED] Source: reviews/reliability/slice-6.md:117; reviews/reliability/slice-7.md:98
- The reviewer name and note stay as typed in the chained record and the downloaded file and cannot be removed. Why it matters: do not type personal details into the note. [LIM-PERSONAL-DATA-KEPT] Source: specs/landed-cost-comparator-v1.md:166; specs/landed-cost-comparator-v1.md:213; reviews/security/slice-7.md:65
- Run records saved before slice 7 that hold an approval fail the check, because the approval format changed. Why it matters: old files cannot be checked with this version. [LIM-OLD-RUN-RECORDS] Source: reviews/reliability/slice-7.md:194; reviews/checkpoints/slice-7.md:104
- The record keeps an added quote's fingerprint, not its values, and a fingerprint is not anonymity. Why it matters: someone holding the quote can match it. [LIM-ADDED-HASH-ONLY] Source: reviews/reliability/slice-7.md:70

### Fingerprints and halts

- Inputs the comparison never reads share one fingerprint (minus zero, dates, functions, symbol keys, very deep data). Why it matters: the input fingerprint covers what is used, not everything passed in. [LIM-FP-UNREAD] Source: reviews/security/slice-4.md:21; reviews/security/slice-4.md:151
- An input built to show different data each time it is read can make the recorded input fingerprint differ from what was computed. Why it matters: the output fingerprint still records the real result. [LIM-FP-CHANGING-READ] Source: specs/landed-cost-comparator-v1.md:179; reviews/security/slice-4.md:11
- An inherited RFQ or assumption value is used but not fingerprinted. Why it matters: a change to it is not seen by the approval check. [LIM-FP-INHERITED] Source: reviews/reliability/slice-8.md
- Getters and Proxy traps on inputs still run during validation, costing and fingerprinting. Why it matters: only code that passes odd objects can reach this, not the page. [LIM-GETTERS-RUN] Source: reviews/reliability/slice-4.md:69; reviews/security/slice-4.md:19
- A stage can still throw on odd input, for example a throwing getter, which leaves a run with no final entry. Why it matters: an unfinished run is seen only as a missing final entry. [LIM-STAGE-THROW] Source: specs/landed-cost-comparator-v1.md:179; reviews/reliability/slice-4.md:13
- A halted run cannot be resumed; it starts again from the beginning. Why it matters: a halt costs a full rerun. [LIM-NO-RESUME] Source: specs/landed-cost-comparator-v1.md:177
- Ids longer than forty characters, with control or direction characters, or more than a thousand ranked quotes are refused by the pipeline but ranked by a direct comparison. Why it matters: the page always uses the pipeline. [LIM-PIPELINE-DIVERGENCE] Source: specs/landed-cost-comparator-v1.md:178-179

### Code level

- Approval runs a getter if the decision object has one. Why it matters: only code that builds its own decision can reach this. [LIM-APPROVE-GETTER] Source: reviews/security/slice-7.md:63
- The page path walker reads values without an own-key check; nothing reaches it today. Why it matters: a future page field must not read through an inherited key. [LIM-VIEW-AT-OWNKEY] Source: reviews/audit/slice-7.md:213
- The engine takes the later of two price rows with the same minimum quantity; only the form refuses it. Why it matters: code calling the engine directly must not send duplicate rows. [LIM-ENGINE-DUP-MINQTY] Source: reviews/reliability/slice-7.md:29; reviews/reliability/slice-7.md:237

## Not tested

- The page needs Chrome 111, Safari 16.4 or Firefox 119 or newer; older browsers show UNKNOWN_ERROR at approval. Why it matters: use a current browser. [LIM-BROWSER-FLOOR] Source: reviews/audit/slice-6.md:215
- Safari, Firefox and screen readers are not tested; only Chromium was checked by hand. Why it matters: layout or reading order may differ there. [LIM-BROWSERS-UNTESTED] Source: reviews/audit/slice-6-qa.md:33
- The CSV has no byte order mark, so Excel may garble names with non-ASCII characters. Why it matters: open it with an import step if a name looks wrong. [LIM-CSV-NO-BOM] Source: reviews/checkpoints/slice-6.md:57; specs/landed-cost-comparator-v1.md:191
- The CSV is shaped for a NetSuite import, but the exact format NetSuite expects is not verified. Why it matters: check the column mapping before importing. [LIM-NETSUITE-UNVERIFIED] Source: specs/landed-cost-comparator-v1.md:191
- The timed stranger run and the hand passes are self-reported. Why it matters: no second person timed or checked them. [LIM-SELF-REPORTED] Source: evals/CASES.md:193; reviews/audit/slice-6.md:299
- The harness tests the engine and the page session in Node, not the real browser wiring; layout, contrast and print are checked by hand. Why it matters: a button wiring fault is caught only by a hand pass. [LIM-HARNESS-NODE-ONLY] Source: reviews/checkpoints/slice-6.md:68; reviews/checkpoints/slice-5.md:35
- The percent parsing self-check compares rounded values; the exact duty-rate assertion is what catches float division. Why it matters: the self-check alone is weaker than it looks. [LIM-N9-SELFCHECK] Source: reviews/audit/slice-7.md:280; reviews/audit/slice-7.md:379
- Answer keys were worked by Lakshya and reviewed by an agent, not by a customs broker. Why it matters: one person's reading of the rules. [LIM-SINGLE-RATER] Source: specs/evals-and-harness.md:55
- Whether these are the cost elements the sourcing lead uses is asked, not tested. Why it matters: the tool may miss a cost that matters to the team. [LIM-COST-ELEMENTS-ASKED] Source: specs/evals-and-harness.md:54
- Reading a submitted PDF quote is not built; it is roadmap F2. Why it matters: quotes are typed or seeded today. [LIM-PDF-NOT-BUILT] Source: specs/landed-cost-comparator-v1.md:210
- The pinned GitHub Actions versions and the Node major are updated by hand, with no automatic update bot. Why it matters: security fixes in those actions arrive only when someone bumps the pins. [LIM-PINS-MANUAL] Source: reviews/checkpoints/slice-8.md:66

## Next red metric

E5.12, check before add: before a quote is added, the form shows the engine's sticker price per unit in US dollars for the typed price and exchange rate, so a rate typed the wrong way round is seen before the add. It is written and failing on purpose in the harness, and not built yet. The question for the sourcing lead is the break-even view: the exchange or duty rate at which the ranking flips. It is listed on the roadmap and waits for that answer.
