# tripo-ai — local, key required

Text/image to 3D model generation.

- **Type:** local process
- **Key:** `TRIPO_API_SECRET`
- **Config value:** `{env:TRIPO_API_SECRET}` or `{file:/path/to/tripo.key}` — never a literal secret
- **Command:** `node /PATH/TO/node_modules/tripo-ai-mcp-server/dist/index.js` (live instance: global npm install under the isolated Node prefix)
- **Timeout:** startup 15000, catalog 15000, execution 600000 (generation takes minutes)
- **Install:** `npm install -g tripo-ai-mcp-server`, export the secret in the isolated instance environment, then point the command at the installed `dist/index.js`.
- **Scopes:** generate and inspect 3D models. Generated models arrive at arbitrary scale — resize using the reported world bounding box and place on the ground.
- **Verify:** check that the server reports connected and that a minimal generation request is accepted; a 401 means the env var is missing.
