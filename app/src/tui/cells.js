/**
 * ADR-0007 §1 — cell grid primitives for the OpenCode v2 TUI clone.
 *
 * Dependency-free ES module: no fs, no framework, no terminal I/O, no packages.
 * A Cell is { ch, fg, bg, bold }. Colors are stored as `@token` references or
 * as literal hex strings; applyPalette() resolves every `@token` to the hex
 * value from PALETTE (or an injected theme palette) before rendering.
 *
 * PALETTE is the source-verified OpenCode v2 dark palette from ADR §1. It is a
 * flat token map: every ADR token is addressable both by its short name
 * (PALETTE.background) and by its dotted path (PALETTE["background.base"]).
 * PALETTE_TOKENS carries the same values in the nested shape used by
 * design/themes/opencode.json variants.dark.
 */

/** Exact OpenCode v2 dark tokens (ADR-0007 §1, "Exact palette"). */
export const PALETTE = Object.freeze({
  // background / raised surfaces
  background: "#080808",
  "background.base": "#080808",
  raised: "#141414",
  "raised.base": "#141414",
  "raised.high": "#202020",
  "raised.max": "#303030",
  // text
  text: "#ffffff",
  "text.base": "#ffffff",
  muted: "#808080",
  "text.muted": "#808080",
  // borders
  border: "#484848",
  "border.base": "#484848",
  scrollbar: "#606060",
  "border.scrollbar": "#606060",
  // accent
  accent: "#7699fe",
  "accent.400": "#7699fe",
  "accent.500": "#426097",
  "accent.600": "#23344b",
  accent400: "#7699fe",
  accent500: "#426097",
  accent600: "#23344b",
  // status
  error: "#ef6c6c",
  warning: "#f5a742",
  success: "#9ee77a",
  info: "#7699fe",
  "status.error": "#ef6c6c",
  "status.warning": "#f5a742",
  "status.success": "#9ee77a",
  "status.info": "#7699fe",
  // diff
  "diff.add.text": "#4fd6be",
  "diff.add.fill": "#20303b",
  "diff.add.gutter": "#1b2b34",
  "diff.removed.text": "#c53b53",
  "diff.removed.fill": "#37222c",
  "diff.removed.gutter": "#2d1f26",
  "diff.context_hunk": "#828bb8",
  "diff.line_numbers": "#8f8f8f",
  "diff.intra_line.add": "#b8db87",
  "diff.intra_line.remove": "#e26a75",
  diffAdd: "#4fd6be",
  diffAddFill: "#20303b",
  diffAddGutter: "#1b2b34",
  diffRemoved: "#c53b53",
  diffRemovedFill: "#37222c",
  diffRemovedGutter: "#2d1f26",
  diffContext: "#828bb8",
  diffLineNumbers: "#8f8f8f",
  // syntax
  "syntax.comment": "#808080",
  "syntax.keyword": "#9d7cd8",
  "syntax.function": "#fab283",
  "syntax.variable": "#e06c75",
  "syntax.string": "#7fd88f",
  "syntax.number": "#f5a742",
  "syntax.type": "#e5c07b",
  "syntax.operator": "#56b6c2",
  "syntax.punctuation": "#eeeeee",
  // markdown
  "markdown.heading": "#9d7cd8",
  "markdown.link": "#fab283",
  "markdown.link_text": "#56b6c2",
  "markdown.code": "#7fd88f",
  // agent colors are named but have no hex in ADR §1 — stay null, never invent.
  "agent.blue": null,
  "agent.purple": null,
  "agent.green": null,
  "agent.orange": null,
  "agent.red": null,
});

