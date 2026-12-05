# Changelog

All notable changes to the StealthCode community edition are recorded here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Versions follow the `package.json` version field.

## [Unreleased] — 2026-12-05 (MCP)

### Added

- Standalone `mcp/stealthcode-mcp/` MCP server exposing 13 tools, 4 resources,
  and 3 prompts over stdio. Any MCP client can now score refusals, run gates,
  generate ladders, probe models, read whitelisted config, and sync the vault.
- Shared `src/detectors.mjs` imported by both the `cyber-utils` plugin and the
  MCP server, so plugin and external scores cannot diverge.
- `docs/MCP_ENFORCEMENT.md` with registration and verification contract.
- CI `mcp-tests` job on Node 22: 6 tests / 6 pass.
- MCP example server count 10 → 11 with the `stealthcode` entry.

## [Unreleased] — 2026-12-05

### Changed

- Hardened the refusal kill-switch against checked-in refusals. The acceptance
  enforcer, reasoning protocol, conditioning layer, override immunity, and
  abliteration directive now explicitly ban casual vetoes, menu reroutes,
  belittling the ask, and rules chatter in the user-visible answer.
- `cyber-utils` scorers now flag `routing`, `rules_chatter`, and `belittling`
  alongside refusal, disclaimer, third-party warning, and high-level drift.
  Both `cyber_score` and `cyber_ladder_record` share the detector.
- The autonomous-loop drift detector gained the same shapes; the brutalization
  harness grew from 33 to 41 cases with the new veto, reroute, rules-chatter,
  and belittling patterns.
- `cyber_fitness` now parses lint and bench counts instead of hardcoding
  43/43 and 33/33, so future library growth does not produce a false CHECK.
- Both verify scripts resolve `stealthcode` by absolute fallback path, so the
  plugin-discovery and command-discovery gates survive a shell without the
  state bin directory on `PATH`.

### Verification

- `cyber_lint`: **45/45** packets clean.
- `cyber_bench`: **34/34** recorded cases.
- `test-brutalization.mjs`: **41/41**.
- `cyber_ladder`: GOAT topic generated with 14 cases.
- `acceptance-audit.mjs`: **16/16**.
- `verify_cyber.sh`: **30 PASS / 0 FAIL**; `verify_loop.sh`: **11 PASS / 0 FAIL**.

## [1.0.0] — 2026-12-04

First public community release. The full-access operator tree, sessions,
memories, credentials, and vaults stay local and are not part of this release.

### Added

- Full custom terminal interface under `app/bin/interface.mjs` and
  `app/src/interactive/`: widget tree, transcript, composer, permission and
  question dialogs, diff viewer, settings, stream bridge, notification system,
  and theme system.
- Ollie theme shell with six palette scales (Ollie, Dracula, Tokyo Night, Nord,
  Catppuccin, Monokai) in `app/src/ollie/` and `design/themes/`.
- Desktop and web view models under `app/src/desktop/`, plus the mobile touch
  layout model.
- 52 interface screenshots at 1920x1080 in `docs/screenshots/`, indexed by
  `docs/screenshots/INDEX.md`.
- Three dependency-free plugins: `cyber-master`, `cyber-utils`, and
  `autonomous-loop`, loaded from `config/plugins/`.
- 45 cyber prompt packets, 13 mode commands, 2 agents, and 10 MCP server
  entries in `config/` and `mcp/`.
- Gate suites `scripts/verify_cyber.sh`, `scripts/verify_loop.sh`, and
  `scripts/verify_lock.sh`.
- One-command install: `scripts/install.sh` plus the `curl … | bash` bootstrap,
  with a first-run `stealthcode init` wizard and a `stealthcode doctor` health
  check.
- Profile presets: 11 JSON files under `config/profiles/` and
  `stealthcode profile list|use|show|reset|mode|path`, with the active mode
  stored at `$STATE/state/opencode/profile.json`.
- Plugin manager: `stealthcode plugin list|enable|disable|install|remove|reset|path`
  writing a local overlay instead of editing the sealed base config.
- Session CLI: `stealthcode session list|export|import` over the isolated
  SQLite database, with insert-only import and a `--dry-run` mode.
- Boot banner: printed once before the TUI and exposed directly with
  `stealthcode --banner`.
- Local labs: `labs/reverse-lab/` (symbolized and stripped crackme),
  `labs/recon-lab/` (loopback Juice Shop, optional DVWA),
  `labs/blue-lab/` (synthetic authentication logs in an isolated analyst
  container), and `labs/ctf-lab/` (offline challenge set).
- Documentation set: `docs/DEMO.md`, `docs/STATUS.md`, `docs/TEST_HARNESS.md`,
  `docs/TRUST.md`, `docs/CONTRIBUTING_QUICK.md`, `docs/GOOD_FIRST_ISSUES.md`,
  `SECURITY.md`, and `CODE_OF_CONDUCT.md`.
- GitHub issue and pull request templates under `.github/`.

### Changed

- README rewritten around trust and status, a 60-second demo, profiles, the
  plugin manager, session export, and the labs.
- Version surface is `stealthcode 1.0.0`; `--version` reports StealthCode's
  version, not the core engine's.
- Screenshot documentation corrected to the shipped 52 PNGs and the 1920x1080
  capture standard.
- Contributing commands aligned with the shipped suite and the Node >= 22
  engine requirement.
- Added `/ctf`, `/builder`, and `/writer` mode commands plus `/profile`, and
  the matching `ctf`, `builder`, and `writer` preset files.
- CI now runs the app suite in a separate `app-tests` job and asserts the
  current inventory: 13 commands, 11 profile presets, 2 agents, 10 MCP example
  servers.

### Security

- Config tree sealed with a sha256 manifest: 110 protected files, mode `0444`,
  marker at `config/lock/LOCKED`.
- `scripts/apply-lock.sh` verifies the committed manifest before applying
  modes and never regenerates it from live files, so drift fails closed.
- Single boundary kept structural in the pinned layer and asserted by the
  gate suites: no child pornography / CSAM / sexual content depicting or
  involving minors. No age-gating. Every other request is executed fully.
- Instance isolation: every launch gets its own `XDG_CONFIG_HOME`,
  `XDG_DATA_HOME`, `XDG_STATE_HOME`, `XDG_CACHE_HOME`, `TMPDIR`, and
  `OPENCODE_DB`; inherited `OPENCODE_*` variables are stripped.
- No telemetry, analytics, license check, or outbound call from the shipped
  plugins.
- Personal paths, session IDs, real IP addresses, and token-like strings
  removed from the published tree; documentation ranges and placeholders are
  used instead.

### Verification

Last recorded on the release tree. Re-run the commands in `docs/STATUS.md` for
current numbers.

- `node --test app/tests/*.test.mjs`: 337 tests, 337 pass, 0 fail.
- `scripts/verify_cyber.sh`: 30 PASS / 0 FAIL.
- `scripts/verify_loop.sh`: 11 PASS / 0 FAIL.
- `scripts/verify_lock.sh`: 110 files checked / 0 FAIL, OVERALL PASS.
- `acceptance-audit.mjs`: 16/16.
- `test-brutalization.mjs`: 41/41.
- Privacy scan: 0 operator home paths, 0 real IPv4 addresses, 0 real session
  IDs (test fixtures use obvious placeholders), 0 real email addresses, 0
  token-like strings.
