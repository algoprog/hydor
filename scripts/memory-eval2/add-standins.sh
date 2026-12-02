#!/usr/bin/env bash
# E2 probes run: a copy of the leaner store (store-steps.js --steps backfill) with hand-written stand-in notes that carry the end
# items the trigger backfill could not give (rules the audit's repeats are about live in profiles, which end items do not reach).
# They are NOT what the app made: they show how the `eta` and `after` probes behave on the turns of the sessions.
# The notes are listed in OUT/standins.json (kept outside the repository): [{ "id": 900001, "scope": "global" | "repo", "text": "…",
# "when": "end:eta", "here": true }]; a "repo" note belongs to the first project of sets.json; "here" scopes its pattern to that project
# (`@project`: acts in other repositories do not count), as a real rule of a project would be written.
#   add-standins.sh [from.db] [to.db]
set -euo pipefail
OUT=${MEMORY_EVAL2_OUT:-/tmp/memory-eval2}
FROM=${1:-$OUT/store-e2.db}; TO=${2:-$OUT/store-e2-standins.db}
cp "$FROM" "$TO"
python3 -I - "$TO" "$OUT" <<'PY'
import json, sqlite3, sys
to, out = sys.argv[1], sys.argv[2]
project = json.load(open(f"{out}/sets.json"))["projects"][0]
notes = json.load(open(f"{out}/standins.json"))
db = sqlite3.connect(to)
for n in notes:
    key = project if n["scope"] == "repo" else ""
    db.execute("insert into memory_entries (id, scope, scope_key, text, status, created_at, updated_at, source, kind, basis, title) values (?, ?, ?, ?, 'active', 1793432135000, 1793432135000, 'agent', 'note', 'user', 'stand-in')", (n["id"], n["scope"], key, n["text"]))
    kind, _, pattern = n["when"].partition(":")
    db.execute("insert into memory_triggers (entry, kind, pattern, here, hard, source) values (?, ?, ?, ?, 0, 'agent')", (n["id"], kind, pattern, 1 if n.get("here") else 0))
db.commit()
print(f"{len(notes)} stand-in notes added to {to}")
PY
