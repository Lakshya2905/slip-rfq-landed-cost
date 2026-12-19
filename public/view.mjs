// Builds the page as a tree of plain objects from engine output. It computes no displayed number: every number node
// names the engine value it shows (from) and how it is formatted (fmt), so the harness can check it.
import { cents, unitDollars, int, raw, shortHash, code } from './format.mjs';

const FMT = { cents, unit: unitDollars, int, raw, hash: shortHash };
const at = (data, path) => path.split('.').reduce((x, k) => x?.[k], data);
const el = (tag, attrs, ...children) => ({ tag, attrs, children: children.flat(Infinity).filter(Boolean) });
const t = (text) => ({ text, from: null });
const v = (data, path, fmt = 'raw') => ({ text: FMT[fmt](at(data, path)), from: path, fmt });
const opt = (data, path) => (at(data, path) == null ? t('blank') : v(data, path));

function header(data) {
  return el('section', { class: 'run' },
    el('h2', {}, t('Scenario')),
    el('nav', { class: 'scenarios', 'aria-label': 'Scenarios' }, (data.scenarios ?? []).map((s, i) =>
      el('button', { type: 'button', 'data-scenario': s.id, 'aria-pressed': String(s.id === data.scenario.id) }, v(data, `scenarios.${i}.label`)))),
    el('p', {}, t('Showing: '), v(data, 'scenario.label')),
    data.input && el('p', {}, t('RFQ: '), v(data, 'input.rfq.part'), t(', need '), v(data, 'input.rfq.needQty'), t(' units by '), v(data, 'input.rfq.needBy'), t(', ship to '), v(data, 'input.rfq.shipTo')),
    data.input && el('p', {}, t('Decision date: '), v(data, 'input.rfq.today'), t(' (from the seed, not the clock)')),
    data.entries && el('ul', { class: 'edits' }, data.entries.map((e, i) => e.type === 'INPUT_EDITED' && el('li', {},
      t('Changed for this scenario: '), v(data, `entries.${i}.payload.field`), t(' from '), opt(data, `entries.${i}.payload.old`), t(' to '), opt(data, `entries.${i}.payload.new`)))),
    el('p', { class: 'muted' }, t('Run at, time reported by this browser (UTC): '), v(data, 'at')));
}

function errorPanel(data) {
  return el('section', { class: 'error', role: 'alert' },
    el('h2', {}, t('Could not compute')),
    el('p', {}, t('Reason code: '), { text: code(data.error.code), from: 'error.code', fmt: 'raw' }),
    data.error.stage && el('p', {}, t('Stage: '), v(data, 'error.stage')),
    el('p', { class: 'muted' }, t('No numbers are shown for a run that did not finish.')));
}

function comparison(data) {
  const q = (id) => data.input.quotes.findIndex((x) => x.id === id);
  return el('section', {},
    el('h2', {}, t('Comparison, in landed rank order')),
    el('table', {},
      el('caption', {}, t('Ranked by landed cost per unit. Sticker is the quoted unit price converted to USD.')),
      el('thead', {}, el('tr', {}, ['Landed rank', 'Supplier', 'Landed per unit', 'Total landed', 'Sticker per unit', 'Sticker rank', 'Rank change'].map((h) => el('th', { scope: 'col' }, t(h))))),
      el('tbody', {}, data.output.ranked.map((r, i) => el('tr', { 'data-quote': r.id },
        el('td', { 'data-field': 'landedRank' }, v(data, `output.ranked.${i}.landedRank`, 'int')),
        el('td', {}, v(data, `input.quotes.${q(r.id)}.supplier`)),
        el('td', { 'data-field': 'unit' }, v(data, `output.ranked.${i}.unitLanded`, 'unit')),
        el('td', { 'data-field': 'total' }, v(data, `output.results.${r.id}.totalLanded`, 'cents')),
        el('td', { 'data-field': 'sticker' }, v(data, `output.ranked.${i}.unitSticker`, 'unit')),
        el('td', { 'data-field': 'stickerRank' }, v(data, `output.ranked.${i}.stickerRank`, 'int')),
        el('td', { 'data-field': 'rankChange' }, t(r.landedRank < r.stickerRank ? 'better landed than sticker' : r.landedRank > r.stickerRank ? 'worse landed than sticker' : 'same as sticker')))))));
}

