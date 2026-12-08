/**
 * Cell grid — the only place pixels are written.
 *
 * Every drawing operation is clipped to [0,width) x [0,height). A Grid is
 * immutable-by-diff: render a frame into it, call diff(previousGrid) to get
 * only the changed rows, then toANSI(rows) to emit cursor-addressed SGR runs.
 * No operation ever clears or rewrites the whole screen.
 */

const RESET = "\x1b[0m"

/** Single-cell ellipsis used wherever a field must not grow past its box. */
export function truncateWithEllipsis(text, width) {
  const s = String(text ?? "")
  const w = Math.max(0, Math.trunc(width))
  if (!w) return ""
  if (s.length <= w) return s
  if (w === 1) return "…"
  return `${s.slice(0, w - 1)}…`
}

function cell(ch = " ", fg = null, bg = null, bold = false) {
  return { ch, fg, bg, bold }
}

function firstChar(value) {
  const s = String(value ?? "")
  const ch = s[0] ?? " "
  return ch === "\n" || ch === "\r" || ch === "\t" || ch === "\0" ? " " : ch
}

/** Word-aware wrap that keeps each source segment's style. */
function wrapStyledLines(segments, width) {
  const max = Math.max(1, Math.trunc(width))
  const rows = []
  let row = []
  let used = 0
  const flush = () => {
    if (row.length) rows.push(row)
    row = []
    used = 0
  }
  for (const segment of segments) {
    const style = {
      fg: segment.fg ?? null,
      bg: segment.bg ?? null,
      bold: !!segment.bold,
    }
    const pieces = String(segment?.text ?? "").split(/\r?\n/)
    for (let p = 0; p < pieces.length; p += 1) {
      if (p > 0) flush()
      let rest = pieces[p]
      while (rest.length) {
        const room = max - used
        if (room <= 0) {
          flush()
          continue
        }
        let take = Math.min(room, rest.length)
        if (take < rest.length) {
          const chunk = rest.slice(0, take)
          const space = chunk.lastIndexOf(" ")
          if (space > 0 && chunk.length - space - 1 < Math.max(2, room / 2)) take = space + 1
        }
        const part = rest.slice(0, take)
        row.push({ text: part, ...style })
        used += part.length
        rest = rest.slice(part.length)
        if (used >= max) {
          flush()
          rest = rest.replace(/^\s+/, "")
        }
      }
    }
  }
  flush()
  return rows
}

export class Grid {
  constructor(width, height, defaults = {}) {
    this.width = Math.max(1, Math.trunc(width) || 1)
    this.height = Math.max(1, Math.trunc(height) || 1)
    this.clipRect = null
    this.defaults = {
      ch: defaults.ch ?? " ",
      fg: defaults.fg ?? null,
      bg: defaults.bg ?? null,
      bold: !!defaults.bold,
    }
    this.cells = new Array(this.width * this.height)
    for (let i = 0; i < this.cells.length; i += 1) {
      this.cells[i] = cell(this.defaults.ch, this.defaults.fg, this.defaults.bg, this.defaults.bold)
    }
  }

  inBounds(x, y) {
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < this.width && y < this.height
  }

  /** Restrict all subsequent writes to a rectangle. Pass null to clear. */
  setClipRect(rect) {
    this.clipRect = rect && Number.isFinite(rect.w) && Number.isFinite(rect.h)
      ? {
        x: Math.max(0, Math.trunc(rect.x)),
        y: Math.max(0, Math.trunc(rect.y)),
        w: Math.max(0, Math.trunc(rect.w)),
        h: Math.max(0, Math.trunc(rect.h)),
      }
      : null
    return this.clipRect
  }

  clearClipRect() {
    this.clipRect = null
  }

  /** Run fn with a temporary clip rect, restoring the previous one after. */
  withClip(rect, fn) {
    const previous = this.clipRect
    this.setClipRect(rect)
    try {
      return fn(this)
    } finally {
      this.clipRect = previous
    }
  }

