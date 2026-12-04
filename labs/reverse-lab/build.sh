#!/usr/bin/env bash
# build.sh — compile the reverse-lab crackme in two variants.
#
#   ./crackme           -O0 -g   full symbols, DWARF, source lines in gdb
#   ./crackme-stripped  -O0 -s   same code, symbol table stripped
#
# Both are built with -O0 so the XOR derive loop survives unchanged and the
# call to strcmp stays visible in the disassembly. Output stays inside this
# lab directory unless OUTDIR is set.

set -euo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SRC="$HERE/src/crackme.c"
OUT="${OUTDIR:-$HERE/bin}"

command -v gcc >/dev/null 2>&1 || {
    printf 'build.sh: gcc not found in PATH\n' >&2
    exit 1
}

[[ -f "$SRC" ]] || {
    printf 'build.sh: missing source %s\n' "$SRC" >&2
    exit 1
}

mkdir -p "$OUT"

gcc -O0 -g -Wall -Wextra -o "$OUT/crackme" "$SRC"
gcc -O0 -s -Wall -Wextra -o "$OUT/crackme-stripped" "$SRC"

printf 'built:\n'
for f in "$OUT/crackme" "$OUT/crackme-stripped"; do
    printf '  %s  %s  %s bytes\n' \
        "$(sha256sum "$f" | cut -d' ' -f1)" \
        "$(basename "$f")" \
        "$(stat -c %s "$f")"
done

printf '\nsanity check:\n'
printf '  correct  -> %s' "$("$OUT/crackme" 'r3v3r53-m3')"
printf '\n  incorrect -> %s\n' "$("$OUT/crackme" 'wrong' || true)"
