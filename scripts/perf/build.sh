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
EXPORT=1 NEXT_PUBLIC_BASE_PATH=/arsann-website NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_STUDIO=${STUDIO:-} NEXT_PUBLIC_PERF=${PERF:-} npx next build > /dev/null
node scripts/prefix-css-urls.mjs out /arsann-website
NEXT_PUBLIC_BASE_PATH=/arsann-website node scripts/write-build-info.mjs out
mkdir -p "$dest"; rm -rf "$dest/$label"; mv out "$dest/$label"
git checkout -- tsconfig.json 2>/dev/null || true
echo "built $label -> $dest/$label"
