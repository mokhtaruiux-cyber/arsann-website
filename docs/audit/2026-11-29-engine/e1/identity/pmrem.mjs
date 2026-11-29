import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const mode of ['cold', 'prewarm', 'cold', 'prewarm']) { const p = await b.newPage(); await p.goto('http://localhost:3197/'); await p.waitForFunction(() => window.ready); console.log(mode, JSON.stringify(await p.evaluate(m => window.run(m), mode))); await p.close(); }
await b.close();