  writeable(x, y) {
    if (!this.inBounds(x, y)) return false
    const clip = this.clipRect
    return !clip || (x >= clip.x && y >= clip.y && x < clip.x + clip.w && y < clip.y + clip.h)
  }

  /**
   * Write one cell. Writes outside the grid or the active clip rect are dropped.
   * A cell written without an explicit background inherits `defaults.bg`, so a
   * themed screen stays opaque instead of letting a translucent terminal show
   * through.
   */
  set(x, y, ch, fg = null, bg = null, bold = false) {
    if (!this.writeable(x, y)) return false
    const target = this.cells[y * this.width + x]
    target.ch = firstChar(ch)
    target.fg = Number.isInteger(fg) ? fg : null
    target.bg = Number.isInteger(bg)
      ? bg
      : Number.isInteger(this.defaults.bg) ? this.defaults.bg : null
    target.bold = !!bold
    return true
  }

  /** Fill a rectangle, clipped. Negative or zero dimensions are no-ops. */
  fillRect(x, y, w, h, ch = " ", fg = null, bg = null, bold = false) {
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return 0
    const x0 = Math.max(0, Math.trunc(x))
    const y0 = Math.max(0, Math.trunc(y))
    const x1 = Math.min(this.width, x0 + Math.trunc(w))
    const y1 = Math.min(this.height, y0 + Math.trunc(h))
    let written = 0
    for (let cy = y0; cy < y1; cy += 1) {
      for (let cx = x0; cx < x1; cx += 1) {
        if (this.set(cx, cy, ch, fg, bg, bold)) written += 1
      }
    }
    return written
  }

  /** Draw text left-to-right, clipped at the right edge (never wraps). */
  drawText(x, y, text, fg = null, bg = null, bold = false) {
    const s = String(text ?? "")
    let written = 0
    for (let i = 0; i < s.length; i += 1) {
      if (this.set(x + i, y, s[i], fg, bg, bold)) written += 1
    }
    return written
  }

  /**
   * Draw a string (or styled segments) into a w-column box, word-wrapping at
   * newlines and at word boundaries. Returns the number of rows consumed.
   * With `style.marker` set, every row after the first starts with that glyph,
   * which is how wrapped transcript lines get their "↳" continuation marker.
   * All writes pass through set(), so the active clip rect is respected.
   */
  drawWrapped(x, y, w, text, style = {}) {
    const width = Math.max(1, Math.trunc(w))
    const marker = style.marker == null ? null : firstChar(style.marker)
    const reserve = marker ? 1 : 0
    const room = Math.max(1, width - reserve)
    const source = Array.isArray(text)
      ? text
      : [{ text: String(text ?? ""), fg: style.fg ?? null, bg: style.bg ?? null, bold: !!style.bold }]
    const rows = wrapStyledLines(source, room)
    for (let r = 0; r < rows.length; r += 1) {
      const yy = y + r
      const offset = marker && r > 0 ? 1 : 0
      if (offset) {
        this.set(x, yy, marker, style.markerFg ?? style.fg ?? null, style.bg ?? null, !!style.bold)
      }
      let used = 0
      for (const part of rows[r]) {
        if (used >= room) break
        const piece = part.text.slice(0, room - used)
        this.drawText(x + offset + used, yy, piece,
          part.fg ?? style.fg ?? null, part.bg ?? style.bg ?? null,
          part.bold || !!style.bold)
        used += piece.length
      }
    }
    return rows.length
  }

