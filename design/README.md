# StealthCode design system

This directory is the text-only vendor copy of `~/EXAMPLE_DESIGN_SOURCE/design/`, adapted so
the interface has **no runtime dependency on EXAMPLE_DESIGN_SOURCE**. Font and icon binaries
are deliberately *not* copied (disk is constrained); they are referenced by
path. See `ICONS.md` for the icon inventory and the font section below for the
font references.

## Files

| File | Role |
|---|---|
| `DESIGN.md` | Vendored doctrine, CSS class contract, token namespaces, font/icon notes. Header adapted for this repo. |
| `tokens.py` | Python source of truth: `SURFACES`, `BORDERS`, `TEXT`, `PIPS`, `PRISM`, `TYPOGRAPHY`, `SPACING`, `RADII`, `MOTION`, aggregated as `TOKENS`. |
| `tokens.css` | GTK3-safe token utility classes (no `:root`/`var()`). |
| `theme.css` | Full GTK3 component stylesheet loaded by `loader.load_theme()`. |
| `fonts.css` | Inert comment-only stylesheet documenting the font stacks. |
| `fontconfig.conf` | Includes `/etc/fonts/fonts.conf` first, then adds the EXAMPLE_DESIGN_SOURCE font directory by absolute path. |
| `loader.py` | `load_theme()`, `unload_theme()`, `make_pip()`, `icon_path()`, `wordmark_path()`, `available_icons()`. Sets `FONTCONFIG_FILE` before Gtk import. |
| `_build_assets.py` | Reproducible generator for the 21 line icons + `unknown` fallback + `prism-wordmark.svg` and PNG rasters. External binaries are rebuilt at the source, not here. |
| `themes/opencode.json` | OpenCode v2 dark/light palette + web palette (ADR-0007 §1). |
| `themes/stealthcode.json` | Greyscale base, default theme, light + dark (ADR-0007 §2.B). |
| `themes/ollie.json` | Ollie Code near-black blue palette, light + dark (ADR-0007 §2.A). |

No `fonts/` or `icons/` directory exists here on purpose. No binary assets are
vendored.

## Using the tokens

Python (import-safe, no GTK side effects until `loader` is imported):

```python
from design.tokens import TOKENS, PRISM_GRADIENT_H
panel = TOKENS["surfaces"]["panel"]        # '#0D0F14'
good  = TOKENS["pips"]["good"]             # '#7BE0A8'
```

GTK3 stylesheet + icons:

```python
from design.loader import load_theme, icon_path, wordmark_path
provider = load_theme()                    # registers tokens.css + theme.css
svg = icon_path("stealth")                 # external path, falls back to unknown.svg
mark = wordmark_path(32)                   # external path, SVG fallback
```

Import `design.loader` before `gi.repository.Gtk` so `FONTCONFIG_FILE` is set
before Pango initializes. If an entry point imports Gtk first, set that env var
explicitly. The vendored docstrings still say `EXAMPLE_DESIGN_SOURCE.design` because the text
was copied verbatim; from this repo use `design.loader` / `design.tokens`.
`theme.css` and `tokens.py` are value-mirrored by hand — GTK3 has no CSS custom
properties, so keep both in sync when editing.

Interface themes are separate JSON files in `themes/`. They are **our own
registry schema**, not upstream OpenCode theme files: load one by `id`, pick a
`variants` key (`dark` or `light`), and feed the named tokens into the app's
style layer.

## The three selectable themes

| id | Name | Source | Variants | Default |
|---|---|---|---|---|
| `stealthcode` | StealthCode greyscale | ADR-0007 §2.B | light + dark | yes |
| `opencode` | OpenCode v2 dark | ADR-0007 §1 | dark + light (light is partial; only 5 values specified) | no |
| `ollie` | Ollie Code near-black blue | ADR-0007 §2.A | dark + light (light is 4 positional seeds) | no |

Unspecified tokens were left `null`, listed in each file's `unmapped_tokens`,
or documented in a `_note` — none were invented. Specifically: OpenCode agent
colors are named but have no hex in the ADR; Ollie's Dracula / Tokyo Night /
Nord / Catppuccin / Monokai variants are named but have no seed values.

## Fonts — referenced, not copied

The interface target uses **Inter** (weights 440 and 530) and **OpenMono**:

- Inter — bundled OTF files at `~/EXAMPLE_DESIGN_SOURCE/design/fonts/Inter-Regular.otf`,
  `Inter-Medium.otf`, `Inter-SemiBold.otf` (OFL 1.1). `fontconfig.conf` points
  at that directory by absolute path.
- OpenMono — upstream asset names `inter-latin-BsVPJDxa.woff2` and
  `openmono-regular-latin-Dt1DA-0c.woff2` (ADR-0007 §1). These are served from
  the OpenCode web asset bundle; no copy is stored in this repo. Resolve them
  at build time from the pinned visual reference, not from a CDN at runtime.
- The vendored avionics design system's own mono stack is JetBrains Mono Nerd
  Font, aliased from `JetBrains Mono`, with DejaVu Sans Mono as offline
  fallback: `~/EXAMPLE_DESIGN_SOURCE/design/fonts/JetBrainsMono-Regular.ttf`,
  `JetBrainsMono-Bold.ttf`, `DejaVuSansMono.ttf`. That stack belongs to the
  GTK3 token system, not to the three interface themes.

Font references are paths/names only. No `.otf`, `.ttf`, or `.woff2` was added
to this directory.

## OpenCode 2.1.2 compatibility

Base engine is pinned at **OpenCode v2.1.2** (ADR-0007 §12). Consequences for
this directory:

- Theme system v2 does not exist at 2.1.2. `opencode-classic` and other 2.4-only
  theme IDs are **not** used. The three themes above are implemented locally
  through our own registry (§12.4 item 4).
- These JSON files are not upstream theme files and must not be installed into
  a 2.4 theme package path. They are consumed by the interface layer only.
- Visual behavior from 2.4.2 is a skin over 2.1.2 surfaces. Browser v2, the
  speed chip, MCP push events and the nine missing protocol groups stay stubbed
  with a visible "requires newer base" label (§12.1, §12.4).
- Never emit 2.4-only config fields (`timezone`, `automations`,
  `experimental.model_speeds`, `experimental.part_rows`, percentage
  `compaction.buffer`, new `policies[].action` values). Stage config writes and
  apply via `restart.sh`, never inline.

## Validate

```sh
python3 -m json.tool design/themes/opencode.json >/dev/null
python3 -m json.tool design/themes/stealthcode.json >/dev/null
python3 -m json.tool design/themes/ollie.json >/dev/null
python3 -m py_compile design/tokens.py design/loader.py design/_build_assets.py
```
