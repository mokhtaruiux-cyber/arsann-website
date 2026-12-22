#!/bin/zsh
# Build the static export exactly like CI and park it under a label, for side-by-side before/after measurement.
# Usage: scripts/perf/build.sh <label> [destRoot=$TMPDIR/arsann-builds]
# Serve:  node scripts/perf/serve.mjs <destRoot>/<label> <port>
set -e
label=$1; dest=${2:-${TMPDIR:-/tmp}/arsann-builds}
[ -n "$label" ] || { echo "usage: build.sh <label> [destRoot]"; exit 1; }
cd "$(dirname "$0")/../.."
rm -rf out
# STUDIO=1 compiles ARSANN Studio in (development inspector; never for benchmarks or production)
# PERF=1 compiles the Phase 0 diagnostics panel and switches in (ARS-119; open with ?hud=1; never for production)
# FILMS=1 (ARS-173, master plan §47.7) makes a build that shows films: the automatic A/B/C choice on (NEXT_PUBLIC_ARSANN_FILMS), and the
# build stops if any catalogued film is missing or does not match its manifest (stage --require). Without it the choice is off, as published.
# MATERIALS=1 (ARS-199) keeps public/materials (npm run materials) in the export. The look is on by default since ARS-205; production gets
# the files from a versioned package (owner 2026-12-22: scripts/materials/package.mjs, materials-web.json, `npm run build`'s prebuild step on
# GitHub Actions), so a release candidate is built with MATERIALS=1. Without them the site keeps the look before
# BASE=/arsann-beta (ARS-175) builds for another base path (default /arsann-website; serve with: serve.mjs <dir> <port> <base>)
# BETA=<collector URL> (ARS-175, master plan §47.10) makes the controlled beta: the anonymous measurements on (NEXT_PUBLIC_BETA_METRICS),
# the questionnaire at <base>/feedback/ and a robots.txt that keeps it out of search engines (scripts/beta/finish-beta.mjs)
base=${BASE:-/arsann-website}
EXPORT=1 NEXT_PUBLIC_BASE_PATH=$base NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_STUDIO=${STUDIO:-} NEXT_PUBLIC_PERF=${PERF:-} NEXT_PUBLIC_ARSANN_FILMS=${FILMS:-} NEXT_PUBLIC_BETA_METRICS=${BETA:-} npx next build > /dev/null
node scripts/prefix-css-urls.mjs out $base
# ARS-172: only the shipped film variants, each checked against its manifest (films/manifests); the comparison runs stay in public/film
node scripts/film/manifest.mjs stage out ${FILMS:+--require}
node scripts/prune-unpublished.mjs out   # ARS-181: no pictures of unpublished scenes
# ARS-199: the materials library's web files (public/materials, ignored by git) stay out unless MATERIALS=1, so a local export matches CI's
[ -n "${MATERIALS:-}" ] || rm -rf out/materials
NEXT_PUBLIC_BASE_PATH=$base node scripts/write-build-info.mjs out
if [ -n "${BETA:-}" ]; then node scripts/beta/finish-beta.mjs out "$BETA"; fi
mkdir -p "$dest"; rm -rf "$dest/$label"; mv out "$dest/$label"
git checkout -- tsconfig.json 2>/dev/null || true
echo "built $label -> $dest/$label"
