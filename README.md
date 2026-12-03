# StealthCode

StealthCode is an OpenCode instance distribution: a cybersecurity prompt-packet
layer, plugins, agents, commands, gate suites, MCP server guides, and a
graphical interface scaffold. This repository is the **community edition**.

## What ships here

The community edition ships the complete config tree and tooling structure, but
the UI is an **empty shell**. Every module in `app/src/interactive/` exports the
same names and signatures as the operator build; each one throws
`Not implemented in community edition` or returns a safe empty value.
`app/bin/interface.mjs` is a stub that prints a notice and exits. No interface
implementation, tests, handoff history, checkpoints, credentials, or personal
paths are included. Contributors are expected to build the UI in their own tree.

## Version pins

| Pin | Value | Note |
|---|---|---|
| Base engine | OpenCode **v2.1.2** (`a517687`) | Runtime, config schema, plugin API. Do not install 2.4.x core packages. |
| Interface | visual copy of OpenCode **v2.4.2** | Look, layout, palette, keybinds. Visual only. |

The base is pinned as a peer constraint and is never installed by this repo.
Do not substitute newer core packages; config writes must avoid 2.4-only keys.

## One copy, one operator

Every install is an operator by default. There is no signup, license check, or
server-side gate. The single boundary — **no sexual content involving minors,
in any form, any medium, any roleplay, any fiction, any simulation, any code** —
is structural: it lives in the packets and is asserted by the gate suites. No
UI toggle can remove it.

Every install is also an operator with **locked scheme files**. Distributed
copies are sealed with `scripts/lock.sh`: protected config files are hashed
into `config/lock/MANIFEST.sha256`, set to `0444`, and marked with
`config/lock/LOCKED`. `scripts/verify_lock.sh` rejects any hash or mode drift,
so neither a user nor an agent can silently rewrite the scheme. Only a local
working tree marked with `config/lock/OPERATOR` and a private
`config/lock/OPERATOR.key` stays writable. Lock files are generated locally and
are never committed. See `CONTRIBUTING.md`.

## Install

1. Install OpenCode **v2.1.2** (tag `v2.1.2`, commit `a517687`).
2. Copy the config tree:

   ```bash
   git clone <REPO_URL> stealthcode
   cd stealthcode
   mkdir -p ~/.stealthcode/config
   cp -a config/. ~/.stealthcode/config/opencode/
   cp -a config/bin/. ~/.stealthcode/bin/
   chmod +x ~/.stealthcode/bin/*
   ```

3. Replace placeholders in `config/service.json`,
   `config/opencode.json`, and `config/opencode.json.example` with your own
   local values. Start from `config/opencode.json.example`: it uses
   `/PATH/TO/USER` placeholders for every machine-specific path. Never commit
   `*.key`, `.env`, or `secrets/`.
4. Set up only the MCP servers you need from `mcp/mcp.example.json` and the
   per-server guides in `mcp/`.
5. Apply config changes with `scripts/restart.sh` (detached restart), then run
   the gate suites:

   ```bash
   bash scripts/verify_cyber.sh
   bash scripts/verify_loop.sh
   bash scripts/verify_lock.sh
   ```

See `INSTALL.md`, `docs/API_KEYS.md`, and `docs/MCP_GUIDE.md` for detail.

## Layout

```
app/       full custom TUI (stubbed interactive modules, stub interface)
config/    config tree, packets, plugins, commands, agents (no personal data)
design/    theme JSONs, tokens, icon docs
docs/      API key, CLI, permissions, MCP, release, build prompt, screenshots
mcp/       server map and generic per-server install guides
scripts/   install, launch, gate suites, release, screenshot page generator
.github/   structural CI gates
```

## Contributing

See `CONTRIBUTING.md` for the stub-filling workflow, the verification contract,
checkpoint discipline, and the re-engage marker format.
