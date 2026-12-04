# StealthCode identity

The rules for how StealthCode looks, speaks, and presents itself. Every value
here is taken from files in this repository; nothing is aspirational. Where a
source file is the authority, it is named.

## 1. Name

The product is **StealthCode**, one word, capital S and capital C, no space and
no hyphen. The package name is `stealthcode` (`package.json`), the binary is
`bin/stealthcode`, and the config root is `~/.stealthcode/`.

The tagline is fixed: **one copy, one operator**. It is the description line in
`package.json` and the heading of the ownership section in `README.md`. Use it
in lowercase, unpunctuated, on its own line. Do not extend it, rhyme with it, or
add a second tagline.

Two position statements define the product and are safe to repeat verbatim:

- Every install is an operator by default. There is no signup, license check, or
  server-side gate (`README.md`).
- Distributed copies ship sealed: protected config files are hashed into
  `config/lock/MANIFEST.sha256`, set to `0444`, and rejected on any drift by
  `scripts/verify_lock.sh`. The lock detects rewrite; it is not DRM and cannot
  stop a fork (`docs/ACCESS_POLICY.md`).

Version pins are stated as pins, not as marketing: base engine OpenCode
**v2.1.2** (`a517687`), interface a **visual copy** of v2.4.2. Anywhere the
interface copies a newer look, say "visual only" in the same breath
(`README.md`, `package.json` → `stealthcode.interfaceIsVisualOnly`).

## 2. Voice

Plain, specific, operator-to-operator. The documentation voice is the model:

- Lead with the fact. `README.md` opens with what the repository is, not with a
  claim about how revolutionary it is.
- Name the exact artifact: file path, command, config key, theme id. "The
  config tree" is weaker than `config/opencode.json`.
- A claim needs a logged command and numeric output. That is the verification
  contract in `CONTRIBUTING.md`, and it applies to prose about the product too.
  If a number was not measured, do not print it.
- No emoji anywhere: not in UI copy, docs, commit messages, or banners. The
  design doctrine bans them in icons as well (`design/DESIGN.md`).
- No invented statistics, uptime figures, user counts, benchmark wins, or
  "trusted by" lines. The repository has none, so the identity has none.
- No hedging preambles. State the boundary once, structurally, as `README.md`
  does, then continue with the work.
- Operator-deferent, not corporate. Second person for the operator, first person
  plural only when describing the shipped tree.

Short forms:

| Use | Write |
|---|---|
| Product | StealthCode |
| Ownership line | one copy, one operator |
| Base engine | OpenCode v2.1.2 (pinned) |
| Interface target | OpenCode v2.4.2, visual only |
| Boundary | the single boundary (no sexual content involving minors) |

## 3. Palette roles

Two palette systems ship, and they have different jobs. Do not mix their token
names in one document without saying which layer you mean.

### 3.1 GTK design tokens — `design/tokens.py`

The vendored "Obsidian Avionics + Optical Prism" system. Roles:

| Role | Token | Value | Use |
|---|---|---|---|
| Void | `surfaces.void` | `#07080B` | window backdrop |
| Rail | `surfaces.rail` | `#0A0C10` | navigation chrome |
| Panel | `surfaces.panel` | `#0D0F14` | cards, HUD |
| Raised | `surfaces.raised` | `#11151B` | hover / armed lift |
| Well | `surfaces.well` | `#040509` | recessed console beds |
| Ink primary | `text.primary` | `#E9EDF2` | body and headings |
| Ink secondary | `text.secondary` | `#A2ABB9` | metadata |
| Ink muted | `text.muted` | `#6B7483` | de-emphasis |
| Hairline | `borders.hairline` | `rgba(255,255,255,0.07)` | every 1px edge |
| Specular | `borders.specular` | `rgba(255,255,255,0.12)` | top edge catch |
| Good | `pips.good` | `#7BE0A8` | status dot only |
| Warn | `pips.warn` | `#E8B863` | status dot only |
| Bad | `pips.bad` | `#FF6157` | status dot only |

