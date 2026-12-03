"""Runtime loader for the SOBER Net design system (GTK3, offline-first).

Usage from the UI layer (Subagent F)::

    from EXAMPLE_DESIGN_SOURCE.design import load_theme, icon_path, wordmark_path

    provider = load_theme()          # call once, before building widgets
    img = Gtk.Image.new_from_file(icon_path("router"))
    mark = Gtk.Image.new_from_file(wordmark_path(32))

No WebKit, no CDN, no network: everything resolves against files in this
package. ``FONTCONFIG_FILE`` is pointed at the bundled ``fontconfig.conf`` at
import time (before Gtk is imported) so the locally bundled families resolve.
If your entry point imports Gtk earlier, set ``FONTCONFIG_FILE`` there instead
— see DESIGN.md.
"""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Optional

_DESIGN_DIR = Path(__file__).resolve().parent
_ICONS_DIR = _DESIGN_DIR / "icons"
_THEME_CSS = _DESIGN_DIR / "theme.css"
_TOKENS_CSS = _DESIGN_DIR / "tokens.css"
_FONTCONFIG = _DESIGN_DIR / "fontconfig.conf"
_RESOLVED_FONTCONFIG = _DESIGN_DIR / ".fontconfig.resolved.conf"


def _fontconfig_path() -> Optional[Path]:
    """Return a fontconfig file whose <dir> points at THIS install location.

    The committed config carries an absolute path for this host. If the design
    package is moved, a resolved copy is generated next to it so the bundle
    keeps working offline without manual edits.
    """
    if not _FONTCONFIG.is_file():
        return None
    try:
        text = _FONTCONFIG.read_text(encoding="utf-8")
    except OSError:
        return _FONTCONFIG

    wanted = str(_DESIGN_DIR / "fonts")
    if f"<dir>{wanted}</dir>" in text:
        return _FONTCONFIG

    resolved = re.sub(
        r"(<dir>)[^<]*design/fonts(</dir>)",
        lambda m: m.group(1) + wanted + m.group(2),
        text,
    )
    if resolved == text:
        return _FONTCONFIG
    try:
        _RESOLVED_FONTCONFIG.write_text(resolved, encoding="utf-8")
        return _RESOLVED_FONTCONFIG
    except OSError:
        return _FONTCONFIG


# Point fontconfig at the bundled fonts BEFORE Gtk/Pango are imported. Using
# setdefault preserves an operator-supplied configuration (e.g. F's entry
# point) and this config explicitly includes the system config, so no system
# fonts are lost.
if _FONTCONFIG.is_file():
    os.environ.setdefault("FONTCONFIG_FILE", str(_fontconfig_path() or _FONTCONFIG))

import gi  # noqa: E402  (must follow FONTCONFIG_FILE setup)

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")

from gi.repository import Gdk, Gtk  # noqa: E402

_ACTIVE_PROVIDER = None
_ACTIVE_SCREEN = None

_ICON_SUFFIXES = (".svg", ".png")

# A conservative whitelist is unnecessary — icon_path() checks the filesystem
# and falls back. These names are the shipped set (see DESIGN.md).
SHIPPED_ICONS = frozenset({
    "baseline", "tether", "nomad", "blackout", "gaming", "stealth",
    "shields", "vpn", "cloudflare", "mac", "surgeon", "stream", "router",
    "xbox", "host", "tunnel", "bridge", "snapshot", "terminal", "telemetry",
    "guard", "unknown", "prism-wordmark",
})


def design_dir() -> str:
    """Absolute path to this design package directory."""
    return str(_DESIGN_DIR)


def fonts_dir() -> str:
    """Absolute path to the bundled font directory."""
    return str(_DESIGN_DIR / "fonts")


def icons_dir() -> str:
    """Absolute path to the bundled icon directory."""
    return str(_ICONS_DIR)


def available_icons() -> tuple[str, ...]:
    """Names of SVG icons actually present on disk (sorted)."""
    if not _ICONS_DIR.is_dir():
        return ()
    return tuple(sorted(p.stem for p in _ICONS_DIR.glob("*.svg")))


def _clean_name(name: str) -> str:
    out = str(name).strip().lower().replace(" ", "-")
    for suffix in _ICON_SUFFIXES:
        if out.endswith(suffix):
            out = out[: -len(suffix)]
            break
    return out or "unknown"


def icon_path(name: str) -> str:
    """Return the local SVG path for an icon name.

    Never raises for a bad name: an unknown name falls back to ``unknown.svg``
    when shipped, otherwise to the conventional (possibly absent) path so the
    caller can decide how to report it. Paths are resolved inside ``icons/``
    only; traversal via ``..`` or absolute names is stripped.
    """
    stem = _clean_name(Path(name).name if isinstance(name, (str, Path)) else name)
    svg = _ICONS_DIR / f"{stem}.svg"
    if svg.is_file():
        return str(svg)
    fallback = _ICONS_DIR / "unknown.svg"
    if fallback.is_file():
        return str(fallback)
    return str(svg)


