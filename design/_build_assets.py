"""Reproducible asset builder for the SOBER Net design system.

Regenerates every SVG icon, the prism wordmark SVG, and rasterizes the
wordmark PNGs. GdkPixbuf/librsvg is used for rasterization (cairosvg, rsvg-cli
and ImageMagick are NOT installed on this host). Safe to re-run at any time.

    python3 design/_build_assets.py
"""

from __future__ import annotations

from pathlib import Path

import gi

gi.require_version("GdkPixbuf", "2.0")
from gi.repository import GdkPixbuf  # noqa: E402

ICONS_DIR = Path(__file__).resolve().parent / "icons"

INK = "#D7DEE8"  # titanium off-white; legible on obsidian, never neon

HEAD = (
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" '
    'viewBox="0 0 24 24" fill="none" stroke="' + INK + '" '
    'stroke-width="1" stroke-linecap="square" stroke-linejoin="miter">\n'
)
TAIL = "</svg>\n"

# 24x24 grid, 1px-line geometric, avionics/horology construction.
# Small filled circles use the same ink with stroke="none".
ICON_BODIES: dict[str, str] = {
    "baseline": """
  <path d="M2 12h20"/>
  <path d="M2 9v6M22 9v6"/>
  <rect x="9" y="9" width="6" height="6"/>
  <path d="M12 4v2M12 18v2"/>""",

    "tether": """
  <rect x="8" y="2" width="8" height="11" rx="1"/>
  <path d="M10.5 4.5h3M12 13v4"/>
  <path d="M8.5 18.5a5 5 0 0 1 7 0"/>
  <path d="M10.5 20.5a2.5 2.5 0 0 1 3 0"/>
  <circle cx="12" cy="17" r="0.7" fill="{ink}" stroke="none"/>""",

    "nomad": """
  <circle cx="12" cy="12" r="9"/>
  <path d="M12 3.5v2"/>
  <path d="M8.5 15.5 11 11l4.5-3.5-2.5 4.5z"/>
  <circle cx="12" cy="12" r="0.8" fill="{ink}" stroke="none"/>""",

    "blackout": """
  <circle cx="12" cy="12" r="7"/>
  <path d="M6.6 6.6 17.4 17.4"/>
  <path d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22"/>
  <path d="M4.9 4.9 6.4 6.4M17.6 17.6l1.5 1.5"/>""",

    "gaming": """
  <rect x="2.5" y="7" width="19" height="10" rx="3"/>
  <path d="M7 10v4M5 12h4"/>
  <circle cx="16" cy="11" r="1"/>
  <circle cx="18.2" cy="13.2" r="1"/>
  <path d="M9.5 16h5"/>""",

    "stealth": """
  <path d="M2.5 12S6 7 12 7s9.5 5 9.5 5-3.5 5-9.5 5-9.5-5-9.5-5z"/>
  <circle cx="12" cy="12" r="2.5"/>
  <path d="M3 12h18"/>""",

    "shields": """
  <path d="M12 2.5 20 5.5v6.2c0 4.4-3.4 8.2-8 9.8-4.6-1.6-8-5.4-8-9.8V5.5z"/>
  <path d="M12 7 16 8.5v3.6c0 2.6-1.8 4.9-4 5.9-2.2-1-4-3.3-4-5.9V8.5z"/>""",

    "vpn": """
  <path d="M12 2.5 20 7v10l-8 4.5L4 17V7z"/>
  <circle cx="12" cy="11" r="2.2"/>
  <path d="M12 13.2v3.3"/>""",

    "cloudflare": """
  <path d="M7 16.5h9.8a3.7 3.7 0 0 0 .2-7.4 5.4 5.4 0 0 0-10.2-.9A4.2 4.2 0 0 0 7 16.5z"/>
  <path d="M6 20h10M9.5 22H17"/>""",

    "mac": """
  <rect x="4" y="4" width="16" height="11" rx="1"/>
  <path d="M2 18.5h20l-1.5 2h-17z"/>
  <path d="M10.5 19.4h3"/>""",

    "surgeon": """
  <path d="M3.5 20.5 14 10l6.5-6.5-1.2 7.2L10.2 21.7z"/>
  <path d="M14 10l4.3 4.3"/>
  <path d="M17.8 3 21 6.2"/>
  <circle cx="19" cy="4.6" r="1.2" stroke="{ink}"/>""",

    "stream": """
  <path d="M2 7h10M2 12h14M2 17h10"/>
  <path d="m14 5 6 7-6 7"/>""",

    "router": """
  <rect x="2.5" y="11" width="19" height="8" rx="1"/>
  <path d="M7 11V6M17 11V6"/>
  <circle cx="6" cy="15" r="0.75" fill="{ink}" stroke="none"/>
  <circle cx="9" cy="15" r="0.75" fill="{ink}" stroke="none"/>
  <circle cx="12" cy="15" r="0.75" fill="{ink}" stroke="none"/>
  <path d="M15 15h4"/>""",

    "xbox": """
  <circle cx="12" cy="12" r="9"/>
  <path d="M7 7c1.8 2.6 3.7 5 5 5s3.2-2.4 5-5"/>
  <path d="M7 17c2.6-1.4 4.2-3 5-4.3.8 1.3 2.4 2.9 5 4.3"/>""",

    "host": """
  <rect x="3" y="3" width="18" height="5" rx="1"/>
  <rect x="3" y="9.5" width="18" height="5" rx="1"/>
  <rect x="3" y="16" width="18" height="5" rx="1"/>
  <circle cx="6" cy="5.5" r="0.7" fill="{ink}" stroke="none"/>
  <circle cx="6" cy="12" r="0.7" fill="{ink}" stroke="none"/>
  <circle cx="6" cy="18.5" r="0.7" fill="{ink}" stroke="none"/>
  <path d="M10 5.5h8M10 12h8M10 18.5h8"/>""",

    "tunnel": """
  <path d="M5 2.5C10 7 10 17 5 21.5"/>
  <path d="M19 2.5C14 7 14 17 19 21.5"/>
  <path d="M9.5 12h5"/>
  <path d="m12.5 9 2.5 3-2.5 3"/>""",

    "bridge": """
  <path d="M2 10h20"/>
  <path d="M6 10v9M18 10v9"/>
  <path d="M2 19h20"/>
  <path d="M6 19a6 6 0 0 1 12 0"/>""",

    "snapshot": """
  <path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5"/>
  <rect x="8" y="8" width="8" height="8"/>
  <circle cx="12" cy="12" r="1.4" fill="{ink}" stroke="none"/>""",

    "terminal": """
  <rect x="2.5" y="4" width="19" height="16" rx="1"/>
  <path d="m6.5 9 3 3-3 3"/>
  <path d="M11.5 15h6"/>""",

    "telemetry": """
  <path d="M2 12h4l2-6 3 12 3-9 2 3h6"/>
  <path d="M2 19h20"/>
  <path d="M6 19v2M12 19v2M18 19v2"/>""",

    "guard": """
  <circle cx="12" cy="12" r="9"/>
  <circle cx="12" cy="12" r="5"/>
  <path d="M12 12 18 6"/>
  <path d="M12 3v2M21 12h-2M12 21v-2M3 12h2"/>
  <circle cx="15.5" cy="8.5" r="1" fill="{ink}" stroke="none"/>""",

    "unknown": """
  <rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="2 2"/>
  <path d="M10 10.2a2 2 0 1 1 3 1.7c-.7.5-1 1-1 1.8"/>
  <circle cx="12" cy="17" r="0.8" fill="{ink}" stroke="none"/>""",
}

