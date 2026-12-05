# Install

No external download of the config tree is needed — everything ships in this repo. The only things to install are the pinned OpenCode runtime and the few MCP binaries you want to use.

## 1. Pin the base runtime

Install OpenCode **v2.1.2** (tag `v2.1.2`, commit `a517687`). Do not substitute 2.4.x core packages: the interface is a visual copy of 2.4.2 only. Config writes must avoid 2.4-only keys (`timezone`, `automations`, `experimental.model_speeds`, `part_rows`, `compaction.background`); convert `compaction.buffer` percentages to integer tokens. See ADR-0007 §12.2.

## 2. Place the config

```bash
git clone <REPO_URL> stealthcode
cd stealthcode
mkdir -p ~/.stealthcode/config
cp -a config/. ~/.stealthcode/config/opencode/
cp -a config/bin/. ~/.stealthcode/bin/
chmod +x ~/.stealthcode/bin/*
```

The mirrored files contain absolute paths from the operator's machine (`~/...`). Replace them with your own paths after copying. `config/opencode.json.example` uses `/PATH/TO/USER` placeholders and is the template to work from.

## 3. Fill the placeholder values

| File | Placeholder | Replace with |
|---|---|---|
| `config/service.json` | `REPLACE_WITH_LOCAL_SERVICE_PASSWORD` | your local service password |
| `config/opencode.json` | `xbox-local` / `http://HOST:PORT/v1` | your local OpenAI-compatible endpoint |
| `config/opencode.json` | `{env:TRIPO_API_SECRET}` | env var or `{file:/path/to/tripo.key}` |
| `config/opencode.json` | `{env:MESHY_API_KEY}` | env var or `{file:/path/to/meshy.key}` |

Full detail in `docs/API_KEYS.md`. Never overwrite a key you did not create.

## 4. MCP servers

`mcp/mcp.example.json` is the 10-server map. Eight are local, one is remote OAuth (Figma), one is remote without a key (Context7). Sign into Figma when the design pane first opens. See `docs/MCP_GUIDE.md` and each `mcp/<server>/README.md`.

## 5. Restart and verify

Config writes are never applied inline — active chats abort on hot reload. Apply with the detached restart:

```bash
scripts/restart.sh 2     # detached, survives the calling shell
~/.stealthcode/config/opencode/verify_cyber.sh
~/.stealthcode/config/opencode/verify_loop.sh
```

Expected: `30 PASS / 0 FAIL` and `11 PASS / 0 FAIL`. Then confirm 11/11 MCP servers report connected.

## 6. Sealed editions

If you received a sealed copy (`config/lock/LOCKED` present), config files are `0444` and hashed. Edit nothing until you have read `config/lock/README.md` and run `scripts/unlock.sh` with your own operator key. `scripts/verify_lock.sh` is the tamper gate.

## Platform notes

- **Linux** — native path; XFCE tray launcher included in `config/bin/`.
- **macOS** — same `~/.stealthcode` layout; replace terminal opener in the tray/TUI launchers.
- **Windows** — use WSL or map `%USERPROFILE%\.stealthcode`; adjust shell-specific launchers. The gate suites expect a POSIX shell.
