"""SOBER Net design tokens — "Obsidian Avionics + Optical Prism".

Single source of truth for the runtime visual language. GTK3's CSS engine does
not implement CSS custom properties (verified: ``:root { --x: ... }`` fails to
parse), so these values are mirrored by value into ``theme.css``. Keep both in
sync when editing.

Doctrine
--------
90% disciplined obsidian / off-white / titanium. The spectral prism ramp is
reserved for exactly three things: the wordmark, 2px active edge-lights on
stacked modes, and primary arming / encrypted-tunnel indicators. No neon
borders, no grids, no rain, no puffy SaaS cards.

Everything in this module is import-safe: no GTK, no filesystem side effects.
"""

from __future__ import annotations

# ---------------------------------------------------------------------------
# Surfaces — deep matte obsidian, never pure black, never gradient-heavy.
# ---------------------------------------------------------------------------
SURFACE_VOID = "#07080B"        # window / deepest backdrop
SURFACE_RAIL = "#0A0C10"        # navigation rail / secondary chrome
SURFACE_PANEL = "#0D0F14"       # machined carbon panel (cards, HUD)
SURFACE_RAISED = "#11151B"      # hover / armed panel lift
SURFACE_WELL = "#040509"        # recessed instrument well / console bed
SURFACE_INSET = "#090B10"       # slightly recessed input trough

SURFACES = {
    "void": SURFACE_VOID,
    "rail": SURFACE_RAIL,
    "panel": SURFACE_PANEL,
    "raised": SURFACE_RAISED,
    "well": SURFACE_WELL,
    "inset": SURFACE_INSET,
}

# ---------------------------------------------------------------------------
# Borders / hairlines — anodized metal, not glow.
# ---------------------------------------------------------------------------
HAIRLINE = "rgba(255,255,255,0.07)"       # default 1px edge
SPECULAR = "rgba(255,255,255,0.12)"       # top/left specular catch
HAIRLINE_STRONG = "rgba(255,255,255,0.16)"  # active / focus edge
HAIRLINE_FAINT = "rgba(255,255,255,0.04)"  # internal dividers
SEAM = "rgba(0,0,0,0.65)"                  # recessed seam / well edge
SEAM_DEEP = "rgba(0,0,0,0.85)"             # well top edge
SHADOW = "rgba(0,0,0,0.55)"                # inset well shadow

BORDERS = {
    "hairline": HAIRLINE,
    "specular": SPECULAR,
    "strong": HAIRLINE_STRONG,
    "faint": HAIRLINE_FAINT,
    "seam": SEAM,
    "seam_deep": SEAM_DEEP,
    "shadow": SHADOW,
}

# ---------------------------------------------------------------------------
# Ink — off-white primary, titanium secondary, graphite for de-emphasis.
# ---------------------------------------------------------------------------
TEXT_PRIMARY = "#E9EDF2"
TEXT_SECONDARY = "#A2ABB9"
TEXT_MUTED = "#6B7483"
TEXT_DIM = "#454D59"
TEXT_ON_ACCENT = "#07080B"

TEXT = {
    "primary": TEXT_PRIMARY,
    "secondary": TEXT_SECONDARY,
    "muted": TEXT_MUTED,
    "dim": TEXT_DIM,
    "on_accent": TEXT_ON_ACCENT,
}

# ---------------------------------------------------------------------------
# Semantic pips — small status dots only. Never used as large fills/glows.
# ---------------------------------------------------------------------------
PIP_GOOD = "#7BE0A8"   # phosphor green
PIP_WARN = "#E8B863"   # instrument amber
PIP_BAD = "#FF6157"    # crimson
PIP_GOOD_DIM = "rgba(123,224,168,0.16)"
PIP_WARN_DIM = "rgba(232,184,99,0.16)"
PIP_BAD_DIM = "rgba(255,97,87,0.16)"

