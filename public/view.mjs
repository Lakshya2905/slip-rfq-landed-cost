// Builds the page as a tree of plain objects from engine output. It computes no displayed number: every number node
// names the engine value it shows (from) and how it is formatted (fmt), so the harness can check it.
import { cents, unitDollars, int, raw, shortHash, code } from './format.mjs';
import { FORM_LAYOUT } from './quote-form.mjs';

const FMT = { cents, unit: unitDollars, int, raw, hash: shortHash };
const at = (data, path) => path.split('.').reduce((x, k) => x?.[k], data);
const el = (tag, attrs, ...children) => ({ tag, attrs, children: children.flat(Infinity).filter(Boolean) });
const t = (text) => ({ text, from: null });
const v = (data, path, fmt = 'raw') => ({ text: FMT[fmt](at(data, path)), from: path, fmt });
const opt = (data, path) => (at(data, path) == null ? t('blank') : v(data, path));
const dis = (off) => (off ? { disabled: '' } : {});
// Every item of an engine list at path, comma separated, each node naming its own path.
const each = (data, path) => (at(data, path) ?? []).map((x, j) => [j ? t(', ') : null, v(data, `${path}.${j}`)]);
// A quote typed into the form is marked wherever it is named next to seed data (security review, slice seven).
const userTag = (data, id) => (data.addedIds ?? []).includes(id) && el('small', { class: 'tag' }, t(' user entered, not synthetic'));
const supplier = (data, id) => v(data, `input.quotes.${data.input.quotes.findIndex((x) => x.id === id)}.supplier`);

const fact = (label, ...kids) => el('li', {}, el('small', {}, t(label)), el('div', {}, kids));
function header(data) {
  return el('div', { class: 'side' },
    el('section', { class: 'card' },
      el('h2', {}, t('Scenario')),
      el('nav', { class: 'scenarios', 'aria-label': 'Scenarios' }, (data.scenarios ?? []).map((s, i) =>
        el('button', { type: 'button', 'data-scenario': s.id, 'aria-pressed': String(s.id === data.scenario?.id), ...dis(data.clockError) }, v(data, `scenarios.${i}.label`)))),
      data.currentEdits && el('ul', { class: 'edits' }, data.currentEdits.map((i) => el('li', {},
        t('Changed: '), v(data, `entries.${i}.payload.field`), t(' from '), opt(data, `entries.${i}.payload.old`), t(' to '), opt(data, `entries.${i}.payload.new`))))),
    data.input && el('section', { class: 'card' },
      el('h2', {}, t('Request for quote')),
      el('ul', { class: 'facts' },
        fact('Part', v(data, 'input.rfq.part')),
        fact('Quantity needed', v(data, 'input.rfq.needQty'), t(' units by '), v(data, 'input.rfq.needBy')),
        fact('Ship to', v(data, 'input.rfq.shipTo')),
        fact('Decision date', v(data, 'input.rfq.today'), t(' (from the seed, not the clock)')))),
    data.summary && el('p', { class: 'summary', 'data-field': 'runSummary' }, v(data, 'summary.sentence')),
    el('p', { class: 'muted fine' }, t('Run at, time reported by this browser (UTC): '), v(data, 'at')));
}

function errorPanel(data) {
  return el('section', { class: 'error', role: 'alert' },
    el('h2', {}, t('Could not compute')),
    el('p', {}, t('Reason code: '), { text: code(data.error.code), from: 'error.code', fmt: 'raw' }),
    data.error.stage && el('p', {}, t('Stage: '), v(data, 'error.stage')),
    el('p', { class: 'muted' }, t('No numbers are shown for a run that did not finish.')));
}

