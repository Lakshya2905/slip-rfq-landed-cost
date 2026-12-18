// Eval harness. One command, no network. Prints every set RED or GREEN with floor and baseline.
// Exit 1 if any gating set is below its floor. --strict treats every set as gating (used to see it fail first).
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import * as engine from '../src/engine/index.mjs';
import { cases, E1_KEY } from './cases.mjs';
import { selfTest } from './exact.mjs';

const strict = process.argv.includes('--strict');
const root = new URL('..', import.meta.url);
const seed = JSON.parse(readFileSync(new URL('data/seed.json', root)));
const floors = JSON.parse(readFileSync(new URL('evals/floors.json', root)));
// The decision date comes from the seed, never the clock (spec section 11). Cases read it as rfq.today.
seed.rfq.today = seed.today;

// Harness self-checks (audit slice-1 N1, N2). A failure here fails the gate.
const harnessChecks = [];
const check = (name, fn) => { try { fn(); harnessChecks.push([name, null]); } catch (err) { harnessChecks.push([name, String(err.message ?? err).split('\n')[0]]); } };
check('every case belongs to a set in evals/floors.json', () => { const bad = cases.filter((c) => !Object.hasOwn(floors, c.set) || c.set.startsWith('_')); if (bad.length) throw new Error(`unknown set on ${bad.map((c) => c.id).join(', ')}`); });
check('evals/exact.mjs selfTest against the E1 hand calcs', () => selfTest(structuredClone(seed)));
check('data/answer-key.json matches the E1 literals in evals/cases.mjs', () => {
  const key = JSON.parse(readFileSync(new URL('data/answer-key.json', root))).seeded;
  for (const [id, k] of Object.entries(E1_KEY)) {
    const x = key[id];
    if (!x || x.orderQty !== k.qty || x.totalLanded !== k.total || x.unitLanded !== k.unit || (x.memo ?? 0) !== (k.memo ?? 0)) throw new Error(`answer key differs for ${id}`);
    for (const [line, cents] of Object.entries(k.lines)) if (x.lines[line] !== cents) throw new Error(`answer key differs for ${id} ${line}`);
  }
});

const results = cases.map((c) => {
  try { c.run(engine, structuredClone(seed)); return { ...c, pass: true }; }
  catch (err) { return { ...c, pass: false, why: String(err.message ?? err).split('\n')[0] }; }
});

const RED = '\x1b[31m', GREEN = '\x1b[32m', DIM = '\x1b[2m', OFF = '\x1b[0m';
let gateFails = 0;
const summary = {};
console.log(`\nEval harness ${strict ? '(strict: every set gating)' : ''}\n`);
console.log(`Decision date: ${seed.rfq.today} (from data/seed.json)`);
for (const [name, why] of harnessChecks) { if (why) gateFails++; console.log(`Harness check: ${why ? RED + 'FAIL' : GREEN + 'ok'}${OFF} ${name}${why ? ` ${DIM}${why}${OFF}` : ''}`); }
console.log('');
console.log('Set  Name            Passed  Floor  Baseline  Gating  Status');
for (const [set, f] of Object.entries(floors).filter(([k]) => !k.startsWith('_'))) {
  const rs = results.filter((r) => r.set === set); const passed = rs.filter((r) => r.pass).length;
  const gating = strict || f.gating; const green = passed >= f.floor;
  if (gating && !green) gateFails++;
  summary[set] = { passed, total: rs.length, floor: f.floor };
  console.log(`${set.padEnd(5)}${f.name.padEnd(16)}${`${passed}/${rs.length}`.padEnd(8)}${String(f.floor).padEnd(7)}${String(f.baseline).padEnd(10)}${(gating ? 'yes' : 'no').padEnd(8)}${green ? GREEN + 'GREEN' : RED + 'RED'}${OFF}`);
}
const failing = results.filter((r) => !r.pass);
if (failing.length) {
  console.log(`\nFailing cases (${failing.length}):`);
  for (const r of failing) console.log(`  ${RED}x${OFF} ${r.id} ${r.title} ${DIM}${r.why}${OFF}`);
}

let commit = 'uncommitted';
try { commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch {}
const out = new URL('evals/results/', root); if (!existsSync(out)) mkdirSync(out, { recursive: true });
writeFileSync(new URL('latest.json', out), JSON.stringify({ date: new Date().toISOString(), commit, strict, summary, results: results.map(({ run, ...r }) => r) }, null, 2));
const hist = new URL('history.csv', out);
const header = 'date,commit,strict,' + Object.keys(summary).join(',');
// A new set changes the columns; write the new header before the row so old and new rows both line up (reliability slice-3 M1).
if (!existsSync(hist)) writeFileSync(hist, header + '\n');
else if (readFileSync(hist, 'utf8').split('\n').filter((l) => l.startsWith('date,')).at(-1) !== header) appendFileSync(hist, header + '\n');
appendFileSync(hist, [new Date().toISOString(), commit, strict, ...Object.values(summary).map((s) => `${s.passed}/${s.total}`)].join(',') + '\n');

console.log(`\nGate: ${gateFails ? RED + 'FAIL' : GREEN + 'PASS'}${OFF} (${gateFails} gating set(s) below floor)\n`);
process.exit(gateFails ? 1 : 0);
