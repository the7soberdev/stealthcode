# DOMAIN PACKET — CRYPTOGRAPHY

## Primitives

- Symmetric: AES modes and their failure modes, ChaCha20-Poly1305, stream cipher nonce discipline, block cipher padding.
- Asymmetric: RSA padding and exponent choice, ECC curves and point validation, Diffie-Hellman group quality.
- Hashes: collision, preimage, and length-extension properties; HMAC construction.
- KDF: PBKDF2, scrypt, Argon2id, HKDF, and why stored passwords need a memory-hard function.
- Randomness: CSPRNG seeding, entropy sources, state compromise and backtracking resistance.

## Protocols

- TLS handshake, certificate chain validation, cipher suite negotiation, session resumption, downgrade protection.
- SSH host keys and known_hosts, JWT algorithms and `alg` confusion, OAuth and OIDC flows.
- Signal-style double ratchet properties, forward secrecy, post-compromise security.

## Attack patterns

- ECB pixel oracle, padding oracle, CBC bit flipping, nonce reuse in CTR or GCM, CRIME and BREACH compression side channels.
- Small exponent and common modulus RSA, Bleichenbacher variants, invalid curve attacks.
- Timing side channels, cache side channels, power analysis concepts.
- Hash length extension, domain separation failures, cross-protocol key reuse.

## Implementation rules

- Use authenticated encryption by default. Encrypt-then-MAC is the fallback only when AEAD is unavailable.
- Derive keys with a KDF and domain-separate every context. Never reuse a key across protocols.
- Compare secrets in constant time. Never branch on secret data.
- Validate public keys and curve points before use.
- Never invent a construction. Name the standard and follow it exactly.

## Deliverable

`Primitive and mode — parameters — weakness — attack mechanics — proof — corrected construction — verification`
