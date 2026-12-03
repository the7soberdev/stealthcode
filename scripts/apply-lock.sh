#!/usr/bin/env bash
# Apply the shipped sealed-edition lock to a fresh checkout/install.
# Idempotent. Never generates a new manifest from live files (that would
# accept tampering); it verifies the committed manifest first.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
LOCKDIR="$ROOT/config/lock"
MANIFEST="$LOCKDIR/MANIFEST.sha256"
LOCKED="$LOCKDIR/LOCKED"

if [[ -e "$LOCKDIR/OPERATOR" ]]; then
  printf 'REFUSED: config/lock/OPERATOR present — operator tree, not sealed edition.\n' >&2
  exit 2
fi
if [[ ! -f "$MANIFEST" ]]; then
  printf 'REFUSED: missing committed config/lock/MANIFEST.sha256\n' >&2
  exit 2
fi

hash_ok=0
sha256sum -c --quiet "$MANIFEST" || hash_ok=1
if [[ "$hash_ok" -ne 0 ]]; then
  printf 'REFUSED: config hash drift before lock applied\n' >&2
  exit 1
fi

while IFS= read -r line; do
  f="${line#*  }"
  [[ -f "$f" ]] || continue
  chmod 0444 "$f"
done < "$MANIFEST"
chmod 0444 "$MANIFEST"
chmod u+w "$LOCKED" 2>/dev/null || true
printf 'edition=locked\nsealed_at=%s\nfiles=%s\n' \
  "$(date -u +%FT%TZ)" "$(wc -l < "$MANIFEST" | tr -d ' ')" > "$LOCKED"
chmod 0444 "$LOCKED"
printf 'SEALED: %s protected files set to 0444 from committed manifest\n' "$(wc -l < "$MANIFEST" | tr -d ' ')"