// Named outcomes side by side, so the one insight reads in seconds. Supplier names only: every number appears once, in the table below.
function hero(data) {
  const r = data.output.ranked;
  if (!r.length) return null;
  // A tie for first names every tied quote (reliability review, slice seven): ranks come from the engine, ties share a rank.
  const [lead] = r, low = r.reduce((a, b) => (b.stickerRank < a.stickerRank ? b : a)).stickerRank;
  const best = r.filter((x) => x.landedRank === lead.landedRank).map((x) => x.id), cheap = r.filter((x) => x.stickerRank === low).map((x) => x.id);
  const same = best.length === cheap.length && best.every((id) => cheap.includes(id));
  const tied = (ids) => ids.some((x, j) => j);
  const names = (ids) => ids.map((id, j) => [j ? t(' and ') : null, supplier(data, id)]);
  return el('div', { class: 'hero' },
    el('div', { class: 'stat good' }, el('small', {}, t(tied(best) ? 'Tied for lowest landed cost' : 'Lowest landed cost')), el('strong', {}, names(best)),
      el('p', {}, t('Cheapest per unit once goods, freight, duty, fees, terms and carrying are all counted.'))),
    el('div', { class: `stat ${same ? 'good' : 'warn'}` }, el('small', {}, t(tied(cheap) ? 'Tied for lowest sticker price' : 'Lowest sticker price')), el('strong', {}, names(cheap)),
      el('p', {}, t(same ? 'Also the lowest once landed.' : 'Not the cheapest once it lands. Picking on sticker price alone would cost more.'))));
}

const COLS = ['Landed rank', 'Supplier', 'Landed per unit', 'Total landed', 'Sticker per unit', 'Sticker rank', 'Rank change'];
function comparison(data) {
  const q = (id) => data.input.quotes.findIndex((x) => x.id === id);
  const [lead] = data.output.ranked, top = lead?.landedRank;
  const tone = (r) => (r.landedRank < r.stickerRank ? 'good' : r.landedRank > r.stickerRank ? 'bad' : 'same');
  const SAYS = { good: 'better landed than sticker', bad: 'worse landed than sticker', same: 'same as sticker' };
  return el('section', { class: 'card' },
    el('h2', {}, t('Comparison, in landed rank order')),
    el('table', { class: 'cards' },
      el('caption', {}, t('Ranked by landed cost per unit. Sticker is the quoted unit price converted to USD.')),
      el('thead', {}, el('tr', {}, COLS.map((h) => el('th', { scope: 'col' }, t(h))))),
      // On a phone each row becomes a card; the static label in every cell names its column (reliability review, card layout item).
      el('tbody', {}, data.output.ranked.map((r, i) => el('tr', { 'data-quote': r.id, ...(r.landedRank === top ? { class: 'best' } : {}) }, [
        ['landedRank', v(data, `output.ranked.${i}.landedRank`, 'int')],
        [null, [v(data, `input.quotes.${q(r.id)}.supplier`), userTag(data, r.id)]],
        ['unit', v(data, `output.ranked.${i}.unitLanded`, 'unit')],
        ['total', v(data, `output.results.${r.id}.totalLanded`, 'cents')],
        ['sticker', v(data, `output.ranked.${i}.unitSticker`, 'unit')],
        ['stickerRank', v(data, `output.ranked.${i}.stickerRank`, 'int')],
        [null, el('strong', { 'data-field': 'rankChange', class: `pill ${tone(r)}` }, t(SAYS[tone(r)]))],
      ].map(([field, node], c) => el('td', field ? { 'data-field': field } : {}, el('small', { class: 'cell-label' }, t(COLS[c])), node)))))));
}

// Cost terms as rows and suppliers as columns, like a sourcing bid sheet. Each amount appears here and nowhere else.
function costGrid(data) {
  const r = data.output.ranked;
  if (!r.length) return null;
  const names = (kind) => { const out = []; for (const x of r) for (const [i, l] of data.output.results[x.id][kind].entries()) if (!out.some((o) => o.name === l.name)) out.push({ name: l.name, path: `output.results.${x.id}.${kind}.${i}.name` }); return out; };
  const cell = (id, kind, name) => {
    const i = data.output.results[id][kind].findIndex((l) => l.name === name);
    const base = `output.results.${id}.${kind}.${i}`;
    return el('td', { 'data-quote': id, 'data-field': kind === 'lines' ? 'amount' : 'memo', 'data-line': name },
      !(i in data.output.results[id][kind]) || at(data, `${base}.amount`) == null ? t('not computed') : v(data, `${base}.amount`, 'cents'));
  };
  const row = (kind, n, label) => el('tr', {}, el('th', { scope: 'row' }, v(data, n.path), label && el('small', {}, t(label))), r.map((x) => cell(x.id, kind, n.name)));
  return el('section', { class: 'card' },
    el('h2', {}, t('Cost build-up by supplier')),
    el('table', { class: 'grid' },
      el('caption', {}, t('Each cost line for each ranked quote, in landed rank order. Totals and per-unit costs are on the Compare tab.')),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, t('Cost line')), r.map((x) => el('th', { scope: 'col' }, supplier(data, x.id), userTag(data, x.id))))),
      el('tbody', {}, names('lines').map((n) => row('lines', n))),
      el('tbody', { class: 'memo' }, names('memo').map((n) => row('memo', n, 'memo, not in the total')))));
}

