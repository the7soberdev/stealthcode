# Icon inventory — external reference only

The StealthCode repo carries **no icon binaries**. All assets below remain at
their source path:

```
~/EXAMPLE_DESIGN_SOURCE/design/icons/
```

There are **23 SVG files** (21 functional line icons + `unknown` fallback + the
wordmark master). The source directory also holds `prism-wordmark.png` and
`prism-wordmark@2x.png`; those are binaries and are not copied. Reference them
at the path above, or regenerate everything with
`python3 ~/EXAMPLE_DESIGN_SOURCE/design/_build_assets.py`.

All line icons are 24×24 grid, 1px ink strokes (`#D7DEE8`), square caps and
miter joins — geometric avionics/horology construction, no emoji, no glow.

| Filename | Purpose |
|---|---|
| `baseline.svg` | Baseline / calibration mark — centered square on a horizontal axis with end ticks. |
| `tether.svg` | Tether / paired link — device, lead and signal arcs with a status dot. |
| `nomad.svg` | Nomad / roaming mode — compass ring with a moving needle. |
| `blackout.svg` | Blackout / no-signal — slashed circle with radiating cut ticks. |
| `gaming.svg` | Gaming profile — gamepad with D-pad and face buttons. |
| `stealth.svg` | **Brand mark** — eye silhouette with aperture and horizon line; stealth mode / StealthCode identity. |
| `shields.svg` | Layered protection — nested shield outlines. |
| `vpn.svg` | VPN tunnel — hex shield with key stem and ring. |
| `cloudflare.svg` | Edge / CDN — cloud outline with baseline rules. |
| `mac.svg` | macOS host — display and stand. |
| `surgeon.svg` | Surgical / precision action — scalpel with glint. |
| `stream.svg` | Stream / forward — stacked flow lines terminating in an arrow. |
| `router.svg` | Network router — chassis with antennas, port LEDs and link line. |
| `xbox.svg` | Xbox profile — circular controller glyph with curve traces. |
| `host.svg` | Host / server — stacked rack units with status LEDs. |
| `tunnel.svg` | Encrypted tunnel — converging walls with an entry arrow. |
| `bridge.svg` | Bridge / link — span with piers and deck. |
| `snapshot.svg` | Snapshot / capture — crop corners around an aperture. |
| `terminal.svg` | Console / terminal — window with chevron prompt and cursor line. |
| `telemetry.svg` | Telemetry — waveform trace over a ruled baseline. |
| `guard.svg` | Guard mode — nested rings with rotation ticks. |
| `unknown.svg` | Safe fallback — dashed square with question mark; returned by `icon_path()` for unknown names. |
| `prism-wordmark.svg` | **Brand mark** — 300×64 master wordmark: "SOBER" in Inter SemiBold, hairline divider, "NET" in JetBrains Mono, three engineer's slashes, six-stop prism rule, micro caption. Rasterized externally to `prism-wordmark.png` (300×64) and `prism-wordmark@2x.png` (600×128). |

## Brand marks

- `stealth.svg` — the compact stealth identity, used where a single glyph is
  needed (app icon basis, tray, tab chips).
- `prism-wordmark.svg` — the full horizontal lockup. The six prism stops are
  pearl `#F4F6F8`, cyan `#63D6E6`, emerald `#57D7A1`, gold `#E6C26A`, coral
  `#EE8B72`, violet `#A98CE4`. Prism is reserved for this wordmark and 2px
  active edge-lights only; never a panel border or background wash.

## Runtime lookup

`design/loader.py` resolves icons from its own `icons/` directory. Since that
directory is not vendored, callers in this repo should point `icon_path()` /
`wordmark_path()` at the external source directory above, or resolve the path
directly:

```python
ICONS = "~/EXAMPLE_DESIGN_SOURCE/design/icons"
stealth = f"{ICONS}/stealth.svg"
wordmark = f"{ICONS}/prism-wordmark.svg"   # or @2x.png above 64px
```

`icon_path()` blocks traversal via `..` and absolute names and falls back to
`unknown.svg`; `wordmark_path(size)` prefers the 2× PNG above 64px, then PNG,
then SVG. No path under `design/` resolves to a copied binary.
