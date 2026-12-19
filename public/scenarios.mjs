import { createSession } from './session.mjs';

// The seed and three fixed "what if" scenarios (spec section 11, slice 5). A session records one INPUT_EDITED per scalar
// leaf a scenario changes (and per revert of the previous scenario's leaves), then runs the pipeline. The harness runs this same code.
export const SCENARIOS = Object.freeze([
  { id: 'seed', label: 'Seed quotes as entered', edits: [] },
  { id: 'S1', label: 'What if the Shenzhen quote has no duty rate', edits: [
    { scope: 'quote', target: 'A', field: 'dutyRate.mfn', new: null },
    { scope: 'quote', target: 'A', field: 'dutyRate.additional', new: null }] },
  { id: 'S2', label: 'What if the CNY rate per USD changes', edits: [{ scope: 'assumption', target: null, field: 'fx.CNY', new: 7.3 }] },
  { id: 'S3', label: 'What if the decision date moves past the Taichung quote validity (A and B are also late by then)',
    edits: [{ scope: 'rfq', target: null, field: 'today', new: '2027-01-16' }] },
]);

// One fresh session, one scenario (reliability slice-6 R10): the frozen E5.2 keeps testing the code the page runs.
export function runScenario(engine, base, scenario, at) {
  return createSession(engine, base, [scenario]).select(scenario.id, at);
}
