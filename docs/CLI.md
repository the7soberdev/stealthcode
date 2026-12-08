# StealthCode CLI — v1.1.11

`stealthcode` works identically from a published install and from a local checkout. The front layer (`bin/stealthcode`) handles StealthCode's own commands, then hands off to `scripts/stealthcode-launch`, which isolates config/data/state/cache and starts the pinned OpenCode 2.1.2 core.

## Commands

| Command | What it does |
|---|---|
| `stealthcode` | Start with the graphical interface (isolated instance) |
| `stealthcode --version` / `-v` | Print `stealthcode 1.1.11` — StealthCode's version, not the core's |
| `stealthcode --help` / `-h` | Full help |
| `stealthcode --no-ui` / `--serve` | Headless: v2 API + MCP + agents, no TUI and no web UI |
| `stealthcode -p "prompt"` / `--prompt` | One prompt, no interface |
| `stealthcode -c` / `--continue` | Resume last session |
| `stealthcode -s ID` / `--session` | Resume a specific session |
| `stealthcode --banner` | Print the boot wordmark and exit |
| `stealthcode init` | First-run wizard: profile, mode, checks |
| `stealthcode doctor` | Health check for Node, config, engine, service, profile, and lock |
| `stealthcode api METHOD ROUTE` | Call the isolated service API directly (`GET /api/command`) |
| `stealthcode guide [support\|limitless\|accounts]` | Open the bundled full guide in the browser (or the hosted URL when configured) |
| `stealthcode update [--check]` | Check for / apply the latest public release |
| `stealthcode profile list` | List the 11 profile presets and mark the active one |
| `stealthcode profile use NAME` | Activate a preset and write `$STATE/state/opencode/profile.json` |
| `stealthcode profile show` / `mode` / `reset` / `path` | Inspect, set the packet mode, clear, or print the state path |
| `stealthcode plugin list` | State, plugin, and resolved source path |
| `stealthcode plugin enable` / `disable` / `install` / `remove` / `reset` / `path` | Manage the local overlay without editing the sealed base |
| `stealthcode session list` | List isolated sessions with message counts and timestamps |
| `stealthcode session export ID\|latest` | Write a Markdown + JSON bundle |
| `stealthcode session import FILE` | Insert a bundle as a new session (`--dry-run` supported) |
| `stealthcode run ...` | One-shot run in the isolated instance |
| `stealthcode verify` | Run the isolation report (roots, config sources, plugins, database) |
| `stealthcode service ...` | start / stop / status / restart |
| `stealthcode mcp ...`, `stealthcode debug ...` | passed through to the core |
| `stealthcode /path/to/project` | Start the interface in that directory |

## Motion and low-power terminals

Animation is limited to a two-state caret and the loading spinner. Set any of
`STEALTHCODE_ANIM=0`, `STEALTHCODE_REDUCED_MOTION=1`, or `STEALTHCODE_LOW_POWER=1`
to disable it. `TERM=dumb` is disabled automatically. The idle repaint is
unreferenced and stops while a turn is running.

## Headless mode

`stealthcode --no-ui` uses the core's `serve` subcommand (2.1.2's `--server` flag requires a bind address and is not used here). It prints a local listen URL and one-time password, then stays up. Expected output begins:

```
server listening on http://127.0.0.1:4096
server password <one-time>
```

No TUI or web UI is loaded. MCP servers and agents still initialize from the isolated config. Set `STEALTHCODE_ROOT` to change the state directory.

## Why `--version` is the StealthCode version

The old local launcher forwarded `-v`/`--version` straight to the OpenCode binary, which returned the core's version. The new front layer intercepts it and prints StealthCode's own version. The core version is always 2.1.2 (see `package.json` `stealthcode.opencode`); the interface visually copies 2.4.2 but does not install or run a newer core.

## Install from the repo

```bash
bash scripts/install.sh          # installs to ~/.local/bin by default
export PATH="$HOME/.local/bin:$PATH"
stealthcode --version            # stealthcode 1.1.11
stealthcode init                 # first-run profile and checks
stealthcode doctor               # verify the install
```

The published one-command bootstrap is:

```bash
curl -fsSL https://raw.githubusercontent.com/the7soberdev/stealthcode/main/scripts/bootstrap.sh | bash
```

`install.sh` is idempotent: it seeds the config tree only when empty and never overwrites an existing config or credential. Override with `STEALTHCODE_PREFIX` and `STEALTHCODE_ROOT`. The installer locates an existing OpenCode binary; if the 2.1.2 core lives elsewhere, set `STEALTHCODE_BIN`.

## Isolation

Every mode runs with its own `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_STATE_HOME`, `XDG_CACHE_HOME`, `TMPDIR`, a distinct `OPENCODE_DB`, and project/Claude config disabled. Inherited `OPENCODE_*` variables are stripped before launch so a remote server or project override cannot redirect the instance into the main one. Published installs can point config at the repo tree by setting `STEALTHCODE_USE_REPO_CONFIG=1`.
