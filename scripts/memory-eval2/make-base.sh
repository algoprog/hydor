#!/usr/bin/env bash
# Step 0 and 1b of the memory evaluation v2: a copy of the app's database (sqlite3's backup, read only on the live one),
# and from it base.db, the copy without its big tables (the transcripts' text index), which each replay copies and writes
# to. Everything lands in $MEMORY_EVAL2_OUT (default /tmp/memory-eval2). Safe to run again: the copy is made once.
set -euo pipefail
OUT=${MEMORY_EVAL2_OUT:-/tmp/memory-eval2}
mkdir -p "$OUT"
[[ -f $OUT/copy.db ]] || sqlite3 "${HYDOR_DB:-$HOME/.web-agent/web-agent.db}" ".backup $OUT/copy.db"
if [[ ! -f $OUT/base.db ]]; then
  cp "$OUT/copy.db" "$OUT/base.db.tmp"
  # The text index of every transcript is most of the file, and the replay never reads it.
  sqlite3 "$OUT/base.db.tmp" "drop table if exists chunks; drop table if exists chunk_text; drop table if exists page_versions; vacuum;"
  mv "$OUT/base.db.tmp" "$OUT/base.db"
fi
ls -la "$OUT/copy.db" "$OUT/base.db"
