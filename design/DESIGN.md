# StealthCode — Vendored Design System (from SOBER Net, Subagent E)

**Vendored into `stealthcode/design/` from `~/EXAMPLE_DESIGN_SOURCE/design/`.** This file and
its sibling CSS/Python files are copied into the StealthCode repo; the
interface **no longer depends on EXAMPLE_DESIGN_SOURCE at runtime**. Only text files were
vendored — font and icon binaries stay in `~/EXAMPLE_DESIGN_SOURCE/design/` and are
referenced by path (see `design/README.md` and `design/ICONS.md`).

Source theme: *Obsidian Avionics + Optical Prism* — a precision instrument
deck, not a cyberpunk dashboard. Everything is local, offline-first and
GTK3-native. No WebKit2, no CDN, no network calls, no `@font-face`.

**Path overrides when used from this repo:** import `design.loader` and
`design.tokens` instead of `EXAMPLE_DESIGN_SOURCE.design`. The `fonts/` and `icons/`
directories referenced below live at `~/EXAMPLE_DESIGN_SOURCE/design/fonts` and
`~/EXAMPLE_DESIGN_SOURCE/design/icons` and are not bundled here; `fontconfig.conf` keeps
that absolute font path by design. The three selectable interface themes are
the JSON files in `design/themes/` (ADR-0007 §1–§2), layered over this token
system. Base engine is OpenCode v2.1.2 (ADR-0007 §12), not 2.4.x.

---

## 1. Doctrine

| Rule | Implementation |
|---|---|
| 90% disciplined obsidian / off-white / titanium | Surfaces `#07080B`, `#0A0C10`, `#0D0F14`; ink `#E9EDF2` / `#A2ABB9` / `#6B7483` |
| Machined borders, not glow | `1px solid rgba(255,255,255,0.07)` + top specular `rgba(255,255,255,0.12)` on every panel |
| Recessed wells | `#040509`, dark seams, `inset 0 2px 8px rgba(0,0,0,0.55)` |
| Prism is scarce | Full spectrum ONLY on `.prism-wordmark`, 2px `.prism-hairline`, `.mode-card.active`, `.stepper.active`, `.btn.armed`, `.tunnel-locked` |
| Pips are tiny | 6px flat dots: phosphor `#7BE0A8`, amber `#E8B863`, crimson `#FF6157` |
| Type | Inter (UI), JetBrains Mono (readouts/terminal), locally bundled |
| No fake motion | 120–200ms mechanical easing only; no keyframes, no bounces |

**Hard bans honoured:** no neon cyan/magenta borders, no Tron grids, no Matrix
rain, no puffy purple SaaS cards, no emoji in icons, no fake Hollywood
animation. Micro-labels are uppercased *in application code* — GTK3 CSS has no
`text-transform` (verified). GTK3 also has no CSS custom properties, so
`tokens.py` and `theme.css` are value-mirrored by hand.

---

## 2. File map

```
design/
├── __init__.py              re-exports tokens + loader API
├── tokens.py                Python constants + TOKENS dict (source of truth)
├── tokens.css               token manifest + optional utility classes
├── theme.css                full GTK3 component CSS
├── loader.py                load_theme / wordmark_path / icon_path
├── fonts.css                inert reference for local font stacks
├── fontconfig.conf          fontconfig: includes system config + bundled dir
├── FONT_LICENSES.md         font provenance / license texts
├── fonts/                   6 bundled font files + OFL-1.1.txt
├── icons/                   22 geometric SVGs + prism wordmark SVG/PNGs
├── _build_assets.py         reproducible SVG/PNG generator
└── DESIGN.md                this file
```

---

## 3. Handoff to Subagent F (UI)

