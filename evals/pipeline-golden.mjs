// Independent golden values for E7.2 (reliability slice-4 item 7). Imports only node:crypto: no engine, no canonicalizer.
// It hashes with its own sorted-key writer and rebuilds the five ledger entries with keys typed in sorted order
// (at, payload, prev, seq, type, v), so a key-order or hashing bug in the engine shows up as a different head.
import { createHash } from 'node:crypto';

const ZERO = '0'.repeat(64);
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
// Plain JSON only (the frozen seed and compare() output need no tags). Keys in code-unit order.
export const write = (x) => (x === null || typeof x !== 'object' ? JSON.stringify(x)
  : Array.isArray(x) ? `[${x.map(write).join(',')}]`
  : `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${write(x[k])}`).join(',')}}`);
// The validate stage view for the seed, typed by hand: no quote abstains, all four are valid, in input order.
export const SEED_VALIDATE_TEXT = '{"abstained":[],"valid":["A","B","C","D"]}';

/** seed: the case's seed (rfq.today already set). output: the pipeline's compare() output. at: the run time. */
export function golden(seed, output, at) {
  const inputsHash = sha(write({ assumptions: seed.assumptions, quotes: seed.quotes, rfq: seed.rfq }));
  const validateHash = sha(SEED_VALIDATE_TEXT);
  const costHash = sha(write(output.results));
  const outputHash = sha(write(output));
  const rankedIds = output.ranked.map((r) => r.id);
  const flagCount = Object.keys(output.flags).reduce((n, k) => n + output.flags[k].length, 0);
  const cp = (stage, i, o) => `{"inHash":"${i}","outHash":"${o}","stage":"${stage}"}`;
  const events = [
    ['STAGE_CHECKPOINT', cp('ingest', inputsHash, inputsHash)],
    ['STAGE_CHECKPOINT', cp('validate', inputsHash, validateHash)],
    ['STAGE_CHECKPOINT', cp('cost', validateHash, costHash)],
    ['STAGE_CHECKPOINT', cp('rank', costHash, outputHash)],
    ['COMPARE_RUN', `{"flagCount":${flagCount},"inputsHash":"${inputsHash}","outputHash":"${outputHash}","rankedIds":${JSON.stringify(rankedIds)}}`],
  ];
  let prev = ZERO; const hashes = [];
  events.forEach(([type, payload], seq) => {
    prev = sha(`{"at":"${at}","payload":${payload},"prev":"${prev}","seq":${seq},"type":"${type}","v":1}`);
    hashes.push(prev);
  });
  return { inputsHash, validateHash, costHash, outputHash, rankedIds, flagCount, hashes, head: prev };
}
