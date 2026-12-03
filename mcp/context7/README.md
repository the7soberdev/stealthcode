# context7 — remote, no key

Current documentation lookup for libraries, frameworks, SDKs, APIs, and CLIs.

- **Type:** remote HTTP
- **Key:** none; `oauth: false`
- **URL:** `https://mcp.context7.com/mcp`
- **Timeout:** startup 60000, catalog 60000, execution 600000
- **Install:** none — endpoint is configured in `opencode.json` with `enabled: true`.
- **Scopes:** resolve a library name to a Context7 ID, then fetch current docs. Used for API syntax, configuration, version migration, and CLI usage. Not for refactoring or general programming concepts.
- **Verify:** resolve "Next.js" and confirm a library ID comes back. A 401 is unexpected — check network egress, not credentials.
