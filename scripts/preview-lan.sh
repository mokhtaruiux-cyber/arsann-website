#!/bin/zsh
# Real-device preview on the local network (iPhone / Android on the same Wi-Fi as this Mac). Nothing is deployed.
# Builds the static export exactly like CI (production flags, Studio excluded) and serves it GitHub-Pages-style under /arsann-website.
#
# Usage:  scripts/preview-lan.sh [label=lan] [port=3191]
#         REBUILD=1 scripts/preview-lan.sh      rebuild even if the label already exists
#         STUDIO=1 scripts/preview-lan.sh lan-studio 3192   include ARSANN Studio (development inspector, never for sign-off or timing)
# Stop:   Ctrl+C
set -e
cd "$(dirname "$0")/.."
label=${1:-lan}; port=${2:-3191}; dest=${TMPDIR:-/tmp}/arsann-builds
if [ ! -d "$dest/$label" ] || [ -n "$REBUILD" ]; then scripts/perf/build.sh "$label" "$dest"; fi
ip=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)
[ -n "$ip" ] || { echo "No Wi-Fi/Ethernet IPv4 address found (ipconfig getifaddr en0/en1). Connect this Mac to the same network as the phone."; exit 1; }
sha=$(node -e "try{console.log(require('$dest/$label/version.json').sha??'')}catch{}" 2>/dev/null)
cat <<EOF

ARSANN LAN preview  (build: $label${sha:+, commit $sha})
  English : http://$ip:$port/arsann-website/en/
  Arabic  : http://$ip:$port/arsann-website/ar/
  Build ID: http://$ip:$port/arsann-website/version.json

  1. The phone must be on the same Wi-Fi network (not a guest network with client isolation; no VPN on either device).
  2. The first time, macOS asks whether "node" may accept incoming connections: choose Allow.
  3. Type the address exactly (http, not https). Clear the site's data on the phone first for a cold run.
  4. Follow docs/qa/REAL_DEVICE_QA_CHECKLIST.md; for timelines connect the phone by cable (Safari Develop menu / chrome://inspect).

EOF
exec node scripts/perf/serve.mjs "$dest/$label" "$port"
