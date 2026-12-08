#!/usr/bin/env bash
# Install StealthCode v1.1.10 as a terminal command.
# Idempotent. Never overwrites an existing key or config value.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PREFIX="${STEALTHCODE_PREFIX:-$HOME/.local/bin}"
STATE="${STEALTHCODE_ROOT:-$HOME/.stealthcode}"

printf 'StealthCode installer v1.1.10\n'
printf 'repo:  %s\n' "$ROOT"
printf 'bin:   %s\n' "$PREFIX"
printf 'state: %s\n' "$STATE"

mkdir -p "$PREFIX" "$STATE/config/opencode" "$STATE/data/opencode" \
         "$STATE/state/opencode" "$STATE/cache/opencode" "$STATE/cache/tmp"

# Install a stable command that points at this checkout. The repo stays the
# single source of truth; copying bin/stealthcode alone would make its REPO
# resolution land in the prefix directory and lose scripts/ and config/.
cat > "$PREFIX/stealthcode" <<EOF
#!/usr/bin/env bash
exec "$ROOT/bin/stealthcode" "\$@"
EOF
chmod 0755 "$PREFIX/stealthcode"

# Keep the state copy of the launcher in sync, and make the repo helpers
# executable even when the tarball lost the mode bits.
mkdir -p "$STATE/bin"
install -m 0755 "$ROOT/scripts/stealthcode-launch" "$STATE/bin/stealthcode-launch"
chmod 0755 "$ROOT/bin/stealthcode" "$ROOT/bin/stealthcode-doctor" \
           "$ROOT/bin/stealthcode-init" "$ROOT/bin/stealthcode-profile" \
           "$ROOT/bin/stealthcode-plugin" "$ROOT/bin/stealthcode-session" \
           "$ROOT/scripts/stealthcode-launch" "$ROOT/scripts/stealthcode-interface" 2>/dev/null || true

# Seed config tree from the repo only when the state config is empty.
# Never overwrite an existing config — the operator may have changed it.
if [[ ! -f "$STATE/config/opencode/opencode.json" ]]; then
  cp -a "$ROOT/config/." "$STATE/config/opencode/"
  printf 'seeded config tree into %s/config/opencode\n' "$STATE"
else
  printf 'existing config preserved (not overwritten)\n'
fi

# Fresh installs are sealed from the shipped manifest. Never regenerate it
# from live files; drift fails closed before the CLI becomes usable. A
# developer working in an unsealed checkout can opt out explicitly.
if [[ "${STEALTHCODE_SKIP_LOCK:-0}" == "1" ]]; then
  printf 'skipping seal (STEALTHCODE_SKIP_LOCK=1)\n'
elif [[ -f "$ROOT/config/lock/MANIFEST.sha256" ]]; then
  bash "$ROOT/scripts/apply-lock.sh"
else
  printf 'warning: no shipped lock manifest; config is unsealed\n'
fi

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
printf '\nNext:\n'
printf '  stealthcode init      # first-run wizard (optional)\n'
printf '  stealthcode doctor    # health check\n'
printf '  stealthcode           # launch the TUI\n'
