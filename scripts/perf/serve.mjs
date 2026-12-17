// Static server that mimics GitHub Pages for a static export: the site lives under a base path, text/GLB/WASM are gzipped,
// everything gets `Cache-Control: max-age=600`. Usage: node scripts/perf/serve.mjs <outDir> [port=3191] [base=/arsann-website]
// PERF_UPLOAD_DIR=<dir>: also accept Phase 0 diagnostics results (POST <base>/__perf, JSON, max 20 MB) and save them there (ARS-119).
// HTTPS_CERT=<cert.pem> HTTPS_KEY=<key.pem>: serve over HTTPS instead (ARS-163, master plan §46.15): a phone on the same Wi-Fi then gets a
// secure context, which the Scene 04 film needs (WebCodecs is https/localhost only), provided the phone trusts the certificate. No browser
// protection is turned off; over USB, `adb reverse` + http://localhost is a secure context already and needs none of this.
import http from 'node:http'; import https from 'node:https'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const [dir = 'out', port = '3191', base = '/arsann-website'] = process.argv.slice(2);
const root = path.resolve(dir);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.otf': 'font/otf', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.bin': 'application/octet-stream' };
const GZIP = new Set(['.html', '.js', '.css', '.json', '.svg', '.glb', '.wasm', '.txt', '.otf', '.ttf']);
const UPLOAD = process.env.PERF_UPLOAD_DIR ? path.resolve(process.env.PERF_UPLOAD_DIR) : null;
function upload(req, res, url) {
  const chunks = []; let size = 0;
  req.on('data', c => { size += c.length; if (size > 20e6) { res.writeHead(413); res.end(); req.destroy(); } else chunks.push(c); });
  req.on('end', () => {
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));   // must be JSON; nothing else is written
      const name = (url.searchParams.get('name') ?? 'device').replace(/[^a-z0-9-]+/gi, '-').slice(0, 40);
      const id = url.searchParams.get('id') ?? '';   // a run that saves as it goes overwrites its own file
      const file = /^[a-z0-9-_]{6,90}$/i.test(id) ? `${id}.json` : `${new Date().toISOString().replace(/[:.]/g, '-')}_${name}.json`;
      fs.mkdirSync(UPLOAD, { recursive: true }); fs.writeFileSync(path.join(UPLOAD, file), JSON.stringify(body, null, 1));
      console.log(`perf result saved: ${path.join(UPLOAD, file)}`);
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ file }));
    } catch { res.writeHead(400, { 'Content-Type': 'text/plain' }); res.end('bad json'); }
  });
}
const tls = process.env.HTTPS_CERT && process.env.HTTPS_KEY ? { cert: fs.readFileSync(process.env.HTTPS_CERT), key: fs.readFileSync(process.env.HTTPS_KEY) } : null;
const handler = (req, res) => {
  const url = new URL(req.url, 'http://x'); let p = decodeURIComponent(url.pathname);
  if (UPLOAD && req.method === 'POST' && p === base + '/__perf') return upload(req, res, url);
  if (!p.startsWith(base + '/') && p !== base) { res.writeHead(404); return res.end('outside base'); }
  p = p.slice(base.length) || '/'; let file = path.join(root, p);
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404'); }
  const ext = path.extname(file).toLowerCase(); const headers = { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Cache-Control': 'max-age=600', 'Access-Control-Allow-Origin': '*' };
  const body = fs.readFileSync(file);
  if (GZIP.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) { const z = zlib.gzipSync(body, { level: 6 }); res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': z.length }); return res.end(z); }
  res.writeHead(200, { ...headers, 'Content-Length': body.length }); res.end(body);
};
(tls ? https.createServer(tls, handler) : http.createServer(handler)).listen(+port, () => console.log(`serving ${root} at ${tls ? 'https' : 'http'}://localhost:${port}${base}/`));
