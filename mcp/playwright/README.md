# playwright — local, no key

Browser automation and screenshot capture. Used by the ADR-0007 screenshot sweep (48 states at 1920×1080) and for web-app verification.

- **Type:** local process
- **Key:** none
- **Command:** `/PATH/TO/opencode/bin/playwright-mcp` (live instance: `~/.config/opencode/bin/playwright-mcp`)
- **Timeout:** startup 60000, execution 60000
- **Install:** install the Playwright MCP binary and a browser runtime; point the command entry at the resulting executable. Bundled binary path — no external service.
- **Scopes:** navigate, click, type, read DOM, capture screenshots. Drives the local dev server on `DEV_PORT` for screenshot work.
- **Verify:** open a page and request a screenshot; a PNG comes back with no auth prompt.
