# Research: existing tools, landed cost elements, Slip look, US import rules

Written by tools-researcher at kickoff, 2026-12-18. Every claim below has a URL and a retrieval date. All retrieval dates are 2026-12-18 unless stated. Method: web search summaries plus direct page fetches. Where only a search summary (not the page itself) backs a claim, it says "(search summary)". Anything not confirmed is marked UNVERIFIED. Vendor marketing claims are treated as claims, not facts. No real price data is copied here; government fee rates are included because the spec's model uses them as labeled defaults.

## 1. Tools studied

Columns: how it compares quotes / landed cost elements it counts / how it shows the math / missing data / human approval step.

### 1a. Sourcing and RFQ platforms

**NetSuite RFQ (Slip's ERP)**. https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4213373490.html (fetched)
- Compares: Awards subtab "Show" selector (lowest average rate, lowest tier 1/2/3 rate); a Compare popup shows per vendor average rate, tier rates, Minimum Purchase Amount, Total Purchase Discount, Incoterm and Payment Terms.
- Landed cost: none in the RFQ. Incoterm and payment terms are displayed as text, not costed. The doc's own example: "Vendor 1 might quote the lowest rate, but Vendor 3 could offer better terms."
- Math: rate comparison only; "Total of All Rates" sums unawarded responses.
- Missing data: not documented. UNVERIFIED.
- Approval: awarding creates one purchase contract per vendor; with Approval Routing, the contract's Maximum Amount sets the approval level.
- Harvest: the exact field names (tiers, Minimum Purchase Amount, Incoterm, Payment Terms) for our CSV. Gap we fill: NetSuite shows Incoterm and terms but never turns them into dollars. Community posts say buyers compare responses manually (search summary): https://community.oracle.com/netsuite/english/discussion/4224470/request-for-quotation-rfq

**NetSuite Landed Cost (post-award, on receipts)**. https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N2418831.html , https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4576786578.html , https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_3728979515.html (search summary)
- Compares: does not compare quotes. Allocates landed cost categories on item receipts or vendor bills; Estimated Landed Cost templates on purchase orders.
- Elements: user-defined landed cost categories (freight, duty, insurance, etc.), allocated by weight, quantity or value.
- Math: Landed Costs subtab lists category, method, amount.
- Missing data: weight allocation errors if the item has no weight.
- Approval: none specific. Users report one allocation method per receipt (community, search summary): https://community.oracle.com/netsuite/english/discussion/4516633/beyond-the-purchase-price-are-you-tracking-your-full-product-cost
- Harvest: export our waterfall as NetSuite-style landed cost categories so purchasing can seed an estimated landed cost. Gap: landed cost arrives after the award, too late to change the decision.

**SAP Ariba Sourcing (Total Cost events, Bid Transformation)**. https://learning.sap.com/learning-journeys/introducing-projects-within-sap-ariba-sourcing/identifying-the-key-attributes-of-total-cost-events , https://learning.sap.com/learning-journeys/introducing-projects-within-sap-ariba-sourcing/understanding-pricing-and-bidding-strategies-within-templates (search summary)
- Compares: term by term across suppliers; formula rolls up a total cost per bid.
- Elements: buyer-defined cost terms (adders, subtractors, multipliers, percent discounts); SAP's examples include shipping, taxes, switching cost, landed cost.
- Math: graphical formula builder set before the event publishes; term values visible.
- Missing data: SAP KB articles cover total cost showing null or blank (https://userapps.support.sap.com/sap/support/knowledge/en/3310802), which suggests blank terms produce blank totals rather than guesses. UNVERIFIED as designed behavior.
- Approval: not covered in the pages read. UNVERIFIED.
- Harvest: Bid Transformation applies per-supplier adders, for example import duty for one supplier only. That is exactly our per-quote duty and freight by Incoterm. Gap: enterprise setup; formulas fixed before bidding, so no live what-if after quotes return.

**Keelvar**. https://www.keelvar.com/sourcing-optimizer , https://www.keelvar.com/knowledge-hub/scenario-analysis-in-sourcing-a-strategic-guide-for-smarter-decision-making (search summary)
- Compares: unlimited award scenarios (lowest cost, risk-minimized, incumbent-preferred) under constraints such as supplier volume caps.
- Elements: total cost as defined in the event; specific landed cost elements not documented. UNVERIFIED.
- Math: scenario outputs side by side; Keelvar claims a full audit trail of bids, scenarios and awards.
- Missing data: G2 reviewer mentions validation of bids as entered (https://www.g2.com/products/keelvar-sourcing-optimization-and-automation/reviews).
- Approval: award decisions recorded; approval mechanics UNVERIFIED.
- Harvest: named scenarios ("lowest landed", "lowest sticker") shown side by side. Gap: built for large multi-lot events, heavy for one motor RFQ.

**Coupa Sourcing / Sourcing Optimization**. https://coupa.com/products/strategic-sourcing/sourcing-optimization , https://www.coupa.com/sourcing (search summary)
- Compares: optimization over many award combinations; expressive bidding (tiers, volume discounts, alternates).
- Elements: "true total cost with formulae" named in a whitepaper table of contents; method not seen. UNVERIFIED.
- Math, missing data, approval: not documented in what was read. UNVERIFIED.
- Harvest: price tiers as first-class bid data (our price breaks). Gap: same as Keelvar.

**Jaggaer One Sourcing (direct materials)**. https://www.jaggaer.com/download/datasheet/jaggaer-one-sourcing-for-direct-materials , https://www.jaggaer.com/solutions/sourcing-optimization (search summary)
- Compares: target-based comparisons, TCO analysis, cost breakdowns side by side, split awards.
- Elements: cost breakdown elements; pages mention should-cost, tooling, NRE and tariff overlays.
- Math: cost breakdown simulation; detail UNVERIFIED.
- Missing data, approval: UNVERIFIED.
- Harvest: tariff overlay as a separate layer on the cost breakdown; should-cost next to quote (our roadmap F5). Gap: enterprise suite.

**Fairmarkit**. https://docs.fairmarkit.com/buyers/autonomous-sourcing/auto-awarding (search summary)
- Compares: side-by-side responses after the event closes.
- Elements: price-focused; landed cost not documented. UNVERIFIED.
- Math: rule-based weighted criteria for auto-award.
- Missing data: UNVERIFIED.
- Approval: optional auto-award with a review window to intervene; company-defined approval rules.
- Harvest: "recommend, then a human window" pattern, but our autonomy table caps award at human-owned. Gap: tail spend, not landed cost.

**Arkestro**. https://arkestro.com/product/ , https://marketplace.infor.com/en-US/apps/459286/listing?attr=14403 (search summary)
- Compares: "Suggested Offer" benchmark price per item in a supplier quote; instant counter-offers.
- Elements: price benchmarks; landed cost not documented. UNVERIFIED.
- Math: model output; explanation of the math not seen. UNVERIFIED.
- Missing data, approval: UNVERIFIED.
- Harvest: benchmark next to quote (roadmap F5). Gap: a prediction, not a visible calculation.

**Zip (intake to procure)**. https://ziphq.com/products/intake-to-procure (search summary)
- Compares: Zip mentions AI RFx; quote comparison screens not found. UNVERIFIED.
- Elements: none found.
- Math: n/a.
- Missing data: n/a.
- Approval: strength is rule and threshold based approval routing with Slack or Teams notifications.
- Harvest: the intake-to-approval front door matches the intake step of the target flow (engineering request, agent intake, human notified). Gap: no landed cost.

**Procurify**. https://procurify.com , https://www.jaggaer.com/blog/procurify-alternatives (search summary, competitor source)
- Compares: no native RFQ per a competitor's reading of a Procurify support article. UNVERIFIED against Procurify itself.
- Elements: none.
- Math: n/a.
- Missing data: n/a.
- Approval: approval rules by department, location, account code or amount; upload a vendor quote to prefill a request.
- Harvest: none for F1. Replace in the shortlist with Didero (below), which is closer to the sourcing lead's agent idea.

**Didero (added, better fit than Procurify)**. https://techcrunch.com/2026/02/12/didero-lands-30m-to-put-manufacturing-procurement-on-agentic-autopilot/ , https://aidoos.com/products/didero/ (search summary)
- Compares: agents send RFQs and put quotes on the same units and terms, then compare (secondary sources).
- Elements: landed cost not documented. UNVERIFIED.
- Math: UNVERIFIED.
- Missing data: UNVERIFIED.
- Approval: humans approve key decisions and handle exceptions (secondary source).
- Harvest: normalize to same units and terms before comparing (our step 1, and F2). Gap: no public evidence it shows landed cost math line by line.

### 1b. Landed cost and duty calculators

**Zonos Landed Cost**. https://zonos.com/docs/guides/total-landed-cost , https://docs.zonos.com/landed-cost/import-duty , https://zonos.com/docs/landed-cost/api-examples/calculate-landed-cost---graphql (search summary)
- Compares: not a quote comparator; one shipment at a time, built for cross-border ecommerce checkout.
- Elements: duties, taxes, fees; shipping optional (accepts your shipping cost or calculates it).
- Math: per-item duty list with amount, description and rate formula.
- Missing data: without HS codes it still returns approximate duties. That is the opposite of our abstain rule.
- Approval: none.
- Harvest: show the rate formula string next to each duty line. Gap: ecommerce focus, no Incoterm, MOQ, NRE or payment terms.

**Flexport Tariff Simulator**. https://tariffs.flexport.com/about , https://www.flexport.com/tariff-sim/ (search summary)
- Compares: not a quote comparator; one HTS code, origin, value at a time.
- Elements: duty layers (MFN plus 301, 232 and others), landed cost; asks for metal content and entry date.
- Math: stacking logic not documented publicly. UNVERIFIED.
- Missing data: UNVERIFIED.
- Approval: none.
- Harvest: entry date as an input, because tariff layers change by date. Gap: no supplier comparison.

**Freightos**. https://www.freightos.com/freight-resources/understanding-landed-cost-and-profitability/ (fetched)
- Compares: freight rate calculator across modes; not a quote comparator.
- Elements: "Shipping + Customs + Risk + Overhead = Landed Cost".
- Math: high level formula only.
- Missing data: UNVERIFIED.
- Approval: none.
- Harvest: names "Risk" as a landed cost bucket. Gap: freight only.

**Avalara AvaTax Cross-Border**. https://www.avalara.com/us/en/products/global-commerce-offerings/avatax-cross-border.html (search summary)
- Compares: no. Real-time duty and import tax estimates.
- Elements: duty and import taxes by HS/HTS code.
- Math: UNVERIFIED.
- Missing data: an "Estimated" mode works from minimal data without an HS code. Again the opposite of abstain.
- Approval: none.
- Harvest: label estimate vs exact. Gap: ecommerce.

**Descartes CustomsInfo**. https://www.descartes.com/lp/landed-cost-calculator-dtm , https://www.descartes.com/solutions/global-trade-intelligence/duty-and-tariff-data (search summary)
- Compares: pitched for new supplier research across countries.
- Elements: duty and tariff rates, rulings, FTAs, regulations; shipping and fees in its landed cost definition.
- Math, missing data, approval: UNVERIFIED.
- Harvest: rate source plus rulings next to each rate. Gap: data subscription, no quote workflow.

**Oracle Global Trade Management landed cost simulator (added)**. https://docs.oracle.com/en/cloud/saas/transportation/26c/otmol/gtm/screening/landed_cost_simulator.htm (search result, not read). UNVERIFIED beyond its existence.

**Free web calculators (added, as a contrast)**. ustariffrates.com is described in a search summary as showing "the known landed cost so far" when a duty cannot be resolved, instead of a complete total. Page returned HTTP 403 on fetch: https://ustariffrates.com/calculator?hts=8504.50.40.00 . UNVERIFIED.

### 1c. Spreadsheet templates (the real incumbent)
- Lapasar quotation comparison (search summary: line totals, tax, delivery, weighted scoring on price, lead time, warranty, payment terms): https://lapasar.com/templates/quotation-comparison
- Smartsheet RFQ templates (auto totals per vendor): https://www.smartsheet.com/content/excel-rfq-templates
- Spendflo cost comparison (flags cheapest; no freight or duty inputs per search summary): https://www.spendflo.com/template/cost-comparison-template
- Not downloaded, so formulas UNVERIFIED. Common gap: a blank cell is silently treated as 0, which is the exact trap our E2 set tests.

## 2. Landed cost elements: spec section 5 vs practice

Practitioner sources used: https://www.exfreight.com/how-to-calculate-landed-cost-formulas-worked-examples/ , https://usacustomsclearance.com/process/how-to-calculate-landed-cost/ , https://gingercontrol.com/blog/how-to-estimate-landed-cost (search summaries; commercial sources, figures differ, ranges not copied).

Included in spec section 5: goods at price break, MOQ and pack rounding, freight by Incoterm, insurance, duty (MFN plus 301/232), USMCA zero, MPF with min and max, HMF ocean only, broker fee, tooling/NRE, payment terms cost, in-transit carrying, excess MOQ carrying, FX.

Missing or worth asking the sourcing lead about (riskiest assumption):
1. Customs value for CIF and DAP quotes. Spec says CV = G. US transaction value excludes international freight and insurance, so for a CIF or DAP price the freight and insurance inside the price should be deducted before duty. With CV = G, the Taichung CIF quote's duty would be overstated. Basis: 19 U.S.C. 1401a(b)(4), https://www.law.cornell.edu/uscode/text/19/1401a (not fetched this session, UNVERIFIED). Flag for reliability-architect; not changing the spec.
2. Tooling paid to a foreign supplier may be an "assist" and dutiable. Same statute, UNVERIFIED. Only matters if a foreign quote carries NRE (seed quote D is domestic).
3. Customs bond (single entry or continuous).
4. ISF filing fee for ocean.
5. Destination side: drayage from Savannah, terminal handling, chassis, demurrage and detention. Sources call these the biggest surprises. Spec's "destination" freight may cover drayage; confirm.
6. Exam and inspection fees; incoming inspection or first article.
7. Tariff stacking order and exemptions (for example Section 232 goods exempt from the 2026 forced labor 301 duty, section 6 below).
8. Entry date, because 2026 rates moved several times.
9. Risk or contingency bucket (Freightos names "Risk").
Not costed in v1 by design: quality, supplier reliability (simple field only), safety stock.

## 3. Ranked ideas for Feature 1 (spec not changed)

| Rank | Idea | Source | Tag | Why it fits the sourcing lead's flow |
| --- | --- | --- | --- | --- |
| 1 | Per-quote adders shown as visible terms with provenance, like Ariba Bid Transformation (duty only on the quotes it applies to) | https://learning.sap.com/learning-journeys/introducing-projects-within-sap-ariba-sourcing/understanding-pricing-and-bidding-strategies-within-templates | in-scope (already spec 5 plus provenance; use as the UI model for the waterfall) | fits the landed cost comparison step of the target flow |
| 2 | Export columns named like NetSuite's RFQ Compare fields (tier rates, Minimum Purchase Amount, Incoterm, Payment Terms) plus landed cost per unit and per category | https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4213373490.html | in-scope (spec 3.7 says field names documented) | fits the hand-off to purchasing in NetSuite |
| 3 | Every duty rate carries an "as of" date and an entry date input, with a stale flag | https://tariffs.flexport.com/about | in-scope with deviation (new field; record in spec 11 if approved) | 2026 tariffs changed in Feb, Jul and a Dec proposal; a rate without a date misleads |
| 4 | For a NEEDS INPUT quote, show the known subtotal so far, clearly not a total and not ranked | ustariffrates.com (UNVERIFIED, 403) | in-scope, question for Lakshya (UI choice not in spec) | Reviewer sees what is missing and how much is known, still abstains |
| 5 | Named side-by-side scenarios ("lowest sticker" vs "lowest landed") | https://www.keelvar.com/knowledge-hub/scenario-analysis-in-sourcing-a-strategic-guide-for-smarter-decision-making | in-scope (spec 3.4 already shows both ranks) | Makes the one insight obvious in seconds |
| 6 | Landed cost categories export for NetSuite Estimated Landed Cost on the PO | https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4576786578.html | roadmap | Purchasing reuses the numbers on receipt |
| 7 | Split awards and volume caps | Keelvar, Jaggaer URLs above | roadmap (F4 territory) | Dual sourcing for on-time parts |
| 8 | Tariff overlay and should-cost next to quotes | https://www.jaggaer.com/solutions/sourcing-optimization | roadmap (F5) | Posting asks for should-cost models |
| 9 | Normalize quote emails to same units and terms | Didero URLs above | roadmap (F2) | fits the agent intake step of the target flow |
| 10 | Auto-award after a review window | https://docs.fairmarkit.com/buyers/autonomous-sourcing/auto-awarding | out-of-scope (autonomy table: award is human-owned) | Shows we chose not to |
| 11 | Live tariff lookup by HTS | Flexport, Zonos, Descartes | out-of-scope (spec 4: no live rates, no runtime network) | |

## 4. Gaps no tool covers well that this prototype can show in a week
1. Turning Incoterm, MOQ excess, NRE and payment terms into dollars at the quote stage. NetSuite displays them as text; calculators ignore them.
2. Refusing to rank on missing input. Zonos and Avalara estimate without HS codes; spreadsheets treat blanks as 0.
3. Every number with provenance (from quote, user assumption, default) in one waterfall per quote.
4. Sticker rank next to landed rank for one RFQ line, small enough for a small sourcing team, no enterprise setup.
5. Human approval with reason code gating an ERP-shaped export.

## 5. Slip Robotics site look (sliprobotics.com, fetched 2026-12-18)

How captured: WebFetch of https://sliprobotics.com (home page), twice. The fetch tool converts HTML to text and drops style tags and stylesheet links. Result: no hex values, no CSS variables, no font names, no stylesheet URLs were visible. Only image paths under /_next/image (Next.js site) and a logo file path were returned; the logo was not opened, captured or reused. A web search (WebSearch tool, query "Slip Robotics brand colors font press kit sliprobotics.com") found no Slip press kit or brand page.

| Token | Value | Status |
| --- | --- | --- |
| Primary, accent, background, text colors | none captured | UNVERIFIED. Needs browser DevTools inspection (computed styles on hero, buttons, body) by Lakshya or a browser tool |
| Font families | none captured | UNVERIFIED. Check computed font-family in DevTools |
| Button shape and radius | none captured | UNVERIFIED |
| Card shape and radius | cards exist that wrap platform, industry and case study links; radius not captured | UNVERIFIED |
| Logo has a dark variant (file name "primary-logo-dark") | inferred from file name only | UNVERIFIED, and not to be used |
| Copy tone | Captured verbatim: hero "The new standard for moving freight.", subhead "Speed without the cost trade-off.", "Dock automation that actually works", "Load and unload any truck in 5 minutes". Buttons: "Schedule Demo", "Learn more", "Read case study", "Subscribe" | Verified from page text. Tone: short, confident, benefit first, numbers in headlines, few qualifiers |

Recommendation: do not guess tokens. Before slice 5, capture them with a real browser (DevTools, Computed tab) and record page, element and value. Design tokens go into PROJECT_MEMORY.md per spec; this agent wrote only to research/ as instructed.

## 6. US import rules that affect the model (all: verify with broker)

| Rule | Current value | Source | Confidence |
| --- | --- | --- | --- |
| MPF, FY2027 (Oct 1 2026 to Sep 30 2027) | 0.3464% ad valorem, min $34.58, max $670.86 (formal entries) | Livingston, fetched: https://www.livingstonintl.com/cbp-to-increase-user-fees-for-fiscal-year-2027-effective-october-1-2026/ ; Federal Register doc 2026-15530 (PDF not readable by the fetch tool): https://public-inspection.federalregister.gov/2026-15530.pdf | Secondary source verified; primary text UNVERIFIED. Verify with broker |
| MPF, FY2026 (prior year, for reference) | 0.3464%, min $33.58, max $651.50 | Federal Register 2025-13869 (search summary): https://www.govinfo.gov/content/pkg/FR-2025-07-23/html/2025-13869.htm | Search summary. Verify with broker |
| HMF | 0.125% of value, ocean cargo at designated ports only; not air, rail or truck | 19 CFR 24.24: https://www.ecfr.gov/current/title-19/chapter-I/part-24/section-24.24 ; scope (search summary): https://www.shapiro.com/resources/harbor-maintenance-fee-hmf/ | Rate from regulation (search summary). An amendment at 91 FR 35 (Jan 2 2026) exists; its effect UNVERIFIED. Verify with broker |
| IEEPA tariffs (2025 reciprocal and fentanyl) | Struck down by the Supreme Court, Learning Resources v. Trump, Feb 20 2026; CBP stopped collecting for entries on or after Feb 24 2026; refunds in process | https://www.hklaw.com/en/insights/publications/2026/02/supreme-court-strikes-down-ieepa-tariffs , https://budgetmodel.wharton.upenn.edu/p/2026-02-20-supreme-court-tariff-ruling/ (search summary) | Multiple secondary sources agree. Verify with broker |
| Section 122 surcharge | 10%, Feb 24 2026 to Jul 23 2026, expired | https://www.tariffstool.com/guides/section-122-tariff-rates-2026 (search summary) | Secondary only. UNVERIFIED |
| Section 301 forced labor action (new, 2026) | 12.5% on products of China except Annex exemptions, effective Jul 24 2026. Taiwan in the "net of MFN" group: when MFN is under 10%, MFN plus the additional duty equals 10%. Mexico and Canada covered, but USMCA duty-free goods exempt. Several Section 232 categories exempt | Federal Register 2026-15181, fetched: https://www.federalregister.gov/documents/full_text/text/2026/07/28/2026-15181.txt | Primary text read in part. Whether China's 12.5% stacks on the older China 301 rates: UNVERIFIED. Annex product lists not readable. Verify with broker. Model impact: Taichung (B) may owe a 10% floor; non-USMCA Monterrey goods would owe the Mexico rate |
| Section 301 China (2018 lists) on motors, HTS 8501 | A CBP ruling confirms an additional 25% for 8501.31.40 from China. Whether the 1.5 kW motor's likely subheading (8501.32.xx, DC over 750 W) is on a list was not confirmed. Some 8501 exclusions were extended to Nov 2026; current status unknown | CBP ruling (search summary): https://open-gov.usebase.io/rulings/N346285 ; exclusions: https://www.strtrade.com/trade-news-resources/str-trade-report/december/china-section-301-tariff-exclusions-extended ; 2018 notice: https://ustr.gov/sites/default/files/2018-0018 notice 6-15-2018_.pdf | UNVERIFIED for our part's HTS. A brushless motor with gearbox may classify differently (8501 vs 8483), UNVERIFIED. Verify with broker |
| Section 301 China lithium-ion non-EV batteries | Scheduled 7.5% to 25% effective Jan 1 2026 | USTR final action, Sep 2024: https://www.federalregister.gov/documents/2024/09/18/2024-21217/notice-of-modification-chinas-acts-policies-and-practices-related-to-technology-transfer | Schedule from primary source; implementation as scheduled UNVERIFIED. Verify with broker |
| Section 301 China excess capacity (proposed) | Proposed up to 20% more, net of the forced labor 301 rate; hearings from Jan 25 2027 | https://www.federalregister.gov/documents/2026/12/03/2026-24549/notice-of-determination-and-request-for-comments-concerning-proposed-action-in-the-section-301 (search summary) | Proposed only, not in force. Verify with broker |
| USMCA | Still in force. At the Jul 1 2026 joint review the US did not confirm the 16-year extension, so annual reviews follow; term ends Jul 1 2036 unless extended. No reported change to tariff treatment at the review. Preference needs the good to qualify under rules of origin and a certification of origin | https://www.whitecase.com/insight-alert/usmca-2026-joint-review-united-states-declines-extend-agreement-triggering-annual , https://mayo.law/articles/updates/usmca-joint-review/ (search summary) | Secondary sources agree. Certification detail from general knowledge, UNVERIFIED. Verify with broker |

Implication for the spec (flag only, no change): the "qualifies under USMCA" checkbox is still the right shape. The 2026 regime makes a dated rate field (idea 3) more important, and Taiwan may no longer be a near-zero-duty origin by default.