function flags(data, id) {
  const list = data.output.flags[id] ?? [];
  if (!list.length) return el('p', { class: 'muted' }, t('No flags.'));
  return el('ul', { class: 'flags' }, list.map((f, i) => el('li', {},
    el('strong', { 'data-field': 'flag' }, v(data, `output.flags.${id}.${i}`)), t(' '), v(data, `output.flagNotes.${id}.${f}`))));
}

function inputs(data, base) {
  return el('ul', { class: 'inputs' }, at(data, base).map((x, i) => el('li', {},
    v(data, `${base}.${i}.name`), t(' = '), opt(data, `${base}.${i}.value`), t(', '), v(data, `${base}.${i}.provenance`),
    x.note && el('small', {}, t(', '), v(data, `${base}.${i}.note`)))));
}

function quoteDetail(data, id) {
  const r = `output.results.${id}`;
  const line = (base) => el('tr', {},
    el('th', { scope: 'row' }, v(data, `${base}.name`)),
    el('td', {}, el('code', {}, v(data, `${base}.formula`))),
    el('td', {}, inputs(data, `${base}.inputs`)),
    el('td', {}, at(data, `${base}.note`) && v(data, `${base}.note`)));
  return el('section', { class: 'card quote', 'data-quote': id },
    el('h3', { 'data-field': 'heading' }, v(data, `input.quotes.${data.input.quotes.findIndex((x) => x.id === id)}.supplier`)), userTag(data, id),
    flags(data, id),
    el('details', {}, el('summary', {}, t('Formulas, inputs and where each input came from')),
      el('table', {},
        el('thead', {}, el('tr', {}, ['Line', 'Formula', 'Inputs and sources', 'Note'].map((h) => el('th', { scope: 'col' }, t(h))))),
        el('tbody', {}, at(data, `${r}.lines`).map((l, i) => line(`${r}.lines.${i}`))),
        el('tbody', { class: 'memo' }, at(data, `${r}.memo`).map((m, i) => line(`${r}.memo.${i}`))))));
}

function needsInput(data) {
  if (!data.output.abstained.length) return null;
  return el('section', { class: 'card needs' },
    el('h2', {}, t('Needs input, not ranked')),
    data.output.abstained.map((a, i) => el('div', { class: 'quote', 'data-quote': a.id },
      el('h3', { 'data-field': 'heading' }, v(data, `input.quotes.${data.input.quotes.findIndex((x) => x.id === a.id)}.supplier`)),
      el('p', {}, t('Missing: '), a.needs.map((n, j) => [j ? t(', ') : null, el('code', {}, v(data, `output.abstained.${i}.needs.${j}`))])),
      flags(data, a.id))));
}

function byCause(data) {
  const ids = ['_rfq', ...data.output.abstained.map((a) => a.id), ...data.output.ranked.map((r) => r.id)];
  const causes = [];
  for (const id of ids) for (const f of data.output.flags[id] ?? []) if (!causes.includes(f)) causes.push(f);
  if (!causes.length) return null;
  const who = (id) => (id === '_rfq' ? t('Whole RFQ') : v(data, `input.quotes.${data.input.quotes.findIndex((x) => x.id === id)}.supplier`));
  return el('section', { class: 'card causes' },
    el('h2', {}, t('Flags by cause (flags, not fixes)')),
    el('ul', {}, causes.map((f) => el('li', {}, el('strong', {}, t(f)),
      el('ul', {}, ids.filter((id) => (data.output.flags[id] ?? []).includes(f)).map((id) => el('li', { 'data-quote': id, 'data-field': 'cause' },
        who(id), t(': '), v(data, `output.flagNotes.${id}.${f}`))))))));
}

