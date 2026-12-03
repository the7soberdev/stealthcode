# Screenshot capture standard

Status: **no screenshots captured yet.** Every row in `INDEX.md` is `pending`.
This directory currently holds only `INDEX.md` and this file — no PNG, AVIF or
other binary has been added.

## HTML preview capture harness

All 52 states also have self-contained HTML preview pages generated from this
index by `scripts/capture/generate-pages.mjs` (dependency-free Node ESM). Run
`node scripts/capture/generate-pages.mjs`, then open each page from
`scripts/capture/PAGES.json` with Playwright MCP at 1920×1080 and screenshot it
to `docs/screenshots/<filename>`. The pages render frames from
`app/src/tui/render.js`, `app/src/desktop/render.js` and
`app/src/ollie/shell.js`; the four StealthCode permission/brand states use
labeled placeholder panels with the exact greyscale palette. Full run, capture
and verification steps are in `scripts/capture/README.md`. This harness does
not write to this directory or change `INDEX.md`.

## Capture surface

- **All captures** run through Playwright MCP. First call is always
  `browser_resize({ width: 1920, height: 1080 })` — 1920×1080 is the fixed
  viewport for every frame in ADR-0007 §3.
- **TUI frames** come from a real terminal rendered in a browser (ttyd), not a
  mock or an ASCII export. The shell is forced to a **100-column cell grid**
  and **truecolor** before any state is staged.
- **Desktop/web frames** come from the local web server at port `49374`
  (mac/Linux/WSL; `28894` on Windows) or the Tauri desktop surface. No remote
  target, no real credential, no generated content outside the test fixture.
- Screenshots use `browser_take_screenshot` with `type: "png"`,
  `fullPage: false`, `scale: "css"`, and an explicit `filename` relative to the
  workspace root.

## Terminal-in-browser setup (TUI frames)

```sh
# one-time, per capture session
ttyd -p 7681 env TERM=xterm-256color COLORTERM=truecolor \
  bash -c 'stty cols 100; exec bash'
```

Then, in Playwright MCP:

```
browser_resize({ width: 1920, height: 1080 })
browser_navigate({ url: "http://127.0.0.1:7681/" })
browser_press_key({ key: "<state-specific key>" })   # repeat for the staged state
browser_take_screenshot({ filename: "docs/screenshots/<filename>.png", type: "png", fullPage: false, scale: "css" })
```

`stty cols 100` enforces the cell grid. `TERM=xterm-256color` plus
`COLORTERM=truecolor` keeps the OpenTUI palette exact. The browser viewport is
1920×1080; the terminal fills it. Tab markers, permission dialogs, composer
iconography and the metadata/footer rows must all be visible in the frame.

## Desktop/web setup

```
browser_resize({ width: 1920, height: 1080 })
browser_emulate_media({ colorScheme: "dark", media: "screen" })   # or "light"
browser_navigate({ url: "http://127.0.0.1:49374/<state>" })
browser_take_screenshot({ filename: "docs/screenshots/<filename>.png", type: "png", fullPage: false, scale: "css" })
```

The mobile frame (`mobile-01-session-steer.png`) is staged in the same
1920×1080 canvas with a 390×844 emulated device pane; all touch targets must be
≥44px. Record that override in the `capture command` column of `INDEX.md`.

## Helper definitions used in INDEX.md

| Helper | Expands to |
|---|---|
| `capture-tui <filename> state=<id> [theme=<id>] [variant=<dark\|light>] [palette=<name>]` | `browser_resize` → `browser_navigate` ttyd → staged keys for `<id>` → `browser_take_screenshot` into `docs/screenshots/<filename>` |
| `capture-app <filename> state=<id> [theme=<id>] [viewport=WxH]` | `browser_resize` → `browser_emulate_media` → `browser_navigate` local server → `browser_take_screenshot` into `docs/screenshots/<filename>` |

Theme is selected from our own registry in `design/themes/` (`opencode`,
`stealthcode`, `ollie`). Base engine is OpenCode **2.1.2**; do not select a 2.4
theme ID such as `opencode-classic` — it does not exist at the base (ADR §12.1,
§12.4).

## Naming

- Exact filenames from ADR-0007 §3, lowercase, `.png` extension.
- TUI OpenCode states: `tui-NN-short-state.png` (zero-padded two digits).
- Desktop/web OpenCode states: `app-NN-short-state.png`.
- Mobile: `mobile-NN-short-state.png`.
- Ollie states: `ollie_<state>_<variant>.png`, underscore-separated, as named in
  the ADR (no renumbering).
- StealthCode states: `stealth-NN-short-state.png`.
- Do not rename a file after capture; `INDEX.md` is the authority for the
  filename → state mapping.

## Truecolor and grid checklist

1. `browser_resize` returned 1920×1080.
2. `stty size` inside ttyd reports 100 columns.
3. `TERM=xterm-256color`, `COLORTERM=truecolor` present in the terminal's
   environment; no 256-color fallback dithering in the frame.
4. Correct theme id and variant loaded from `design/themes/`.
5. Feature flags that are absent at 2.1.2 (browser v2, speed chip, MCP push)
   show the disabled control with its "requires newer base" label, never a dead
   button and never a 2.4-only call.
6. Blank composer menu frame (`app-05`, `stealth-04`) renders a reserved
   container with **zero** items; every future slot stays flag-off.
7. Final PNG inspected at 1920×1080 before status changes from `pending`.

## After capture

- Generate 480px-wide thumbnails into `docs/screenshots/thumbs/` and a
  `docs/screenshots/contact-sheet.png` (ADR §3). Both are binaries and are
  generated at capture time, not committed by this text-only build step.
- Update each row of `INDEX.md` from `pending` to `captured`, and record the
  exact command variant used if it differs from the helper form.
- Verification target from ADR §10: 48 counted PNG files, each referenced in
  `INDEX.md`. Four additional StealthCode-specific states are tracked in a
  separate table in `INDEX.md` (52 filenames are named in §3 in total).