function flags(data, id) {
  const list = data.output.flags[id] ?? [];
  if (!list.length) return el('p', { class: 'muted' }, t('No flags.'));
  return el('ul', { class: 'flags' }, list.map((f, i) => el('li', {},
    el('strong', { 'data-field': 'flag' }, v(data, `output.flags.${id}.${i}`)), t(': '), v(data, `output.flagNotes.${id}.${f}`))));
}

function inputs(data, base) {
  return el('ul', { class: 'inputs' }, at(data, base).map((x, i) => el('li', {},
    v(data, `${base}.${i}.name`), t(' = '), opt(data, `${base}.${i}.value`), t(', '), v(data, `${base}.${i}.provenance`),
    x.note && el('small', {}, t(', '), v(data, `${base}.${i}.note`)))));
}

function quoteDetail(data, id) {
  const r = `output.results.${id}`;
  const line = (base, field, name) => el('tr', { 'data-line': name, 'data-field': field },
    el('th', { scope: 'row' }, v(data, `${base}.name`)),
    el('td', {}, at(data, `${base}.amount`) == null ? t('not computed') : v(data, `${base}.amount`, 'cents')),
    el('td', {}, el('code', {}, v(data, `${base}.formula`))),
    el('td', {}, el('details', {}, el('summary', {}, t('Inputs')), inputs(data, `${base}.inputs`))),
    el('td', {}, at(data, `${base}.note`) && v(data, `${base}.note`)));
  return el('section', { class: 'quote', 'data-quote': id },
    el('h3', { 'data-field': 'heading' }, v(data, `input.quotes.${data.input.quotes.findIndex((x) => x.id === id)}.supplier`)),
    flags(data, id),
    el('table', {},
      el('thead', {}, el('tr', {}, ['Line', 'Amount', 'Formula', 'Inputs and where they came from', 'Note'].map((h) => el('th', { scope: 'col' }, t(h))))),
      el('tbody', {}, at(data, `${r}.lines`).map((l, i) => line(`${r}.lines.${i}`, 'amount', l.name))),
      el('tbody', { class: 'memo' }, at(data, `${r}.memo`).map((m, i) => line(`${r}.memo.${i}`, 'memo', m.name)))));
}

function needsInput(data) {
  if (!data.output.abstained.length) return null;
  return el('section', { class: 'needs' },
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
  return el('section', { class: 'causes' },
    el('h2', {}, t('Flags by cause (flags, not fixes)')),
    el('ul', {}, causes.map((f) => el('li', {}, el('strong', {}, t(f)),
      el('ul', {}, ids.filter((id) => (data.output.flags[id] ?? []).includes(f)).map((id) => el('li', { 'data-quote': id, 'data-field': 'cause' },
        who(id), t(': '), v(data, `output.flagNotes.${id}.${f}`))))))));
}

function ledger(data) {
  return el('section', { class: 'ledger' },
    el('h2', {}, t('Run record (append-only ledger)')),
    el('p', {}, t('Final hash: '), el('code', {}, v(data, 'head'))),
    el('ol', {}, data.entries.map((e, i) => el('li', {},
      t('seq '), v(data, `entries.${i}.seq`, 'int'), t(', '), v(data, `entries.${i}.type`),
      e.type === 'INPUT_EDITED' && [t(': '), v(data, `entries.${i}.payload.field`), t(' from '), opt(data, `entries.${i}.payload.old`), t(' to '), opt(data, `entries.${i}.payload.new`)],
      t(', hash '), el('code', {}, v(data, `entries.${i}.hash`, 'hash'))))));
}

export function buildView(data) {
  if (data.error) return el('div', {}, header(data), errorPanel(data));
  const flagCount = (id) => (data.output.flags[id] ?? []).length;
  // Review order: needs input first, then most flags, ties by landed rank (spec section eleven). The count is never shown.
  const review = [...data.output.ranked].sort((a, b) => flagCount(b.id) - flagCount(a.id) || a.landedRank - b.landedRank);
  return el('div', {}, header(data), comparison(data), byCause(data), needsInput(data),
    el('section', {}, el('h2', {}, t('Review, most flags first')), review.map((r) => quoteDetail(data, r.id))),
    ledger(data));
}