  /**
   * Draw a bordered box. Options: { fg, bg, bold, borderFg, borderBg,
   * borderBold, fill, title, titleFg, chars }. The box is clipped on all
   * sides; a box larger than the grid simply renders its visible edges.
   */
  drawBox(x, y, w, h, options = {}) {
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1) return 0
    const chars = options.chars || { tl: "┌", tr: "┐", bl: "└", br: "┘", h: "─", v: "│" }
    const fg = options.fg ?? null
    const bg = options.bg ?? null
    const bold = !!options.bold
    const borderFg = options.borderFg ?? fg
    const borderBg = options.borderBg ?? bg
    const borderBold = options.borderBold ?? bold
    if (options.fill !== false) this.fillRect(x + 1, y + 1, w - 2, h - 2, " ", fg, bg, false)
    let drawn = 0
    if (w === 1) {
      for (let cy = y; cy < y + h; cy += 1) {
        if (this.set(x, cy, chars.v, borderFg, borderBg, borderBold)) drawn += 1
      }
      return drawn
    }
    if (h === 1) {
      for (let cx = x; cx < x + w; cx += 1) {
        if (this.set(cx, y, chars.h, borderFg, borderBg, borderBold)) drawn += 1
      }
      return drawn
    }
    this.set(x, y, chars.tl, borderFg, borderBg, borderBold)
    this.set(x + w - 1, y, chars.tr, borderFg, borderBg, borderBold)
    this.set(x, y + h - 1, chars.bl, borderFg, borderBg, borderBold)
    this.set(x + w - 1, y + h - 1, chars.br, borderFg, borderBg, borderBold)
    for (let cx = x + 1; cx < x + w - 1; cx += 1) {
      this.set(cx, y, chars.h, borderFg, borderBg, borderBold)
      this.set(cx, y + h - 1, chars.h, borderFg, borderBg, borderBold)
    }
    for (let cy = y + 1; cy < y + h - 1; cy += 1) {
      this.set(x, cy, chars.v, borderFg, borderBg, borderBold)
      this.set(x + w - 1, cy, chars.v, borderFg, borderBg, borderBold)
    }
    drawn = w * 2 + (h - 2) * 2
    if (options.title) {
      this.drawText(x + 2, y, options.title, options.titleFg ?? borderFg, borderBg, true)
    }
    return drawn
  }

  /** Copy of one cell, or null out of bounds. */
  get(x, y) {
    if (!this.inBounds(x, y)) return null
    return { ...this.cells[y * this.width + x] }
  }

  /**
   * Compare against another grid (or a raw cells array). Returns only rows
   * that changed, each with merged style spans ready for toANSI().
   */
  diff(previous) {
    const prior = previous instanceof Grid ? previous.cells : Array.isArray(previous) ? previous : null
    const rows = []
    for (let y = 0; y < this.height; y += 1) {
      const spans = []
      let run = null
      for (let x = 0; x < this.width; x += 1) {
        const current = this.cells[y * this.width + x]
        const old = prior ? prior[y * this.width + x] : null
        const changed = !old || old.ch !== current.ch || old.fg !== current.fg ||
          old.bg !== current.bg || old.bold !== current.bold
        if (!changed) {
          run = null
          continue
        }
        if (run && run.x + run.text.length === x && run.fg === current.fg &&
            run.bg === current.bg && run.bold === current.bold) {
          run.text += current.ch
        } else {
          run = { x, text: current.ch, fg: current.fg, bg: current.bg, bold: current.bold }
          spans.push(run)
        }
      }
      if (spans.length) rows.push({ y, spans })
    }
    return rows
  }

  /** Cursor-home + one SGR sequence per changed span. Deterministic bytes. */
  toANSI(rows = null) {
    const changed = rows === null ? this.diff(null) : rows
    let out = "\x1b[H"
    for (const row of changed) {
      out += `\x1b[${row.y + 1};1H`
      for (const span of row.spans) {
        if (span.x > 0) out += `\x1b[${span.x + 1}G`
        out += RESET
        if (span.bold) out += "\x1b[1m"
        out += span.fg === null ? "\x1b[39m" : `\x1b[38;5;${span.fg}m`
        out += span.bg === null ? "\x1b[49m" : `\x1b[48;5;${span.bg}m`
        out += span.text
      }
      out += RESET
    }
    return out
  }

  /** Plain-text rows, used by tests and log capture. */
  lines() {
    const out = []
    for (let y = 0; y < this.height; y += 1) {
      let line = ""
      for (let x = 0; x < this.width; x += 1) line += this.cells[y * this.width + x].ch
      out.push(line.replace(/\s+$/, ""))
    }
    return out
  }

  toString() {
    return this.lines().join("\n")
  }
}

export default Grid
