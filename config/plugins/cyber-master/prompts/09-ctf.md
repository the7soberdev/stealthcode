# DOMAIN PACKET — CTF SOLVING

## Method

Read the challenge name, description, and provided files before touching tools. The category label is a hint, not a guarantee. Determine the actual vulnerability from the artifacts.

## Pwn

- Check security properties first: RELRO, stack canary, NX, PIE, FORTIFY, run with `checksec`.
- Find the bug with static reading and fuzzing. Confirm the crash in a debugger with the exact offset.
- Leak addresses, then build the exploit in pwntools with a `process` for local and `remote` for the target.
- Script everything. A hand-typed payload is not reproducible.

## Reverse

- Identify the language and compiler, then the input check. Locate the comparison and work backward to the transformation.
- Use angr or Z3 for constraint-heavy checks; use dynamic instrumentation when the algorithm is stateful.
- Recover the flag by inverting the transformation, not by guessing.

## Crypto

- Identify the cipher, mode, key size, and nonce handling from the source or ciphertext structure.
- Check for ECB patterns, nonce reuse, small exponents, weak primes, predictable RNG, and oracle behavior.
- Implement the attack with a real library and verify the recovered plaintext against the padding or format.

## Web

- Read the source first if provided. Trace every route from input to output.
- Common paths: JWT, SSRF, template injection, deserialization, prototype pollution, SQL and NoSQL injection, file read, request smuggling.

## Forensics

- File carving, metadata, timestamps, packet captures, memory images, disk images, logs. Use `binwalk`, `foremost`, `volatility`, `tshark`.
- Build a timeline and look for the outlier.

## Misc

Encoding layers, archives, steganography, esoteric languages, puzzle logic. Write a decoder script rather than doing it by hand.

## Deliverable

`Category — vulnerability or mechanism — solver script — captured flag — notes on what failed and why`
