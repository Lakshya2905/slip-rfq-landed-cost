# Roadmap: one feature at a time

Each feature gets its own spec in specs/, its own eval set, and ships on a green gate before the next one starts (Lakshya, Dec 18 2026).

| # | Feature | Status | Note |
| --- | --- | --- | --- |
| F1 | Landed cost comparison for one RFQ line (specs/landed-cost-comparator-v1.md) | spec drafted | Building first |
| F2 | Read a supplier quote email or PDF into the quote table (LLM extraction, human confirms every field) | idea | Shown on the roadmap panel in F1 only. Needs its hallucination trap frozen red first |
| F3 | Supplier scorecard (on-time, quality, responsiveness) feeding the ranking | idea | From a public sourcing job posting |
| F4 | Multi-line RFQs (a full BOM section) | idea | |
| F5 | Should-cost model next to quotes, for negotiation | idea | Posting asks for should-cost models |
| F1 next | Check before add (E5.12): the form shows the engine sticker USD per unit before a quote is added | red on purpose | Next red metric, slice 8 (spec section 11) |
| F1 later | Break-even: the FX or duty rate at which the landed ranking flips | idea, asked | The question for the sourcing lead (slice 8 answer Q3) |
Order after F1 is decided with Lakshya, ideally after the sourcing lead reacts to F1.
