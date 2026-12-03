# StealthCode logo backdrop

## Source

- Downloaded image: `~/Downloads/stealthcode-logo.jpeg`
- Appearance: dark checkered liquid-glass field with a blue "stealthcode" wordmark.

## Plan and constraints

- The terminal UI is dependency-free and Node built-ins cannot decode JPEG, so
  the binary is **not** copied into the app and **not** loaded at runtime.
  (`config/` is outside this module's ownership; no binary is written there.)
- The terminal effect is rendered as deterministic ANSI art instead:
  `app/src/interactive/backdrop.js` builds a coarse checker of block glyphs
  (`█ ▀ ▄ ░`) in near-black xterm-256 colors with the lowercase wordmark
  "stealthcode" in deep blue, dimmed so it reads as a watermark behind chat.
- `drawBackdrop()` paints it into the transcript rect only, before the message
  rows, through the Grid clip rect; text stays readable and nothing spills
  into the panel, composer, or status rows.
- Toggle: `STEALTHCODE_BACKDROP=0` disables it (`backdropEnabled()`), matching
  the operator's "slightly shadowed liquid logo in the background" request.
- If a future change wants the JPEG itself as an asset, the intended location
  is `config/icons/stealthcode-logo.jpeg`; that path is documented here only.
