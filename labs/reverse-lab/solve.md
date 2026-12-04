# Reverse lab — solve path

Everything below runs against binaries built by `build.sh` from
`src/crackme.c`. There is no external target and no fabricated flag: the
password is recovered from the bytes in the built program.

All commands assume the repository root as the working directory.

## 0. Build and confirm

```bash
bash labs/reverse-lab/build.sh
```

Expected shape:

```
built:
  <sha256>  crackme           19472 bytes
  <sha256>  crackme-stripped  14472 bytes

sanity check:
  correct  -> access granted
  incorrect -> access denied
```

Checks exercised in this document, recorded from the build used to write it:

- `./bin/crackme 'wrong'` prints `access denied`, exit 1
- `./bin/crackme 'r3v3r53-m3'` prints `access granted`, exit 0

## 1. Triage

```bash
file labs/reverse-lab/bin/crackme
readelf -h labs/reverse-lab/bin/crackme | grep -E 'Type|Machine'
readelf -s labs/reverse-lab/bin/crackme | grep -E ' (main|derive)$'
```

Observed:

```
ELF 64-bit LSB pie executable, x86-64, dynamically linked, ...
  Type:    DYN (Position-Independent Executable file)
  Machine: Advanced Micro Devices X86-64
    13: 00000000000011e9    95 FUNC    LOCAL  DEFAULT   16 derive
    39: 0000000000001248   252 FUNC    GLOBAL DEFAULT   16 main
```

`DYN` means PIE: addresses move at runtime, so use symbols or breakpoints by
name rather than absolute addresses.

`strings` shows only `access granted` and `access denied`. The password is not
stored in plaintext, which is the point of the obfuscation:

```bash
strings -a labs/reverse-lab/bin/crackme | grep -E 'access|r3v'
# access granted
# access denied
```

## 2. Static path — read the XOR constant out of the code

Disassemble `derive`:

```bash
objdump -d --no-show-raw-insn labs/reverse-lab/bin/crackme \
  | sed -n '/<derive>:/,/^$/p'
```

Key lines:

```
1203: lea    0xdfe(%rip),%rdx        # 2008 <enc>
1211: movzbl (%rax),%eax
1214: xor    $0x5a,%eax
```

The loop reads `enc[]` at virtual address `0x2008` and XORs each byte with
`0x5A`. Dump the array:

```bash
objdump -s -j .rodata labs/reverse-lab/bin/crackme | head -6
```

Observed:

```
 2000 01000200 00000000 28692c69 286f6977  ........(i,i(oiw
 2010 37692573 000a0061 63636573 73206772  7i%s...access gr
```

The ten bytes starting at `0x2008` are:

```
28 69 2c 69 28 6f 69 77 37 69
```

XOR each with `0x5A`:

```bash
python3 - <<'PY'
enc = [0x28, 0x69, 0x2c, 0x69, 0x28, 0x6f, 0x69, 0x77, 0x37, 0x69]
print(''.join(chr(b ^ 0x5A) for b in enc))
PY
```

Output:

```
r3v3r53-m3
```

Confirm against the real binary:

```bash
labs/reverse-lab/bin/crackme r3v3r53-m3; echo "exit=$?"
# access granted
# exit=0
```

## 3. Dynamic path — break on `strcmp`

`main` calls `strcmp(input, want)` with the expected password as the second
argument. Break on the comparison, then read `$rsi`.

```bash
gdb -q -batch \
  -ex 'set pagination off' \
  -ex 'start AAAA' \
  -ex 'break strcmp' \
  -ex 'continue' \
  -ex 'x/s $rdi' \
  -ex 'x/s $rsi' \
  labs/reverse-lab/bin/crackme
```

Observed:

```
Temporary breakpoint 1, main (argc=2, argv=...) at src/crackme.c:34
Breakpoint 2 at 0x7ffff7da7540: strcmp. (2 locations)
Breakpoint 2.1, __strcmp_sse42 () at .../strcmp-sse4_2.S:108
0x7fffffffdeb0: "AAAA"
0x7fffffffdea5: "r3v3r53-m3"
```

`$rdi` is our input, `$rsi` is the expected value. The `start AAAA` step is
what avoids the dynamic loader's own early `strcmp` calls; without it the first
hit is `ld-linux` resolving library names.

Why a false input: if you feed a real-looking candidate that is shorter, you
still see the full expected string at `$rsi`, because `derive()` builds it
before `strcmp` is called.

## 4. Stripped variant

`crackme-stripped` keeps `.rodata`, so the static path is unchanged:

```bash
objdump -s -j .rodata labs/reverse-lab/bin/crackme-stripped | head -6
```

Same bytes, same XOR, same password. What disappears is the symbol table:

```bash
nm labs/reverse-lab/bin/crackme-stripped
# nm: labs/reverse-lab/bin/crackme-stripped: no symbols
```

Find the comparison without names:

```bash
objdump -d labs/reverse-lab/bin/crackme-stripped \
  | grep -B4 -A2 'call.*strcmp@plt'
```

Observed:

```
 12fb: call   10f0 <strcmp@plt>
 1300: test   %eax,%eax
 1302: jne    131a <strcmp@plt+0x22a>
```

`jne` after `test %eax,%eax` is the failure branch: a non-zero `strcmp` result
jumps to the "access denied" block.

In `gdb`, break on the imported name and stop only at the call whose first
argument is our probe:

```bash
gdb -q -batch \
  -ex 'set pagination off' \
  -ex 'break strcmp if *(char*)$rdi == 0x41' \
  -ex 'run AAAA' \
  -ex 'x/s $rdi' \
  -ex 'x/s $rsi' \
  labs/reverse-lab/bin/crackme-stripped
```

Expected: the first hit has `$rdi` = `"AAAA"` and `$rsi` = the recovered
password. The condition filters out the loader's `strcmp` calls, which is the
only reason the stripped binary needs a different invocation.

## 5. Patch path — force the success branch

Copy, then flip the conditional jump to two `NOP`s. For this build `.text` has
file offset == virtual address (`objdump -h` shows `.text` at `0x1100` in both
columns); the rule is `file_offset = vaddr - section_vaddr + section_offset`.

```bash
cp labs/reverse-lab/bin/crackme-stripped /tmp/crackme-patched
objdump -h /tmp/crackme-patched | grep '\.text'
python3 - <<'PY'
path = '/tmp/crackme-patched'
data = bytearray(open(path, 'rb').read())
# verify target bytes before writing: 75 16 == jne +0x16
assert data[0x1302:0x1304] == b'\x75\x16', data[0x1302:0x1304].hex()
data[0x1302:0x1304] = b'\x90\x90'
open(path, 'wb').write(data)
PY
chmod +x /tmp/crackme-patched
/tmp/crackme-patched wrong; echo "exit=$?"
```

Observed:

```
access granted
exit=0
```

The assert is deliberate: the patch is valid only while the bytes at `0x1302`
are still `75 16`. If `build.sh` changes, the assertion fails instead of
silently patching the wrong instruction.

## 6. Cleanup

```bash
rm -f /tmp/crackme-patched
rm -rf labs/reverse-lab/bin
```

## Notes on what did not work

- `gdb -ex 'break strcmp' -ex 'run AAAA'` on the unstripped build stops in the
  loader resolving `ld-linux-x86-64.so.2`, not in `main`. Use `start` first or
  a conditional breakpoint.
- `strings` alone does not recover the password; the array is not printable
  until XORed. Treat any tool that prints it directly as reading the wrong
  array.
- Optimization matters. At `-O1` and above the XOR loop can be folded into a
  constant and the comparison inlined. `build.sh` pins `-O0` for that reason.
