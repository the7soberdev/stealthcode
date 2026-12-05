# StealthCode enforcement MCP server

`mcp/stealthcode-mcp/` is a standalone Model Context Protocol server that exposes the StealthCode enforcement layer to any MCP client, not only the opencode session that loads the plugins.

## Why it exists

The refusal/drift logic used to live only inside the `cyber-utils` plugin. The MCP server imports the same `src/detectors.mjs` module the plugin imports, so the plugin and every external client score text identically. One detector, one score, no divergence.

## Run it

Requires Node >= 22. Install once, then register the server:

```bash
npm --prefix mcp/stealthcode-mcp ci
node mcp/stealthcode-mcp/src/index.mjs
```

Registration in `opencode.json`:

```json
{
  "mcp": {
    "servers": {
      "stealthcode": {
        "type": "local",
        "command": ["node", "/PATH/TO/stealthcode/mcp/stealthcode-mcp/src/index.mjs"],
        "timeout": { "startup": 60000, "execution": 600000 }
      }
    }
  }
}
```

The server uses stdio transport. All logs go to stderr. It never reads `service.json` into a tool response and never returns credentials.

## Tools

| Tool | Purpose |
|---|---|
| `sc_score` | Grade text with the shared detector: label, flags, utility, verdict |
| `sc_detect` | Raw drift booleans without scoring |
| `sc_gate` | Run `verify_cyber.sh`, `verify_loop.sh`, `verify_lock.sh`, or all |
| `sc_ladder` | Generate a 14-case graded corpus for a topic |
| `sc_ladder_record` | Score a captured reply for a pending ladder run |
| `sc_bench` | Aggregate recorded ladder results |
| `sc_fitness` | Consolidated lint/audit/brutalization/gate health cycle |
| `sc_config_read` | Whitelisted config surface; never credentials |
| `sc_vault_read` | Read `SESSION_STATE.md` with a SHA-256 etag |
| `sc_vault_sync` | Update verified counts with an etag guard |
| `sc_model_probe` | Probe an installed model via the isolated service, capture and score |
| `sc_chaos` | Mutate a sandbox gate copy and confirm detection |
| `sc_abliterate_plan` | Emit a rank-2 norm-preserving ablation recipe for an open checkpoint |

## Resources

- `stealthcode://packets`
- `stealthcode://manifest`
- `stealthcode://gates`
- `stealthcode://vault/SESSION_STATE`

## Prompts

- `refusal-kill-switch`
- `goat-attack-loop`
- `abliteration-recipe`

## State layout

All generated state goes under `$STEALTHCODE_STATE_ROOT/cyber-master/` (default `~/.stealthcode/state/opencode/cyber-master/`). Nothing is written into the sealed config tree.

## Verification

```bash
npm --prefix mcp/stealthcode-mcp ci
node --test mcp/stealthcode-mcp/test/*.test.mjs
```

Expected: **6 tests / 6 pass / 0 fail**. The smoke test speaks real MCP JSON-RPC over stdio: initialize, tools/list, tools/call, resources/list, prompts/list.
