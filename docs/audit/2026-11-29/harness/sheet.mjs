import { chromium } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
const [out, w, ...files] = process.argv.slice(2);
const html = `<body style="margin:0;background:#111;display:flex;flex-wrap:wrap;gap:4px;width:${4 * (+w + 4)}px;font:12px sans-serif;color:#ccc">${files.map(f => `<figure style="margin:0;width:${w}px"><img style="width:${w}px;display:block" src="data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}"><figcaption>${path.basename(path.dirname(f))}/${path.basename(f)}</figcaption></figure>`).join('')}</body>`;
const b = await chromium.launch({ channel: 'chrome', headless: true }); const p = await b.newPage({ viewport: { width: 4 * (+w + 4), height: 400 } }); await p.setContent(html); await p.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 70 }); await b.close();