PIPS = {
    "good": PIP_GOOD,
    "warn": PIP_WARN,
    "bad": PIP_BAD,
    "good_dim": PIP_GOOD_DIM,
    "warn_dim": PIP_WARN_DIM,
    "bad_dim": PIP_BAD_DIM,
}

# ---------------------------------------------------------------------------
# Optical prism — pearl → cyan → emerald → gold → coral → violet.
# Deliberately desaturated: spectral, not neon. Used ONLY as a 2px edge light
# or the wordmark hairline (see theme.css / DESIGN.md).
# ---------------------------------------------------------------------------
PRISM_STOPS = (
    ("pearl", "#F4F6F8", 0.00),
    ("cyan", "#63D6E6", 0.18),
    ("emerald", "#57D7A1", 0.40),
    ("gold", "#E6C26A", 0.62),
    ("coral", "#EE8B72", 0.82),
    ("violet", "#A98CE4", 1.00),
)

PRISM = {
    name: color for name, color, _stop in PRISM_STOPS
}
PRISM.update({"stops": PRISM_STOPS})


def prism_gradient(direction: str = "90deg") -> str:
    """Return a GTK3-compatible CSS `linear-gradient(...)` string.

    ``direction`` may be e.g. ``90deg`` (vertical edge-light ramp) or
    ``180deg`` (horizontal hairline ramp). GTK3 parses gradient stops with
    decimal percentages, verified against GTK 3.24.
    """
    parts = ", ".join(f"{color} {stop * 100:g}%" for _n, color, stop in PRISM_STOPS)
    return f"linear-gradient({direction}, {parts})"


PRISM_GRADIENT_H = prism_gradient("90deg")   # left→right hairline / vertical edge
PRISM_GRADIENT_V = prism_gradient("180deg")  # top→bottom vertical hairline

# ---------------------------------------------------------------------------
# Typography — locally bundled, offline-first (see fonts/ + fontconfig.conf).
# GTK3 cannot use @font-face; families resolve through fontconfig.
# ---------------------------------------------------------------------------
FONT_UI = "Inter"
FONT_MONO = "JetBrainsMono Nerd Font"   # bundled family; "JetBrains Mono" aliased
FONT_FALLBACK_UI = '"Liberation Sans", sans-serif'
FONT_FALLBACK_MONO = '"DejaVu Sans Mono", monospace'

FONT_STACK_UI = f'"{FONT_UI}", {FONT_FALLBACK_UI}'
FONT_STACK_MONO = f'"{FONT_MONO}", "JetBrains Mono", {FONT_FALLBACK_MONO}'

FONT_SIZE_MICRO = "9px"     # avionics micro-labels (uppercase in application code)
FONT_SIZE_SMALL = "11px"    # secondary readouts
FONT_SIZE_BODY = "13px"     # UI default
FONT_SIZE_READOUT = "17px"  # instrument value
FONT_SIZE_DISPLAY = "26px"  # wordmark / large numeral

TYPOGRAPHY = {
    "ui_family": FONT_UI,
    "mono_family": FONT_MONO,
    "ui_stack": FONT_STACK_UI,
    "mono_stack": FONT_STACK_MONO,
    "micro": FONT_SIZE_MICRO,
    "small": FONT_SIZE_SMALL,
    "body": FONT_SIZE_BODY,
    "readout": FONT_SIZE_READOUT,
    "display": FONT_SIZE_DISPLAY,
}

# ---------------------------------------------------------------------------
# Spacing — 4px base grid.
# ---------------------------------------------------------------------------
SPACE_XS = 4
SPACE_SM = 8
SPACE_MD = 12
SPACE_LG = 16
SPACE_XL = 24
SPACE_2XL = 32
SPACE_3XL = 48
SPACE_4XL = 64

SPACING = {
    "xs": SPACE_XS,
    "sm": SPACE_SM,
    "md": SPACE_MD,
    "lg": SPACE_LG,
    "xl": SPACE_XL,
    "2xl": SPACE_2XL,
    "3xl": SPACE_3XL,
    "4xl": SPACE_4XL,
}

