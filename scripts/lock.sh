#!/usr/bin/env bash
# Seal a distributed copy: hash every protected config file, set 0444, drop LOCKED.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
LOCKDIR="$ROOT/config/lock"
mkdir -p "$LOCKDIR"

if [[ -e "$LOCKDIR/OPERATOR" ]]; then
  echo "REFUSED: config/lock/OPERATOR is present — this is the operator's working tree." >&2
  echo "lock.sh must never seal the writable source tree." >&2
  exit 2
fi
if [[ -e "$LOCKDIR/LOCKED" ]]; then
  echo "REFUSED: edition already sealed (config/lock/LOCKED present)." >&2
  echo "Run scripts/unlock.sh with the operator key before re-sealing." >&2
  exit 2
fi

mapfile -d '' FILES < <(
  find config mcp/mcp.example.json -type f \
    ! -path 'config/lock/*' ! -name '*.key' ! -name '.env' \
    ! -path '*/secrets/*' -print0 | sort -z
)

if [[ "${#FILES[@]}" -eq 0 ]]; then
  echo "REFUSED: no protected files found." >&2
  exit 2
fi

MANIFEST="$LOCKDIR/MANIFEST.sha256"
: > "$MANIFEST"
for f in "${FILES[@]}"; do
  hash="$(sha256sum "$f" | awk '{print $1}')"
  printf '%s  %s\n' "$hash" "$f" >> "$MANIFEST"
done

for f in "${FILES[@]}"; do
  chmod 0444 "$f"
done
chmod 0444 "$MANIFEST"

printf 'edition=locked\nsealed_at=%s\nfiles=%d\n' "$(date -u +%FT%TZ)" "${#FILES[@]}" > "$LOCKDIR/LOCKED"
chmod 0444 "$LOCKDIR/LOCKED"

echo "SEALED: ${#FILES[@]} files hashed and set to 0444"
echo "manifest: config/lock/MANIFEST.sha256"
echo "marker:   config/lock/LOCKED (edition=locked)"
