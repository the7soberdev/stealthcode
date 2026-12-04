# Reverse lab — local crackme

A 55-line C program that checks a password, compiled two ways: with symbols and
DWARF (`-O0 -g`) and stripped (`-O0 -s`). The solve path in `solve.md` is
verified against both binaries. Nothing is downloaded and no flag is invented:
the password is derived from the bytes in the built program.

## Authorization fields

| Field | Value |
|---|---|
| Target | `labs/reverse-lab/bin/crackme` and `crackme-stripped`, built locally from `src/crackme.c` |
| Authority | You own the source and the resulting binaries |
| Window | Any. Build and analyze offline |
| Stop | Delete `labs/reverse-lab/bin/` and any `/tmp` copies you made |

## Build

```bash
bash labs/reverse-lab/build.sh
```

Requires `gcc`. The script refuses to run without it, creates `bin/`, compiles
both variants with `-O0 -g -Wall -Wextra` and `-O0 -s -Wall -Wextra`, prints
sha256 plus size for each, and runs a two-case sanity check:

```
4f9957ce...  crackme           19472 bytes
23f8cace...  crackme-stripped  14472 bytes

sanity check:
  correct  -> access granted
  incorrect -> access denied
```

Hashes change whenever the source changes; the ones above are from the
committed source at the time of writing. `OUTDIR=/tmp/rev bash labs/reverse-lab/build.sh`
builds elsewhere.

## What the program does

`main()` rebuilds the expected password on the stack from a 10-byte array in
`.rodata`, XORing each byte with `0x5A`, then runs `strcmp(input, want)`.
Input comes from `argv[1]` or stdin. Exit code is 0 on success, 1 on failure,
2 on read error.

The build intentionally keeps optimization at `-O0` so the XOR loop and the
`strcmp` call remain visible in `objdump` and breakable in `gdb`.

## Solve

See [`solve.md`](solve.md). It covers the static path (dump `.rodata`, XOR the
bytes), the dynamic path (`gdb`, break on `strcmp`, read `$rsi`), the stripped
variant, and a byte patch that forces the success branch.

## Cleanup

```bash
rm -rf labs/reverse-lab/bin
rm -f /tmp/crackme-patched
```

The source and solve notes stay; only build output is disposable.
