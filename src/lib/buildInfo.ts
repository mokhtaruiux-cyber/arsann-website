import { execFileSync } from 'node:child_process';

/** Commit SHA of this build, for the deployment check (ARS-001). Server-only: read while the static HTML is generated, never shipped in client JS.
 *  CI sets GITHUB_SHA; local builds ask git; 'unknown' when neither is available. */
function readSha(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'unknown'; }
}
export const BUILD_SHA = readSha();
