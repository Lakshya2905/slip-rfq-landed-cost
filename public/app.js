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
// A refusal shows its code and a fixed sentence; the form is not redrawn, so typed values stay. A form refusal also
// names the box (err.field, from the engine's field list) and the rule sentence after the field name in err.message.
function refuse(err) {
  const ok = err?.name === 'Refusal', field = ok && typeof err.field === 'string' ? err.field : undefined;
  render(status, buildStatus({ code: ok ? err.code : 'UNKNOWN_ERROR', field, rule: field ? err.message.split(': ').slice(1).join(': ') : undefined }));
  if (err?.code === 'BAD_TIME') show();
}
// Every redraw keeps what was typed elsewhere on the page; clear names the id prefix of a form to empty (a quote just added).
function act(fn, clear) {
  try {
    const typed = keepTyped(); fn(); render(status, buildStatus(null)); show();
    for (const k of typed.keys()) if (k.includes('=') || k === 'award' || (clear && k.startsWith(clear))) typed.delete(k); // reason and ack ticks, and the award, are never carried over
    restoreTyped(typed); return true;
  } catch (err) { refuse(err); return false; }
}
function download(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
const val = (id) => document.getElementById(id)?.value ?? '';
// A tab switch redraws the page; keep what was typed or ticked in any form (reliability slice-7 R20).
const keyOf = (x) => (x.id || `${x.name}=${x.value}${x.dataset.quote ?? ''}`);
function keepTyped() {
  const m = new Map();
  for (const x of mount.querySelectorAll('input, select, textarea')) if (x.type !== 'file') m.set(keyOf(x), x.type === 'checkbox' ? x.checked : x.value);
  return m;
}
function restoreTyped(m) {
  for (const x of mount.querySelectorAll('input, select, textarea')) if (m.has(keyOf(x))) { if (x.type === 'checkbox') x.checked = m.get(keyOf(x)); else x.value = m.get(keyOf(x)); }
}
// The form's text goes to the engine as typed; the engine parses it (no number is read here).
const formFields = () => Object.fromEntries(engine.FORM_FIELDS.map((k) => {
  const x = document.getElementById(`f-${k}`);
  if (!x) throw new Error('the form is missing a box'); // never a silent blank (reliability slice-7 R9)
  return [k, k === 'usmcaQualifies' ? x.checked : x.value];
}));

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
    const typed = keepTyped(); tab = b.value; show(); restoreTyped(typed);
    mount.querySelector('nav.tabs [aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); // phones: keep the chosen tab in sight
    const p = mount.querySelector(`.pane-${tab}`); // start the new tab at its top, not mid-way down the old one
    if (p && p.getBoundingClientRect().top < 0) p.scrollIntoView({ block: 'start' });
    return;
  }
  if (b.dataset.scenario) return act(() => session.select(b.dataset.scenario, now()));
  if (a === 'approve') {
    const award = val('award');
    const acknowledgedFlags = [...mount.querySelectorAll('input[name="ack"]:checked')].filter((x) => x.dataset.quote === award).map((x) => x.value);
    const reasonCodes = [...mount.querySelectorAll('input[name="reason"]:checked')].map((x) => x.value);
    return act(() => session.approve({ reviewer: val('reviewer'), reasonCodes, note: val('note'), awardQuoteId: award, acknowledgedFlags }, now()));
  }
  if (a === 'add-quote') return act(() => session.addQuote(formFields(), now()), 'f-');
  if (a === 'remove-quote') return act(() => session.removeQuote(b.value, now()));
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
