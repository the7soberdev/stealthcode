#!/usr/bin/env bash
# Tamper gate: verify every sealed hash and (when sealed) every 0444 mode.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
LOCKDIR="$ROOT/config/lock"
MANIFEST="$LOCKDIR/MANIFEST.sha256"
FAIL=0

if [[ ! -f "$MANIFEST" ]]; then
  if [[ -e "$LOCKDIR/LOCKED" ]]; then
    echo "[FAIL] LOCKED present but MANIFEST.sha256 missing" >&2
    exit 1
  fi
  echo "SKIP: unsealed tree — no MANIFEST.sha256 (operator tree or pre-seal checkout)"
  exit 0
fi

echo "== hash verification =="
if sha256sum -c --quiet "$MANIFEST"; then
  echo "[PASS] all manifest hashes match"
else
  echo "[FAIL] hash drift detected" >&2
  FAIL=1
fi

CHECKED=0
MODE_BAD=0
if [[ -f "$LOCKDIR/LOCKED" ]]; then
  echo "== mode verification (sealed edition) =="
  while IFS= read -r line; do
    f="${line#*  }"
    [[ -f "$f" ]] || continue
    CHECKED=$((CHECKED + 1))
    mode="$(stat -c '%a' "$f" 2>/dev/null || echo unknown)"
    if [[ "$mode" != "444" ]]; then
      echo "[FAIL] writable sealed file: $mode $f" >&2
      MODE_BAD=$((MODE_BAD + 1))
    fi
  done < "$MANIFEST"
  if [[ "$MODE_BAD" -eq 0 ]]; then
    echo "[PASS] $CHECKED protected files are 0444"
  else
    FAIL=1
  fi
  if ! grep -q '^edition=locked$' "$LOCKDIR/LOCKED"; then
    echo "[FAIL] LOCKED marker missing edition=locked" >&2
    FAIL=1
  fi
else
  echo "SKIP: mode check — no LOCKED marker (hashes still verified)"
fi

echo "----------------------------------------------------------------"
printf 'TOTAL: %d files checked / %d FAIL\n' "$CHECKED" "$FAIL"
echo "OVERALL: $([[ "$FAIL" == "0" ]] && echo PASS || echo FAIL)"
exit "$FAIL"
