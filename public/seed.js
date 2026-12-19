export default {
  "_note": "SYNTHETIC. Fictional suppliers, illustrative prices and rates. Slice 1 replaces this with the generator output and its answer key (evals/CASES.md E1).",
  "today": "2026-12-21",
  "rfq": {
    "id": "RFQ-DEMO-001",
    "part": "48V brushless drive motor with gearbox, 1.5 kW",
    "needQty": 400,
    "annualQty": 2400,
    "needBy": "2027-03-15",
    "shipTo": "Norcross, GA"
  },
  "assumptions": {
    "fx": { "CNY": 7.10 },
    "carryingRateAnnual": { "value": 0.20, "provenance": "default (illustrative)" },
    "costOfCapitalAnnual": { "value": 0.10, "provenance": "default (illustrative)" },
    "mpf": { "rate": 0.003464, "min": 34.58, "max": 670.86, "provenance": "default (illustrative, verify with broker)" },
    "hmfRate": { "value": 0.00125, "provenance": "default (illustrative, verify with broker)" },
    "brokerFee": { "value": 150, "provenance": "default (illustrative)" },
    "insuranceRate": { "value": 0.003, "provenance": "default (illustrative)" }
  },
  "quotes": [
    { "id": "A", "supplier": "Example Motor Co. (Shenzhen)", "currency": "CNY", "incoterm": "FOB", "mode": "ocean",
      "priceBreaks": [{ "minQty": 500, "unitPrice": 1350 }, { "minQty": 1000, "unitPrice": 1290 }],
      "moq": 500, "packMultiple": 50, "leadTimeDays": 45, "transitDays": 32,
      "freight": { "main": 2600, "destination": 550 }, "dutyRate": { "mfn": 0.028, "additional": 0.25 },
      "nre": 0, "depositPct": 0.30, "daysPaidEarly": 75, "validUntil": "2027-01-31" },
    { "id": "B", "supplier": "Example Drives Ltd. (Taichung)", "currency": "USD", "incoterm": "CIF", "mode": "ocean",
      "priceBreaks": [{ "minQty": 300, "unitPrice": 214 }],
      "moq": 300, "packMultiple": 20, "leadTimeDays": 40, "transitDays": 30,
      "freight": { "destination": 500 }, "intlFreightInsuranceInPrice": 2400, "dutyRate": { "mfn": 0.028, "additional": 0.0 },
      "nre": 0, "depositPct": 0.0, "daysPaidEarly": 0, "validUntil": "2027-01-15" },
    { "id": "C", "supplier": "Example Motores S.A. (Monterrey)", "currency": "USD", "incoterm": "FCA", "mode": "truck",
      "priceBreaks": [{ "minQty": 200, "unitPrice": 229 }],
      "moq": 200, "packMultiple": 10, "leadTimeDays": 25, "transitDays": 4,
      "freight": { "main": 1900, "destination": 250 }, "usmcaQualifies": true,
      "nre": 0, "depositPct": 0.0, "daysPaidEarly": 0, "validUntil": "2027-02-28" },
    { "id": "D", "supplier": "Example Motion LLC (Georgia)", "currency": "USD", "incoterm": "DDP", "mode": "truck",
      "priceBreaks": [{ "minQty": 100, "unitPrice": 262 }],
      "moq": 100, "packMultiple": 1, "leadTimeDays": 20, "transitDays": 1,
      "nre": 6000, "nreAmortizationQty": 2400, "depositPct": 0.0, "daysPaidEarly": 0, "validUntil": "2027-03-31" }
  ]
}
