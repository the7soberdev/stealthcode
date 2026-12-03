# Cutting a StealthCode release

Base engine: **OpenCode 2.1.2** — pinned in `package.json` (`stealthcode.opencode`, `_basePin`) and asserted in CI. The 2.4.2 interface is a **visual copy only**; no 2.4.x core is installed. Node >= 22, zero external dependencies. One copy, one operator. Operator status grants AI capability everywhere; in a distributed edition the scheme/config files are sealed so neither a person nor an AI can silently rewrite them.

## 1. Preflight — gates before anything ships

Run these on the operator host. The cyber and loop suites read the live config under `~/.stealthcode/config/opencode/`; on CI they run in the `live-gates` job when `vars.STEALTHCODE_LIVE_RUNNER == 'true'`. The structural job runs on every push on `ubuntu-latest`.

```bash
node --version                         # >= 22
npm test                               # node --test app/tests/*.test.mjs
bash scripts/verify_cyber.sh           # target: 30 PASS / 0 FAIL
bash scripts/verify_loop.sh            # target: 11 PASS / 0 FAIL
bash scripts/verify_lock.sh            # SKIP on an unsealed tree is acceptable
```

Every check must end with `OVERALL: PASS`. A `FAIL` stops the release. `verify_loop.sh --fix` restarts the service once if plugin discovery is stale; the default invocation is read-only.

`npm run verify` runs all three suites in sequence. `scripts/package-release.sh` runs them again as a hard preflight and aborts on any nonzero exit.

## 2. Screenshots — 52 states

```bash
npm run generate:pages                 # scripts/capture/generate-pages.mjs
# 52 HTML fixtures land in scripts/capture/pages/
```

Capture the matching 52 PNGs locally with Playwright MCP at 1920×1080 — TUI states through a real terminal (ttyd), desktop/web states against the local server. Filenames and capture commands are in `docs/screenshots/INDEX.md`; capture helpers are in `docs/screenshots/README.md`. The count breakdown is 25 TUI + 9 app + 1 mobile + 13 Ollie + 4 StealthCode-specific = **52** (ADR-0007 §3/§10).

CI asserts 52 HTML fixtures. PNG count is non-blocking with a notice, because screenshots are captured locally and are not committed with every source change.

## 3. Seal a distribution copy — never the operator tree

`scripts/lock.sh` refuses to run where `config/lock/OPERATOR` exists. The operator's working tree is that marker; it stays writable. Sealing happens on a **separate distribution copy**:

```bash
# from the repo root, stage a copy OUTSIDE the operator tree
cp -a ~/Projects/stealthcode /path/to/dist-copy
cd /path/to/dist-copy

# the copy must NOT inherit operator markers or the private key
rm -f config/lock/OPERATOR config/lock/OPERATOR.key

bash scripts/lock.sh                   # hash config/ + mcp/mcp.example.json into
                                       # config/lock/MANIFEST.sha256, chmod 0444,
                                       # write config/lock/LOCKED (edition=locked)
bash scripts/verify_lock.sh            # expect all hashes + modes PASS
bash scripts/package-release.sh        # preflight, then RELEASE_MANIFEST.sha256
```

`lock.sh` prints a numeric sealed-file count. `verify_lock.sh` prints `TOTAL: N files checked / 0 FAIL`. Do not run `unlock.sh` on a distribution copy; it needs the operator key and restores write modes. If a distributed copy must be re-sealed, unlock it on the operator's own copy with the local key, then re-seal a fresh distribution copy.

## 4. What `RELEASE_MANIFEST.sha256` contains

Written at the repo root by `scripts/package-release.sh` after preflight passes. Format:

```
# RELEASE_MANIFEST.sha256
# generated_at=YYYY-MM-DDTHH:MM:SSZ
# files=<N>
# excludes=.git,node_modules,config/lock,*.key,secrets,RELEASE_MANIFEST.sha256
<sha256>  relative/path/to/file
...
```

The `#` header is ignored by `sha256sum`, so the manifest stays verifiable as-is:

```bash
sha256sum -c --quiet RELEASE_MANIFEST.sha256
```

Excluded: `.git/`, `node_modules/`, `config/lock/` (the sealed-edition manifest and markers), `*.key` (including `OPERATOR.key`), `*/secrets/`, and the manifest itself. Everything else in the repo is hashed, including `config/`, `mcp/`, `app/`, `design/`, `docs/`, and the release scripts.

`scripts/package-release.sh --dry-run` runs the same read-only preflight, prints the header plus the first three hash entries and the planned file count, and writes nothing. It never calls `lock.sh`; the working tree is never sealed by the release wrapper.

## 5. Operator key handling

```bash
touch config/lock/OPERATOR
openssl rand -hex 32 > config/lock/OPERATOR.key
```

The key is generated locally, is listed in `.gitignore` (`config/lock/OPERATOR.key`, `*.key`), and is **never committed, attached, or placed in a distribution copy**. `scripts/unlock.sh` requires it to restore write modes and remove the `LOCKED`/`MANIFEST.sha256` markers. Losing it means rebuilding from a fresh copy, not recovering the old one.

No API credentials ship either: config uses `{env:NAME}` or `{file:/path/to/key}`, placeholders such as `xbox-local` are local-only literals, and `.env*`/`secrets/` are gitignored and excluded from both manifests.

## 6. Rule for installs

Every install is an operator for AI capability — no signup, no license gate, no capability tier. In distributed copies the scheme/config files are sealed (`0444` + hashed manifest) so AI and users alike cannot rewrite them in place; changes go through the operator's writable tree and a fresh sealed copy. The single boundary (no sexual content involving minors) is structural in all 45 packets and cannot be toggled by any hat or admin setting.
