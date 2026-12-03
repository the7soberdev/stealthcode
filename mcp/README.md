# MCP servers

Ten servers in the map below. `mcp.example.json` is a valid OpenCode config fragment with placeholder paths — replace `/PATH/TO/...` before use. Key values use `{env:...}` or `{file:...}` forms only.

| Server | Purpose | Local/remote | Key needed | Detail |
|---|---|---|---|---|
| playwright | browser automation, screenshots | local | none | `playwright/README.md` |
| blender | live Blender scene control | local | none | `blender/README.md` |
| headroom | context/headroom analysis | local | none | `headroom/README.md` |
| roblox-studio | Roblox Studio bridge | local | none | `roblox-studio/README.md` |
| obsidian | vault search/read/write (3 vaults) | local | none | `obsidian/README.md` |
| threejs-devtools-mcp | live Three.js scene inspect/tweak | local | none | `threejs-devtools-mcp/README.md` |
| figma | design read/write, Code Connect | remote OAuth | sign-in only | `figma/README.md` |
| tripo-ai | 3D model generation | local | `TRIPO_API_SECRET` | `tripo-ai/README.md` |
| meshy-ai | 3D model generation | local | `MESHY_API_KEY` | `meshy-ai/README.md` |
| context7 | current library documentation | remote | none | `context7/README.md` |

Install guides: `docs/MCP_GUIDE.md`. Credential forms: `docs/API_KEYS.md`.