PRISM_STOPS = (
    ("0%", "#F4F6F8"),
    ("18%", "#63D6E6"),
    ("40%", "#57D7A1"),
    ("62%", "#E6C26A"),
    ("82%", "#EE8B72"),
    ("100%", "#A98CE4"),
)

WORDMARK = """<svg xmlns="http://www.w3.org/2000/svg" width="300" height="64" viewBox="0 0 300 64">
  <defs>
    <linearGradient id="prism" x1="0" y1="0" x2="1" y2="0">
{stops}
    </linearGradient>
  </defs>
  <text x="20" y="38" fill="#E9EDF2" font-family="Inter, sans-serif"
        font-size="27" font-weight="600" letter-spacing="2">SOBER</text>
  <path d="M139 16v24" stroke="rgba(255,255,255,0.18)" stroke-width="1"/>
  <text x="151" y="38" fill="#A2ABB9"
        font-family="JetBrainsMono Nerd Font, JetBrains Mono, monospace"
        font-size="23" letter-spacing="3">NET</text>
  <path d="m232 36 7-10M240 36l7-10M248 36l7-10"
        stroke="#6B7483" stroke-width="1.5"/>
  <rect x="20" y="48" width="260" height="2" fill="url(#prism)"/>
  <path d="M20 45v8M280 45v8" stroke="#A2ABB9" stroke-width="1"/>
  <text x="20" y="60" fill="#5F6875"
        font-family="JetBrainsMono Nerd Font, JetBrains Mono, monospace"
        font-size="7" letter-spacing="1.5">OBSIDIAN AVIONICS / OFFLINE-FIRST</text>
</svg>
"""

REQUIRED_ICONS = (
    "baseline", "tether", "nomad", "blackout", "gaming", "stealth",
    "shields", "vpn", "cloudflare", "mac", "surgeon", "stream", "router",
    "xbox", "host", "tunnel", "bridge", "snapshot", "terminal", "telemetry",
    "guard",
)


def write_icons() -> list[str]:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    written = []
    for name, body in ICON_BODIES.items():
        svg = HEAD + body.format(ink=INK) + "\n" + TAIL
        path = ICONS_DIR / f"{name}.svg"
        path.write_text(svg, encoding="utf-8")
        written.append(path.name)
    return written


def write_wordmark() -> None:
    stops = "\n".join(
        f'      <stop offset="{off}" stop-color="{color}"/>'
        for off, color in PRISM_STOPS
    )
    (ICONS_DIR / "prism-wordmark.svg").write_text(
        WORDMARK.format(stops=stops), encoding="utf-8"
    )


def rasterize_wordmark() -> list[str]:
    src = ICONS_DIR / "prism-wordmark.svg"
    made = []
    for suffix, scale in (("", 1), ("@2x", 2)):
        out = ICONS_DIR / f"prism-wordmark{suffix}.png"
        pixbuf = GdkPixbuf.Pixbuf.new_from_file_at_scale(
            str(src), 300 * scale, 64 * scale, True
        )
        pixbuf.savev(str(out), "png", [], [])
        made.append(out.name)
    return made


def main() -> None:
    icons = write_icons()
    write_wordmark()
    pngs = rasterize_wordmark()
    missing = [n for n in REQUIRED_ICONS if f"{n}.svg" not in icons]
    if missing:
        raise SystemExit(f"missing required icons: {missing}")
    print(f"wrote {len(icons)} SVG icons, prism-wordmark.svg, "
          f"and PNG rasters: {', '.join(pngs)}")


if __name__ == "__main__":
    main()