def wordmark_path(size: int = 32) -> str:
    """Return the best local wordmark asset for a requested pixel ``size``.

    Prefers the 2x PNG for large displays, then the standard PNG, then the SVG
    source. A missing PNG is tolerated — the SVG is always a valid fallback.
    """
    try:
        s = int(size)
    except (TypeError, ValueError):
        s = 32

    candidates = []
    if s > 64:
        candidates.append(_ICONS_DIR / "prism-wordmark@2x.png")
    candidates.extend([
        _ICONS_DIR / "prism-wordmark.png",
        _ICONS_DIR / "prism-wordmark.svg",
    ])
    for candidate in candidates:
        if candidate.is_file():
            return str(candidate)
    return str(_ICONS_DIR / "prism-wordmark.svg")


def load_theme(screen: Optional[Gdk.Screen] = None) -> Optional[Gtk.CssProvider]:
    """Load theme.css (and the token utility layer) into GTK3.

    Registers one ``Gtk.CssProvider`` at
    ``Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION`` on ``screen`` (or the default
    screen). A previously loaded provider from this module is removed first,
    making reloads safe. The provider is returned so callers can inspect or
    retain it; ``None`` is returned only if no screen is available (headless),
    in which case the CSS is still parsed into the returned provider.

    :param screen: target ``Gdk.Screen``; defaults to ``Gdk.Screen.get_default()``.
    :returns: the loaded ``Gtk.CssProvider``.
    :raises FileNotFoundError: if ``theme.css`` is missing from the package.
    """
    global _ACTIVE_PROVIDER, _ACTIVE_SCREEN

    if not _THEME_CSS.is_file():
        raise FileNotFoundError(f"SOBER Net theme.css missing: {_THEME_CSS}")

    target = screen
    if target is None:
        try:
            target = Gdk.Screen.get_default()
        except Exception:
            target = None

    provider = Gtk.CssProvider()
    if _TOKENS_CSS.is_file():
        provider.load_from_path(str(_TOKENS_CSS))
    provider.load_from_path(str(_THEME_CSS))

    if _ACTIVE_PROVIDER is not None and _ACTIVE_SCREEN is not None:
        try:
            Gtk.StyleContext.remove_provider_for_screen(
                _ACTIVE_SCREEN, _ACTIVE_PROVIDER
            )
        except Exception:
            pass  # screen may have been torn down between reloads

    if target is not None:
        Gtk.StyleContext.add_provider_for_screen(
            target, provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION
        )
    else:
        # Headless: still parse the CSS (above) so errors surface, but there
        # is no screen to register against.
        provider = provider

    _ACTIVE_PROVIDER = provider
    _ACTIVE_SCREEN = target
    return provider


def make_pip(kind: str = "good", ring: bool = False) -> Gtk.Box:
    """Create a 6px semantic status dot with correct GTK centering.

    GTK3 CSS supports ``min-width``/``min-height`` but not ``max-width``, and a
    bare ``Gtk.Box`` in a row is stretched to the row height. This helper pins
    the allocation and centering so pips render as dots, not light-bars.

    :param kind: ``good`` (phosphor green), ``warn`` (amber), ``bad`` (crimson)
                 or ``neutral`` (graphite).
    :param ring: add a translucent 3px halo (`.pip.ring`).
    """
    state = str(kind).strip().lower()
    if state not in {"good", "warn", "bad", "neutral"}:
        state = "neutral"
    pip = Gtk.Box()
    pip.set_size_request(6, 6)
    pip.set_valign(Gtk.Align.CENTER)
    pip.set_halign(Gtk.Align.CENTER)
    ctx = pip.get_style_context()
    ctx.add_class("pip")
    if state != "neutral":
        ctx.add_class(state)
    if ring:
        ctx.add_class("ring")
    return pip


def unload_theme() -> None:
    """Remove the provider installed by :func:`load_theme` (useful in tests)."""
    global _ACTIVE_PROVIDER, _ACTIVE_SCREEN
    if _ACTIVE_PROVIDER is not None and _ACTIVE_SCREEN is not None:
        try:
            Gtk.StyleContext.remove_provider_for_screen(
                _ACTIVE_SCREEN, _ACTIVE_PROVIDER
            )
        except Exception:
            pass
    _ACTIVE_PROVIDER = None
    _ACTIVE_SCREEN = None


__all__ = [
    "load_theme", "unload_theme", "make_pip", "wordmark_path", "icon_path",
    "design_dir", "fonts_dir", "icons_dir", "available_icons",
    "SHIPPED_ICONS",
]
