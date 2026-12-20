// Independent golden values for E6.3 (reliability slice-3 section 7). Imports only node:crypto: no canonicalizer,
// no engine. The hashed texts are typed by hand with keys already in sorted order (at, payload, prev, seq, type, v).
// Run: node evals/ledger-golden.mjs   (prints each hash, the head and the JSON Lines text)
import { createHash } from 'node:crypto';

const ZERO = '0'.repeat(64);
const AB = 'ab'.repeat(32);
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');

// Each entry: [at, payload text, seq, type]. Payload texts are canonical by hand.
const EVENTS = [
  ['2026-12-21T09:00:00Z', String.raw`{"field":"fx.CNY","new":7.3,"old":7.1,"scope":"assumption","target":null}`, 0, 'INPUT_EDITED'],
  ['2026-12-21T09:00:00Z', String.raw`{"field":"incoterm","new":"CIF","old":"FOB-ish \"sea\" a\\b","scope":"quote","target":"B"}`, 1, 'INPUT_EDITED'],
  ['2026-12-21T09:05:00Z', `{"acknowledgedFlags":[],"awardQuoteId":"B","note":"He said \\"ok\\" a\\\\b","outputHash":"${AB}","reasonCodes":["LOWEST_LANDED"],"reviewer":"Test Reviewer Zoë € \u{1F600}"}`, 2, 'APPROVAL'],
];

export function golden() {
  let prev = ZERO; const hashes = []; let jsonl = '';
  for (const [at, payload, seq, type] of EVENTS) {
    const tail = `"payload":${payload},"prev":"${prev}","seq":${seq},"type":"${type}","v":1}`;
    const hash = sha(`{"at":"${at}",${tail}`);
    jsonl += `{"at":"${at}","hash":"${hash}",${tail}\n`;
    hashes.push(hash); prev = hash;
  }
  return { hashes, head: prev, jsonl };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const g = golden();
  g.hashes.forEach((h, i) => console.log(`hash ${i}: ${h}`));
  console.log(`head: ${g.head}`);
  process.stdout.write(g.jsonl);
}
