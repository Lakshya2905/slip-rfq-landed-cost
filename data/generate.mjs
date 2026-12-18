// Synthetic data generator (spec section 9). Order is fixed: plant clean quotes, write the answer key, then add messiness.
// The key is computed by evals/exact.mjs (independent of src/engine), so it exists before any messy variant does.
// Run: node data/generate.mjs        writes data/answer-key.json
//      node data/generate.mjs --check fails if seed.json or the saved key drift from what this file plants.
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { exactLanded } from '../evals/exact.mjs';

const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));

// Step 1: plant. The clean quotes, as written. seed.json is not rewritten (JSON.stringify would turn 7.10 into 7.1).
const ill = 'default (illustrative)', broker = 'default (illustrative, verify with broker)';
const PLANTED = {
  rfq: { id: 'RFQ-DEMO-001', part: '48V brushless drive motor with gearbox, 1.5 kW', needQty: 400, annualQty: 2400, needBy: '2027-03-15', shipTo: 'Norcross, GA' },
  assumptions: {
    fx: { CNY: 7.10 },
    carryingRateAnnual: { value: 0.20, provenance: ill }, costOfCapitalAnnual: { value: 0.10, provenance: ill },
    mpf: { rate: 0.003464, min: 34.58, max: 670.86, provenance: broker }, hmfRate: { value: 0.00125, provenance: broker },
    brokerFee: { value: 150, provenance: ill }, insuranceRate: { value: 0.003, provenance: ill },
  },
  quotes: [
    { id: 'A', supplier: 'Example Motor Co. (Shenzhen)', currency: 'CNY', incoterm: 'FOB', mode: 'ocean', priceBreaks: [{ minQty: 500, unitPrice: 1350 }, { minQty: 1000, unitPrice: 1290 }], moq: 500, packMultiple: 50, leadTimeDays: 45, transitDays: 32, freight: { main: 2600, destination: 550 }, dutyRate: { mfn: 0.028, additional: 0.25 }, nre: 0, depositPct: 0.3, daysPaidEarly: 75, validUntil: '2027-01-31' },
    { id: 'B', supplier: 'Example Drives Ltd. (Taichung)', currency: 'USD', incoterm: 'CIF', mode: 'ocean', priceBreaks: [{ minQty: 300, unitPrice: 214 }], moq: 300, packMultiple: 20, leadTimeDays: 40, transitDays: 30, freight: { destination: 500 }, intlFreightInsuranceInPrice: 2400, dutyRate: { mfn: 0.028, additional: 0 }, nre: 0, depositPct: 0, daysPaidEarly: 0, validUntil: '2027-01-15' },
    { id: 'C', supplier: 'Example Motores S.A. (Monterrey)', currency: 'USD', incoterm: 'FCA', mode: 'truck', priceBreaks: [{ minQty: 200, unitPrice: 229 }], moq: 200, packMultiple: 10, leadTimeDays: 25, transitDays: 4, freight: { main: 1900, destination: 250 }, usmcaQualifies: true, nre: 0, depositPct: 0, daysPaidEarly: 0, validUntil: '2027-02-28' },
    { id: 'D', supplier: 'Example Motion LLC (Georgia)', currency: 'USD', incoterm: 'DDP', mode: 'truck', priceBreaks: [{ minQty: 100, unitPrice: 262 }], moq: 100, packMultiple: 1, leadTimeDays: 20, transitDays: 1, nre: 6000, nreAmortizationQty: 2400, depositPct: 0, daysPaidEarly: 0, validUntil: '2027-03-31' },
  ],
};

// Step 2: answer key, from the clean quotes only.
function answerKey({ rfq, quotes, assumptions }) {
  const seeded = {};
  for (const q of quotes) {
    const x = exactLanded(rfq, q, assumptions);
    seeded[q.id] = { orderQty: x.orderQty, totalLanded: Number(x.total), unitLanded: Number(x.unitTenThousandths) / 10000,
      memo: x.memo === null ? null : Number(x.memo), lines: Object.fromEntries(Object.entries(x.lines).map(([k, v]) => [k, Number(v)])) };
  }
  const byUnit = (a, b) => seeded[a].totalLanded * seeded[b].orderQty - seeded[b].totalLanded * seeded[a].orderQty;
  return { _note: 'Synthetic. Computed by evals/exact.mjs before messiness. Integer cents; unitLanded in dollars.', seeded,
    landedOrder: Object.keys(seeded).sort(byUnit) };
}

const key = answerKey(PLANTED);
const keyBefore = structuredClone(key);

// Step 3: messiness, only after the key exists. Each variant breaks one thing in a copy of a clean quote; the key says it must abstain.
const without = (q, k) => { const c = structuredClone(q); delete c[k]; return c; };
const MESSY = [
  ['A', 'dutyRate', 'dutyRate removed'], ['B', 'currency', 'currency removed'], ['B', 'intlFreightInsuranceInPrice', 'CIF deduction removed'],
].map(([id, field, change]) => ({ from: id, change, expect: 'abstain', needs: [field], quote: without(PLANTED.quotes.find((q) => q.id === id), field) }));

if (!isDeepStrictEqual(answerKey(PLANTED), keyBefore)) throw new Error('messiness changed the planted data or the key');
const out = { ...key, messy: MESSY.map(({ quote, ...m }) => m) };

const seed = read('./seed.json');
const seedMismatch = ['rfq', 'assumptions', 'quotes'].filter((k) => !isDeepStrictEqual(seed[k], PLANTED[k]));
if (seedMismatch.length) { console.error(`seed.json differs from planted data in: ${seedMismatch.join(', ')}`); process.exit(1); }

if (process.argv.includes('--check')) {
  if (!isDeepStrictEqual(read('./answer-key.json'), out)) { console.error('data/answer-key.json is stale: run node data/generate.mjs'); process.exit(1); }
  console.log('generator check: seed matches planted data, answer key is current');
} else {
  writeFileSync(new URL('./answer-key.json', import.meta.url), `${JSON.stringify(out, null, 2)}\n`);
  console.log(`wrote data/answer-key.json (${Object.keys(key.seeded).length} seeded, ${MESSY.length} messy)`);
}
export { PLANTED, MESSY };
