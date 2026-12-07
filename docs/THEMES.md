# Theme gallery

Every theme below exists in the repository. There are three palette layers and
one base-engine selection; they are separate systems and are documented
separately. Screenshot links point only at PNGs that are present in
`docs/screenshots/`.

## Layers at a glance

| Layer | File | Consumed by | Count |
|---|---|---|---|
| Base-engine theme selection | `config/cli.json` | OpenCode 2.1.2 TUI boot | 1 active name |
| TUI xterm-256 registry | `app/src/interactive/theme.js` | Custom TUI (`app/bin/interface.mjs`) | 8 |
| Hex registry (app/desktop/web) | `design/themes/*.json` | Desktop and web surfaces | 3 |
| Ollie scale generator | `app/src/ollie/themes.js` | Ollie-themed frames and tests | 6 |

## 1. Base-engine selection — `config/cli.json`

```json
"theme": { "name": "aura", "mode": "dark" }
```

`aura` is a built-in OpenCode theme supplied by the pinned v2.1.2 base. It is
not a file in `design/themes/` and has no local palette definition. The base
theme and the local registry are independent: changing `config/cli.json` does
not change the TUI palette in `app/src/interactive/theme.js`, and adding a
local theme does not create a base-engine theme name.

Screenshot: none specific to `aura`. `tui-16-theme-list.png` captures the theme
list surface inside settings, not an `aura`-only frame.

## 2. TUI registry — `app/src/interactive/theme.js`

Eight xterm-256 palettes with the same token shape (`bg`, `raised`, `high`,
`max`, `text`, `muted`, `border`, `warm`, `accent`, `success`, `error`,
`warning`, `diffAdd`, `diffDel`, and their dim/background pairs). The two-accent
hierarchy is deliberate: `warm` colors active chrome, `accent` is reserved for
the composer caret, selection, and input rail.

`DEFAULT_THEME_ID` is `stealthcode`. `resolveTheme()` falls back to it for an
unknown id, and `nextThemeId()` cycles the list in order.

