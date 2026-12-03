# obsidian — local, no key

Vault search, read, and write across three configured vaults.

- **Type:** local process
- **Key:** none
- **Command (live instance):** `node .../obsidian-mcp/dist/main.js serve --vault knowledge=/PATH/TO/EXAMPLE_KNOWLEDGE --vault EXAMPLE_PROJECT=/PATH/TO/EXAMPLE_PROJECT --vault stealthcode=/PATH/TO/EXAMPLE_VAULT`
- **Timeout:** startup 60000, execution 60000
- **Install:** install `obsidian-mcp`, then register each vault path. Never create a duplicate vault or a nested `.obsidian` directory. Destructive operations are journaled under `.obsidian-mcp`.
- **Scopes:** list vaults, read/write/delete notes by etag, search, graph-aware note operations. Local REST API, when enabled, binds strictly to `127.0.0.1` and never overwrites an existing API key.
- **Verify:** list vaults; expect exactly the three configured names.
- **Canonical mapping:** ADR-0007 lives in the `stealthcode` vault under `03_DECISIONS_AND_ADR/`.
