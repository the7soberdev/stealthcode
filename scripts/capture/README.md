# HTML preview capture harness

`generate-pages.mjs` turns the 52 filename rows in `docs/screenshots/INDEX.md`
into 52 self-contained HTML preview pages. Each page is a fixed **1920×1080**
viewport with a caption bar showing the exact filename, inline CSS only, no
external assets, no scripts, no binaries. The main agent opens each page with
Playwright MCP and screenshots it into `docs/screenshots/<filename>`.

## 1. Generate the pages

From the repository root (Node 18+, dependency-free):

```sh
node scripts/capture/generate-pages.mjs
```

Expected output:

```
pages generated: 52
  tui: 25
  desktop/web: 10 (app: 9, mobile: 1)
  ollie: 13
  stealth: 4
PAGES.json: scripts/capture/PAGES.json
```

Outputs:

- `scripts/capture/pages/<stem>.html` — one page per state, where `<stem>` is
  the INDEX filename without `.png`.
- `scripts/capture/PAGES.json` — maps each exact `.png` filename to
  `{ page, theme, source, state, category }`. `page` is repo-relative.

What each category renders:

| Category | Count | Renderer | Notes |
|---|---|---|---|
| `tui-*` | 25 | `renderScreen()` from `app/src/tui/render.js` | injected theme loader reads `design/themes/*.json`; 100×30 cell grid; ANSI stripped, alignment preserved; OpenCode dark `#080808` / `#ffffff` |
| `app-*`, `mobile-*` | 10 | `renderShell()` from `app/src/desktop/render.js` | demo state with tabs, messages, diff card and running state; `app-05` shows the blank `+` menu open with zero items; mobile wrapped in a 390×844 pane with ≥44px targets |
| `ollie_*` | 13 | shell factories from `app/src/ollie/shell.js` | structured data rendered as readable HTML; Ollie palette `#0a0a0a` / `#141414` / `#5c8ed9` (light and Catppuccin pages use their own theme tokens) |
| `stealth-*` | 4 | placeholder panel in the generator | permission/brand states with no UI module yet; exact StealthCode greyscale palette from `design/themes/stealthcode.json` |

`INDEX.md` is read-only input. The generator never writes to it.

## 2. Capture with Playwright MCP

For each entry in `scripts/capture/PAGES.json`, resolve the absolute `file://`
path and run these three MCP calls. No local server, ttyd session or live
credential is needed — the HTML page is the capture surface.

```
browser_resize({ width: 1920, height: 1080 })
browser_navigate({ url: "file://~/Projects/stealthcode/scripts/capture/pages/<stem>.html" })
browser_take_screenshot({ filename: "docs/screenshots/<stem>.png", type: "png", fullPage: false, scale: "css" })
```

Use the exact filename from PAGES.json for the screenshot, e.g. for
`tui-01-home-idle.png`:

```
browser_resize({ width: 1920, height: 1080 })
browser_navigate({ url: "file://~/Projects/stealthcode/scripts/capture/pages/tui-01-home-idle.html" })
browser_take_screenshot({ filename: "docs/screenshots/tui-01-home-idle.png", type: "png", fullPage: false, scale: "css" })
```

Batch form — iterate over the JSON keys:

```js
const pages = JSON.parse(fs.readFileSync("scripts/capture/PAGES.json", "utf8"));
for (const [filename, entry] of Object.entries(pages)) {
  const url = `file://~/Projects/stealthcode/${entry.page}`;
  // browser_resize → browser_navigate(url) → browser_take_screenshot(filename)
}
```

`browser_resize` is called once per session unless another step changes the
viewport. Every page already declares a 1920×1080 CSS viewport, so
`fullPage: false` captures the whole frame.

## 3. Verify the count 52

```sh
node scripts/capture/generate-pages.mjs
find scripts/capture/pages -maxdepth 1 -name '*.html' -type f | wc -l
node -e 'const p=require("./scripts/capture/PAGES.json"); console.log(Object.keys(p).length)'
```

Both numbers must print `52`. To check every file is non-empty and carries the
caption of its exact filename:

```sh
node -e '
const fs=require("fs"), p=require("./scripts/capture/PAGES.json");
let bad=0;
for (const [name,e] of Object.entries(p)) {
  const html=fs.readFileSync(e.page,"utf8");
  if (!html.trim() || !html.includes(name)) { console.log("FAIL",name); bad++; }
}
console.log("verified",Object.keys(p).length-bad,"/",Object.keys(p).length,"bad",bad);
'
```

After capture, verify the screenshot count against `docs/screenshots/INDEX.md`:

```sh
find docs/screenshots -maxdepth 1 -name '*.png' -type f | wc -l
```

Target: **52** (48 ADR-counted upstream states + 4 StealthCode-specific).

## Regeneration

The generator is deterministic: re-running it overwrites the same 52 HTML files
and PAGES.json with identical content. It writes only inside
`scripts/capture/`; screenshots are written by the main agent through Playwright
MCP into `docs/screenshots/`.