/** Same values, nested to match design/themes/opencode.json variants.dark. */
export const PALETTE_TOKENS = Object.freeze({
  background: Object.freeze({ base: PALETTE["background.base"] }),
  raised: Object.freeze({
    base: PALETTE["raised.base"],
    high: PALETTE["raised.high"],
    max: PALETTE["raised.max"],
  }),
  text: Object.freeze({ base: PALETTE["text.base"], muted: PALETTE["text.muted"] }),
  border: Object.freeze({ base: PALETTE["border.base"], scrollbar: PALETTE["border.scrollbar"] }),
  accent: Object.freeze({
    "400": PALETTE["accent.400"],
    "500": PALETTE["accent.500"],
    "600": PALETTE["accent.600"],
  }),
  status: Object.freeze({
    error: PALETTE.error,
    warning: PALETTE.warning,
    success: PALETTE.success,
    info: PALETTE.info,
  }),
  diff: Object.freeze({
    add: Object.freeze({
      text: PALETTE["diff.add.text"],
      fill: PALETTE["diff.add.fill"],
      gutter: PALETTE["diff.add.gutter"],
    }),
    removed: Object.freeze({
      text: PALETTE["diff.removed.text"],
      fill: PALETTE["diff.removed.fill"],
      gutter: PALETTE["diff.removed.gutter"],
    }),
    context_hunk: PALETTE["diff.context_hunk"],
    line_numbers: PALETTE["diff.line_numbers"],
    intra_line: Object.freeze({
      add: PALETTE["diff.intra_line.add"],
      remove: PALETTE["diff.intra_line.remove"],
    }),
  }),
  syntax: Object.freeze({
    comment: PALETTE["syntax.comment"],
    keyword: PALETTE["syntax.keyword"],
    function: PALETTE["syntax.function"],
    variable: PALETTE["syntax.variable"],
    string: PALETTE["syntax.string"],
    number: PALETTE["syntax.number"],
    type: PALETTE["syntax.type"],
    operator: PALETTE["syntax.operator"],
    punctuation: PALETTE["syntax.punctuation"],
  }),
  markdown: Object.freeze({
    heading: PALETTE["markdown.heading"],
    link: PALETTE["markdown.link"],
    link_text: PALETTE["markdown.link_text"],
    code: PALETTE["markdown.code"],
  }),
  agent: Object.freeze({
    blue: null,
    purple: null,
    green: null,
    orange: null,
    red: null,
  }),
});

const DEFAULT_GLYPHS = Object.freeze({
  topLeft: "┌",
  top: "─",
  topRight: "┐",
  left: "│",
  right: "│",
  bottomLeft: "└",
  bottom: "─",
  bottomRight: "┘",
});

function assertGrid(grid) {
  if (!grid || !Array.isArray(grid.cells) || !Number.isInteger(grid.width) || !Number.isInteger(grid.height)) {
    throw new TypeError("[cells] expected a grid from makeGrid()");
  }
}

function asChar(ch) {
  if (ch === undefined || ch === null || ch === "") return " ";
  if (typeof ch === "number") return String.fromCodePoint(ch);
  const s = String(ch);
  const first = s[0];
  return first === "\t" || first === "\n" || first === "\r" ? " " : first;
}

/** Create a width × height grid of blank, unstyled cells. */
export function makeGrid(width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new RangeError(`[cells] makeGrid requires positive integers, got ${width}×${height}`);
  }
  const cells = new Array(width * height);
  for (let i = 0; i < cells.length; i += 1) {
    cells[i] = { ch: " ", fg: null, bg: null, bold: false };
  }
  return { width, height, cells };
}

/** Return the cell at (x, y), or null when outside the grid. */
export function cellAt(grid, x, y) {
  assertGrid(grid);
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= grid.width || y >= grid.height) {
    return null;
  }
  return grid.cells[y * grid.width + x];
}

/**
 * Set one cell. style keys left undefined keep the current value.
 * Returns true when the cell is inside the grid.
 */
export function setChar(grid, x, y, ch, style = {}) {
  const cell = cellAt(grid, x, y);
  if (!cell) return false;
  cell.ch = asChar(ch);
  if (style.fg !== undefined) cell.fg = style.fg;
  if (style.bg !== undefined) cell.bg = style.bg;
  if (style.bold !== undefined) cell.bold = !!style.bold;
  return true;
}

/** Fill a clipped rectangle. style.ch defaults to a space. Returns cell count. */
export function fillRect(grid, x, y, w, h, style = {}) {
  assertGrid(grid);
  const ch = style.ch === undefined ? " " : style.ch;
  const rest = { fg: style.fg, bg: style.bg, bold: style.bold };
  const x0 = Math.max(0, Math.trunc(x));
  const y0 = Math.max(0, Math.trunc(y));
  const x1 = Math.min(grid.width, Math.trunc(x) + Math.trunc(w));
  const y1 = Math.min(grid.height, Math.trunc(y) + Math.trunc(h));
  let count = 0;
  for (let cy = y0; cy < y1; cy += 1) {
    for (let cx = x0; cx < x1; cx += 1) {
      if (setChar(grid, cx, cy, ch, rest)) count += 1;
    }
  }
  return count;
}

