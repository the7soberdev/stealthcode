# headroom — local, no key

Context headroom analysis for long sessions: measures how much context remains and reports utilization.

- **Type:** local process
- **Key:** none
- **Command:** `/PATH/TO/.local/bin/headroom mcp serve` (live instance: `~/.local/bin/headroom mcp serve`)
- **Timeout:** not overridden in the instance config
- **Install:** install the `headroom` CLI so `headroom mcp serve` runs from the configured path.
- **Scopes:** local context metrics only — no network, no credentials.
- **Verify:** call its status/metrics tool and confirm a numeric reading.