// One row per ledger entry, in seq order, showing what the entry itself says (never the session's current value).
function detail(data, e, i) {
  const p = (k) => v(data, `entries.${i}.payload.${k}`);
  const o = (k) => opt(data, `entries.${i}.payload.${k}`);
  switch (e.type) {
    case 'INPUT_EDITED': return [p('field'), t(' from '), o('old'), t(' to '), o('new')];
    case 'STAGE_CHECKPOINT': return [t('stage '), p('stage')];
    case 'COMPARE_RUN': return [t('ranked '), e.payload.rankedIds.map((x, j) => [j ? t(', ') : null, v(data, `entries.${i}.payload.rankedIds.${j}`)]), t(', flags '), p('flagCount')];
    case 'HALTED': return [t('stopped before '), p('stage'), t(', reason '), p('reasonCode')];
    case 'FLAG_ACKNOWLEDGED': return [p('quoteId'), t(' flag '), p('flag'), t(' acknowledged')];
    case 'OVERRIDE': return [p('field'), t(' '), p('old'), t(' -> '), p('new'), t(', reasons '), each(data, `entries.${i}.payload.reasonCodes`)];
    case 'APPROVAL': return [p('awardQuoteId'), t(' approved by '), p('reviewer'), t(', reasons '), each(data, `entries.${i}.payload.reasonCodes`), e.payload.note && [t(', note: '), p('note')]];
    // Added quotes show their session id and stored-quote hash only, never the typed text (reliability review, slice seven).
    case 'QUOTE_ADDED': return [p('quoteId'), t(' added, quote hash '), el('code', {}, v(data, `entries.${i}.payload.quoteHash`, 'hash'))];
    case 'QUOTE_REMOVED': return [p('quoteId'), t(' removed, quote hash '), el('code', {}, v(data, `entries.${i}.payload.quoteHash`, 'hash'))];
    case 'EXPORT': return [p('format'), t(', rows '), p('rowCount'), t(', file hash '), el('code', {}, v(data, `entries.${i}.payload.fileHash`, 'hash'))];
    default: return null;
  }
}
function ledger(data) {
  return el('section', { class: 'card' },
    el('h2', {}, t('Audit log')),
    el('p', { class: 'muted' }, t('Append-only run record for this session. Each event carries the hash of the one before it. Final hash: '), el('code', {}, v(data, 'head'))),
    el('table', { class: 'log' },
      el('thead', {}, el('tr', {}, ['Seq', 'Time (UTC)', 'Event', 'Detail', 'Hash'].map((h) => el('th', { scope: 'col' }, t(h))))),
      el('tbody', {}, data.entries.map((e, i) => el('tr', { 'data-field': 'audit' },
        el('td', {}, v(data, `entries.${i}.seq`, 'int')), el('td', {}, v(data, `entries.${i}.at`)),
        el('td', {}, el('code', { class: 'event' }, v(data, `entries.${i}.type`))), el('td', {}, detail(data, e, i)),
        el('td', {}, el('code', {}, v(data, `entries.${i}.hash`, 'hash'))))))));
}

