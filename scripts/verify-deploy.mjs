// Is the live site running the commit we think it is? (ARS-001)
// Usage: node scripts/verify-deploy.mjs [siteUrl] [gitRef]
//   defaults: https://mokhtaruiux-cyber.github.io/arsann-website/  origin/main
// Exit code 0 = match, 1 = mismatch, 2 = could not determine.
import { execFileSync } from 'node:child_process';
const site = (process.argv[2] ?? 'https://mokhtaruiux-cyber.github.io/arsann-website/').replace(/\/?$/, '/');
const ref = process.argv[3] ?? 'origin/main';
const run = (cmd, args) => { try { return execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };
const expected = run('git', ['rev-parse', ref]);
const bust = `?t=${Date.now()}`;
let version = null, meta = null;
try { const r = await fetch(new URL('version.json' + bust, site)); if (r.ok) version = await r.json(); } catch { /* offline */ }
try { const html = await (await fetch(new URL('en/' + bust, site))).text(); meta = html.match(/<meta name="arsann-build" content="([0-9a-f]{7,40}|unknown)"/)?.[1] ?? null; } catch { /* offline */ }
let deployedSha = version?.sha ?? meta ?? null, source = version ? 'version.json' : meta ? 'html meta' : null;
if (!deployedSha) { // sites built before the build-info mechanism: ask GitHub's deployment record instead
  const m = site.match(/^https:\/\/([^.]+)\.github\.io\/([^/]+)\//);
  const out = m && run('gh', ['api', `repos/${m[1]}/${m[2]}/deployments?environment=github-pages&per_page=1`, '--jq', '.[0].sha']);
  if (out) { deployedSha = out; source = 'GitHub deployments API (site has no build info yet)'; }
}
console.log(JSON.stringify({ site, deployedSha, source, metaSha: meta, versionJson: version, expectedRef: ref, expectedSha: expected }, null, 2));
if (!deployedSha || !expected) { console.log('RESULT: UNKNOWN'); process.exit(2); }
const match = deployedSha === expected;
console.log(`RESULT: ${match ? 'MATCH' : 'MISMATCH'} (live ${deployedSha.slice(0, 7)} vs ${ref} ${expected.slice(0, 7)})`);
process.exit(match ? 0 : 1);
