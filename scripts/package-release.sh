#!/usr/bin/env bash
# Release wrapper: live gate suites + lock verify + unit tests, then a sha256
# manifest of the whole repo. Never seals the working tree and never installs.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

DRY=0
case "${1:-}" in
  "")            ;;
  --dry-run)     DRY=1 ;;
  *)
    echo "usage: scripts/package-release.sh [--dry-run]" >&2
    exit 2
    ;;
esac
if [[ $# -gt 1 ]]; then
  echo "REFUSED: too many arguments. usage: scripts/package-release.sh [--dry-run]" >&2
  exit 2
fi

STAMP="$(date -u +%FT%TZ)"
MANIFEST="$ROOT/RELEASE_MANIFEST.sha256"
CHECKS=0
FAILS=0
FILE_COUNT=0
MANIFEST_STATE="not computed"

log() { printf '[%s] %s\n' "$(date -u +%FT%TZ)" "$*"; }

summarize() {
  local text="$1"
  printf '%s\n' "$text" | grep -E '^(TOTAL:|OVERALL:|SKIP:|# (tests|pass|fail|skipped) )' \
    || printf '%s\n' "$text" | tail -5
}

run_preflight() {
  local name="$1"
  shift
  local out rc
  CHECKS=$((CHECKS + 1))
  log "preflight: $name — $*"
  out="$("$@" 2>&1)"
  rc=$?
  summarize "$out"
  if [[ "$rc" -eq 0 ]]; then
    echo "[PASS] $name (exit 0)"
  else
    echo "[FAIL] $name (exit $rc)" >&2
    FAILS=$((FAILS + 1))
  fi
}

collect_manifest() {
  mapfile -d '' FILES < <(
    find . -type f \
      ! -path '*/.git/*' \
      ! -path '*/node_modules/*' \
      ! -path './config/lock/*' \
      ! -name '*.key' \
      ! -path '*/secrets/*' \
      ! -name 'RELEASE_MANIFEST.sha256' \
      -print0 | sort -z
  )
  FILE_COUNT="${#FILES[@]}"
  HASH_LINES=()
  local f h
  for f in "${FILES[@]}"; do
    h="$(sha256sum "$f" | awk '{print $1}')"
    HASH_LINES+=("$h  ${f#./}")
  done
}

write_manifest() {
  {
    printf '# RELEASE_MANIFEST.sha256\n'
    printf '# generated_at=%s\n' "$STAMP"
    printf '# files=%d\n' "$FILE_COUNT"
    printf '# excludes=.git,node_modules,config/lock,*.key,secrets,RELEASE_MANIFEST.sha256\n'
    printf '%s\n' "${HASH_LINES[@]}"
  } > "$MANIFEST"
  chmod 0644 "$MANIFEST"
  if sha256sum -c --quiet "$MANIFEST"; then
    echo "[PASS] manifest self-check: $FILE_COUNT hashes verified"
    MANIFEST_STATE="written and verified ($FILE_COUNT entries)"
  else
    echo "[FAIL] manifest self-check failed" >&2
    FAILS=$((FAILS + 1))
    MANIFEST_STATE="written but self-check FAILED"
  fi
}

report() {
  echo "----------------------------------------------------------------"
  printf 'preflight: %d checks / %d FAIL\n' "$CHECKS" "$FAILS"
  printf 'manifest files: %d\n' "$FILE_COUNT"
  printf 'manifest: %s\n' "$MANIFEST_STATE"
  if [[ "$DRY" -eq 1 ]]; then
    printf 'mode: DRY RUN — nothing written, tree not sealed\n'
  else
    printf 'mode: RELEASE — manifest at %s, tree not sealed\n' "$MANIFEST"
  fi
  printf 'TOTAL: %d checks / %d FAIL\n' "$CHECKS" "$FAILS"
  echo "OVERALL: $([[ "$FAILS" -eq 0 ]] && echo PASS || echo FAIL)"
}

log "release $STAMP — root $ROOT"

run_preflight "cyber gates"    bash scripts/verify_cyber.sh
run_preflight "loop gates"     bash scripts/verify_loop.sh
run_preflight "lock verify"    bash scripts/verify_lock.sh
run_preflight "privacy gate"   bash scripts/verify_privacy.sh
run_preflight "unit tests"     node --test app/tests/*.test.mjs

if [[ "$DRY" -eq 0 && "$FAILS" -ne 0 ]]; then
  MANIFEST_STATE="BLOCKED — preflight failed; no manifest written"
  report
  exit 1
fi

log "computing sha256 manifest of $ROOT"
collect_manifest
log "manifest scope: $FILE_COUNT files (excluded: .git, node_modules, config/lock, *.key, secrets, RELEASE_MANIFEST.sha256)"

if [[ "$DRY" -eq 1 ]]; then
  log "DRY RUN — no files written, no tree sealed"
  log "would write: $MANIFEST"
  printf '# RELEASE_MANIFEST.sha256\n# generated_at=%s\n# files=%d\n# excludes=.git,node_modules,config/lock,*.key,secrets,RELEASE_MANIFEST.sha256\n' "$STAMP" "$FILE_COUNT"
  printf '%s\n' "${HASH_LINES[@]:0:3}"
  if (( FILE_COUNT > 3 )); then
    printf '... (%d more hash entries)\n' "$((FILE_COUNT - 3))"
  fi
  MANIFEST_STATE="dry-run — $FILE_COUNT entries planned, not written"
else
  write_manifest
fi

report
exit "$(( FAILS > 0 ))"
