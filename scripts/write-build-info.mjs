// Writes <outDir>/version.json after a static export, so anyone can see which commit is live (ARS-001).
// Usage: node scripts/write-build-info.mjs out
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const dir = process.argv[2] ?? 'out';
const git = (...a) => { try { return execFileSync('git', a, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };
const info = {
  sha: process.env.GITHUB_SHA ?? git('rev-parse', 'HEAD'),
  ref: process.env.GITHUB_REF_NAME ?? git('rev-parse', '--abbrev-ref', 'HEAD'),
  dirty: process.env.GITHUB_SHA ? false : (git('status', '--porcelain', '--untracked-files=no') ?? '') !== '',
  runId: process.env.GITHUB_RUN_ID ?? null,
  builtAt: new Date().toISOString(),
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? '',
};
writeFileSync(join(dir, 'version.json'), JSON.stringify(info, null, 2) + '\n');
console.log(`write-build-info: ${info.sha} (${info.ref}${info.dirty ? ', DIRTY' : ''})`);
