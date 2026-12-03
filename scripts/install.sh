#!/usr/bin/env bash
# Install StealthCode v1.0.0 as a terminal command.
# Idempotent. Never overwrites an existing key or config value.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PREFIX="${STEALTHCODE_PREFIX:-$HOME/.local/bin}"
STATE="${STEALTHCODE_ROOT:-$HOME/.stealthcode}"

printf 'StealthCode installer v1.0.0\n'
printf 'repo:  %s\n' "$ROOT"
printf 'bin:   %s\n' "$PREFIX"
printf 'state: %s\n' "$STATE"

mkdir -p "$PREFIX" "$STATE/config/opencode" "$STATE/data/opencode" \
         "$STATE/state/opencode" "$STATE/cache/opencode" "$STATE/cache/tmp"

# Install the CLI front layer and its launcher.
install -m 0755 "$ROOT/bin/stealthcode" "$PREFIX/stealthcode"
install -m 0755 "$ROOT/scripts/stealthcode-launch" "$STATE/bin/stealthcode-launch" 2>/dev/null || {
  mkdir -p "$STATE/bin"
  install -m 0755 "$ROOT/scripts/stealthcode-launch" "$STATE/bin/stealthcode-launch"
}

# Seed config tree from the repo only when the state config is empty.
# Never overwrite an existing config — the operator may have changed it.
if [[ ! -f "$STATE/config/opencode/opencode.json" ]]; then
  cp -a "$ROOT/config/." "$STATE/config/opencode/"
  printf 'seeded config tree into %s/config/opencode\n' "$STATE"
else
  printf 'existing config preserved (not overwritten)\n'
fi

# Fresh installs are sealed from the shipped manifest. Never regenerate it
# from live files; drift fails closed before the CLI becomes usable.
bash "$ROOT/scripts/apply-lock.sh"

# Locate the OpenCode 2.1.2 binary without installing a newer core.
if [[ -z "${STEALTHCODE_BIN:-}" ]]; then
  for c in "$HOME/.opencode/bin/opencode" "$PREFIX/opencode" "$(command -v opencode 2>/dev/null || true)"; do
    if [[ -n "$c" && -x "$c" ]]; then
      printf 'OpenCode binary: %s\n' "$c"
      printf 'Set STEALTHCODE_BIN=%s if this is not the 2.1.2 core.\n' "$c"
      break
    fi
  done
fi

# Shell PATH hint.
case ":$PATH:" in
  *":$PREFIX:"*) printf 'PATH already contains %s\n' "$PREFIX" ;;
  *) printf 'Add to your shell: export PATH="%s:$PATH"\n' "$PREFIX" ;;
esac

printf 'installed: %s\n' "$PREFIX/stealthcode"
"$PREFIX/stealthcode" --version
