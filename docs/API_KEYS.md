# API keys and credentials

No real credential is committed. Two placeholder forms are preserved because the instance uses both:

- `{env:NAME}` — read from an environment variable at runtime.
- `{file:/path/to/key}` — read from a local key file at runtime.

Literal placeholder strings (`xbox-local`, `REPLACE_WITH_LOCAL_SERVICE_PASSWORD`) are safe and ship as-is.

## Server key map (ADR-0007 §5)

| Server | Type | Key | Where |
|---|---|---|---|
| playwright | local | none | bundled binary path |
| blender | local | none | `~/.local/bin/mcp-for-blender` |
| headroom | local | none | `~/.local/bin/headroom mcp serve` |
| roblox-studio | local | none | Studio MCP proxy |
| obsidian | local | none | 3 vault paths incl. StealthCode vault |
| threejs-devtools-mcp | local | none | `DEV_PORT=4173`, `HEADLESS=true` |
| figma | remote | OAuth login | `https://mcp.figma.com/mcp` — sign in, no key in config |
| tripo-ai | local | `TRIPO_API_SECRET` | `{env:TRIPO_API_SECRET}` or `{file:/path/to/tripo.key}` |
| meshy-ai | local | `MESHY_API_KEY` | `{env:MESHY_API_KEY}` or `{file:/path/to/meshy.key}` |
| context7 | remote | none | `https://mcp.context7.com/mcp`, `oauth: false` |

## Instance-level placeholders

| File | Field | Form |
|---|---|---|
| `config/service.json` | `password` | `REPLACE_WITH_LOCAL_SERVICE_PASSWORD` — set locally before first start |
| `config/opencode.json` | `providers.xbox-local.settings.baseURL` | `http://HOST:PORT/v1` — local LLM endpoint |
| `config/opencode.json` | `providers.xbox-local.settings.apiKey` | `xbox-local` — local placeholder, not a credential |
| `mcp/mcp.example.json` | tripo/meshy env values | `{env:...}` references |

## Setup steps

1. Copy `mcp/mcp.example.json` into your config as the `mcp` block (or merge into `opencode.json`).
2. Export `TRIPO_API_SECRET` and `MESHY_API_KEY`, or switch those two entries to `{file:...}` paths.
3. Sign into Figma on first design-pane open. Nothing is stored in config.
4. Verify a status call: all 10 servers report connected.

## Rules

- The settings writer must show source attribution (`env` vs `file`) per key and never rewrite a value it did not create.
- Prefer env vars for ephemeral keys; key files for persistent local installs. Keep key files outside the repo and out of git.
- `.gitignore` excludes `config/lock/OPERATOR.key`, `*.key`, `.env`, and `secrets/`.
- If a sealed edition is locked, a script cannot rewrite these values until unlocked — by design.
