// The seed and three fixed "what if" scenarios (spec section 11, slice 5). Each run starts from the seed, records one
// INPUT_EDITED per scalar leaf it changes, then runs the pipeline on a fresh ledger. The harness runs this same code.
export const SCENARIOS = Object.freeze([
  { id: 'seed', label: 'Seed quotes as entered', edits: [] },
  { id: 'S1', label: 'What if the Shenzhen quote has no duty rate', edits: [
    { scope: 'quote', target: 'A', field: 'dutyRate.mfn', new: null },
    { scope: 'quote', target: 'A', field: 'dutyRate.additional', new: null }] },
  { id: 'S2', label: 'What if the CNY rate per USD changes', edits: [{ scope: 'assumption', target: null, field: 'fx.CNY', new: 7.3 }] },
  { id: 'S3', label: 'What if the decision date moves past the Taichung quote validity (A and B are also late by then)',
    edits: [{ scope: 'rfq', target: null, field: 'today', new: '2027-01-16' }] },
]);

export function applyScenario(base, scenario) {
  const input = structuredClone(base); const edits = [];
  for (const e of scenario.edits) {
    const root = e.scope === 'quote' ? input.quotes.find((q) => q.id === e.target) : e.scope === 'rfq' ? input.rfq : input.assumptions;
    const keys = e.field.split('.'); const last = keys.pop(); const o = keys.reduce((x, k) => x[k], root);
    edits.push({ scope: e.scope, target: e.target, field: e.field, old: o[last], new: e.new });
    o[last] = e.new;
  }
  return { input, edits };
}

export function runScenario(engine, base, scenario, at) {
  const { input, edits } = applyScenario(base, scenario);
  const ledger = engine.createLedger();
  for (const e of edits) ledger.append('INPUT_EDITED', e, at);
  const r = engine.runPipeline(input.rfq, input.quotes, input.assumptions, { ledger, at });
  const done = { scenario, input, at, ledger, entries: ledger.entries(), head: ledger.head() };
  return r.halted ? { ...done, error: { code: r.reasonCode, stage: r.stage } } : { ...done, output: r.output };
}
