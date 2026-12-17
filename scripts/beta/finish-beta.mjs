// ARS-175 (master plan §47.10): turns a static build into the controlled beta site: the questionnaire at <out>/feedback/ (deploy/beta/feedback,
// with the collector's URL written in) and a robots.txt that keeps the beta out of search engines. The cinematic site itself is the build as
// made (it measures only if built with NEXT_PUBLIC_BETA_METRICS). Used by the beta repository's workflow (deploy/beta/beta-pages.yml) and by
// local beta builds (scripts/perf/build.sh BETA=<collector URL>).
//   node scripts/beta/finish-beta.mjs <outDir> <collector URL>
import fs from 'node:fs'; import path from 'node:path';

const [out, collector] = process.argv.slice(2);
if (!out || !collector || !/^https?:\/\//.test(collector)) { console.error('usage: finish-beta.mjs <outDir> <collector URL (http/https)>'); process.exit(1); }
const here = path.dirname(new URL(import.meta.url).pathname), src = path.join(here, '..', '..', 'deploy', 'beta', 'feedback', 'index.html');
const html = fs.readFileSync(src, 'utf8');
if (!html.includes("'__COLLECTOR__'")) throw new Error('feedback page: no __COLLECTOR__ placeholder');
fs.mkdirSync(path.join(out, 'feedback'), { recursive: true });
fs.writeFileSync(path.join(out, 'feedback', 'index.html'), html.replace("'__COLLECTOR__'", JSON.stringify(collector).replace(/"/g, "'")));
fs.writeFileSync(path.join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
console.log(`beta: questionnaire at ${path.join(out, 'feedback')}/ (collector ${collector}), robots.txt disallows indexing`);
