// Run against a production build: BASE=http://localhost:3100 node scripts/loader_qa.mjs
// Repeat against the static export, including its basePath in BASE.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const base = (process.env.BASE ?? 'http://localhost:3100').replace(/\/$/, '');
const later = /\/(?:models\/scene0[2-5]\/|textures\/scene0[2-5]\/|images\/scene0[2-5]\/|frames\/car\/|data\/scene0[2-5])/;
const profiles = [
  { name: 'Slow 4G', latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 },
  { name: 'Fast 3G', latency: 300, downloadThroughput: 187_500, uploadThroughput: 93_750 },
];
const browser = await chromium.launch({ channel: 'chrome', headless: process.env.HEADLESS === '1', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const results = [];
try {
  for (const profile of profiles) for (const [width, height] of [[390, 844], [1440, 900]]) for (const lang of ['en', 'ar']) {
    const mobile = width === 390;
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const errors = [], requests = new Map(), transfers = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: profile.latency, downloadThroughput: profile.downloadThroughput, uploadThroughput: profile.uploadThroughput, connectionType: profile.name === 'Fast 3G' ? 'cellular3g' : 'cellular4g' });
    let clockOffset = 0;
    cdp.on('Network.requestWillBeSent', e => {
      clockOffset = e.wallTime * 1000 - e.timestamp * 1000;
      requests.set(e.requestId, { url: e.request.url, start: e.wallTime * 1000 });
    });
    cdp.on('Network.dataReceived', e => transfers.push({ id: e.requestId, at: e.timestamp * 1000 + clockOffset, bytes: e.encodedDataLength }));
    await page.addInitScript(() => {
      window.__loaderQA = { appeared: false, uncovered: false, loadedSVG: false };
      let overlay, player;
      const inspect = () => {
        const node = document.querySelector('.arsann-loader');
        if (node) {
          if (!overlay) {
            overlay = node;
            player = node.querySelector('.arsann-loader-player');
            window.__loaderQA.appeared = true;
            window.__loaderQA.appearedAt = performance.now();
            window.__loaderQA.player = player;
          }
          if (player?.querySelector('svg mask')) window.__loaderQA.loadedSVG = true;
          if (node.dataset.fading === 'true' && window.__loaderQA.fadeAt === undefined) {
            window.__loaderQA.fadeAt = performance.now();
            window.__loaderQA.readyAtFade = window.__recon?.ready === true;
          }
          if (node.dataset.fading !== 'true') {
            const rect = node.getBoundingClientRect(), style = getComputedStyle(node);
            if (performance.getEntriesByName('first-contentful-paint').length && (rect.width < innerWidth || rect.height < innerHeight || Number(style.opacity) !== 1 || style.visibility === 'hidden' || style.backgroundColor !== 'rgb(30, 30, 20)' || !node.contains(document.elementFromPoint(1, 1)) || !node.contains(document.elementFromPoint(innerWidth - 2, innerHeight - 2)))) window.__loaderQA.uncovered = true;
          }
        } else if (overlay && window.__loaderQA.removedAt === undefined) {
          window.__loaderQA.removedAt = performance.now();
          window.__loaderQA.readyAtRemoval = window.__recon?.ready === true;
        }
        requestAnimationFrame(inspect);
      };
      requestAnimationFrame(inspect);
    });
    try {
      const response = await page.goto(base + '/' + lang, { waitUntil: 'commit', timeout: 60_000 });
      const html = await response.text();
      assert(html.includes('class="arsann-loader"') && html.includes('class="arsann-loader-ghost"'), 'SSR overlay and ghost logo');
      await page.locator('.arsann-loader').waitFor({ state: 'hidden', timeout: 90_000 });
      await page.waitForFunction(() => window.__loaderQA.removedAt !== undefined, null, { timeout: 5_000 });
      await page.waitForTimeout(250);
      const state = await page.evaluate(() => {
        const { player, ...data } = window.__loaderQA;
        return { ...data, origin: performance.timeOrigin, playerEmptied: player?.childElementCount === 0, fallback: document.querySelector('[data-fallback]')?.getAttribute('data-fallback') ?? null };
      });
      const cutoff = state.origin + state.removedAt;
      const before = [...requests.values()].filter(r => r.start <= cutoff);
      const early = before.filter(r => later.test(r.url));
      const received = transfers.filter(t => t.at <= cutoff);
      const earthBytes = received.filter(t => /\/(?:models\/scene01|textures\/scene01|posters\/s01_|data\/camera_path|basis\/)/.test(requests.get(t.id)?.url ?? '')).reduce((n, t) => n + t.bytes, 0);
      const laterBytes = received.filter(t => later.test(requests.get(t.id)?.url ?? '')).reduce((n, t) => n + t.bytes, 0);
      const totalBytes = received.reduce((n, t) => n + t.bytes, 0);
      const row = { profile: profile.name, viewport: width + 'x' + height, lang, ...state, requestsBeforeDismissal: before.length, totalBytes, earthBytes, laterBytes, laterRequestsBeforeDismissal: early.map(r => r.url), errors };
      results.push(row);
      console.log(JSON.stringify(row));
      assert(state.appeared && !state.uncovered && state.readyAtFade && state.readyAtRemoval && state.loadedSVG && state.playerEmptied, 'Loader lifecycle/mask/cleanup');
      assert(state.fadeAt - state.appearedAt >= 850, 'Minimum visibility');
      assert.equal(early.length, 0, 'No later scene requests before dismissal');
      assert.equal(laterBytes, 0, 'No later-scene bytes before dismissal');
      assert.equal(before.filter(r => r.url.includes('/brand/arsann-loader.json')).length, 0, 'Inline animation data');
      assert.equal(errors.length, 0, 'No browser errors');
    } catch (error) {
      results.push({ profile: profile.name, viewport: width + 'x' + height, lang, failure: error.message });
      console.error(error.message);
    } finally { await context.close(); }
  }
} finally {
  await browser.close();
  console.log(JSON.stringify(results, null, 2));
}
if (results.some(r => r.failure)) process.exitCode = 1;