```python
# In EXAMPLE_DESIGN_SOURCE/main.py — import design BEFORE any Gtk widget construction so
# FONTCONFIG_FILE is set before Pango initializes. Alternatively set it in the
# shell/entry point yourself; loader uses os.environ.setdefault().
from EXAMPLE_DESIGN_SOURCE.design import load_theme, icon_path, wordmark_path
from gi.repository import Gtk

def main():
    provider = load_theme()                  # Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION
    win = Gtk.Window(title="SOBER Net")
    win.get_style_context().add_class("window")

    hud = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=12)
    hud.get_style_context().add_class("hud")

    mark = Gtk.Image.new_from_file(wordmark_path(32))   # returns PNG/SVG path
    hud.pack_start(mark, False, False, 0)

    btn = Gtk.Button(label="ARM TUNNEL")
    btn.get_style_context().add_class("btn")
    btn.get_style_context().add_class("armed")          # 2px prism edge
    hud.pack_start(btn, False, False, 0)

    router_icon = Gtk.Image.new_from_file(icon_path("router"))  # local SVG
    hud.pack_start(router_icon, False, False, 0)
    ...
```

`load_theme(screen=None)` registers one provider on `screen` (default screen
when omitted), removes any provider this module previously installed (safe
reload), and returns the `Gtk.CssProvider`. `unload_theme()` removes it.

Use `make_pip("good" | "warn" | "bad" | "neutral", ring=False)` for status dots.
GTK3 CSS has no `max-width`/`max-height` (verified), so a bare `Gtk.Box` with
`.pip` is stretched to its row height; the helper pins 6×6 and centers it.

`icon_path(name)` accepts bare names (`"router"`) or filenames
(`"icons/router.svg"`), strips suffixes, blocks traversal, and falls back to
`unknown.svg`. `wordmark_path(size)` chooses `@2x.png` above 64px, else PNG,
else SVG — a missing PNG never raises.

---

## 4. CSS class contract

Apply classes with `widget.get_style_context().add_class("…")`.

| Class | Applied to | Visual |
|---|---|---|
| `.window` | `Gtk.Window` | obsidian base, Inter 13px |
| `.hud` | main container | machined deck, top specular |
| `.rail` | nav column | recessed obsidian, 1px right seam |
| `.rail-item` | rail buttons | titanium → off-white on hover; emerald inset on active |
| `.card` | subsystem tiles | flat carbon panel |
| `.instrument-well` | readouts / gauges | recessed well with inset shadow |
| `.mode-card` | mode tiles | carbon panel + hover lift |
| `.mode-card.active` | stacked active mode | **2px left prism edge** |
| `.mode-card.stacked.active` | stacked tile | **2px top prism edge** |
| `.mode-card.locked` | unavailable modes | dimmed, faint border |
| `.stepper`, `.stepper.active` | intensity/progress segments | recessed; active gets **2px bottom prism edge** |
| `.prism-wordmark` | wordmark container | **2px bottom prism gradient** |
| `.prism-hairline`, `.vertical` | brand divider / lock rail | 2px spectral rule — use sparingly (≤260px or a lock rail), not as full-width decoration |
| `.tunnel-locked` | encrypted tunnel row | **2px left prism edge** |
| `.chip`, `.chip.active` | small mode tags | mono 9px titanium |
| `.pip`, `.pip.good/.warn/.bad` | status dots | 6px flat semantic dots; `.ring` adds a halo |
| `.btn`, `.btn:hover/:active/:disabled` | buttons | machined carbon action |
| `.btn.armed` | primary arming rail | **2px left prism edge** |
| `.btn.danger`, `.danger` | destructive | crimson text/border, no glow |
| `.console`, `.terminal` | log/PTY wells | mono 12px, recessed, phosphor prompts |
| `.oscilloscope` | telemetry plot face | dark well, no grid; F draws the trace |
| `.scope-trace`, `.scope-peak` | trace labels | phosphor / amber |
| `.tactical-dock` | bottom action strip | hairline top seam |
| `.pane` | subdivided bay | carbon panel |
| `.tab`, `.tab.active` | notebook tabs | titanium underline when active |
| `.label.micro`, `.readout`, `.readout.good/.warn/.bad` | typography helpers | avionics micro / tabular numerals |
| `.divider`, `.status-strip`, `.badge` | chrome | hairlines / badges |

