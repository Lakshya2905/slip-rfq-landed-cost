// Layout of the "Add a quote" form (spec section 11, slice 7). Groups of [field, label, kind]. The field names are
// exactly the engine's FORM_FIELDS, in order (E5.10 checks this). Labels hold no digits: every number is typed by the user
// and parsed by the engine. kind: text (default), list (a choice from an engine list), tick (a checkbox).
export const FORM_LAYOUT = [
  ['Supplier and terms', [
    ['supplier', 'Supplier name'],
    ['currency', 'Quote currency', 'list'],
    ['incoterm', 'Incoterm', 'list'],
    ['mode', 'Shipping mode', 'list'],
  ]],
  ['Price breaks (unit price in the quote currency)', [
    ['minQty1', 'First break: minimum quantity'], ['unitPrice1', 'First break: unit price'],
    ['minQty2', 'Second break: minimum quantity'], ['unitPrice2', 'Second break: unit price'],
    ['minQty3', 'Third break: minimum quantity'], ['unitPrice3', 'Third break: unit price'],
    ['minQty4', 'Fourth break: minimum quantity'], ['unitPrice4', 'Fourth break: unit price'],
  ]],
  ['Order and timing', [
    ['moq', 'Minimum order quantity'],
    ['packMultiple', 'Pack multiple'],
    ['leadTimeDays', 'Lead time, days'],
    ['transitDays', 'Transit time, days'],
  ]],
  ['Freight paid by the buyer (US dollars)', [
    ['freightOrigin', 'Origin freight'],
    ['freightMain', 'Main freight'],
    ['freightDestination', 'Destination freight'],
  ]],
  ['Duty and customs (percent, as written on the tariff line)', [
    ['dutyMfnPct', 'MFN duty rate, percent'],
    ['dutyAdditionalPct', 'Additional duty rate, percent'],
    ['usmcaQualifies', 'Qualifies for USMCA', 'tick'],
    ['intlFreightInsuranceInPrice', 'International freight and insurance inside the price (quote currency)'],
  ]],
  ['Tooling, payment and validity', [
    ['nre', 'Tooling or NRE total (quote currency)'],
    ['nreAmortizationQty', 'Units to spread the tooling over'],
    ['depositPct', 'Deposit, percent of goods'],
    ['daysPaidEarly', 'Days paid before delivery'],
    ['validUntil', 'Quote valid until (YYYY-MM-DD)'],
    ['fxRate', 'Exchange rate, units of this currency per US dollar (only for a currency with no rate yet)'],
  ]],
];