/** Draw a clipped box-drawing border with ADR corner glyphs. Returns cell count. */
export function drawBorder(grid, x, y, w, h, style = {}) {
  assertGrid(grid);
  if (w < 1 || h < 1) return 0;
  const g = { ...DEFAULT_GLYPHS, ...(style.glyphs || {}) };
  const ink = { fg: style.fg ?? "@border", bg: style.bg, bold: style.bold };
  const right = x + w - 1;
  const bottom = y + h - 1;
  let count = 0;
  const put = (cx, cy, ch) => {
    if (setChar(grid, cx, cy, ch, ink)) count += 1;
  };
  if (w === 1 && h === 1) {
    put(x, y, g.topLeft);
    return count;
  }
  for (let cx = x + 1; cx < right; cx += 1) {
    put(cx, y, g.top);
    put(cx, bottom, g.bottom);
  }
  for (let cy = y + 1; cy < bottom; cy += 1) {
    put(x, cy, g.left);
    put(right, cy, g.right);
  }
  if (h > 1) {
    put(x, y, g.topLeft);
    put(right, y, g.topRight);
    put(x, bottom, g.bottomLeft);
    put(right, bottom, g.bottomRight);
  }
  return count;
}

/**
 * Write one line of text, clipped to the grid. "\n" advances one row and
 * returns to the starting x; "\t" becomes a space. Returns cell count.
 */
export function drawText(grid, x, y, text, style = {}) {
  assertGrid(grid);
  let cx = Math.trunc(x);
  let cy = Math.trunc(y);
  const startX = cx;
  let count = 0;
  const s = String(text ?? "");
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === "\n") {
      cy += 1;
      cx = startX;
      continue;
    }
    if (setChar(grid, cx, cy, ch, style)) count += 1;
    cx += 1;
  }
  return count;
}

/**
 * A raised panel: filled interior, ADR border, optional title on the top edge.
 * opts: { title, fill, bg, fg, borderFg, titleFg, bold, glyphs }.
 */
export function drawBox(grid, x, y, w, h, opts = {}) {
  assertGrid(grid);
  if (w < 2 || h < 2) return 0;
  const { title, fill = " ", bg, fg, borderFg, titleFg, bold, glyphs } = opts;
  fillRect(grid, x + 1, y + 1, w - 2, h - 2, { ch: fill, bg });
  const count = drawBorder(grid, x, y, w, h, { fg: borderFg ?? fg, bg, bold, glyphs });
  if (title && w >= 6) {
    const label = ` ${String(title)} `;
    const room = w - 4;
    const shown = label.length > room ? label.slice(0, room) : label;
    drawText(grid, x + 2, y, shown, { fg: titleFg ?? fg ?? "@accent", bg, bold: true });
    let tx = x + 2 + shown.length;
    while (tx < x + w - 1) {
      setChar(grid, tx, y, "─", { fg: borderFg ?? fg ?? "@border", bg });
      tx += 1;
    }
  }
  return count;
}

/** Resolve a color reference. "@token" and bare token keys become palette hex. */
export function resolveColor(value, palette = PALETTE) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return value;
  if (value.startsWith("@")) {
    const key = value.slice(1);
    return palette[key] ?? PALETTE[key] ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(palette, value)) return palette[value];
  return value;
}

/** Resolve every cell's fg/bg in place. Returns the same grid. */
export function applyPalette(grid, palette = PALETTE) {
  assertGrid(grid);
  for (const cell of grid.cells) {
    cell.fg = resolveColor(cell.fg, palette);
    cell.bg = resolveColor(cell.bg, palette);
  }
  return grid;
}

/** Render the grid to ANSI-free text lines (one string per row). */
export function gridToLines(grid) {
  assertGrid(grid);
  const lines = new Array(grid.height);
  for (let y = 0; y < grid.height; y += 1) {
    let line = "";
    for (let x = 0; x < grid.width; x += 1) {
      line += grid.cells[y * grid.width + x].ch;
    }
    lines[y] = line;
  }
  return lines;
}

/** Clone a grid (cells copied, not shared). */
export function cloneGrid(grid) {
  assertGrid(grid);
  return {
    width: grid.width,
    height: grid.height,
    cells: grid.cells.map((cell) => ({ ...cell })),
  };
}

/** Structural equality across dimensions and every cell field. */
export function gridsEqual(a, b) {
  assertGrid(a);
  assertGrid(b);
  if (a.width !== b.width || a.height !== b.height) return false;
  for (let i = 0; i < a.cells.length; i += 1) {
    const ca = a.cells[i];
    const cb = b.cells[i];
    if (ca.ch !== cb.ch || ca.fg !== cb.fg || ca.bg !== cb.bg || ca.bold !== cb.bold) return false;
  }
  return true;
}