# ---------------------------------------------------------------------------
# Radii — machined, almost square. No puffy pills.
# ---------------------------------------------------------------------------
RADIUS_NONE = 0
RADIUS_SM = 2
RADIUS_MD = 3
RADIUS_LG = 6
RADIUS_PILL = 999

RADII = {
    "none": RADIUS_NONE,
    "sm": RADIUS_SM,
    "md": RADIUS_MD,
    "lg": RADIUS_LG,
    "pill": RADIUS_PILL,  # pips / chips only, never cards
}

# ---------------------------------------------------------------------------
# Motion — short, mechanical, no bounce. GTK3 animates a limited property set.
# ---------------------------------------------------------------------------
EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)"
EASE_IN_OUT = "cubic-bezier(0.65, 0, 0.35, 1)"
EASE_SNAP = "cubic-bezier(0.16, 1, 0.30, 1)"
EASE_ARM = "cubic-bezier(0.40, 0, 0.20, 1)"

DURATION_FAST = 120
DURATION_BASE = 200
DURATION_SLOW = 360

MOTION = {
    "ease_out": EASE_OUT,
    "ease_in_out": EASE_IN_OUT,
    "ease_snap": EASE_SNAP,
    "ease_arm": EASE_ARM,
    "fast_ms": DURATION_FAST,
    "base_ms": DURATION_BASE,
    "slow_ms": DURATION_SLOW,
}

# ---------------------------------------------------------------------------
# Aggregated token map — canonical export for tooling / serialization.
# ---------------------------------------------------------------------------
TOKENS = {
    "surfaces": SURFACES,
    "borders": BORDERS,
    "text": TEXT,
    "pips": PIPS,
    "prism": PRISM,
    "typography": TYPOGRAPHY,
    "spacing": SPACING,
    "radii": RADII,
    "motion": MOTION,
}

__all__ = [
    "SURFACE_VOID", "SURFACE_RAIL", "SURFACE_PANEL", "SURFACE_RAISED",
    "SURFACE_WELL", "SURFACE_INSET", "SURFACES",
    "HAIRLINE", "SPECULAR", "HAIRLINE_STRONG", "HAIRLINE_FAINT", "SEAM",
    "SEAM_DEEP", "SHADOW", "BORDERS",
    "TEXT_PRIMARY", "TEXT_SECONDARY", "TEXT_MUTED", "TEXT_DIM",
    "TEXT_ON_ACCENT", "TEXT",
    "PIP_GOOD", "PIP_WARN", "PIP_BAD", "PIP_GOOD_DIM", "PIP_WARN_DIM",
    "PIP_BAD_DIM", "PIPS",
    "PRISM_STOPS", "PRISM", "PRISM_GRADIENT_H", "PRISM_GRADIENT_V",
    "prism_gradient",
    "FONT_UI", "FONT_MONO", "FONT_STACK_UI", "FONT_STACK_MONO",
    "FONT_SIZE_MICRO", "FONT_SIZE_SMALL", "FONT_SIZE_BODY",
    "FONT_SIZE_READOUT", "FONT_SIZE_DISPLAY", "TYPOGRAPHY",
    "SPACE_XS", "SPACE_SM", "SPACE_MD", "SPACE_LG", "SPACE_XL",
    "SPACE_2XL", "SPACE_3XL", "SPACE_4XL", "SPACING",
    "RADIUS_NONE", "RADIUS_SM", "RADIUS_MD", "RADIUS_LG", "RADIUS_PILL",
    "RADII",
    "EASE_OUT", "EASE_IN_OUT", "EASE_SNAP", "EASE_ARM",
    "DURATION_FAST", "DURATION_BASE", "DURATION_SLOW", "MOTION",
    "TOKENS",
]
