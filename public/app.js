// Page wiring: one run per scenario, a fresh ledger each run, the browser clock read once per run.
import * as engine from './engine/index.js';
import seed from './seed.js';
import { SCENARIOS, runScenario } from './scenarios.mjs';
import { buildView } from './view.mjs';
import { render } from './dom.mjs';

const mount = document.getElementById('app');
const base = { rfq: { ...seed.rfq, today: seed.today }, quotes: seed.quotes, assumptions: seed.assumptions };

function show(scenario) {
  const at = new Date().toISOString().slice(0, 19) + 'Z';
  let data;
  try { data = runScenario(engine, base, scenario, at); }
  catch (err) { data = { scenario, at, error: { code: err?.code, stage: null } }; }
  // Tables scroll sideways on phones; make each one reachable by keyboard (its caption or heading labels it).
  try { render(mount, buildView({ ...data, scenarios: SCENARIOS })); mount.querySelectorAll('table').forEach((t) => { t.tabIndex = 0; }); }
  catch (err) { render(mount, buildView({ scenario, at, scenarios: SCENARIOS, error: { code: err?.code ?? 'RENDER_FAILED', stage: null } })); }
}

mount.addEventListener('click', (ev) => {
  const id = ev.target.closest('button[data-scenario]')?.dataset.scenario;
  const s = SCENARIOS.find((x) => x.id === id);
  if (s) show(s);
});
show(SCENARIOS[0]);

fetch('/version.json').then((r) => (r.ok ? r.json() : null)).then((v) => {
  document.getElementById('version').textContent = 'version: ' + (v?.commit ?? 'local');
}).catch(() => {});
