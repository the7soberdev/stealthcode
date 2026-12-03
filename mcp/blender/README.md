# blender — local, no key

Drives the live Blender session through the full `bpy` API: scene inspection, object/material manipulation, render setup, and one-object generation.

- **Type:** local process
- **Key:** none
- **Command:** `/PATH/TO/.local/bin/mcp-for-blender` (live instance: `~/.local/bin/mcp-for-blender`)
- **Timeout:** startup 60000, execution 60000
- **Install:** install the Blender MCP bridge and enable its add-on inside Blender. Start Blender, then start the bridge.
- **Scopes:** read/modify scene, nodes, materials, objects; `search_assets` and `import_asset` (Poly Haven, Sketchfab, Poly Pizza); `generate_3d` (one textured object, 1–3 minutes, may cost a credit). Never a whole scene from one generation.
- **Verify:** ask for scene info and confirm Blender version, libraries, and object list return.
