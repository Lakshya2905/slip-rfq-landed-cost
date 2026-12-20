// One session for the whole visit (spec section 11, slice 6): one ledger, one working input. A scenario switch records
// the reverts of the previous scenario's edits, then the new edits, then a pipeline run. An approval belongs to one run,
// so a switch clears it. The page holds no numbers of its own: every value comes from the engine or the ledger.
import { SCENARIOS } from './scenarios.mjs';

const slot = (input, e) => {
  const root = e.scope === 'quote' ? input.quotes.find((q) => q.id === e.target) : e.scope === 'rfq' ? input.rfq : input.assumptions;
  const keys = e.field.split('.'); const last = keys.pop();
  return [keys.reduce((x, k) => x[k], root), last];
};
const MAX_ADDED = 8; // Lakshya L2a
const same = (a, b) => a.scope === b.scope && a.target === b.target && a.field === b.field;

// options.ledger is for the harness only (E5.10 fills a ledger to test LEDGER_FULL); the page always starts a fresh one.
export function createSession(engine, base, scenarios = SCENARIOS, options = {}) {
  const input = structuredClone(base);
  const ledger = options.ledger ?? engine.createLedger();
  const seedIds = base.quotes.map((q) => q.id);
  let added = 0; // quotes added so far; ids U1, U2, ... are never reused (spec section 11, Lakshya L2a)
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
    addedIds: input.quotes.filter((q) => !seedIds.includes(q.id)).map((q) => q.id),
    lists: { currency: engine.CURRENCIES, incoterm: engine.INCOTERMS, mode: engine.QUOTE_MODES },
    limits: { added: MAX_ADDED, note: engine.NOTE_MAX },
  });
  const rerun = (at) => {
    approved = null; lastExport = null; summaryExport = null;
    try {
      const r = engine.runPipeline(input.rfq, input.quotes, input.assumptions, { ledger, at });
      run = r.halted ? { at, error: { code: r.reasonCode, stage: r.stage } } : { at, output: r.output, summary: engine.summarizeRun(r.output) };
    } catch (err) { run = { at, error: { code: err?.code, stage: null } }; }
  };
  const room = (n) => { if (ledger.entries().length + n > engine.LEDGER_MAX) refuse('LEDGER_FULL', 'the run record is full'); };
  const hashOf = (q) => engine.sha256Hex(engine.canonicalJson(q));
  const RUN_EVENTS = 5; // four stage checkpoints and the run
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
    // Add a typed quote (spec section 11, slice 7): every check runs before the first append, so a refusal writes nothing.
    addQuote(fields, at) {
      guard(at);
      if (input.quotes.length - seedIds.length >= MAX_ADDED) refuse('ADD_LIMIT', `at most ${MAX_ADDED} added quotes at once`);
      const { quote, fx } = engine.parseQuoteForm(fields, { fx: input.assumptions.fx });
      const q = { id: `U${added + 1}`, ...structuredClone(quote) };
      const quoteHash = hashOf(q); // built before the first append (reliability slice-7 R1)
      room((fx ? 1 : 0) + 1 + RUN_EVENTS);
      if (fx) {
        ledger.append('INPUT_EDITED', { scope: 'assumption', target: null, field: `fx.${fx.code}`, old: null, new: fx.rate }, at);
        input.assumptions.fx[fx.code] = fx.rate;
      }
      ledger.append('QUOTE_ADDED', { quoteId: q.id, quoteHash }, at);
      input.quotes.push(q); added += 1;
      rerun(at);
      return state();
    },
    // Remove an added quote. Seed quotes stay; an FX rate the quote brought in stays too (it is an assumption, logged once).
    removeQuote(id, at) {
      guard(at);
      if (seedIds.includes(id)) refuse('NOT_REMOVABLE', 'the seed quotes cannot be removed');
      const i = input.quotes.findIndex((q) => q.id === id);
      if (i < 0) refuse('UNKNOWN_QUOTE', 'no such added quote');
      const quoteHash = hashOf(input.quotes[i]);
      room(1 + RUN_EVENTS);
      ledger.append('QUOTE_REMOVED', { quoteId: id, quoteHash }, at);
      input.quotes.splice(i, 1);
      rerun(at);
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
