// Eval harness. One command, no network. Prints every set RED or GREEN with floor and baseline.
// Exit 1 if any gating set is below its floor. --strict treats every set as gating (used to see it fail first).
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import * as engine from '../src/engine/index.mjs';
import { cases, E1_KEY } from './cases.mjs';
import { selfTest } from './exact.mjs';
import { stale } from '../scripts/stage-public.mjs';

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
check('public/engine/index.js and public/seed.js equal src/engine and data/seed.json (run node scripts/stage-public.mjs)', () => { const s = stale(); if (s.length) throw new Error(`stale: ${s.join(', ')}`); });
check('gatingCases name real cases of their set, only on a set with gating false', () => {
  for (const [set, f] of Object.entries(floors)) for (const id of f.gatingCases ?? []) {
    if (f.gating) throw new Error(`${set} gates as a whole; gatingCases is redundant`);
    if (!cases.some((c) => c.id === id && c.set === set)) throw new Error(`${id} is not a case of ${set}`);
  }
});
// Security headers (spec section 11, slice 6; reliability slice-6 item 5.3). The values are typed here, not read from the code under test.
check('vercel.json sets the slice 6 security headers, serve.mjs uses them, index.html has no inline script or style', () => {
  const want = { 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' };
  const v = JSON.parse(readFileSync(new URL('vercel.json', root), 'utf8'));
  if (v.headers?.length !== 1 || v.headers[0].source !== '/(.*)') throw new Error('vercel.json needs one header block for /(.*)');
  const got = Object.fromEntries(v.headers[0].headers.map((h) => [h.key, h.value]));
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error('vercel.json header values differ from the approved ones');
  if (/unsafe-inline|unsafe-eval|\*|data:|blob:/.test(want['Content-Security-Policy'] + got['Content-Security-Policy'])) throw new Error('CSP allows inline, eval, a wildcard, data: or blob:');
  if (!readFileSync(new URL('scripts/serve.mjs', root), 'utf8').includes('vercel.json')) throw new Error('scripts/serve.mjs does not read vercel.json');
  // QA 2026-12-19: the deploy uploads public/ only, so the headers reach Vercel only if vercel.json is copied in first.
  const gate = readFileSync(new URL('.github/workflows/gate.yml', root), 'utf8'); // security delta LOW-6: a commented-out line must not pass
  if (!/^ {10}cp vercel\.json public\/vercel\.json\b/m.test(gate) || gate.indexOf('cp vercel.json public/vercel.json') > gate.indexOf('vercel@69.5.0 deploy')) throw new Error('gate.yml must copy vercel.json into public/ before deploying');
  const html = readFileSync(new URL('public/index.html', root), 'utf8');
  if (/<script(?![^>]*\ssrc=)[^>]*>|<style|\sstyle=/.test(html)) throw new Error('index.html has an inline script or style');
});
check('evals/exact.mjs selfTest against the E1 hand calcs', () => selfTest(structuredClone(seed)));
check('data/answer-key.json matches the E1 literals in evals/cases.mjs', () => {
  const key = JSON.parse(readFileSync(new URL('data/answer-key.json', root))).seeded;
  for (const [id, k] of Object.entries(E1_KEY)) {
    const x = key[id];
    if (!x || x.orderQty !== k.qty || x.totalLanded !== k.total || x.unitLanded !== k.unit || (x.memo ?? 0) !== (k.memo ?? 0)) throw new Error(`answer key differs for ${id}`);
    for (const [line, cents] of Object.entries(k.lines)) if (x.lines[line] !== cents) throw new Error(`answer key differs for ${id} ${line}`);
  }
});

const runCase = (c, eng) => {
  try { c.run(eng, structuredClone(seed)); return { pass: true }; }
  catch (err) { return { pass: false, why: String(err.message ?? err).split('\n')[0] }; }
};

// Two paths (spec section 11, slice 4 rules): E1 to E4 run on the engine and again with compare() going through runPipeline.
// The adapter also runs compare() on the same arguments and records any output that differs byte for byte.
const TWO_PATH = new Set(['E1', 'E2', 'E3', 'E4']);
const AT = '2026-12-21T09:00:00Z'; // fixed text, never the clock
let calls = 0, current = '';
const divergences = [];
const piped = Object.freeze({ ...engine, compare: (rfq, quotes, assumptions) => {
  calls++;
  let direct, directErr;
  try { direct = engine.compare(rfq, quotes, assumptions); } catch (err) { directErr = err; }
  let r;
  try { r = engine.runPipeline(rfq, quotes, assumptions, { ledger: engine.createLedger(), at: AT }); }
  catch (err) { if (!directErr || err.name !== directErr.name || err.code !== directErr.code) divergences.push(`${current}: pipeline threw ${err.code ?? err.name}, compare() ${directErr ? `threw ${directErr.code ?? directErr.name}` : 'returned'}`); throw err; }
  if (directErr) { divergences.push(`${current}: compare() threw ${directErr.code ?? directErr.name}, pipeline returned`); throw directErr; }
  if (r.halted) throw new Error(`pipeline halted at ${r.stage}: ${r.reasonCode}`);
  if (JSON.stringify(r.output) !== JSON.stringify(direct) || engine.sha256Hex(engine.canonicalJson(r.output)) !== engine.sha256Hex(engine.canonicalJson(direct))) divergences.push(`${current}: output differs`);
  return r.output;
} });

const results = cases.map((c) => {
  const d = runCase(c, engine);
  if (!TWO_PATH.has(c.set)) return { ...c, ...d, directPass: d.pass };
  current = c.id; calls = 0;
  const p = runCase(c, piped);
  return { ...c, pass: d.pass && p.pass, why: d.why ?? p.why, directPass: d.pass, pipelinePass: p.pass, pipelineWhy: p.why, reachedPipeline: calls > 0 };
});
const twoPath = results.filter((r) => TWO_PATH.has(r.set));
const notReached = twoPath.filter((r) => !r.reachedPipeline);
check('every E1 to E4 case gives the same result on both paths', () => { const bad = twoPath.filter((r) => r.directPass !== r.pipelinePass); if (bad.length) throw new Error(`paths differ on ${bad.map((r) => r.id).join(', ')}`); });
check('pipeline output equals compare() output byte for byte', () => { if (divergences.length) throw new Error(divergences.slice(0, 3).join('; ')); });

const RED = '\x1b[31m', GREEN = '\x1b[32m', DIM = '\x1b[2m', OFF = '\x1b[0m';
let gateFails = 0;
const caseLines = [];
const summary = {};
console.log(`\nEval harness ${strict ? '(strict: every set gating)' : ''}\n`);
console.log(`Decision date: ${seed.rfq.today} (from data/seed.json)`);
for (const [name, why] of harnessChecks) { if (why) gateFails++; console.log(`Harness check: ${why ? RED + 'FAIL' : GREEN + 'ok'}${OFF} ${name}${why ? ` ${DIM}${why}${OFF}` : ''}`); }
console.log('');
console.log('Set  Name            Direct  Pipeline  Floor  Baseline  Gating  Status');
for (const [set, f] of Object.entries(floors).filter(([k]) => !k.startsWith('_'))) {
  const rs = results.filter((r) => r.set === set);
  const direct = rs.filter((r) => r.directPass).length;
  const pipeline = TWO_PATH.has(set) ? rs.filter((r) => r.pipelinePass).length : null;
  const passed = Math.min(direct, pipeline ?? direct); // floors apply to both paths; history keeps the lower score
  const gating = strict || f.gating; const green = passed >= f.floor;
  if (gating && !green) gateFails++;
  // Case-level gating (spec section 11, slice 5 floor option b): each listed case fails the gate on its own.
  const caseGates = gating ? [] : (f.gatingCases ?? []).map((id) => [id, rs.find((r) => r.id === id)?.pass === true]);
  for (const [, ok] of caseGates) if (!ok) gateFails++;
  summary[set] = { passed, total: rs.length, floor: f.floor, direct, pipeline, ...(caseGates.length ? { gatingCases: Object.fromEntries(caseGates) } : {}) };
  const gatingCol = gating ? 'yes' : caseGates.length ? `${caseGates.length} cases` : 'no';
  console.log(`${set.padEnd(5)}${f.name.padEnd(16)}${`${direct}/${rs.length}`.padEnd(8)}${(pipeline === null ? '-' : `${pipeline}/${rs.length}`).padEnd(10)}${String(f.floor).padEnd(7)}${String(f.baseline).padEnd(10)}${gatingCol.padEnd(8)}${green ? GREEN + 'GREEN' : RED + 'RED'}${OFF}`);
  if (caseGates.length) caseLines.push(`Case gating (${set}): ${caseGates.map(([id, ok]) => `${id} ${ok ? 'GREEN' : 'RED'}`).join(', ')}`);
}
for (const l of caseLines) console.log(l);
console.log(`\nCases that reached the pipeline: ${twoPath.length - notReached.length} of ${twoPath.length}${notReached.length ? ` (not reached: ${notReached.map((r) => r.id).join(', ')})` : ''}`);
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

console.log(`\nGate: ${gateFails ? RED + 'FAIL' : GREEN + 'PASS'}${OFF} (${gateFails} gating set(s) or case(s) below floor)\n`);
process.exit(gateFails ? 1 : 0);
