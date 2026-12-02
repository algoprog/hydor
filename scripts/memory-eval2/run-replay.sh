#!/usr/bin/env bash
# Bundles this folder's replay against one checkout of the app and runs it on a scratch copy of the base database.
#   run-replay.sh <checkout> <label> [replay.js options…]        e.g.  run-replay.sh /tmp/hydor-v0 V0
#   run-replay.sh /tmp/hydor-cand V1 --tuning '{"ctxWeight":1}'
# The checkout needs node_modules (ln -s /home/chris/web-agent/node_modules) and is built into its own dist/dev. The
# scripts are copied into it first, so the same files run against every build. Embeddings run on the CPU at nice 19.
set -euo pipefail
CK=$(realpath "$1"); LABEL=$2; shift 2
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
OUT=${MEMORY_EVAL2_OUT:-/tmp/memory-eval2}
mkdir -p "$CK/scripts/memory-eval2" "$CK/dist/dev" "$OUT/runs/$LABEL"
[[ -e $CK/node_modules ]] || ln -s /home/chris/web-agent/node_modules "$CK/node_modules"
[[ $HERE == "$CK/scripts/memory-eval2" ]] || cp "$HERE"/*.ts "$CK/scripts/memory-eval2/"
export CUDA_VISIBLE_DEVICES=
export MEMORY_EVAL2_OUT=$OUT
export DATA_DIR=$OUT/data
export HYDOR_EMBED_PYTHON=${HYDOR_EMBED_PYTHON:-$HOME/.web-agent/memory/venv/bin/python}
export HYDOR_EMBED_THREADS=${HYDOR_EMBED_THREADS:-6}
cd "$CK"
SCRIPT=${REPLAY_SCRIPT:-replay}
OUTDIR=dist/dev nice -n 19 node scripts/build-server.mjs "scripts/memory-eval2/$SCRIPT.ts"
nice -n 19 node "dist/dev/$SCRIPT.js" --label "$LABEL" "$@" 2>&1 | tee "$OUT/runs/$LABEL/log.txt"
