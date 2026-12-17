// ARS-175 (master plan §47.10): the beta's summary across devices and scenes, from the collector's records (scripts/beta/collector.mjs
// JSON lines, or a CSV exported from the Google Sheet of deploy/beta/collector.gs, whose "json" column holds each record).
//   node scripts/beta/report.mjs <visits.jsonl|.csv> [<feedback.jsonl|.csv>] [--out report.md]
// Each visit is counted once (its last record). Page FPS is the browser's animation frames while visible, not film frames.
import fs from 'node:fs';

const argv = process.argv.slice(2), oi = argv.indexOf('--out'), out = oi >= 0 ? argv.splice(oi, 2)[1] : null;
const [visitsFile, feedbackFile] = argv;
if (!visitsFile) { console.error('usage: report.mjs <visits.jsonl|.csv> [<feedback.jsonl|.csv>] [--out report.md]'); process.exit(1); }

function readRecords(file) {
  const text = fs.readFileSync(file, 'utf8');
  if (!file.endsWith('.csv')) return text.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  // CSV with a header row and a "json" column (quotes doubled inside quoted fields)
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c; }
  if (f || row.length) { row.push(f); rows.push(row); }
  const col = rows[0].indexOf('json'); if (col < 0) throw new Error(`${file}: no "json" column`);
  return rows.slice(1).map(r => { try { return JSON.parse(r[col]); } catch { return null; } }).filter(Boolean);
}

