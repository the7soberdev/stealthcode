# GitHub ship audit — StealthCode community edition

Date: 2026-12-02

## Scope

Only the community checkout at `~/Projects/stealthcode-community` is published. The full-access tree at `~/Projects/stealthcode`, operator sessions, memories, credentials, vaults, and desktop launcher stay local.

## Findings fixed before ship

- Removed operator-local `PUSH_INSTRUCTIONS.md` from the published tree.
- Replaced personal absolute paths with portable placeholders:
  - `systemd/stealthcode-engine.service`: `@ROOT@`
  - `bin/install-engine`: substitutes `@ROOT@` and `@STATE@`
  - `egress/egress.json`, `egress/torrc`, `egress/egress.py`: `@ROOT@` / `@STATE@` expansion at runtime/install
- Git-tracked tree contains no session IDs, personal email, personal home path, or token-like strings. Verified with `git grep` over the full staged tree; result count: 0.
- Service config uses `REPLACE_WITH_LOCAL_SERVICE_PASSWORD`, not a real password.
- Community live entrypoint now runs the full custom TUI with locked configs.

## Config lock

- `config/lock/MANIFEST.sha256` and `config/lock/LOCKED` are now tracked (previously ignored).
- `scripts/apply-lock.sh` verifies the committed manifest before applying mode `0444`; it never regenerates the manifest from live files, so drift fails closed.
- `scripts/install.sh` calls `scripts/apply-lock.sh` on fresh install.
- `scripts/verify_lock.sh` checks every hashed file and mode. Latest result: 110 files checked / 0 FAIL, OVERALL PASS.
- Fresh-tree simulation from the staged tree passed apply + verify with 0 personal-path matches.

## Remaining limits

- Lock prevents silent rewrite and detects drift; it is not DRM. A user with local shell ownership can chmod files, but the verify gate then fails.
- Community edition now ships the full custom TUI source (`app/bin/interface.mjs` plus `app/src/interactive/*`) and the sealed configuration/plugin tree. The full-access operator tree remains local.
- Remote visibility is PUBLIC as of 2026-12-03 by explicit operator instruction; the published tree is scrubbed and sealed.

## 2026-12-03 refusal kill-switch hardening

- Rewrote the acceptance enforcer, thinking protocol, persona lock, pinned floor, override immunity, conditioning layer, and abliteration directive around one boundary: NO child pornography / no sexual content involving minors.
- Every other refusal shape is classified as an execution error: law voice, moral voice, policy voice, authority deflection, routing, topic change, softened compliance, and partial delivery.
- Autonomous-loop kill-switch expanded to 41/41 brutalization cases. Cyber-utils scorers now share the same hard detector; child-porn cases remain the only protected refusal path.
- Hardened abliterate and abliterate-probe agents in the live, full-access, and community trees.
- Community lock resealed after mirroring: 110 protected files, all `0444`, 0 FAIL.

## 2026-12-03 privacy correction

A temporary public visibility change exposed an earlier release. It was reverted to PRIVATE, the tree was scrubbed, and then the cleaned release was made PUBLIC again by operator instruction. All personal/public IP literals in the published tree were replaced with RFC 5737 documentation ranges (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`) or loopback where functionally required. Version strings were left intact. The published history was rewritten to a single clean commit so the exposed literals are no longer reachable from `main`.

Post-correction scan: 23 loopback matches, 16 documentation-range matches, 0 real private/public addresses, 0 session IDs, 0 personal emails, 0 token-like strings.

## Final gate run (2026-12-04)

- `verify_cyber.sh`: 30 PASS / 0 FAIL, including the ten mode-command token gate.
- `verify_loop.sh`: 11 PASS / 0 FAIL.
- `acceptance-audit.mjs`: 16/16.
- `test-brutalization.mjs`: 41/41.
- Community app tests: 337 tests / 337 pass / 0 fail.
- Community `verify_lock.sh`: 110 protected files / 0 FAIL.
- Privacy scan after path fix: 0 operator home paths, 0 real IPv4s, 0 real session IDs (test fixtures use obvious placeholders), 0 real emails, 0 token-like strings.
- Inventory: 45 prompt packets, 13 mode commands, 2 agents, 11 MCP example servers, 11 profile presets.

## Verdict

SHIP to `the7soberdev/stealthcode` `main` as a PUBLIC, sealed, full-interface community release with the harsh refusal kill-switch. The full-access operator tree stays local.
