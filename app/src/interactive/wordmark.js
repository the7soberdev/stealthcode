import os from "node:os"

/**
 * StealthCode block wordmark — "STEALTH" stacked over "CODE".
 *
 * The letterforms are lifted from the Claude Code reference screenshot
 * (~/Downloads/WhatsApp Image 2026-12-03 at 16.35.46.jpeg): each glyph was
 * thresholded out of the brand-orange pixels with Pillow, giving a 5x7 cell
 * grid with 2-cell stems. That grid is keyed as ASCII below. Two stacked
 * lines, left aligned, exactly like the reference "CLAUDE / CODE" lockup.
 *
 * Terminal cells are about twice as tall as they are wide, so the 7 pixel rows
 * are packed into 4 output rows with half blocks (`▀`, `▄`, `█`). That keeps
 * the lockup at the reference's 46:63 letter proportion (5 cols x 3.5 rows)
 * instead of stretching it to twice its natural height.
 *
 * Rendering is plain text: no dependencies, no image decoding.
 */

/** Glyph height in pixel rows before half-block packing. */
export const BLOCK_GLYPH_HEIGHT = 7

/** Glyph width in terminal columns. */
export const BLOCK_GLYPH_WIDTH = 5

/** Output rows after half-block packing. */
export const BLOCK_OUTPUT_HEIGHT = Math.ceil(BLOCK_GLYPH_HEIGHT / 2)

const GLYPHS = Object.freeze({
  " ": ["     ", "     ", "     ", "     ", "     ", "     ", "     "],
  A: [".###.", "##.##", "##.##", "#####", "##.##", "##.##", "##.##"],
  B: ["####.", "##.##", "##.##", "####.", "##.##", "##.##", "####."],
  C: [".####", "##...", "##...", "##...", "##...", "##...", ".####"],
  D: ["####.", "##.##", "##.##", "##.##", "##.##", "##.##", "####."],
  E: ["#####", "##...", "##...", "####.", "##...", "##...", "#####"],
  F: ["#####", "##...", "##...", "####.", "##...", "##...", "##..."],
  G: [".####", "##...", "##...", "##.##", "##.##", "##.##", ".####"],
  H: ["##.##", "##.##", "##.##", "#####", "##.##", "##.##", "##.##"],
  I: ["#####", "..##.", "..##.", "..##.", "..##.", "..##.", "#####"],
  J: ["...##", "...##", "...##", "...##", "##.##", "##.##", ".###."],
  K: ["##.##", "##.##", "###..", "##...", "###..", "##.##", "##.##"],
  L: ["##...", "##...", "##...", "##...", "##...", "##...", "#####"],
  M: ["##.##", "#####", "#####", "##.##", "##.##", "##.##", "##.##"],
  N: ["##.##", "###.#", "#####", "#.###", "##.##", "##.##", "##.##"],
  O: [".###.", "##.##", "##.##", "##.##", "##.##", "##.##", ".###."],
  P: ["####.", "##.##", "##.##", "####.", "##...", "##...", "##..."],
  Q: [".###.", "##.##", "##.##", "##.##", "#####", "..###", "....#"],
  R: ["####.", "##.##", "##.##", "####.", "###..", "##.##", "##.##"],
  S: [".####", "##...", "##...", ".####", "...##", "...##", "####."],
  T: ["#####", "..##.", "..##.", "..##.", "..##.", "..##.", "..##."],
  U: ["##.##", "##.##", "##.##", "##.##", "##.##", "##.##", ".###."],
  V: ["##.##", "##.##", "##.##", "##.##", "##.##", ".###.", "..#.."],
  W: ["##.##", "##.##", "##.##", "##.##", "#####", "#####", "##.##"],
  X: ["##.##", "##.##", ".###.", "..##.", ".###.", "##.##", "##.##"],
  Y: ["##.##", "##.##", ".###.", "..##.", "..##.", "..##.", "..##."],
  Z: ["#####", "...##", "..##.", ".##..", "##...", "##...", "#####"],
})

/** Brand lockup: two stacked words, both upper case. */
export const WORDMARK_LINES = Object.freeze(["STEALTH", "CODE"])

function glyphOf(char) {
  return GLYPHS[char] || GLYPHS[" "]
}

/** Raw pixel grid for one word: `BLOCK_GLYPH_HEIGHT` rows of `#`/space. */
export function blockPixels(word) {
  const chars = String(word ?? "").toUpperCase().split("")
  const rows = []
  for (let row = 0; row < BLOCK_GLYPH_HEIGHT; row += 1) {
    rows.push(chars.map((char) => glyphOf(char)[row]).join(" "))
  }
  return rows
}

/** Pack two pixel rows into one terminal row of half blocks. */
function packRow(upper, lower) {
  let out = ""
  for (let i = 0; i < upper.length; i += 1) {
    const top = upper[i] === "#"
    const bottom = lower[i] === "#"
    out += top && bottom ? "█" : top ? "▀" : bottom ? "▄" : " "
  }
  return out
}

/**
 * Render one word as `BLOCK_OUTPUT_HEIGHT` strings of block characters.
 * Unknown characters fall back to a blank cell so width never shifts.
 */
export function blockText(word) {
  const pixels = blockPixels(word)
  const rows = []
  for (let row = 0; row < BLOCK_GLYPH_HEIGHT; row += 2) {
    rows.push(packRow(pixels[row] ?? "", pixels[row + 1] ?? pixels[row]))
  }
  return rows
}

