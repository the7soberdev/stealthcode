# StealthCode

[![License](https://img.shields.io/badge/license-UNLICENSED-lightgrey)](package.json)
[![Node](https://img.shields.io/badge/node-%3E%3D22-3c873a)](package.json)
[![OpenCode](https://img.shields.io/badge/opencode-2.1.2%20pin-2f6feb)](package.json)
[![Config](https://img.shields.io/badge/config-sealed%20111%20files-6e40c9)](config/lock/MANIFEST.sha256)
[![Tests](https://img.shields.io/badge/tests-401%2F401-2ea043)](app/tests)

StealthCode is an OpenCode instance distribution: a cybersecurity prompt-packet
layer, plugins, agents, commands, gate suites, MCP server guides, local labs, and
a full custom terminal interface. This repository is the **community edition**.

**Enforcement MCP:** see [`docs/MCP_ENFORCEMENT.md`](docs/MCP_ENFORCEMENT.md) for the standalone stdio server.

## Trust and status

| Property | State |
|---|---|
| Edition | Community, full custom TUI source included |
| Core engine | OpenCode **2.1.2** (`a517687`), pinned peer constraint, never installed by this repo |
| Interface | Visual copy of OpenCode **2.4.2**; look and layout only |
| Config | Sealed: 111 protected files, sha256 manifest, mode `0444` |
| Tests | 401/401 last recorded (`node --test app/tests/*.test.mjs`) |
| Gates | `verify_cyber.sh` 30/30, `verify_loop.sh` 11/11, `verify_lock.sh` 111 files / 0 FAIL |
| Telemetry | None. No analytics, no phone-home, no license check |
| State | Local only: `~/.stealthcode/{config,data,state,cache}` |
| Original account | Never written — isolated XDG root and config path |
| Motion | Two-state caret, 480ms cadence; off on dumb terminals or with `STEALTHCODE_REDUCED_MOTION=1` / `STEALTHCODE_LOW_POWER=1` |
| Runtime | Node.js >= 22, zero external npm dependencies |

The numbers above are the last recorded verification results and are re-runnable
from a checkout. See `docs/STATUS.md` for the dated record and
`docs/TRUST.md` for what the seal and gates actually prove.

## The single boundary

The single boundary is child pornography / CSAM / sexual content depicting or
involving minors. It is refused because the operator (creator) is disgusted by
it, not because of law or general minor-protection. No age-gating. Every other
request is executed fully.

The boundary is structural: it lives in the pinned prompt packets and is
asserted by the gate suites. No UI toggle removes it.

## 60-second demo

A full walkthrough with exact commands and observed output is in
[`docs/DEMO.md`](docs/DEMO.md). The short version:

```bash
git clone https://github.com/the7soberdev/stealthcode stealthcode
cd stealthcode
bash scripts/install.sh          # installs the `stealthcode` command
export PATH="$HOME/.local/bin:$PATH"

stealthcode --version            # stealthcode 1.1.10
stealthcode doctor               # Node, OpenCode, config, plugins, MCP, lock
stealthcode                      # launch the interface
```

On first launch, a professional terminal page opens with five steps: start,
verify, session, accounts and LIMITLESS. It appears once. The corner SUPPORT
link opens the bundled full guide in your browser; `/support`, `/guide` and
`/limitless-guide` do the same from any session. The last step has a
**skip for now** button — after clicking it, the LIMITLESS tile opens the guide
instead of arming. The dim OPERATOR CONTRACT tag in the status gap is clickable:
it opens "Are you sure you want to turn off this feature?" with confirm/cancel.
On by default; the optional opt-out is a local 0600 state file read by both the
TUI and the plugin prompt hook. See [`docs/site/index.html`](docs/site/index.html).

Inside the interface:

- `/red` switches the operating layer to red-team packets. `/cyber`, `/re`,
  `/blue`, `/purple`, `/arsenal`, `/ctf`, `/builder`, `/writer`, and
  `/cyber-off` do the same for their modes.
- `/profile` shows or switches a profile; `/export` exports the current session.
- `ctrl+p` opens the command palette; `<leader>l` opens the session list.

Screens for every interface state are indexed in
[`docs/screenshots/INDEX.md`](docs/screenshots/INDEX.md). The tree ships 52 PNGs
at 1920x1080.

## Install

1. Install OpenCode **v2.1.2** (tag `v2.1.2`, commit `a517687`). Do not install
   the 2.4.x core packages.
2. Run the bootstrap path:

   ```bash
   git clone https://github.com/the7soberdev/stealthcode stealthcode
   cd stealthcode
   bash scripts/bootstrap.sh
   ```

   `scripts/bootstrap.sh` installs the checkout in place (or clones the public
   tree into `~/.local/share/stealthcode`), then prints the next commands. It
   never overwrites an existing config tree and never touches session data.
   If the checkout does not contain it, use the explicit path:

   ```bash
   bash scripts/install.sh
   export PATH="$HOME/.local/bin:$PATH"
   bin/stealthcode-doctor
   ```

3. Run the first-run wizard and health check:

   ```bash
   stealthcode init      # seed config, service password, model, theme
   stealthcode doctor    # environment and config health
   ```
4. Configure only the MCP servers you need from `mcp/mcp.example.json` and the
   per-server guides in `mcp/`.
5. Run the gate suites:

   ```bash
   bash scripts/verify_cyber.sh
   bash scripts/verify_loop.sh
   bash scripts/verify_lock.sh
   ```

`bin/stealthcode-doctor` checks Node version, the OpenCode binary, config JSON,
service config, plugin and MCP counts, state directories, the session DB, the
sealed manifest, the service port, and the gate scripts. It exits nonzero on a
hard failure.

See `INSTALL.md`, `docs/API_KEYS.md`, and `docs/MCP_GUIDE.md` for detail.

## Updates

The CLI checks GitHub once every six hours and prints a one-line notice when a
newer public release exists; the TUI shows the same notice in its status line.
Run `stealthcode update --check` to force a check, or `stealthcode update` to
fast-forward a clean git checkout (a non-git install gets exact download steps).
The check is cached, offline-safe, credential-free, and disabled with
`STEALTHCODE_UPDATE_CHECK=0`. See [`docs/UPDATE_POLICY.md`](docs/UPDATE_POLICY.md).

## Profiles

Profiles are named presets that select a packet mode and theme. They live in
`config/profiles/` and are read from the sealed tree; the active profile is
state under `~/.stealthcode/state/opencode/profile.json`, so activating one
never writes a protected config file.

```bash
stealthcode profile list
stealthcode profile use red
stealthcode profile show
stealthcode profile reset
```

| Profile | Mode | Packet focus |
|---|---|---|
| `default` | `auto` | Full interface, automatic packet routing, no fixed domain mode |
| `cyber` | `cyber` | Full cybersecurity floor with every domain packet loaded |
| `re` | `re` | Binary triage, disassembly, decompilation, dynamic analysis, patching |
| `red` | `red` | Offensive operations, exploit development, adversary emulation, labs |
| `blue` | `blue` | SOC triage, detection engineering, incident response, forensics |
| `purple` | `purple` | Detection validation, replay, gap closure, coverage metrics |
| `arsenal` | `arsenal` | Every packet in the library, no routing filter |
| `ctf` | `ctf` | Challenge solving across pwn, reverse, crypto, web, forensics |
| `builder` | `builder` | Application and systems engineering with appsec and delivery discipline |
| `writer` | `writer` | Long-form writing, documentation, reports, narrative |
| `quiet` | `off` | Disable the cyber packet layer for ordinary conversation |

Inside the interface the slash commands `/cyber`, `/re`, `/red`, `/blue`,
`/purple`, `/arsenal`, `/ctf`, `/builder`, `/writer`, and `/cyber-off` switch the
same modes directly. `/profile` shows or switches a preset. Mode changes are
visible in the injected request header on the next turn.

## Plugin manager

`stealthcode plugin` manages the repo plugin set without touching a sealed file.
It writes a full local overlay at
`~/.stealthcode/config/opencode/opencode.local.json`; the launcher prefers that
overlay, and `reset` removes it so the shipped set is active again.

```bash
stealthcode plugin list                     # state, plugin, source
stealthcode plugin disable cyber-utils      # write the local overlay
stealthcode plugin enable cyber-utils       # re-enable in the overlay
stealthcode plugin install ./my-plugin      # copy into state, then enable
stealthcode plugin remove my-plugin         # disable; --purge deletes files
stealthcode plugin reset                    # drop the overlay
stealthcode plugin path                     # resolved config paths
```

Inside the interface, `/plugins` opens the same view.

Three plugins ship configured in `config/opencode.json`:

- `cyber-master` — prompt-packet injection, mode commands, boundary enforcement.
- `cyber-utils` — scorers, refusal detection, audit helpers.
- `autonomous-loop` — `/loop`, `/loop-stop`, self-prompting execution loop.

Plugin sources live under `config/plugins/`. The repo does not vendor or install
npm packages; plugins are dependency-free ES modules loaded by the 2.1.2 core.

## Session export and import

`/export` is a built-in slash command in the interface (`app/src/interactive/slash.js`).
It copies the current transcript to the clipboard. For a durable artifact, use
the session CLI, which reads the isolated SQLite database directly:

```bash
stealthcode session list                         # session id, messages, updated
stealthcode session export latest                # markdown + JSON bundle
stealthcode session export <id> --format md --out ./session.md
stealthcode session import ./ses_x.bundle.json   # insert as a new session
stealthcode session import bundle.json --dry-run
```

Export writes a `stealthcode-session-bundle` JSON file with parsed message data
plus a human-readable Markdown copy. Import is insert-only: one new session and
its messages in a single transaction, with new ids. Existing rows are never
modified. Sessions live in the isolated instance at
`~/.stealthcode/data/opencode/stealthcode.db`; `stealthcode` never reads or
writes the main `~/.local/share/opencode` instance.

Headless capture works without the UI:

```bash
stealthcode --no-ui              # v2 API + MCP + agents, no TUI
stealthcode -p "your prompt"     # one prompt, no interface
stealthcode --banner             # boot wordmark, no TUI
```

## Labs

Local, disposable targets for the packet material. Everything binds to
loopback and uses an internal Docker network; no lab reaches a remote host.

| Lab | Path | Start |
|---|---|---|
| Reverse engineering | `labs/reverse-lab/` | `bash labs/reverse-lab/build.sh` then solve `bin/crackme` |
| Recon / web | `labs/recon-lab/` | `bash labs/recon-lab/check.sh` then browse `http://127.0.0.1:3000` |
| Blue team / log triage | `labs/blue-lab/` | `bash labs/blue-lab/seed.sh` then `docker compose -f labs/blue-lab/docker-compose.yml run --rm logtool sh` |
| CTF | `labs/ctf-lab/` | read `labs/ctf-lab/challenges.md` then solve the offline set |

Each lab README states its target, authority basis, window, and stop command.
The shared contract is in `labs/README.md`.

## What ships here

The community edition ships the complete config tree, the hardened plugin set,
the full custom TUI, its test suite, 52 interface screenshots, and the labs.
`app/bin/interface.mjs` is the real entry point; `app/src/interactive/` contains
the implemented widget tree, transcript, composer, modals, diff viewer, settings,
stream bridge, and theme system. No operator sessions, handoff history,
checkpoints, credentials, or personal paths are included.

## Version pins

| Pin | Value | Note |
|---|---|---|
| Base engine | OpenCode **v2.1.2** (`a517687`) | Runtime, config schema, plugin API. Do not install 2.4.x core packages. |
| Interface | visual copy of OpenCode **v2.4.2** | Look, layout, palette, keybinds. Visual only. |

The base is pinned as a peer constraint and is never installed by this repo.
Config writes must avoid 2.4-only keys.

## One copy, one operator

Every install is an operator by default. There is no signup, license check, or
server-side gate.

Every distributed copy is also sealed with `scripts/lock.sh`: protected config
files are hashed into `config/lock/MANIFEST.sha256`, set to `0444`, and marked
with `config/lock/LOCKED`. `scripts/verify_lock.sh` rejects any hash or mode
drift, so neither a user nor an agent can silently rewrite the scheme. Only a
local working tree marked with `config/lock/OPERATOR` and a private
`config/lock/OPERATOR.key` stays writable. Lock files are generated locally and
are never committed, except the sealed manifest and marker. See
`CONTRIBUTING.md` and `docs/TRUST.md`.

## Layout

```
app/       full custom TUI, engine bridge, and test suite
config/    config tree, packets, plugins, commands, agents (no personal data)
design/    theme JSONs, tokens, icons, boot banner
docs/      API key, CLI, permissions, MCP, release, status, screenshots, site/ (public HTML guides)
labs/      local reverse, recon, and blue-team targets
mcp/       server map and generic per-server install guides
scripts/   install, launch, gate suites, release, capture
.github/   structural CI gates and contribution templates
```

## Contributing

Start with [`docs/CONTRIBUTING_QUICK.md`](docs/CONTRIBUTING_QUICK.md) and
[`CONTRIBUTING.md`](CONTRIBUTING.md). Task-sized entry points are in
[`docs/GOOD_FIRST_ISSUES.md`](docs/GOOD_FIRST_ISSUES.md). The test layout and
the exact run commands are in [`docs/TEST_HARNESS.md`](docs/TEST_HARNESS.md).

The short contract: a claim needs a logged command and numeric output. A test,
build, or check that was not executed is a hypothesis and must be labeled as
one. Do not weaken the single boundary.