Prism is a six-stop spectral ramp — pearl `#F4F6F8`, cyan `#63D6E6`, emerald
`#57D7A1`, gold `#E6C26A`, coral `#EE8B72`, violet `#A98CE4`. It is reserved
for exactly three surfaces: the wordmark, 2px active edge-lights, and
primary-arming or encrypted-tunnel indicators (`design/tokens.py`,
`design/DESIGN.md`). It is never a panel border, never a background wash, never
a text color.

The one sanctioned cyan in the tree is inside the app-icon artwork
(`config/icons/stealthcode.svg`). It is confined to that image and is not a UI
palette source.

Geometry follows the same doctrine: 4px spacing grid, radii 0/2/3/6 with pill
only for pips and chips, 1px hairlines, no gradients or glows outside the prism,
and mechanical easing at 120ms fast / 200ms base with a 360ms slow token
(`design/tokens.py`, `design/theme.css`).

### 3.2 Interface themes — `design/themes/` and `app/src/interactive/theme.js`

The app layer has its own palette registry. `design/themes/` holds hex palettes
for the desktop and web surfaces; `app/src/interactive/theme.js` holds the
xterm-256 palettes for the TUI. Both use the same three ids for the shipped
identity themes: `stealthcode` (default), `opencode`, `ollie`.

The active theme for the base TUI is set in `config/cli.json`:

```json
"theme": { "name": "aura", "mode": "dark" }
```

`aura` is a built-in OpenCode theme, not a file in `design/themes/`. The local
registry and the base-engine theme name are separate layers; see
`docs/THEMES.md` for the full gallery.

The shipped TUI default is `stealthcode`: graphite cockpit with a warm brass
active accent and a cool ice caret, with the cool accent reserved for the
composer caret, selection, and input rail only (`app/src/interactive/theme.js`).

## 4. Banner usage

`design/BOOT_BANNER.txt` is the text wordmark. It is 11 lines, 77 columns at
its widest, monochrome-safe, and contains the literal name, the tagline, and a
factual caption. Keep that shape.

Rules:

1. Print it once, at boot, before the TUI takes the screen.
2. Keep the 77-column width. Do not reflow it into a narrower terminal; if the
   terminal is narrower than 77 columns, print the tagline and caption only.
3. Keep block glyphs and box-drawing characters. Do not replace them with
   ANSI-shadow art, figlet fonts, or gradient ASCII.
4. Color is optional and limited. Map the rules to dim titanium, the wordmark
   to off-white, the tagline to instrument amber, the caption to muted ink.
   Nothing else. No rainbow, no per-letter coloring.

A conforming ANSI wrapper:

```sh
banner() {
  awk '
    /^─+$/                    { print "\033[38;5;238m" $0 "\033[0m"; next }
    /one copy, one operator/   { print "\033[38;5;179m" $0 "\033[0m"; next }
    /STEALTHCODE/              { print "\033[38;5;242m" $0 "\033[0m"; next }
    { print "\033[38;5;255m" $0 "\033[0m" }
  ' design/BOOT_BANNER.txt
}
```

256-color indices match the TUI palette (`app/src/interactive/theme.js`):
255 off-white, 242 muted, 238 border, 179 warm accent.

Do not add a box around the banner, a version number, a build hash, a date, or
a status line. Those belong to the session UI, not the identity plate.

## 5. Brand marks

Three files are shipped, all read-only (`0444`) inside the sealed config tree:

| File | Size | Use |
|---|---|---|
| `config/icons/stealthcode.svg` | 128×128 | Primary app icon: navy field, cyan shield with waveform, dashed containment ring. Tray, launcher, window icon. |
| `config/icons/stealthcode.png` | 128×128 | Raster of the same mark for surfaces that cannot load SVG. |
| `config/icons/stealthcode-logo-glow.png` | 2048×768 | Wide glow lockup for the repository hero or launcher splash. Not UI chrome. |

Rules:

