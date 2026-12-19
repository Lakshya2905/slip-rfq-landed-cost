// One session for the whole visit (spec section 11, slice 6): one ledger, one working input. A scenario switch records
// the reverts of the previous scenario's edits, then the new edits, then a pipeline run. An approval belongs to one run,
// so a switch clears it. The page holds no numbers of its own: every value comes from the engine or the ledger.
import { SCENARIOS } from './scenarios.mjs';

const slot = (input, e) => {
  const root = e.scope === 'quote' ? input.quotes.find((q) => q.id === e.target) : e.scope === 'rfq' ? input.rfq : input.assumptions;
  const keys = e.field.split('.'); const last = keys.pop();
  return [keys.reduce((x, k) => x[k], root), last];
};
const same = (a, b) => a.scope === b.scope && a.target === b.target && a.field === b.field;

export function createSession(engine, base, scenarios = SCENARIOS) {
  const input = structuredClone(base);
  const ledger = engine.createLedger();
  let scenario = null, applied = [], run = null, approved = null, lastExport = null, summaryExport = null, check = null, clockError = false, currentEdits = [];
  const refuse = (code, msg) => { throw new engine.Refusal(code, msg); };
  // A clock that goes back is never adjusted: the session stops before any append (reliability slice-6 item 4.3).
  const guard = (at) => {
    if (clockError) refuse('BAD_TIME', 'the clock went back; reload to start a new session');
    const last = ledger.entries().at(-1)?.at;
    if (typeof at === 'string' && last !== undefined && at < last) { clockError = true; refuse('BAD_TIME', 'the clock went back; reload to start a new session'); }
  };
  // The working input changes only in step with a successful append.
  const edit = (e, value, at) => {
    const [o, k] = slot(input, e);
    if (o[k] === value) return;
    const entry = ledger.append('INPUT_EDITED', { scope: e.scope, target: e.target, field: e.field, old: o[k], new: value }, at);
    o[k] = value; currentEdits.push(entry.seq);
  };
  const state = () => ({
    scenario, scenarios, input: structuredClone(input), at: run?.at, ledger, entries: ledger.entries(), head: ledger.head(),
    output: run?.output, error: run?.error, summary: run?.summary, approved, lastExport, summaryExport, check, clockError,
    currentEdits: currentEdits.slice(), reasonCodes: engine.REASON_CODES,
  });
  return Object.freeze({
    select(id, at) {
      guard(at);
      const next = scenarios.find((s) => s.id === id);
      if (!next) refuse('UNKNOWN_SCENARIO', 'no such scenario');
      scenario = next; approved = null; lastExport = null; summaryExport = null; currentEdits = [];
      try {
        for (const e of [...applied].reverse()) if (!next.edits.some((n) => same(n, e))) { const [o, k] = slot(base, e); edit(e, o[k], at); }
        for (const e of next.edits) edit(e, e.new, at);
        applied = next.edits;
        const r = engine.runPipeline(input.rfq, input.quotes, input.assumptions, { ledger, at });
        run = r.halted ? { at, error: { code: r.reasonCode, stage: r.stage } } : { at, output: r.output, summary: engine.summarizeRun(r.output) };
      } catch (err) { run = { at, error: { code: err?.code, stage: null } }; }
      return state();
    },
    approve(decision, at) {
      guard(at);
      if (!run?.output) refuse('NOT_A_COMPARISON', 'there is no finished run to approve');
      approved = engine.approve(run.output, decision, { ledger, at, inputs: input });
      lastExport = null; summaryExport = null;
      return state();
    },
    exportCsv(at, format) {
      guard(at);
      const x = engine.exportCsv(approved, { ledger, at, format });
      lastExport = Object.freeze({ ...x, format });
      return lastExport;
    },
    exportSummary(at) { guard(at); summaryExport = engine.exportSummary(approved, { ledger, at }); return summaryExport; },
    // Downloading the ledger is not itself logged (spec section 11, slice 6 decisions).
    downloadLedger: () => ({ text: ledger.toJsonl(), fileName: `synthetic-ledger-${ledger.head().slice(0, 8)}.jsonl` }),
    checkLedger(text, head) {
      const r = engine.verifyJsonl(text, head);
      check = Object.freeze({ ok: r.ok, eventCount: r.length, head: r.head, badSeq: r.badSeq, reason: r.reason, headChecked: head !== undefined });
      return check;
    },
    state,
  });
}
