/**
 * Terminal-safe animation helpers.
 *
 * The grid renderer already diffs frames, so a repaint only writes changed
 * cells. Animation is deliberately limited to two glyph states and a slow
 * cadence; it is disabled entirely on dumb terminals, in tests, and when the
 * operator asks for reduced motion or low-power mode. No extra dependencies,
 * no canvas, no per-frame allocations beyond a handful of cells.
 */
export const CARET_PERIOD_MS = 480

export function motionEnabled(env = process.env) {
  if (env.STEALTHCODE_TEST === "1") return false
  if (env.STEALTHCODE_ANIM === "0" || env.STEALTHCODE_REDUCED_MOTION === "1") return false
  if (env.STEALTHCODE_LOW_POWER === "1" || env.TERM === "dumb") return false
  return true
}

/** Two-state caret. Stable in tests so painted-width assertions never flake. */
export function caretGlyph(now = Date.now(), env = process.env) {
  if (!motionEnabled(env)) return "▮"
  return Math.floor(now / CARET_PERIOD_MS) % 2 === 0 ? "▮" : "▯"
}

/** Brighter phase for the loading spinner without changing its glyph width. */
export function pulseFg(fg, now = Date.now(), env = process.env) {
  return motionEnabled(env) && Math.floor(now / CARET_PERIOD_MS) % 2 === 0 ? fg : 245
}

export default { CARET_PERIOD_MS, motionEnabled, caretGlyph, pulseFg }
