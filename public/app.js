// Page wiring: one session for the visit, one ledger, the browser clock read in exactly one place.
import * as engine from './engine/index.js';
import seed from './seed.js';
import { SCENARIOS } from './scenarios.mjs';
import { createSession } from './session.mjs';
import { buildView, buildStatus } from './view.mjs';
import { render } from './dom.mjs';

const mount = document.getElementById('app');
const status = document.getElementById('status');
const base = { rfq: { ...seed.rfq, today: seed.today }, quotes: seed.quotes, assumptions: seed.assumptions };
const session = createSession(engine, base, SCENARIOS);
const now = () => new Date().toISOString().slice(0, 19) + 'Z'; // time reported by this browser, UTC whole seconds
let tab = 'compare'; // which pane shows; page navigation only, never logged
const MAX_CHECK = 5_000_000; // characters; the engine's own cap is far more than a browser tab should read

function show() {
  // Tables scroll sideways on phones; make each one reachable by keyboard (its caption or heading labels it).
  try { render(mount, buildView({ ...session.state(), tab })); mount.querySelectorAll('table').forEach((t) => { t.tabIndex = 0; }); }
  catch (err) { render(mount, buildView({ ...session.state(), clockError: false, error: { code: err?.code ?? 'RENDER_FAILED', stage: null } })); }
}
// A refusal shows its code and a fixed sentence; the form is not redrawn, so typed values stay.
function refuse(err) {
  render(status, buildStatus({ code: err?.name === 'Refusal' ? err.code : 'UNKNOWN_ERROR' }));
  if (err?.code === 'BAD_TIME') show();
}
function act(fn) { try { fn(); render(status, buildStatus(null)); show(); return true; } catch (err) { refuse(err); return false; } }
function download(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
const val = (id) => document.getElementById(id)?.value ?? '';

async function check() {
  const file = document.getElementById('ledger-file')?.files?.[0];
  if (file && file.size > MAX_CHECK) return refuse({ name: 'Refusal', code: 'TOO_LARGE' });
  const text = file ? await file.text() : val('ledger-text');
  if (text.length > MAX_CHECK) return refuse({ name: 'Refusal', code: 'TOO_LARGE' });
  if (text === '') return refuse({ name: 'Refusal', code: 'NOTHING_TO_CHECK' }); // an empty record has no broken link, but it is not a check
  const head = val('ledger-head');
  act(() => session.checkLedger(text, head === '' ? undefined : head));
}

mount.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b || b.disabled) return;
  const a = b.dataset.action;
  if (a === 'tab') {
    tab = b.value; show();
    const p = mount.querySelector(`.pane-${tab}`); // start the new tab at its top, not mid-way down the old one
    if (p && p.getBoundingClientRect().top < 0) p.scrollIntoView({ block: 'start' });
    return;
  }
  if (b.dataset.scenario) return act(() => session.select(b.dataset.scenario, now()));
  if (a === 'approve') {
    const award = val('award');
    const acknowledgedFlags = [...mount.querySelectorAll('input[name="ack"]:checked')].filter((x) => x.dataset.quote === award).map((x) => x.value);
    return act(() => session.approve({ reviewer: val('reviewer'), reasonCode: val('reason'), awardQuoteId: award, acknowledgedFlags }, now()));
  }
  if (a === 'csv') return act(() => { const x = session.exportCsv(now(), 'csv'); download(x.text, x.fileName, 'text/csv'); });
  if (a === 'dry-run') return act(() => session.exportCsv(now(), 'dry-run'));
  if (a === 'summary') { if (act(() => session.exportSummary(now()))) window.print(); return; }
  if (a === 'ledger') { const d = session.downloadLedger(); return download(d.text, d.fileName, 'application/jsonl'); }
  if (a === 'check') check();
});
act(() => session.select(SCENARIOS[0].id, now()));

fetch('/version.json').then((r) => (r.ok ? r.json() : null)).then((v) => {
  document.getElementById('version').textContent = 'version: ' + (v?.commit ?? 'local');
}).catch(() => {});