function approval(data) {
  const off = data.clockError, ready = !!data.approved && !off;
  const acks = data.output.ranked.flatMap((r, i) => (data.output.flags[r.id] ?? []).map((f, j) => ({ r, i, f, j })));
  const a = data.approved, x = data.lastExport;
  return el('div', { class: 'two' }, el('section', { class: 'card approve' },
    el('h2', {}, t('Approve')),
    a ? el('p', { class: 'approved', 'aria-live': 'polite' }, t('Approved: '), v(data, 'approved.awardQuoteId'), t(' ('), supplier(data, a.awardQuoteId), t(') by '), v(data, 'approved.reviewer'),
      t(', reasons '), each(data, 'approved.reasonCodes'), a.note && [t(', note: '), v(data, 'approved.note')], t(a.override ? ', an override of landed rank' : ', the landed rank leader'), t(', at '), v(data, 'approved.approvedAt'),
      t('. Approval event seq '), v(data, 'approved.approvalSeq'), t(', hash '), el('code', {}, v(data, 'approved.approvalHash', 'hash')), t('.'))
      : el('p', { class: 'muted' }, t('The exports stay off until a named reviewer approves this run. Approving records who, why and which quote in the audit log first.')),
    el('div', { class: 'form' },
      el('label', { for: 'reviewer' }, t('Reviewer name')),
      el('input', { id: 'reviewer', name: 'reviewer', type: 'text', autocomplete: 'off', spellcheck: 'false', ...dis(off) }),
      el('label', { for: 'award' }, t('Award to')),
      el('select', { id: 'award', name: 'award', ...dis(off) }, el('option', { value: '' }, t('Choose a quote')),
        data.output.ranked.map((r, i) => el('option', { value: r.id }, v(data, `output.ranked.${i}.id`), t(', '), supplier(data, r.id)))),
      el('fieldset', {}, el('legend', {}, t('Reasons: tick one or more')),
        data.reasonCodes.map((c, i) => el('label', { class: 'tick' }, el('input', { type: 'checkbox', name: 'reason', value: c, ...dis(off) }), v(data, `reasonCodes.${i}`)))),
      el('label', { for: 'note' }, t('Note (optional, one line, up to '), v(data, 'limits.note'), t(' characters; needed when OTHER is ticked)')),
      el('input', { id: 'note', name: 'note', type: 'text', autocomplete: 'off', spellcheck: 'false', ...dis(off) }),
      acks.length && el('fieldset', {}, el('legend', {}, t('Acknowledge flags on the awarded quote. EXPIRED must be ticked before an expired quote can be awarded.')),
        acks.map(({ r, i, f, j }) => el('label', { class: 'tick' }, el('input', { type: 'checkbox', name: 'ack', value: f, 'data-quote': r.id, ...dis(off) }),
          v(data, `output.ranked.${i}.id`), t(': '), v(data, `output.flags.${r.id}.${j}`)))),
      el('button', { type: 'button', class: 'primary', 'data-action': 'approve', ...dis(off) }, t('Approve this run')))),
    el('section', { class: 'card' }, el('h2', {}, t('Export')),
    el('p', { class: ready ? 'ok' : 'muted' }, t(ready ? 'Approved. The exports are on.' : 'Locked until this run is approved.')),
    el('div', { class: 'exits' },
      el('button', { type: 'button', 'data-action': 'csv', ...dis(!ready) }, t('Download CSV')),
      el('button', { type: 'button', 'data-action': 'dry-run', ...dis(!ready) }, t('Dry run: show the CSV here')),
      el('button', { type: 'button', 'data-action': 'summary', ...dis(!ready) }, t('Print one-page summary'))),
    el('p', { class: 'muted' }, t('Each export is logged before the file is released. The CSV is shaped for an ERP import; nothing is sent anywhere.')),
    x && el('p', {}, t('Last export: '), v(data, 'lastExport.format'), t(', '), v(data, 'lastExport.rowCount'), t(' rows, event seq '), v(data, 'lastExport.exportSeq'),
      t(', file hash '), el('code', {}, v(data, 'lastExport.fileHash', 'hash'))),
    x?.format === 'dry-run' && el('pre', { class: 'dry-run' }, v(data, 'lastExport.text'))));
}

