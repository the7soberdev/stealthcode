# Screenshots

Status: **52 PNGs at 1920x1080 are present in this directory** and are tracked
in git. `INDEX.md` is the authority for the filename to state mapping. Every
row in `INDEX.md` is `captured`, and every filename it lists exists here.

Current contents:

- `INDEX.md` — 52 rows: 25 TUI, 9 desktop/web, 1 mobile, 13 Ollie, 4
  StealthCode-specific.
- 52 `.png` files, one per INDEX row.
- This README.

Do not rename a file after capture. If a state is re-captured, overwrite the
existing filename and keep the INDEX row in sync.

## Browse

Start with:

| File | State |
|---|---|
| `tui-01-home-idle.png` | Home, idle: tab strip, empty transcript, composer |
| `tui-03-session-running.png` | Assistant streaming, spinner, `esc interrupt` footer |
| `tui-06-permission-allow-once.png` | Permission dialog, `Allow once` selected |
| `tui-13-diff-viewer-tree.png` | Diff viewer, tree source |
| `ollie_welcome_default_dark.png` | Ollie welcome screen, ASCII wordmark |
| `stealth-01-operator-badge.png` | Operator badge in sidebar/titlebar |

The full table, with the capture command for each row, is `INDEX.md`.

## Capture standard

- Playwright MCP, browser resized to **1920x1080** before every capture.
- TUI frames come from a real terminal in a browser (ttyd), forced to a
  **100-column cell grid** and **truecolor**.
- Desktop/web frames come from the local web server or the Tauri surface.
- `browser_take_screenshot` with `type: "png"`, `fullPage: false`,
  `scale: "css"`, and an explicit filename relative to the workspace root.
- No remote target, no real credential, no generated content outside the test
  fixture.

## Terminal-in-browser setup (TUI frames)

```sh
ttyd -p 7681 env TERM=xterm-256color COLORTERM=truecolor \
  bash -c 'stty cols 100; exec bash'
```

Then:

```
browser_resize({ width: 1920, height: 1080 })
browser_navigate({ url: "http://127.0.0.1:7681/" })
browser_press_key({ key: "<state-specific key>" })
browser_take_screenshot({ filename: "docs/screenshots/<filename>.png", type: "png", fullPage: false, scale: "css" })
```

`stty cols 100` enforces the cell grid. `TERM=xterm-256color` plus
`COLORTERM=truecolor` keeps the palette exact. Tab markers, permission dialogs,
composer iconography, and the metadata/footer rows must be visible.

## Desktop/web setup

```
browser_resize({ width: 1920, height: 1080 })
browser_emulate_media({ colorScheme: "dark", media: "screen" })
browser_navigate({ url: "http://127.0.0.1:49374/<state>" })
browser_take_screenshot({ filename: "docs/screenshots/<filename>.png", type: "png", fullPage: false, scale: "css" })
```

The mobile frame (`mobile-01-session-steer.png`) uses a 390x844 emulated device
pane inside the 1920x1080 canvas; touch targets must be >= 44px.

## HTML preview fixtures

`scripts/capture/generate-pages.mjs` renders 52 self-contained HTML preview
pages into `scripts/capture/pages/`, one per INDEX row, and writes
`scripts/capture/PAGES.json`. Regenerate them with:

```bash
node scripts/capture/generate-pages.mjs
```

The capture driver is `scripts/capture/capture-pngs.mjs`; the full run steps are
in `scripts/capture/README.md`. The fixtures do not modify this directory or
`INDEX.md`.

## Helper definitions used in INDEX.md

| Helper | Expands to |
|---|---|
| `capture-tui <filename> state=<id> [theme=<id>] [variant=<dark\|light>] [palette=<name>]` | resize, navigate ttyd, stage keys, screenshot into `docs/screenshots/<filename>` |
| `capture-app <filename> state=<id> [theme=<id>] [viewport=WxH]` | resize, emulate media, navigate local server, screenshot into `docs/screenshots/<filename>` |

Theme is selected from `design/themes/` (`opencode`, `stealthcode`, `ollie`).
The base engine is OpenCode 2.1.2; do not select a 2.4 theme ID such as
`opencode-classic`, which does not exist at the base.

## Naming

- Exact filenames from ADR-0007 §3, lowercase, `.png`.
- TUI: `tui-NN-short-state.png` (zero-padded two digits).
- Desktop/web: `app-NN-short-state.png`.
- Mobile: `mobile-NN-short-state.png`.
- Ollie: `ollie_<state>_<variant>.png`.
- StealthCode: `stealth-NN-short-state.png`.

## Checklist before replacing a frame

1. `browser_resize` returned 1920x1080.
2. `stty size` inside ttyd reports 100 columns.
3. `TERM=xterm-256color` and `COLORTERM=truecolor` are set; no 256-color
   dithering in the frame.
4. Correct theme id and variant loaded from `design/themes/`.
5. Features absent at 2.1.2 (browser v2, speed chip, MCP push) show the
   disabled control with its "requires newer base" label.
6. The blank composer menu (`app-05`, `stealth-04`) renders zero items.
7. The PNG is inspected at 1920x1080 before the INDEX row stays `captured`.

## Verification

```bash
ls docs/screenshots/*.png | wc -l        # 52
file docs/screenshots/tui-01-home-idle.png  # PNG image data, 1920 x 1080
```

The count is checked in CI as a non-blocking notice; the 52 HTML fixtures are a
hard check.
