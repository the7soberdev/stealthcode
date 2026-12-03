# roblox-studio — local, no key

Studio MCP proxy bridging the agent into a running Roblox Studio instance (EXAMPLE_PROJECT work).

- **Type:** local process
- **Key:** none
- **Command:** `/PATH/TO/.local/share/roblox-mcp/roblox-studio-mcp` (live instance: `~/.local/share/roblox-mcp/roblox-studio-mcp`)
- **Timeout:** startup 60000, execution 60000
- **Install:** install the Studio MCP proxy binary and the Studio plugin it connects to. Open the target place in Studio before using the tools.
- **Scopes:** inspect and modify Studio scene, scripts, and properties inside the open place.
- **Verify:** request the Studio scene tree; a populated tree means the proxy is attached.
