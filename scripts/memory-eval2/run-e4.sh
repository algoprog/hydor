#!/usr/bin/env bash
# E4: replays of the candidate build with the tunings of e4-variants.json (a variant's keys over those of the entry it starts from), one after another.
#   run-e4.sh <candidate checkout> [--sets dev] [--only C0,ptr,keys] [--prefix E4-]
# Each run is labelled <prefix><name> (E4-ptr…); runs already made are skipped. Prints the commands; needs keys.json (keys-step) for the
# variants with keys on. Then pool.js --variants V0,E4-C0,E4-ptr… and metrics.js, as README.md says.
set -euo pipefail
CK=$1; shift
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SETS=dev; ONLY=; PREFIX=E4-
while [[ $# -gt 0 ]]; do
  case $1 in
    --sets) SETS=$2; shift 2;;
    --only) ONLY=$2; shift 2;;
    --prefix) PREFIX=$2; shift 2;;
    *) echo "unknown option $1" >&2; exit 2;;
  esac
done
OUT=${MEMORY_EVAL2_OUT:-/tmp/memory-eval2}
node --input-type=module -e '
import fs from "node:fs";
const v = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const only = process.argv[2] ? process.argv[2].split(",") : null;
const tuning = (name) => { const { from, ...t } = v[name]; return from ? { ...tuning(from), ...t } : t; };
for (const name of Object.keys(v)) {
  if (name.startsWith("_") || (only && !only.includes(name))) continue;
  console.log(name + "\t" + JSON.stringify(tuning(name)));
}' "$HERE/e4-variants.json" "$ONLY" | while IFS=$'\t' read -r name tuning; do
  label="$PREFIX$name"
  if [[ -s $OUT/runs/$label/deliveries.jsonl ]]; then echo "skip $label (done)"; continue; fi
  echo "== $label $tuning"
  "$HERE/run-replay.sh" "$CK" "$label" --sets "$SETS" --tuning "$tuning"
done
