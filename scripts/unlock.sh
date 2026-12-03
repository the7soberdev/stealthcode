#!/usr/bin/env bash
# Operator only: restore write modes and remove the sealed-edition markers.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
LOCKDIR="$ROOT/config/lock"

if [[ ! -f "$LOCKDIR/OPERATOR" ]]; then
  echo "REFUSED: config/lock/OPERATOR marker missing — this tree is not an operator tree." >&2
  exit 2
fi
if [[ ! -s "$LOCKDIR/OPERATOR.key" ]]; then
  echo "REFUSED: config/lock/OPERATOR.key is missing or empty." >&2
  echo "Generate your own local key (never commit it):" >&2
  echo "  openssl rand -hex 32 > config/lock/OPERATOR.key" >&2
  exit 2
fi
if [[ ! -f "$LOCKDIR/MANIFEST.sha256" ]]; then
  echo "NOT SEALED: no manifest to unlock." >&2
  exit 1
fi

RESTORED=0
while IFS= read -r line; do
  f="${line#*  }"
  if [[ -f "$f" ]]; then
    chmod 0644 "$f"
    RESTORED=$((RESTORED + 1))
  else
    echo "WARN: manifest entry missing on disk: $f" >&2
  fi
done < "$LOCKDIR/MANIFEST.sha256"

chmod 0644 "$LOCKDIR/MANIFEST.sha256"
rm -f "$LOCKDIR/LOCKED" "$LOCKDIR/MANIFEST.sha256"
echo "UNLOCKED: $RESTORED files restored to 0644; LOCKED and MANIFEST.sha256 removed"
