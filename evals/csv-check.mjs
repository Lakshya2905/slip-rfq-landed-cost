// Independent CSV reader for E5.3 to E5.5 (reliability slice-6 item 3.3). Imports nothing from src/ or public/.
// The column list, the cell kinds and the golden seed file are typed here by hand, not taken from the engine.
import { createHash } from 'node:crypto';

export const COLUMNS = ['rfq_id', 'quote_id', 'supplier_name', 'award', 'landed_rank', 'sticker_rank', 'incoterm', 'currency', 'order_qty',
  'sticker_unit_price_usd', 'landed_unit_cost_usd', 'total_landed_usd', 'goods_usd', 'freight_usd', 'insurance_usd', 'duty_usd', 'mpf_usd', 'hmf_usd',
  'broker_fee_usd', 'tooling_nre_usd', 'payment_terms_usd', 'in_transit_carrying_usd', 'excess_moq_memo_usd', 'flags', 'rfq_flags', 'decision_date',
  'approved_by', 'reason_codes', 'approval_note', 'override', 'approved_at', 'ledger_head', 'data_label'];
const INT = new Set(['landed_rank', 'sticker_rank', 'order_qty']);
const UNIT4 = new Set(['sticker_unit_price_usd', 'landed_unit_cost_usd']);
// excess_moq_memo_usd is money, or the quoted text NEEDS INPUT when the memo cannot be computed.
const kind = (c) => (INT.has(c) ? /^\d+$/ : UNIT4.has(c) ? /^\d+\.\d{4}$/ : c.endsWith('_usd') ? /^\d+\.\d{2}$/ : null);

export const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');

/** Parse the export text into rows of { quoted, value }. Throws on any structural fault. */
export function parse(text) {
  if (typeof text !== 'string' || text.charCodeAt(0) === 0xfeff) throw new Error('csv: not text or starts with a BOM');
  if (!text.endsWith('\r\n')) throw new Error('csv: does not end with CRLF');
  const re = /("(?:[^"]|"")*"|[^",\r\n]*)(,|\r\n)/y;
  const rows = []; let row = []; let m;
  while (re.lastIndex < text.length) {
    const at = re.lastIndex; m = re.exec(text);
    if (!m || m.index !== at) throw new Error(`csv: bad text at ${at}`);
    const raw = m[1], quoted = raw.startsWith('"');
    row.push({ quoted, value: quoted ? raw.slice(1, -1).replaceAll('""', '"') : raw });
    if (m[2] === '\r\n') { rows.push(row); row = []; }
  }
  if (rows.length < 1) throw new Error('csv: no header');
  for (const r of rows) if (r.length !== COLUMNS.length) throw new Error(`csv: a row has ${r.length} cells`);
  if (rows[0].some((c, i) => !c.quoted || c.value !== COLUMNS[i])) throw new Error('csv: header differs from the typed column list');
  return rows;
}

/** Rows as objects, with every cell checked for its kind and the formula rule against the expected source text. */
export function cells(text, sourceText = {}) {
  const rows = parse(text).slice(1);
  return rows.map((r) => Object.fromEntries(r.map((c, i) => {
    const col = COLUMNS[i], k = kind(col);
    if (k && !(col === 'excess_moq_memo_usd' && c.quoted && c.value === 'NEEDS INPUT')) {
      if (c.quoted || !k.test(c.value)) throw new Error(`csv: ${col} is not an unquoted number: ${c.value}`);
      return [col, c.value];
    }
    if (!k && !c.quoted) throw new Error(`csv: text column ${col} is not quoted`);
    const v = c.value;
    if (/^[=+\-@\t\r]/.test(v)) throw new Error(`csv: ${col} starts with a formula character`);
    const src = sourceText[col]?.[r[1].value];
    if (v.startsWith("'") && !(src !== undefined && /^[=+\-@\t\r]/.test(src) && v.slice(1) === src)) throw new Error(`csv: ${col} has an apostrophe with no formula source`);
    if (src !== undefined && !v.startsWith("'") && v !== src) throw new Error(`csv: ${col} differs from its source`);
    return [col, v];
  })));
}

// Golden seed export: approve B with LOWEST_LANDED, reviewer Test Reviewer, no flags ticked; run at 09:00:00Z, approval at 09:05:00Z.
// Every number from data/answer-key.json and E1_KEY; <HEAD> is the APPROVAL entry hash (goldenHead below).
const ROW = (q, sup, award, lr, sr, inc, cur, qty, st, un, tot, lines, memo, flags) =>
  `"RFQ-DEMO-001","${q}","${sup}","${award}",${lr},${sr},"${inc}","${cur}",${qty},${st},${un},${tot},${lines},${memo},"${flags}","","2026-12-21","Test Reviewer","LOWEST_LANDED","","NO","2026-12-21T09:05:00Z","<HEAD>","SYNTHETIC"\r\n`;
export const GOLDEN_SEED_CSV = `${COLUMNS.map((c) => `"${c}"`).join(',')}\r\n`
  + ROW('B', 'Example Drives Ltd. (Taichung)', 'YES', 1, 2, 'CIF', 'USD', 400, '214.0000', '226.0636', '90425.44', '85600.00,500.00,0.00,2329.60,288.20,104.00,150.00,0.00,0.00,1453.64', '0.00', '')
  + ROW('C', 'Example Motores S.A. (Monterrey)', 'NO', 2, 3, 'FCA', 'USD', 400, '229.0000', '235.9668', '94386.73', '91600.00,2150.00,281.25,0.00,0.00,0.00,150.00,0.00,0.00,205.48', '0.00', 'USMCA CHECK')
  + ROW('A', 'Example Motor Co. (Shenzhen)', 'NO', 3, 1, 'FOB', 'CNY', 500, '190.1408', '256.6290', '128314.51', '95070.42,3150.00,294.66,26429.58,329.32,118.84,150.00,0.00,586.05,2185.64', '855.43', 'FX EXPOSURE')
  + ROW('D', 'Example Motion LLC (Georgia)', 'NO', 4, 4, 'DDP', 'USD', 400, '262.0000', '264.6436', '105857.42', '104800.00,0.00,0.00,0.00,0.00,0.00,0.00,1000.00,0.00,57.42', '0.00', 'DDP CHECK');

/** The APPROVAL entry hash for the golden run, from a hand-typed entry text (no engine). outputHash and prev come from pipeline-golden. */
export const goldenHead = (outputHash, prev) => sha(`{"at":"2026-12-21T09:05:00Z","payload":{"acknowledgedFlags":[],"awardQuoteId":"B","note":"","outputHash":"${outputHash}","reasonCodes":["LOWEST_LANDED"],"reviewer":"Test Reviewer"},"prev":"${prev}","seq":5,"type":"APPROVAL","v":1}`);
