#!/usr/bin/env bash
# The candidate's retrieval variants (the plan's V1 to V3) and small dev-only grids, each a replay of run-replay.sh on the
# candidate checkout with the tuning set through memoryTuning (workstream A0).
#   run-variants.sh <candidate checkout> main     V1 (ctxWeight 1: the new bar, no thread mix), V2 (the candidate as it is:
#                                                  bar and thread mix), V3 (V2 and hubWeight 0.5), on dev and test
#   run-variants.sh <candidate checkout> grids    alphaStart {0.3,0.6,1.2}, startFloor {0.2,0.25,0.3}, ctxWeight {0.5,0.6,0.8},
#                                                  alphaTurn {0.08,0.2,0.4}, one at a time, on dev only
# Labels: V1, V2, V3 and g-<key>-<value>. Heavy: run under `job run --name … -- scripts/memory-eval2/run-variants.sh …`.
set -euo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
CK=$1
WHAT=${2:-main}
run() { "$HERE/run-replay.sh" "$CK" "$@"; }
case $WHAT in
  main)
    run V1 --sets dev,test --tuning '{"ctxWeight":1}'
    run V2 --sets dev,test --tuning '{}'
    run V3 --sets dev,test --tuning '{"hubWeight":0.5}'
    ;;
  grids)
    for v in 0.3 0.6 1.2; do run "g-alphaStart-$v" --sets dev --tuning "{\"alphaStart\":$v}"; done
    for v in 0.2 0.25 0.3; do run "g-startFloor-$v" --sets dev --tuning "{\"startFloor\":$v}"; done
    for v in 0.5 0.6 0.8; do run "g-ctxWeight-$v" --sets dev --tuning "{\"ctxWeight\":$v}"; done
    for v in 0.08 0.2 0.4; do run "g-alphaTurn-$v" --sets dev --tuning "{\"alphaTurn\":$v}"; done
    ;;
  *) echo "usage: $0 <checkout> main|grids" >&2; exit 1 ;;
esac