| id | Name | Character (from the source description) | Key indices (bg / warm / accent) | Screenshot |
|---|---|---|---|---|
| `stealthcode` | StealthCode | Graphite cockpit + warm brass active + cool ice caret (default) | 233 / 179 / 111 | [`stealth-01-operator-badge.png`](screenshots/stealth-01-operator-badge.png) |
| `opencode` | OpenCode | OpenCode v2 dark (#080808 / warm gold / cool caret) | 232 / 215 / 111 | [`tui-01-home-idle.png`](screenshots/tui-01-home-idle.png) |
| `ollie` | Ollie | Ollie Code dark (#0a0a0a / amber / steel caret) | 232 / 179 / 68 | [`ollie_welcome_default_dark.png`](screenshots/ollie_welcome_default_dark.png) |
| `light` | Light | High-contrast light mode (#ffffff / bronze / cobalt caret) | 231 / 136 / 63 | [`ollie_light_theme_chat.png`](screenshots/ollie_light_theme_chat.png) |
| `dracula` | Dracula | Dracula dark amber/cyan | 235 / 215 / 117 | none |
| `tokyo-night` | Tokyo Night | Tokyo Night dusk + warm amber + cool caret | 234 / 215 / 111 | none |
| `nord` | Nord | Nord arctic slate + sand + frost caret | 236 / 179 / 110 | none |
| `catppuccin` | Catppuccin | Catppuccin Mocha peach/latte + sapphire caret | 234 / 216 / 117 | [`ollie_catppuccin_chat.png`](screenshots/ollie_catppuccin_chat.png) |
| `claude-code` | **StealthCode Gold** | Claude Code clone layout · StealthCode branding · gold `★` highlight | 233 / 179 / 147 | none |

Capture coverage:

- The 25 `tui-*` frames are staged with the `opencode` theme id
  (`docs/screenshots/INDEX.md`), and `tui-16-theme-list.png` shows the picker
  itself.
- The 9 `app-*` frames and `mobile-01-session-steer.png` use the same
  `opencode` baseline.
- The 4 `stealth-*` frames are staged with `stealthcode`.
- The 13 `ollie_*` frames use the Ollie layer; `ollie_light_theme_chat.png` is
  the light capture and `ollie_catppuccin_chat.png` is the Catppuccin capture.
- No capture exists for `dracula`, `tokyo-night`, or `nord`. The rows read
  `none` rather than pointing at an unrelated frame.

## 3. Hex registry — `design/themes/`

These JSON files are the local two-variant palettes for the desktop and web
surfaces. They use our own registry schema, load by `id`, and expose a
`variants.dark` / `variants.light` object. Unspecified values are `null`,
listed in `unmapped_tokens`, or explained in `_note`; none were invented. Only
these three ids are accepted by `app/src/compat/theme-registry.js`.

| id | Name | Variants | Default | Source | Screenshot |
|---|---|---|---|---|---|
| `stealthcode` | StealthCode greyscale | dark + light, 10 tokens each | yes (`default_variant: dark`) | ADR-0007 §2.B | [`stealth-01-operator-badge.png`](screenshots/stealth-01-operator-badge.png) |
| `opencode` | OpenCode v2 dark | dark complete; light is 5 values | no | ADR-0007 §1 | [`app-01-new-session.png`](screenshots/app-01-new-session.png) |
| `ollie` | Ollie Code (near-black blue) | dark complete; light is 4 positional seeds | no | ADR-0007 §2.A | [`ollie_welcome_default_dark.png`](screenshots/ollie_welcome_default_dark.png) |

### `stealthcode` — grey-scale base

Page `#0C0C0C`, panels `#161616`, chips `#242424`, borders `#2E2E2E`, body
`#AEAEAE`, headings `#FAFAFA`, link `#6B8FFF` in dark; a matched light set runs
page `#FBFBFB` to link `#3B5CF6`. Square corners except avatars, dots, pills,
and icons; 1.5px icon stroke at 16px; hairline dividers; no gradients, glows, or
text shadows. Headings are OpenMono 12–14px uppercase with tracking; body is
Inter 15–17px at 1.5 line height and a 70-character measure.

### `opencode` — v2 dark

Background base `#080808` with raised steps to `#303030`, text `#FFFFFF` /
`#808080`, border `#484848`, accent ramp `#7699FE` / `#426097` / `#23344B`.
Status: error `#EF6C6C`, warning `#F5A742`, success `#9EE77A`, info `#7699FE`.
Diff and syntax ramps are specified in full. The five agent colors are named but
have no hex in the ADR and are left `null`. The light variant specifies only
five values and inherits the dark variant elsewhere. Web tokens carry a separate
layer set (`#161616` base through `#5C5C5C` max), accent `#7698FD`, focus
`#A2BCFF`, 12px composer radius, 6px send radius.

### `ollie` — near-black blue

Background base `#0A0A0A`, surface `#141414`, input `#1E1E1E`, borders
`#2A2A2A` / accent `#5C8ED9`, text `#E5E5E5` / `#A0A0A0` / `#606060`.
Status: success `#6FBF73`, warning `#D9A85C`, error `#D96B6B`, info `#5CB8D9`.
Layout is 40 side-panel cells, an 80-column composer, 60 fps focused and 15 fps
blurred. Five palette variants — Dracula, Tokyo Night, Nord, Catppuccin,
Monokai — are named but have no seed values in the ADR; they are recorded as
names, not invented scales. The light variant is four ADR seeds mapped
positionally.

## 4. Ollie scale generator — `app/src/ollie/themes.js`

Dependency-free OKLCH scale generator. It holds six palette families. Only
`ollie` is ADR-specified; the other five are published dark palettes with a
recorded source URL, and `source.adrFidelity` is `false` for them. Only dark
scales are generated — neither the ADR nor the published sources provide a
light variant, so none is invented.

| id | Provenance | ADR fidelity | Screenshot |
|---|---|---|---|
| `ollie` | ADR-0007 §2.A exact seeds | yes | [`ollie_welcome_default_dark.png`](screenshots/ollie_welcome_default_dark.png) |
| `dracula` | draculatheme.com/contribute | no | none |
| `tokyo-night` | enkia/tokyo-night-vscode-theme | no | none |
| `nord` | nordtheme.com docs | no | none |
| `catppuccin` | Catppuccin Mocha | no | [`ollie_catppuccin_chat.png`](screenshots/ollie_catppuccin_chat.png) |
| `monokai` | Monokai published color list | no | none |

The generator pins the exact seed at OKLCH step 500 and interpolates lightness
and chroma around it while holding hue.

## Gallery rules

- A theme appears here only when it has an id in the code. The gallery is not a
  wish list.
- Screenshot cells link an existing file in `docs/screenshots/` or read `none`.
  A row never borrows a frame from another theme to look complete.
- Ids are lowercase and match the code exactly, including `tokyo-night` with a
  hyphen.
- Descriptions quote or compress the source description; they do not add
  adjectives the source does not support.

## Adding a theme

1. Add the id to `THEME_IDS` in `app/src/compat/theme-registry.js` and create
   `design/themes/<id>.json` with `variants.dark`; list anything unspecified in
   `unmapped_tokens`.
2. Add the xterm-256 palette to `THEMES` in `app/src/interactive/theme.js` using
   the full token shape. Do not add partial palettes; `resolveTheme()` expects
   every field.
3. Validate:

   ```sh
   python3 -m json.tool design/themes/<id>.json >/dev/null
   node -e 'import("./app/src/interactive/theme.js").then(m => console.log(Object.keys(m.THEMES)))'
   ```

4. Capture per `docs/screenshots/README.md`, add the filename to
   `docs/screenshots/INDEX.md`, then add the row to this gallery with the real
   screenshot path.
5. Do not add a theme to `config/cli.json` unless it is a base-engine theme
   name; the local registry does not create base-engine names.
