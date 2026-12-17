// ARS-175 (master plan §47.10): a minimal collector for the beta's anonymous measurements and questionnaire (lib/beta/telemetry.ts,
// deploy/beta/feedback). For local tests, or behind any HTTPS front (a small VM, a container): it appends each record as one JSON line,
// with the time it arrived (to the hour), and stores nothing about the sender: no IP address, no headers, no cookies.
//   node scripts/beta/collector.mjs [port=3390] [dir=beta-data]
//   POST /  (text/plain JSON, at most 64 KB): kind "visit" -> <dir>/visits.jsonl, kind "feedback" -> <dir>/feedback.jsonl
// Report: node scripts/beta/report.mjs <dir>/visits.jsonl [<dir>/feedback.jsonl]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const port = +(process.argv[2] ?? 3390), dir = process.argv[3] ?? 'beta-data';
fs.mkdirSync(dir, { recursive: true });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  if (req.method !== 'POST') { res.writeHead(405, cors); res.end(); return; }
  let body = '', size = 0;
  req.on('data', c => { size += c.length; if (size > 65536) { res.writeHead(413, cors); res.end(); req.destroy(); return; } body += c; });
  req.on('end', () => {
    let rec; try { rec = JSON.parse(body); } catch { res.writeHead(400, cors); res.end(); return; }
    const kind = rec?.kind === 'feedback' ? 'feedback' : rec?.kind === 'visit' ? 'visits' : null;
    if (!kind || rec.v !== 1) { res.writeHead(400, cors); res.end(); return; }
    fs.appendFileSync(path.join(dir, `${kind}.jsonl`), JSON.stringify({ received: new Date().toISOString().slice(0, 13), ...rec }) + '\n');
    res.writeHead(204, cors); res.end();
  });
}).listen(port, () => console.log(`beta collector on :${port}, writing ${path.resolve(dir)}`));
