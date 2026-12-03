# figma — remote, OAuth sign-in

Official Figma MCP: read designs into code, push code/designs into Figma, Code Connect, FigJam, and design-system lookup.

- **Type:** remote HTTP
- **Key:** none in config — OAuth browser login
- **URL:** `https://mcp.figma.com/mcp`
- **Timeout:** startup 60000, catalog 60000, execution 60000
- **Install:** no binary. On first use (the GUI design pane), open the OAuth flow and sign into the Figma account that owns the target file. Create a session with the file key before file tools; reuse the returned session UUID.
- **Scopes:** file read/screenshot/metadata, design-system and library lookup, `use_figma`, `generate_figma_design`, Code Connect maps, generative plugins and shaders. Skills are preferred (`/figma-design-to-code`, `/figma-use`, `/figma-generate-design`, etc.).
- **Verify:** open a known file by key and request its metadata; a 401 means sign-in is incomplete.
