// Tiny static server for local preview: node scripts/serve.mjs, then open http://localhost:5173
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
// Headers come from vercel.json, so the local preview and the deploy use one source (reliability slice-6 R12).
const headers = Object.fromEntries(JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8')).headers[0].headers.map((h) => [h.key, h.value]));
const root = new URL('../public/', import.meta.url).pathname; // serve only public/, the same tree Vercel serves
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml' };
createServer(async (req, res) => {
  let path; try { path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, ''); } catch { res.writeHead(400); res.end('bad request'); return; } // a malformed %-escape must not stop the server
  if (path === '/') path = '/index.html';
  try { const body = await readFile(join(root, path)); res.writeHead(200, { ...headers, 'content-type': types[extname(path)] ?? 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404, headers); res.end('not found'); }
}).listen(5173, () => console.log('http://localhost:5173'));