The theme also styles base `GtkEntry`, `GtkButton`, `GtkTreeView`,
`GtkNotebook`, scrollbars and tooltips so unclassed widgets stay on-palette.

---

## 5. Tokens

Import constants directly, or read the aggregate map:

```python
from EXAMPLE_DESIGN_SOURCE.design import TOKENS
TOKENS["surfaces"]["panel"]     # '#0D0F14'
TOKENS["prism"]["stops"]        # ((name, hex, position), …)
```

Namespaces: `surfaces`, `borders`, `text`, `pips`, `prism`, `typography`,
`spacing` (4px grid), `radii`, `motion`. `prism_gradient("90deg")` generates
a GTK3-compatible gradient string; `PRISM_GRADIENT_H` / `_V` are prebuilt.

---

## 6. Fonts

Bundled from this host (full provenance in `fonts/FONT_LICENSES.md`):

- **Inter** Regular / Medium / SemiBold — `/usr/share/fonts/opentype/inter` (OFL 1.1)
- **JetBrains Mono Nerd Font** Regular / Bold — `/usr/share/fonts/truetype/jetbrainsmono-nf` (OFL 1.1)
- **DejaVu Sans Mono** — `/usr/share/fonts/truetype/dejavu` (Bitstream Vera / public domain)

Chakra Petch, Unbounded, Syne and IBM Plex Mono are not installed here; the
above were selected as the closest locally available geometric/mono pairing.
`fontconfig.conf` includes `/etc/fonts/fonts.conf` first, so system fonts are
never lost, and aliases `JetBrains Mono` → the bundled family. `loader.py`
regenerates a resolved config if the package is relocated.

**Entry-point ordering matters:** `FONTCONFIG_FILE` must be set before Pango is
initialized. Importing `EXAMPLE_DESIGN_SOURCE.design` early does this automatically; if F's
`main.py` imports `Gtk` first, set the env var explicitly at the top of that
file. Verification:
`FONTCONFIG_FILE=design/fontconfig.conf fc-match 'JetBrains Mono'`.

---

## 7. Icons & wordmark

22 line icons on a 24×24 grid, 1px titanium strokes, square caps/miters:
`baseline, tether, nomad, blackout, gaming, stealth, shields, vpn, cloudflare,
mac, surgeon, stream, router, xbox, host, tunnel, bridge, snapshot, terminal,
telemetry, guard`, plus `unknown` as a safe fallback.

`prism-wordmark.svg` is the master (300×64): "SOBER" in Inter SemiBold, a hairline
divider, "NET" in JetBrains Mono, three engineer's slashes, the 6-stop spectral
rule, and a micro caption. `prism-wordmark.png` (300×64) and
`prism-wordmark@2x.png` (600×128) were rasterized with GdkPixbuf/librsvg —
`cairosvg`, `rsvg-convert`, `inkscape` and ImageMagick are absent on this host.

Rebuild assets: `python3 design/_build_assets.py`.

---

## 8. Verification performed

- `background-size`, `background-position`, `box-shadow`, gradient
  `border-image`, `letter-spacing`, `transition`, `font-feature-settings`
  parse and **render** under GTK 3.24 (OffscreenWindow pixel probe).
- `text-transform` and `:root`/`var()` are rejected by GTK3's CSS parser —
  deliberately avoided.
- `fc-match` against the bundled config resolves Inter, JetBrains Mono and
  DejaVu Sans Mono to files in `design/fonts/` while system fonts remain visible.
- All PNG rasters inspected; wordmark composited on obsidian and pixel-sampled
  across the gradient (pearl → cyan → emerald → gold → coral → violet confirmed).
- Python files pass `python3 -m py_compile` (see final report).
