// Copy the engine and the seed into public/ so the page loads the tested code (spec section 11, slice 5).
// node scripts/stage-public.mjs writes the copies; --check exits 1 if a copy differs (the harness runs the same check).
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const want = {
  'public/engine/index.js': readFileSync(new URL('src/engine/index.mjs', root), 'utf8'),
  'public/seed.js': 'export default ' + readFileSync(new URL('data/seed.json', root), 'utf8'),
  'public/limits.txt': readFileSync(new URL('docs/LIMITS.md', root), 'utf8'), // same-site copy for the footer link (Lakshya, slice 8 audit F4)
};
export function stale() {
  return Object.entries(want).filter(([f, text]) => { try { return readFileSync(new URL(f, root), 'utf8') !== text; } catch { return true; } }).map(([f]) => f);
}
if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--check')) { const s = stale(); if (s.length) { console.error(`stale: ${s.join(', ')}`); process.exit(1); } }
  else for (const [f, text] of Object.entries(want)) writeFileSync(new URL(f, root), text);
}
