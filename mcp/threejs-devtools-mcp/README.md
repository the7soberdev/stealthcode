# threejs-devtools-mcp — local, no key

Inspect and tweak a live Three.js / React Three Fiber scene in the browser. Tools are labelled INSPECT, LIVE PREVIEW, DEBUG VISUAL, or FOR CODE.

- **Type:** local process
- **Key:** none
- **Command:** `node /PATH/TO/node_modules/threejs-devtools-mcp/dist/index.js` (live instance uses its isolated `~/.config/opencode/tools/...` copy)
- **Environment:** `DEV_PORT=4173`, `HEADLESS=true`
- **Timeout:** startup 60000, execution 60000
- **Install:** install the devtools package, run the target app's dev server, then start the bridge. Live previews are browser-only and lost on reload; FOR CODE output must be written into source files by the agent.
- **Scopes:** scene tree, object details, material/light tweaks, screenshots, web audits, frame capture.
- **Verify:** start the dev server on port 4173 and request `scene_tree`; a compact tree returns.