- The SVG is the master. Regenerate the PNG from it if a raster is needed; do
  not edit the PNG directly.
- The glow is baked into `stealthcode-logo-glow.png`. Do not add a CSS glow,
  box-shadow halo, or animated glow to any UI element to imitate it.
- `stealth.svg` in the vendored icon inventory is the compact eye mark
  described in `design/ICONS.md`; its source lives outside this repository.
  The shipped StealthCode icon is `config/icons/stealthcode.svg`.
- `prism-wordmark.svg` is a vendored 300×64 lockup from the SOBER Net design
  source. **It reads "SOBER NET", not "STEALTHCODE".** Do not present it as the
  StealthCode wordmark. The StealthCode wordmark in this repository is
  `design/BOOT_BANNER.txt`.
- Do not generate a new logo in a screenshot, a doc, or a slide. If a mark is
  needed and the shipped icon is unavailable, use the banner text, not an
  improvised glyph.
- The config tree is sealed: `config/icons/*` is hashed into
  `config/lock/MANIFEST.sha256` and checked by `scripts/verify_lock.sh`. Never
  rewrite these files.

## 6. Screenshot naming

Filenames are fixed by `docs/screenshots/INDEX.md`, which is the authority for
the filename → state mapping. Never rename a captured file.

| Surface | Pattern | Example |
|---|---|---|
| TUI, OpenCode baseline | `tui-NN-short-state.png` | `tui-16-theme-list.png` |
| Desktop/web, OpenCode baseline | `app-NN-short-state.png` | `app-09-settings-providers.png` |
| Mobile | `mobile-NN-short-state.png` | `mobile-01-session-steer.png` |
| Ollie theme | `ollie_<state>_<variant>.png` | `ollie_welcome_default_dark.png` |
| StealthCode-specific | `stealth-NN-short-state.png` | `stealth-01-operator-badge.png` |

Every frame is 1920×1080, lowercase, `.png`. Thumbnails and the contact sheet
are generated at capture time into `docs/screenshots/thumbs/` and are not
committed by the text-only build step. Capture procedure and the
`capture-tui` / `capture-app` helper definitions are in
`docs/screenshots/README.md`; the inventory is in `docs/screenshots/INDEX.md`.

## 7. Theme gallery structure

The gallery is `docs/THEMES.md`. Keep its shape:

1. One section per layer: base-engine selection, TUI xterm-256 registry,
   `design/themes/` hex registry.
2. One table per layer with columns: id, name, variants, source, screenshot.
3. One row per real theme. Never list a theme that has no id in the code.
4. The screenshot cell links an existing PNG in `docs/screenshots/` or reads
   `none`. Never invent an image path.
5. Notes state what is specified and what is not. OpenCode agent colors and the
   five named Ollie palettes are recorded as unmapped because the source gives
   no hex values (`design/themes/*.json` → `unmapped_tokens`).

## 8. Do and do not

Do:

- Write "one copy, one operator" exactly, once, on its own line.
- Cite the file that carries a value before quoting the value.
- Use obsidian surfaces, titanium ink, hairline borders, and 6px pips.
- Reserve prism for the wordmark and 2px active edge-lights.
- Keep the 77-column banner and print it once at boot.
- Name themes by their real ids: `stealthcode`, `opencode`, `ollie`, and the
  extra TUI ids listed in `docs/THEMES.md`.
- State the base pin as OpenCode v2.1.2 and the interface as a visual copy of
  v2.4.2.

Do not:

- Use emoji, emoticons, or decorative Unicode outside the existing block and
  box-drawing vocabulary.
- Invent metrics, versions, dates, user counts, or benchmark results.
- Add "trusted by", "enterprise-grade", "blazing fast", or similar copy.
- Recolor a panel, card, or background with prism.
- Present `prism-wordmark.svg` as a StealthCode mark.
- Rename, renumber, or retheme a captured screenshot.
- Add a theme row for a theme id that does not exist in the code.
- Describe the interface as v2.4.2 without "visual only".
