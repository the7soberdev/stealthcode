#!/usr/bin/env bash
# One-command bootstrap for a published checkout.
#
#   curl -fsSL https://raw.githubusercontent.com/the7soberdev/stealthcode/main/scripts/bootstrap.sh | bash
#
# If run from inside a checkout it installs that checkout. Otherwise it clones
# the public tree into ~/.local/share/stealthcode and installs from there.
# It never overwrites an existing config tree and never touches session data.
set -euo pipefail

REPO_URL="${STEALTHCODE_REPO_URL:-https://github.com/the7soberdev/stealthcode.git}"
SRC="${STEALTHCODE_SRC:-$HOME/.local/share/stealthcode}"
PREFIX="${STEALTHCODE_PREFIX:-$HOME/.local/bin}"

say() { printf '%s\n' "$*"; }

# Called from a checkout: install it in place.
if [[ -f "./bin/stealthcode" && -f "./scripts/install.sh" ]]; then
  SRC="$(pwd)"
  say "bootstrap: using current checkout $SRC"
else
  command -v git >/dev/null 2>&1 || { say "bootstrap: git is required" >&2; exit 1; }
  if [[ -d "$SRC/.git" ]]; then
    say "bootstrap: updating $SRC"
    git -C "$SRC" pull --ff-only
  elif [[ -e "$SRC" ]]; then
    say "bootstrap: $SRC exists but is not a git checkout" >&2
    exit 1
  else
    say "bootstrap: cloning $REPO_URL"
    mkdir -p "$(dirname "$SRC")"
    git clone --depth 1 "$REPO_URL" "$SRC"
  fi
fi

say "bootstrap: installing"
STEALTHCODE_PREFIX="$PREFIX" bash "$SRC/scripts/install.sh"

case ":$PATH:" in
  *":$PREFIX:"*) ;;
  *) say ""; say "Add this to your shell profile:"; say "  export PATH=\"$PREFIX:\$PATH\"" ;;
esac

say ""
say "Next:"
say "  stealthcode init       # first-run wizard"
say "  stealthcode doctor     # environment check"
say "  stealthcode profile list"
say "  stealthcode            # launch"
