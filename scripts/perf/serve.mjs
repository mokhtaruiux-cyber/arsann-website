// Static server that mimics GitHub Pages for a static export: the site lives under a base path, text/GLB/WASM are gzipped,
// everything gets `Cache-Control: max-age=600`. Usage: node scripts/perf/serve.mjs <outDir> [port=3191] [base=/arsann-website]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const [dir = 'out', port = '3191', base = '/arsann-website'] = process.argv.slice(2);
const root = path.resolve(dir);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.otf': 'font/otf', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.bin': 'application/octet-stream' };
const GZIP = new Set(['.html', '.js', '.css', '.json', '.svg', '.glb', '.wasm', '.txt', '.otf', '.ttf']);
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x'); let p = decodeURIComponent(url.pathname);
  if (!p.startsWith(base + '/') && p !== base) { res.writeHead(404); return res.end('outside base'); }
  p = p.slice(base.length) || '/'; let file = path.join(root, p);
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404'); }
  const ext = path.extname(file).toLowerCase(); const headers = { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Cache-Control': 'max-age=600', 'Access-Control-Allow-Origin': '*' };
  const body = fs.readFileSync(file);
  if (GZIP.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) { const z = zlib.gzipSync(body, { level: 6 }); res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': z.length }); return res.end(z); }
  res.writeHead(200, { ...headers, 'Content-Length': body.length }); res.end(body);
}).listen(+port, () => console.log(`serving ${root} at http://localhost:${port}${base}/`));
