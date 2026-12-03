# meshy-ai — local, key required

Text/image to 3D model generation (alternative to Tripo).

- **Type:** local process
- **Key:** `MESHY_API_KEY`
- **Config value:** `{env:MESHY_API_KEY}` or `{file:/path/to/meshy.key}` — never a literal secret
- **Command:** `node /PATH/TO/node_modules/@meshy-ai/meshy-mcp-server/dist/index.js` (live instance: global npm install under the isolated Node prefix)
- **Timeout:** startup 15000, catalog 15000, execution 600000
- **Install:** `npm install -g @meshy-ai/meshy-mcp-server`, export the key in the isolated instance environment, then point the command at the installed `dist/index.js`.
- **Scopes:** generate textured 3D models and check generation tasks. Generated models are single objects at arbitrary scale.
- **Verify:** connected status plus a minimal task submission; a 401 means the env var is missing.
