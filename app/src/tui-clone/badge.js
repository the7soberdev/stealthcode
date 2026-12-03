/**
 * StealthCode branding badge — the only deliberate deviation from the
 * OpenCode TUI. It replaces the "OpenCode" wordmark in the composer metadata
 * row and status line. Everything else in the clone stays OpenCode-like.
 */

export const STEALTHCODE_BADGE = Object.freeze({
  text: "StealthCode",
  glyph: "◈",
  fg: "#7699fe",
  bg: "#141414",
});

/**
 * Return the branding tile used in metadata and status rows.
 * Extra keys (glyph, ansi) are conveniences; text/fg/bg are the required API.
 */
export function renderBadge(options = {}) {
  const fg = options.fg || STEALTHCODE_BADGE.fg;
  const bg = options.bg || STEALTHCODE_BADGE.bg;
  const text = options.text || STEALTHCODE_BADGE.text;
  return {
    text,
    fg,
    bg,
    glyph: STEALTHCODE_BADGE.glyph,
    ansi: `\x1b[38;5;69m\x1b[48;5;233m ${text} \x1b[0m`,
  };
}

/** Compact badge glyph for tight spaces (tab corner, status left edge). */
export function renderCompactBadge() {
  return {
    text: STEALTHCODE_BADGE.glyph,
    fg: STEALTHCODE_BADGE.fg,
    bg: STEALTHCODE_BADGE.bg,
  };
}
