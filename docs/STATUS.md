# Status

Version: `1.0.0`
Base engine pin: OpenCode **2.1.2** (`a517687`), peer constraint, never installed
by this repo
Interface visual target: OpenCode **2.4.2**, visual only
Node engine: `>=22`
Edition: community, sealed config

This page separates what was re-run on 2026-12-04 from numbers carried over
from the last recorded release run. A number marked **last recorded** was not
re-run during this documentation pass.

## Re-run on 2026-12-05

| Check | Command | Result |
|---|---|---|
| App tests | `node --test app/tests/*.test.mjs` | **337 tests / 337 pass / 0 fail** (Node v18.19.1) |
| MCP tests | `node --test mcp/stealthcode-mcp/test/*.test.mjs` | **6 tests / 6 pass / 0 fail** (Node 22) |
| Config seal | `bash scripts/verify_lock.sh` | **110 files checked / 0 FAIL**, `OVERALL: PASS` |
| Manifest size | `wc -l config/lock/MANIFEST.sha256` | **110** |
| Screenshots | `ls docs/screenshots/*.png \| wc -l` | **52**, each 1920x1080 |
| Profile catalog | `stealthcode profile list` | **11** presets |
| Version surface | `stealthcode --version` | `stealthcode 1.0.0` |

The test run completed on Node 18.19.1. The declared engine floor is Node 22;
CI runs the structural job on Node 22. The tests themselves are dependency-free
and do not install packages.

## Re-run release gates — 2026-12-05

| Gate | Result |
|---|---|
| `scripts/verify_cyber.sh` | **30 PASS / 0 FAIL** |
| `scripts/verify_loop.sh` | **11 PASS / 0 FAIL** |
| `acceptance-audit.mjs` | **16/16** (run inside G11) |
| `cyber_lint` | **45/45 packets clean** |
| `cyber_bench` | **34/34 recorded cases** |
| `test-brutalization.mjs` | **41/41** (run inside G10) |
| Community app tests | **337/337** |
| MCP server tests | **6/6** |
| `scripts/verify_lock.sh` | **110 protected files / 0 FAIL** |
| Privacy scan | **0** operator home paths, **0** real IPv4 addresses, **0** real session IDs (test fixtures use obvious placeholders), **0** real emails, **0** token-like strings |

The cyber and loop suites read the installed config under
`~/.stealthcode/config/opencode/`, so their result depends on the live instance
and the running service. Re-run them on the host that owns that instance.

## Verification identity

| Item | Value |
|---|---|
| `package.json` version | `1.0.0` |
| `_basePin` | `opencode@2.1.2` |
| `stealthcode.opencode` | `2.1.2` |
| `stealthcode.install` | `false` |
| `stealthcode.interfaceVisualTarget` | `2.4.2` |
| External npm dependencies | none |
| Protected config files | 110 |
| Prompt packets | 45 |
| Mode commands | 13 |
| Agents | 2 |
| MCP example servers | 11 |
| Interface screenshots | 52 |
| Profile presets | 11 (`arsenal`, `blue`, `builder`, `ctf`, `cyber`, `default`, `purple`, `quiet`, `re`, `red`, `writer`) |
| Lab targets | 4 (`reverse-lab`, `recon-lab`, `blue-lab`, `ctf-lab`) |

## What is not claimed

- The 52 PNGs were counted and sampled for dimensions, not visually reviewed
  one by one during this pass.
- The labs were not started during this pass; their scripts and compose files
  were read, not executed.
- The Windows and macOS install paths were not exercised on this host.

Re-run instructions are in `docs/TEST_HARNESS.md`. The trust model behind the
seal is in `docs/TRUST.md`.