// The add-a-quote form (spec section eleven, slice seven). It shows no money: the engine costs the quote, the other tabs show it.
function formField(data, [k, label, kind], off) {
  const id = `f-${k}`;
  if (kind === 'tick') return el('label', { class: 'tick' }, el('input', { type: 'checkbox', id, name: k, ...dis(off) }), t(label));
  const box = kind === 'list'
    ? el('select', { id, name: k, ...dis(off) }, el('option', { value: '' }, t('Not given')), data.lists[k].map((c, i) => el('option', { value: c }, v(data, `lists.${k}.${i}`))))
    : el('input', { id, name: k, type: 'text', autocomplete: 'off', spellcheck: 'false', ...dis(off) });
  return el('div', { class: 'field' }, el('label', { for: id }, t(label)), box);
}
function addPane(data) {
  const off = data.clockError, ids = data.addedIds ?? [];
  return el('div', { class: 'adder' },
    el('section', { class: 'card' },
      el('h2', {}, t('Added quotes')),
      ids.length
        ? el('ul', { class: 'added' }, ids.map((id, j) => el('li', {}, v(data, `addedIds.${j}`), t(', '), supplier(data, id),
          el('button', { type: 'button', 'data-action': 'remove-quote', value: id, ...dis(off) }, t('Remove')))))
        : el('p', { class: 'muted' }, t('None yet. Up to '), v(data, 'limits.added'), t(' at a time.'))),
    el('section', { class: 'card' },
      el('h2', {}, t('Add a quote')),
      el('p', { class: 'muted' }, t('Use made-up values only: this is a demo page. A blank box stays blank: the quote is listed as NEEDS INPUT, never guessed. Added quotes are labeled USER ENTERED in the CSV, are written to the audit log (only an id and a hash, but the downloaded run record keeps any approval note as typed), and are gone after a reload.')),
      FORM_LAYOUT.map(([group, fields]) => el('fieldset', { class: 'form-group' }, el('legend', {}, t(group)), el('div', { class: 'fields' }, fields.map((f) => formField(data, f, off))))),
      el('button', { type: 'button', class: 'primary', 'data-action': 'add-quote', ...dis(off) }, t('Add this quote'))));
}

function ledgerTools(data) {
  const c = data.check;
  return el('section', { class: 'card' },
    el('h2', {}, t('Download or check a run record')),
    el('p', { class: 'muted' }, t('The download is this session\'s whole audit log, one event per line. Downloading it is not itself logged.')),
    el('button', { type: 'button', 'data-action': 'ledger' }, t('Download run record')),
    el('div', { class: 'form' },
      el('label', { for: 'ledger-text' }, t('Paste a run record')),
      el('textarea', { id: 'ledger-text', name: 'ledger-text', spellcheck: 'false', autocomplete: 'off' }),
      el('label', { for: 'ledger-file' }, t('or choose a run record file')),
      el('input', { id: 'ledger-file', name: 'ledger-file', type: 'file' }),
      el('label', { for: 'ledger-head' }, t('Final hash shown at download (optional, catches cut-off entries)')),
      el('input', { id: 'ledger-head', name: 'ledger-head', type: 'text', autocomplete: 'off', spellcheck: 'false' }),
      el('button', { type: 'button', 'data-action': 'check' }, t('Check'))),
    c && el('div', { class: 'check', 'aria-live': 'polite' }, c.ok
      ? [el('p', {}, t('Chain intact, ok '), v(data, 'check.ok'), t(', events '), v(data, 'check.eventCount'), t(', final hash '), el('code', {}, v(data, 'check.head', 'hash'))),
        !c.headChecked && el('p', { class: 'muted' }, t('Head not checked; paste the head shown at download to catch cut-off entries.'))]
      : el('p', {}, t('Not intact, ok '), v(data, 'check.ok'), t(', reason '), v(data, 'check.reason'), c.badSeq != null && [t(', at event seq '), v(data, 'check.badSeq')])));
}

function printSummary(data) {
  if (!data.summaryExport) return null;
  return el('section', { class: 'card print-summary' },
    el('h2', {}, t('One-page summary (logged as an export)')),
    data.summaryExport.lines.map((l, i) => el('p', { 'data-field': 'summaryLine' }, v(data, `summaryExport.lines.${i}`))));
}

