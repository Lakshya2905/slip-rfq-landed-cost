Feature: Compare RFQ supplier quotes on full landed cost
  As a sourcing lead at a robotics company
  I want returned supplier quotes compared on landed cost at my volume
  So that I award to the cheapest reliable option and hand purchasing a clean record

  Background:
    Given an RFQ for "48V brushless drive motor, 1.5 kW" needing 400 units, ship-to Norcross GA
    And 4 synthetic quotes from Shenzhen (FOB), Taichung (CIF), Monterrey (FCA, USMCA) and Georgia (DDP)
    And the banner says the data is synthetic and the rates are illustrative

  Scenario: Lowest sticker price is not lowest landed cost
    When the comparison loads
    Then each quote shows a landed cost waterfall: goods, freight, insurance, duty, fees, tooling, payment terms, carrying
    And the Shenzhen quote is rank 1 on sticker price
    But the Shenzhen quote is not rank 1 on landed cost
    And every number shows whether it came from the quote, a user assumption, or a default

  Scenario: Missing duty rate makes the tool abstain
    Given the Shenzhen quote is not DDP and not USMCA
    When I clear its duty rate
    Then the quote shows "NEEDS INPUT: duty rate"
    And it is removed from the landed cost ranking
    And no duty value of 0 is assumed

  Scenario: DDP quote is never double counted
    When the Georgia DDP quote is costed
    Then freight and duty added by the tool are 0
    And a "DDP CHECK" flag asks me to confirm the supplier priced current duties

  Scenario: MOQ above need is costed honestly
    Given a quote with MOQ 2000 and need 400
    When the comparison recomputes
    Then the quote is costed at 2000 units
    And an "EXCESS MOQ" flag shows the carrying cost of the extra 1600 units

  Scenario: Expired quote blocks export until acknowledged
    Given the Taichung quote validity date has passed
    Then the quote shows "EXPIRED"
    And export stays disabled until the reviewer acknowledges the expired quote

  Scenario: Editing an assumption recomputes only what it touches
    When I change CNY per USD from 7.10 to 7.30
    Then only the Shenzhen quote's numbers change
    And the change is written to the audit log with the old and new value

  Scenario: Human approves the award before purchasing sees it
    Given no award is approved
    Then the export buttons are disabled
    When I select a quote, enter my name and a reason code, and click "Approve award"
    Then the audit log records who approved, when, and why
    And I can export a CSV shaped for a NetSuite import and a one-page summary

  Scenario: A stranger completes the loop without instructions
    Given a first-time visitor on the public demo URL
    Then they can review, approve and export in under 2 minutes
