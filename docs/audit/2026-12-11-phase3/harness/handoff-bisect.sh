#!/bin/zsh
# ARS-122 §5.3: the desert -> car hand-off window per ?p3= setting, normal pass from a fresh load on the vivo (ARSANN tab only).
# usage: BASE='http://<mac LAN address>:<port>/arsann-website/en/?hud=1&quality=medium' OUT=<folder> ./handoff-bisect.sh 'B1:' 'F1:-freeze' ... 'B2:'
# Each argument is <leg>:<p3 value> (empty = defaults); write them in mirrored (ABBA) order. Summary: python3 handoff-sum.py <OUT> <legs...>
H=${0:A:h}; : ${BASE:?} ${OUT:?}
for t in "$@"; do n=${t%%:*}; sw=${t#*:}; q=""; [ -n "$sw" ] && q="&p3=$sw"
  node --experimental-websocket $H/phone-pass.mjs "$BASE$q&v=ho$n$(date +%s)" $OUT/ho_$n.json pn 1 > $OUT/ho_$n.log 2>&1; echo "$(date +%H:%M:%S) $n $(tail -1 $OUT/ho_$n.log | cut -c1-40)"; done
