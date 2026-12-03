/**
 * StealthCode branding tile. Used in exactly two positions: composer metadata
 * and the status line. "OpenCode" never appears as branding; the only allowed
 * occurrence is the explicit engine label.
 */

export const STEALTHCODE_BADGE = Object.freeze({
  text: "StealthCode",
  glyph: "◈",
  fg: 179,
  bg: 234,
})

/** The only approved non-brand use of the upstream name. */
export const ENGINE_LABEL = "OpenCode v2.1.2 base"

/** Badge fields plus a ready ANSI tile, without touching the grid. */
export function renderBadge(options = {}) {
  const text = options.text || STEALTHCODE_BADGE.text
  const glyph = options.glyph || STEALTHCODE_BADGE.glyph
  const fg = options.fg ?? STEALTHCODE_BADGE.fg
  const bg = options.bg ?? STEALTHCODE_BADGE.bg
  return {
    text,
    glyph,
    fg,
    bg,
    ansi: `\x1b[1m\x1b[38;5;${fg}m\x1b[48;5;${bg}m ${glyph} ${text} \x1b[0m`,
  }
}

/** True when text contains no branding other than the approved engine label. */
export function isBrandingSafe(text) {
  const stripped = String(text ?? "").split(ENGINE_LABEL).join("")
  return !/opencode/i.test(stripped)
}

export default STEALTHCODE_BADGE
