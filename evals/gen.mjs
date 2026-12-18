// Seeded random quote generator for E3 property checks. Deterministic: same seed, same quotes.
export function rng(seed = 42) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
export function randomQuote(r, id) {
  const incoterm = pick(r, ['EXW', 'FCA', 'FOB', 'CIF', 'CIP', 'DAP', 'DDP']);
  const currency = pick(r, ['USD', 'CNY']);
  const base = currency === 'CNY' ? 800 + r() * 1200 : 120 + r() * 200;
  const moq = pick(r, [50, 100, 200, 300, 500, 1000]);
  return {
    id, supplier: `Generated ${id}`, currency, incoterm, mode: pick(r, ['ocean', 'air', 'truck']),
    priceBreaks: [{ minQty: moq, unitPrice: Math.round(base * 100) / 100 }],
    moq, packMultiple: pick(r, [1, 10, 20, 50]), leadTimeDays: 10 + Math.floor(r() * 60), transitDays: 1 + Math.floor(r() * 40),
    freight: { origin: Math.round(r() * 400), main: Math.round(r() * 4000), destination: Math.round(r() * 800) },
    dutyRate: { mfn: Math.round(r() * 50) / 1000, additional: pick(r, [0, 0.075, 0.25]) },
    nre: pick(r, [0, 0, 2000, 6000]), nreAmortizationQty: pick(r, [2400, 2400, 300]), // 300 hits the NRE cap when Q > 300
    depositPct: pick(r, [0, 0.3, 0.5]), daysPaidEarly: pick(r, [0, 30, 75]), validUntil: '2027-06-30',
    usmcaQualifies: r() < 0.1,
    // Quote currency (spec section 11). Kept below the lowest possible goods value so customs value stays above 0.
    ...(['CIF', 'CIP', 'DAP'].includes(incoterm) ? { intlFreightInsuranceInPrice: Math.round(r() * 3000 * (currency === 'CNY' ? 7 : 1)) } : {}),
  };
}
// Answer key for generated quotes: every one is complete, so every one must rank (a quote that abstains is a failure).
export const GENERATED_EXPECT = 'rank';
export function randomQuotes(n, seed = 42) {
  const r = rng(seed); return Array.from({ length: n }, (_, i) => randomQuote(r, `G${i + 1}`));
}
