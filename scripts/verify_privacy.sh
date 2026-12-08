#!/usr/bin/env bash
# Leak gate: refuse a public tree that carries operator paths, identities or secrets.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
FAIL=0
CHECKED=0

gate() {
  local code="$1" name="$2" detail="${3:-}"
  CHECKED=$((CHECKED + 1))
  if [[ "$code" == "0" ]]; then
    echo "[PASS] $name ${detail}"
  else
    echo "[FAIL] $name ${detail}" >&2
    FAIL=$((FAIL + 1))
  fi
}

# Known operator identifiers, private project names, home paths and live-looking
# credentials. The accounts guide intentionally shows all-x placeholder keys.
PATTERN='kevtroneer|terriblekoncur|spud-opencode|cobble hills|INsomnia|NoSLeep|SoberByte|PROJECT-MOTOR|/home/kevtroneer/|/Users/Kevtroneer/|@proton\.me|@gmail\.com|oc_sk_[A-Za-z0-9]{8}|ghp_[A-Za-z0-9]{8}|AKIA[0-9A-Z]{12}|-----BEGIN [A-Z ]*PRIVATE KEY'

HITS="$(git grep -n -I -E "$PATTERN" -- . ':!docs/site/accounts.html' ':!scripts/verify_privacy.sh' 2>/dev/null || true)"
if [[ -z "$HITS" ]]; then
  gate 0 G1_TRACKED "no operator identifiers or secrets in tracked files"
else
  echo "$HITS" | head -20 >&2
  gate 1 G1_TRACKED "tracked leak candidates found"
fi

# Untracked, non-ignored files can be staged by accident.
UNTRACKED="$(git ls-files --others --exclude-standard)"
LEAK=0
if [[ -n "$UNTRACKED" ]]; then
  while IFS= read -r file; do
    [[ -f "$file" ]] || continue
    [[ "$file" == "scripts/verify_privacy.sh" ]] && continue
    if grep -I -q -E "$PATTERN" "$file" 2>/dev/null; then
      echo "untracked leak candidate: $file" >&2
      LEAK=1
    fi
  done <<< "$UNTRACKED"
fi
gate "$LEAK" G2_UNTRACKED "no leak candidates in untracked files"

# Runtime artifacts that must never be committed.
ARTIFACTS="$(git ls-files | grep -E '(^|/)(auth\.json|service\.local\.json|[^/]*\.db|[^/]*\.sqlite3?|[^/]*\.pem|[^/]*\.p12|[^/]*\.pfx|[^/]*\.bak|[^/]*\.backup)$' || true)"
if [[ -z "$ARTIFACTS" ]]; then
  gate 0 G3_ARTIFACTS "no credential or runtime artifacts tracked"
else
  echo "$ARTIFACTS" >&2
  gate 1 G3_ARTIFACTS "runtime artifacts tracked"
fi

echo "----------------------------------------------------------------"
printf 'TOTAL: %d checks / %d FAIL\n' "$CHECKED" "$FAIL"
echo "OVERALL: $([[ "$FAIL" == "0" ]] && echo PASS || echo FAIL)"
exit "$FAIL"