// Plain sentences for each refusal code. The code itself is always shown too.
const SAY = {
  MISSING_REVIEWER: 'Type the reviewer name.',
  BAD_REVIEWER: 'The name has a character that is not allowed, a space at the start or end, or is too long.',
  BAD_REASON_CODE: 'Tick at least one reason.',
  BAD_NOTE: 'The note is too long, is more than one line, or has a space at the start or end.',
  NOTE_REQUIRED: 'Reason OTHER needs a note saying what the reason is.',
  BAD_FORM: 'One box in the form is not accepted.',
  FX_REQUIRED: 'This currency has no exchange rate yet. Type one in the exchange rate box.',
  FX_NOT_ASKED: 'This currency already has a rate, or is US dollars. Leave the exchange rate box blank.',
  ADD_LIMIT: 'The added-quote limit is reached. Remove one first.',
  NOT_REMOVABLE: 'The seed quotes cannot be removed.',
  UNKNOWN_QUOTE: 'That quote is not in this session.',
  AWARD_NOT_RANKED: 'Choose a ranked quote to award.',
  BAD_DECISION: 'Tick only flags that the awarded quote carries.',
  UNACKNOWLEDGED_FLAG: 'The awarded quote is EXPIRED. Tick its EXPIRED flag to acknowledge it.',
  OVERRIDE_REASON: 'This award is not the lowest landed quote, so untick LOWEST_LANDED.',
  DATE_CHECKS_SKIPPED: 'The decision date is missing, so expiry was never checked. Approval is off.',
  NOT_APPROVED: 'Approve first.',
  ALREADY_APPROVED: 'This run is already approved. Switch scenario for a new run to approve again.',
  STALE_APPROVAL: 'Something changed after the approval. Approve again.',
  STALE_COMPARISON: 'Something changed after this run. Approve again.',
  BAD_INPUTS: 'A supplier name or the RFQ id cannot go into an export. Fix it in the quote.',
  BAD_TIME: 'This browser\'s clock went back. Reload to start a new session.',
  LEDGER_FULL: 'The run record is full. Reload to start a new session.',
  TOO_LARGE: 'That file is too large to check here.',
  NOTHING_TO_CHECK: 'Paste a run record or choose a file first.',
};
export function buildStatus(status) {
  if (!status) return el('div', {});
  // A form refusal also names the box and the engine's fixed rule sentence; neither ever holds typed text.
  const [, label] = FORM_LAYOUT.flatMap(([, f]) => f).find(([k]) => k === status.field) ?? [];
  return el('div', { class: 'status', role: 'alert' }, el('p', {}, t('Refused: '), { text: code(status.code), from: 'code', fmt: 'raw' }, t('. '), t(SAY[status.code] ?? 'See the reason code.'),
    label && [t(' Box: '), t(label), t('. It '), { text: status.rule, from: 'rule', fmt: 'raw' }, t('.')]));
}

function clockPanel() {
  return el('section', { class: 'error', role: 'alert' }, el('h2', {}, t('Stopped')),
    el('p', {}, t('Reason code: BAD_TIME. This browser\'s clock went back. Reload to start a new session.')),
    el('p', { class: 'muted' }, t('No time is ever adjusted, and nothing was written after the clock went back.')));
}

export function buildView(data) {
  if (data.clockError) return el('div', {}, header(data), clockPanel(), data.entries && ledger(data), ledgerTools(data));
  if (data.error) return el('div', {}, header(data), errorPanel(data), data.lists && addPane(data)); // an added quote can still be removed
  const flagCount = (id) => (data.output.flags[id] ?? []).length;
  // Review order: needs input first, then most flags, ties by landed rank (spec section eleven). The count is never shown.
  const review = [...data.output.ranked].sort((a, b) => flagCount(b.id) - flagCount(a.id) || a.landedRank - b.landedRank);
  // Tabs only hide panes with CSS; every pane stays in the tree, so the harness still checks every number.
  const on = TABS.some(([id]) => id === data.tab) ? data.tab : 'compare';
  const pane = (id, ...kids) => el('div', { class: `pane pane-${id}` }, kids);
  return el('div', { class: `app on-${on}` }, header(data), el('div', { class: 'main' },
    el('nav', { class: 'tabs', 'aria-label': 'Sections' }, TABS.map(([id, label]) =>
      el('button', { type: 'button', 'data-action': 'tab', value: id, 'aria-pressed': String(id === on) }, t(label)))),
    pane('compare', hero(data), comparison(data), needsInput(data), byCause(data)),
    pane('costs', costGrid(data), el('h2', { class: 'sub' }, t('How each line is computed, quotes with most flags first')), review.map((r) => quoteDetail(data, r.id))),
    pane('approve', approval(data), printSummary(data)),
    pane('log', ledger(data), ledgerTools(data)),
    pane('add', addPane(data))));
}
const TABS = [['compare', 'Compare'], ['costs', 'Cost details'], ['approve', 'Approve and export'], ['log', 'Audit log'], ['add', 'Add a quote']];