// the collectors accept any record of the right kind from anyone, so a malformed one is left out (and counted) rather than stopping the report
const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const list = x => Array.isArray(x) ? x : [];
const last = new Map(); let skipped = 0;
for (const r of readRecords(visitsFile)) {
  if (r?.kind !== 'visit') continue;
  if (!obj(r.env) || typeof r.visit !== 'string') { skipped++; continue; }
  r.scenes = Object.fromEntries(Object.entries(obj(r.scenes) ? r.scenes : {}).filter(([, s]) => obj(s)));
  r.notes = list(r.notes).filter(obj); r.failed = list(r.failed);
  if (!last.has(r.visit) || last.get(r.visit).seq < r.seq) last.set(r.visit, r);
}
const V = [...last.values()];
const q = (a, p) => { const s = a.filter(x => x != null && !Number.isNaN(x)).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const pct = (n, d) => d ? `${Math.round(100 * n / d)} %` : '—';
const f1 = x => x == null ? '—' : (+x).toFixed(1);
const count = (arr, key) => { const m = new Map(); for (const x of arr) { const k = key(x); m.set(k, (m.get(k) ?? 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1]); };
const L = [];
const table = (head, rows) => { L.push(`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map(r => `| ${r.join(' | ')} |`), ''); };
const fps = s => s && s.ms > 0 ? s.frames / (s.ms / 1000) : null;
const slow = s => s && s.frames ? 100 * s.slow50 / s.frames : null;
const cfg = v => v.config?.c ?? '?';
const group = v => `${v.env.os}${v.env.osMajor ? ' ' + v.env.osMajor : ''} · ${v.env.browser}${v.env.browserMajor ? ' ' + v.env.browserMajor : ''} · ${v.env.phone ? 'phone' : 'desktop/tablet'} · ${v.config?.tier ?? '?'}`;
const mb = v => { const n = v.net ?? {}; return (['film', 'stills', 'models', 'code', 'other'].reduce((a, k) => a + (n[k] ?? 0), 0)) / 1024; };

L.push(`# ARSANN beta: technical summary`, '', `${V.length} visits (each counted once), from ${visitsFile}${skipped ? ` (${skipped} malformed records left out)` : ''}. Generated ${new Date().toISOString().slice(0, 16)}Z.`, '');
L.push('## Visits');
table(['Configuration', 'Visits', 'Completed the journey', 'WebGL lost', 'Went on after a loss', 'Static page'], count(V, cfg).map(([c, n]) => { const g = V.filter(v => cfg(v) === c), lost = g.filter(v => v.gl?.lost);
  return [c, n, pct(g.filter(v => v.completed).length, n), lost.length, `${lost.filter(v => v.gl.afterLoss?.length).length} of ${lost.length}`, g.filter(v => v.gl?.staticPage).length]; }));
table(['Device group (OS · browser · kind · tier)', 'Visits', 'Configurations', 'Page FPS (median of scenes)', 'Frames > 50 ms', 'Completed', 'Losses'], count(V, group).map(([k, n]) => {
  const g = V.filter(v => group(v) === k), sc = g.flatMap(v => Object.values(v.scenes ?? {}));
  return [k, n, count(g, cfg).map(([c, m]) => `${c} ${m}`).join(', '), f1(q(sc.map(fps), 0.5)), `${f1(q(sc.map(slow), 0.5))} %`, pct(g.filter(v => v.completed).length, n), g.reduce((a, v) => a + (v.gl?.lost ?? 0), 0)]; }));
table(['Language', 'Visits'], count(V, v => v.lang));
table(['Codec decoded', 'Visits'], count(V, v => v.config?.codec ?? 'none / not checked'));

L.push('## Scenes', '', 'Per scene and configuration: visits that reached it, page FPS (median, p10), share of frames slower than 50 ms (median), visits held at its gate and the longest hold.', '');
const ids = [...new Set(V.flatMap(v => Object.entries(v.scenes ?? {}).map(([id, s]) => `${String(s.n).padStart(2, '0')} ${id}`)))].sort();
const rows = [];
for (const key of ids) { const id = key.slice(3);
  for (const [c] of count(V, cfg)) { const g = V.filter(v => cfg(v) === c && v.scenes?.[id]); if (!g.length) continue; const s = g.map(v => v.scenes[id]);
    rows.push([key, c, g.length, f1(q(s.map(fps), 0.5)), f1(q(s.map(fps), 0.1)), `${f1(q(s.map(slow), 0.5))} %`, s.filter(x => x.holds).length, `${(Math.max(0, ...s.map(x => x.holdMs)) / 1000).toFixed(1)} s`]); } }
table(['Scene', 'Config', 'Visits', 'FPS median', 'FPS p10', 'Frames > 50 ms', 'Held', 'Longest hold'], rows);
table(['Last scene reached', 'Visits'], count(V, v => v.last ? `${String(v.lastN).padStart(2, '0')} ${v.last}` : '—').sort((a, b) => a[0] < b[0] ? -1 : 1));

L.push('## Errors and recovery');
table(['Event', 'Visits', 'Times'], count(V.flatMap(v => [...new Set((v.notes ?? []).map(n => n.kind))]), k => k).map(([k, n]) => [k, n, V.reduce((a, v) => a + (v.notes ?? []).filter(x => x.kind === k).length, 0)]));
const fails = count(V.flatMap(v => v.failed ?? []), x => x); if (fails.length) table(['Resource that failed to load', 'Times'], fails.slice(0, 20));
table(['Details (first 15)', 'Visit config'], V.flatMap(v => (v.notes ?? []).filter(n => n.d).map(n => [`${n.kind}: ${String(n.d).replace(/\|/g, '/')}`, cfg(v)])).slice(0, 15));

L.push('## Network and Web Vitals');
table(['Configuration', 'Transfer median', 'p90', 'Films median', 'Stills', 'Models', 'Code', 'Failed requests'], count(V, cfg).map(([c]) => { const g = V.filter(v => cfg(v) === c), k = n => f1(q(g.map(v => (v.net?.[n] ?? 0) / 1024), 0.5));
  return [c, `${f1(q(g.map(mb), 0.5))} MB`, `${f1(q(g.map(mb), 0.9))} MB`, k('film'), k('stills'), k('models'), k('code'), g.reduce((a, v) => a + (v.net?.failed ?? 0), 0)]; }));
table(['Kind', 'Visits', 'LCP median', 'FCP median', 'TTFB median', 'CLS median', 'INP median', 'INP p75'], count(V, v => v.env.phone ? 'phone' : 'desktop/tablet').map(([k, n]) => { const g = V.filter(v => (v.env.phone ? 'phone' : 'desktop/tablet') === k), m = (x, p = 0.5) => q(g.map(v => v.vitals?.[x]), p);
  return [k, n, `${m('lcp') ?? '—'} ms`, `${m('fcp') ?? '—'} ms`, `${m('ttfb') ?? '—'} ms`, m('cls') ?? '—', `${m('inp') ?? '—'} ms`, `${m('inp', 0.75) ?? '—'} ms`]; }));

if (feedbackFile) {
  const F = readRecords(feedbackFile).filter(r => r?.kind === 'feedback'), A = F.map(r => obj(r.answers) ? r.answers : {});
  L.push('## Questionnaire', '', `${F.length} answers.`, '');
  const qs = [['opened', 'Opened successfully'], ['smooth', 'Scrolling smooth'], ['froze', 'A scene froze or took too long'], ['consistent', 'Visually consistent'], ['wrong', 'Something looked wrong'],
    ['hot', 'Device too hot'], ['completed', 'Completed the journey'], ['scrollAmount', 'Scrolling per scene'], ['control', 'Camera under control'], ['reading', 'Messages readable'],
    ['soundStops', 'Sound stopped unexpectedly'], ['paused', 'Alive when paused'], ['length', 'Journey length'], ['navEasy', 'Navigation and language easy'], ['network', 'Network'], ['browser', 'Browser']];
  table(['Question', 'Answers'], qs.map(([k, t]) => [t, count(A, a => a[k] || '(none)').map(([v, n]) => `${v} ${n}`).join(', ')]));
  const r = A.map(a => +a.rating).filter(x => x > 0); L.push(`Overall rating: ${r.length ? (r.reduce((a, b) => a + b, 0) / r.length).toFixed(2) : '—'} of 5 (${r.length} rated).`, '');
  table(['Device', 'Rating', 'Froze where', 'What looked wrong', 'Stopped at', 'Comments'], A.map(a => [a.device || '—', a.rating || '—', a.frozeWhere || '', a.wrongWhat || '', a.stoppedAt || '', String(a.comments || '').slice(0, 200)].map(x => String(x).replace(/[|\n]/g, ' '))));
}
const md = L.join('\n'); if (out) { fs.writeFileSync(out, md); console.log(`wrote ${out}`); } else console.log(md);
