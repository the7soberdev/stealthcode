# MCP guide

Ten servers ship in `mcp/mcp.example.json` and `config/opencode.json`. Eight are local processes, two are remote HTTP endpoints.

## Quick reference

| Server | Local/remote | Key | Guide |
|---|---|---|---|
| playwright | local | none | `mcp/playwright/README.md` |
| blender | local | none | `mcp/blender/README.md` |
| headroom | local | none | `mcp/headroom/README.md` |
| roblox-studio | local | none | `mcp/roblox-studio/README.md` |
| obsidian | local | none | `mcp/obsidian/README.md` |
| threejs-devtools-mcp | local | none | `mcp/threejs-devtools-mcp/README.md` |
| figma | remote OAuth | sign-in | `mcp/figma/README.md` |
| tripo-ai | local | `TRIPO_API_SECRET` | `mcp/tripo-ai/README.md` |
| meshy-ai | local | `MESHY_API_KEY` | `mcp/meshy-ai/README.md` |
| context7 | remote | none | `mcp/context7/README.md` |

## Install flow

1. Install the local binaries listed in each server README. No server is required for the core instance to run — disabled ones simply report disconnected.
2. Copy `mcp/mcp.example.json` into config, replacing the `/PATH/TO/...` paths with the real absolute paths on your machine.
3. Set the two keyed servers from `docs/API_KEYS.md` (env or file form). Sign into Figma once.
4. Confirm 10/10 connected with a status call in the instance.

## Config writer rules

- Preserve both secret forms (`{env:...}`, `{file:...}`).
- Never rewrite a key the writer did not create; always display the source.
- Stage config writes and apply with `scripts/restart.sh` — never inline-restart.
- Strip 2.4-only fields before writing to a 2.1.2 config (ADR-0007 §12.2).

## Troubleshooting

| Symptom | Check |
|---|---|
| server missing | binary path in `opencode.json` still points at the original operator's home |
| auth failure | env var not exported in the isolated instance's environment |
| Figma 401 | OAuth sign-in not completed in the GUI |
| Context7 401 | none expected — it has `oauth: false`; check network |
| startup timeout | raise `timeout.startup` (tripo/meshy use 15s, execution 600000) |
| hot-reload abort | config was written inline; use detached restart |

At 2.1.2, MCP push events and heartbeats do not exist; the interface must render those controls as disabled with "requires newer base".