/** Width in columns of `blockText(word)[0]`. */
export function blockTextWidth(word) {
  const length = String(word ?? "").length
  return length <= 0 ? 0 : length * BLOCK_GLYPH_WIDTH + (length - 1)
}

/**
 * Full lockup: `STEALTH` over `CODE`, left aligned, no blank line between.
 * Returns `{ width, rows, height }`.
 */
export function wordmark() {
  const stealth = blockText(WORDMARK_LINES[0])
  const code = blockText(WORDMARK_LINES[1])
  return {
    width: Math.max(blockTextWidth(WORDMARK_LINES[0]), blockTextWidth(WORDMARK_LINES[1])),
    rows: [...stealth, ...code],
    height: stealth.length + code.length,
    split: stealth.length,
  }
}

/**
 * Paint the lockup into a grid at (x, y). The word above uses `fg`, the word
 * below uses `fg2` (defaults to the same), and blank cells are transparent.
 */
export function drawWordmark(grid, x, y, opts = {}) {
  const { fg, fg2 = fg, bg = null, shadow = null } = opts
  const art = wordmark()
  const paint = (dx, dy, colorOf) => {
    art.rows.forEach((line, index) => {
      const rowFg = colorOf(index)
      if (!Number.isInteger(rowFg)) return
      for (let col = 0; col < line.length; col += 1) {
        const ch = line[col]
        if (ch === " ") continue
        grid.set(x + col + dx, y + index + dy, ch, rowFg, bg, false)
      }
    })
  }
  grid.withClip({ x, y, w: art.width + 1, h: art.height + 1 }, () => {
    // Drop shadow first, offset one cell right and down: the extruded block
    // look of the reference splash, where the letterform sits on its own
    // darker copy.
    if (Number.isInteger(shadow)) paint(1, 1, () => shadow)
    paint(0, 0, (index) => (index < art.split ? fg : fg2))
  })
  return art
}

/**
 * Welcome panel shown in the empty transcript of the Claude skin: the
 * terracotta block wordmark in the top-left corner, then the rounded welcome
 * pill with the `✻` mark and the session notes.
 */
export function drawWelcome(grid, region, opts = {}) {
  const { fg, fg2 = fg, shadow = null, border, text, dim, bg = null } = opts
  if (!region || region.w < 12 || region.h < 4) return null
  const art = wordmark()
  const x = region.x + 2
  const y = region.y + 1
  const bottom = region.y + region.h - 1
  if (y + art.height > bottom) return null
  drawWordmark(grid, x, y, { fg, fg2, shadow, bg })

  const notes = [
    "StealthCode is running on OpenCode v2.1.2 base",
    "AI agents can make mistakes — always review generated diffs and shell commands.",
    "Only run StealthCode in trusted project workspaces.",
  ]
  const boxW = Math.max(22, Math.min(region.w - 6, 66))
  const innerW = boxW - 4
  const lines = []
  lines.push([{ text: "✻ ", fg, bold: true }, { text: "Welcome to StealthCode!", fg: text, bold: true }])
  lines.push([])
  notes.forEach((note, index) => {
    const wrapped = wrapText(`${index + 1}. ${note}`, innerW)
    wrapped.forEach((piece, part) => {
      lines.push([
        { text: part === 0 ? piece : `   ${piece}`, fg: dim },
      ])
    })
  })
  const cwd = opts.cwd ? String(opts.cwd).replace(os.homedir(), "~") : ""
  lines.push([
    { text: "/help for help", fg: border },
    { text: cwd ? ` · cwd: ${cwd}` : "", fg: dim },
  ])

  const boxX = x
  const boxY = y + art.height
  // Shed the blank separator first, then trailing notes, before dropping the
  // pill entirely.
  if (boxY + lines.length + 2 > bottom && lines[1] && lines[1].length === 0) lines.splice(1, 1)
  while (boxY + lines.length + 2 > bottom && lines.length > 3) lines.pop()
  const boxH = lines.length + 2
  if (boxY + boxH > bottom) return art

  grid.drawBox(boxX, boxY, boxW, boxH, {
    chars: { tl: "╭", tr: "╮", bl: "╰", br: "╯", h: "─", v: "│" },
    borderFg: border, borderBg: bg, fill: false,
  })
  grid.withClip({ x: boxX + 1, y: boxY + 1, w: boxW - 2, h: boxH - 2 }, () => {
    lines.forEach((segments, index) => {
      let cursor = boxX + 2
      const rowY = boxY + 1 + index
      for (const segment of segments) {
        grid.drawText(cursor, rowY, segment.text, segment.fg, bg, !!segment.bold)
        cursor += segment.text.length
      }
    })
  })
  return art
}

/** Greedy word wrap to `width` columns; never splits a word unless it is longer. */
function wrapText(text, width) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean)
  const out = []
  let line = ""
  for (const word of words) {
    if (!line.length) {
      line = word.length > width ? word.slice(0, width) : word
      if (word.length > width) {
        out.push(line)
        line = word.slice(width)
      }
      continue
    }
    if (line.length + 1 + word.length <= width) line += ` ${word}`
    else {
      out.push(line)
      line = word.length > width ? word.slice(0, width) : word
    }
  }
  if (line.length) out.push(line)
  return out.length ? out : [""]
}

export default { blockText, blockTextWidth, wordmark, drawWordmark, drawWelcome, WORDMARK_LINES }
