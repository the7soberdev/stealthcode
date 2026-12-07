/**
 * Dependency-free ANSI renderer for the OpenCode v2 TUI clone.
 *
 * Produces a fixed-width cell grid laid out exactly like the supplied
 * screenshot: tab strip, transcript with user accent boxes, ~35-column MCP
 * side panel, composer with StealthCode branding, footer and status line.
 * Palette values are the OpenCode v2 dark tokens from design/themes/opencode.json.
 * No clocks, no randomness, no terminal I/O — same state in, same bytes out.
 */

import { STEALTHCODE_BADGE } from "./badge.js";
import { thinkingLabel, STREAM_CURSOR } from "./thinking.js";
import { renderSlashMenu } from "./slash.js";

/** Exact OpenCode v2 dark palette (ADR-0007 §1 / design/themes/opencode.json). */
export const PALETTE = Object.freeze({
  bg: "#080808",
  raised: "#141414",
  high: "#202020",
  max: "#303030",
  text: "#ffffff",
  muted: "#808080",
  border: "#484848",
  scrollbar: "#606060",
  accent: "#7699fe",
  accent500: "#426097",
  accent600: "#23344b",
  error: "#ef6c6c",
  warning: "#f5a742",
  success: "#9ee77a",
  info: "#7699fe",
  heading: "#9d7cd8",
  code: "#7fd88f",
  link: "#fab283",
  linkText: "#56b6c2",
});

const CUBE = [0, 95, 135, 175, 215, 255];

/** Nearest xterm-256 index for a #rrggbb color. Deterministic. */
export function hexTo256(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? ""));
  if (!m) return 7;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  let bestIndex = 16;
  let bestDist = Infinity;
  for (let ri = 0; ri < 6; ri += 1) {
    for (let gi = 0; gi < 6; gi += 1) {
      for (let bi = 0; bi < 6; bi += 1) {
        const dr = r - CUBE[ri];
        const dg = g - CUBE[gi];
        const db = b - CUBE[bi];
        const dist = dr * dr + dg * dg + db * db;
        if (dist < bestDist) {
          bestDist = dist;
          bestIndex = 16 + 36 * ri + 6 * gi + bi;
        }
      }
    }
  }
  for (let i = 0; i < 24; i += 1) {
    const v = 8 + 10 * i;
    const dr = r - v;
    const dg = g - v;
    const db = b - v;
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestIndex = 232 + i;
    }
  }
  return bestIndex;
}

function makeGrid(width, height) {
  return {
    width,
    height,
    cells: Array.from({ length: width * height }, () => ({ ch: " ", fg: null, bg: null, bold: false })),
  };
}

function put(grid, x, y, ch, style = {}) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= grid.width || y >= grid.height) {
    return false;
  }
  const cell = grid.cells[y * grid.width + x];
  const first = String(ch ?? "")[0];
  cell.ch = first === "\t" || first === "\n" || first === "\r" || !first ? " " : first;
  if (style.fg !== undefined) cell.fg = style.fg;
  if (style.bg !== undefined) cell.bg = style.bg;
  if (style.bold !== undefined) cell.bold = !!style.bold;
  return true;
}

function fill(grid, x, y, w, h, style = {}) {
  for (let cy = y; cy < y + h; cy += 1) {
    for (let cx = x; cx < x + w; cx += 1) put(grid, cx, cy, style.ch ?? " ", style);
  }
}

function text(grid, x, y, value, style = {}) {
  const s = String(value ?? "");
  for (let i = 0; i < s.length; i += 1) put(grid, x + i, y, s[i], style);
}

function comma(value) {
  const s = String(Math.trunc(Number.isFinite(value) ? value : 0));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function compactTokens(value) {
  const n = Number.isFinite(value) ? value : 0;
  return n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(Math.trunc(n));
}

/** Word-wrap one line to width, preserving explicit newline splits upstream. */
function wrapLine(line, width) {
  const w = Math.max(1, Math.trunc(width));
  if (line.length <= w) return [line];
  const parts = line.split(/(\s+)/);
  const out = [];
  let cur = "";
  for (const part of parts) {
    if (cur.length + part.length <= w) {
      cur += part;
      continue;
    }
    if (cur.trim()) out.push(cur.replace(/\s+$/, ""));
    let rest = part.startsWith(" ") ? part.slice(1) : part;
    while (rest.length > w) {
      out.push(rest.slice(0, w));
      rest = rest.slice(w);
    }
    cur = rest;
  }
  if (cur.trim()) out.push(cur.replace(/\s+$/, ""));
  return out.length ? out : [""];
}

const TOKEN_RE = /(`[^`]*`|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g;

/** Displayed width of a markdown string after token markup is stripped. */
function displayLength(s) {
  return String(s ?? "").replace(TOKEN_RE, (token) => {
    if (token.startsWith("`")) return token.slice(1, -1);
    if (token.startsWith("[")) return token.slice(1, token.indexOf("]"));
    return token.slice(2, -2);
  }).length;
}

/** Draw inline markdown: code green, link text cyan, bold text white. */
function drawInline(grid, x, y, s, base) {
  let raw = 0;
  let dx = 0;
  for (const match of s.matchAll(TOKEN_RE)) {
    if (match.index > raw) {
      const plain = s.slice(raw, match.index);
      text(grid, x + dx, y, plain, base);
      dx += plain.length;
    }
    const token = match[0];
    let shown = token;
    let style = base;
    if (token.startsWith("`")) {
      shown = token.slice(1, -1);
      style = { ...base, fg: PALETTE.code };
    } else if (token.startsWith("[")) {
      const close = token.indexOf("]");
      shown = token.slice(1, close);
      style = { ...base, fg: PALETTE.linkText, bold: true };
    } else if (token.startsWith("**")) {
      shown = token.slice(2, -2);
      style = { ...base, fg: PALETTE.text, bold: true };
    }
    text(grid, x + dx, y, shown, style);
    dx += shown.length;
    raw = match.index + token.length;
  }
  const tail = s.slice(raw);
  text(grid, x + dx, y, tail, base);
}

/** Draw one markdown line: "# " headings purple, "- " bullets accented. */
function drawMarkdownLine(grid, x, y, line, base) {
  let s = line;
  let style = base;
  if (/^#{1,6}\s/.test(s)) {
    s = s.replace(/^#{1,6}\s+/, "");
    style = { ...base, fg: PALETTE.heading, bold: true };
  }
  if (s.startsWith("- ")) {
    put(grid, x, y, "-", { fg: PALETTE.accent, bold: true });
    drawInline(grid, x + 2, y, s.slice(2), style);
    return;
  }
  drawInline(grid, x, y, s, style);
}

/** The shared agent/model line: Build  auto · Hy4 flash Free StealthCode. */
function drawAgentMeta(grid, x, y, meta, state, width) {
  const agent = meta?.agent || state.agent;
  const mode = meta?.mode || "auto";
  const model = meta?.model || state.model;
  let cx = x;
  const putSeg = (value, style) => {
    text(grid, cx, y, value, style);
    cx += String(value).length;
  };
  putSeg(agent, { fg: PALETTE.heading, bold: true });
  putSeg("  ", {});
  putSeg(mode, { fg: PALETTE.accent });
  putSeg(" · ", { fg: PALETTE.muted });
  putSeg(model, { fg: PALETTE.muted });
  putSeg(" ", {});
  putSeg(STEALTHCODE_BADGE.text, { fg: PALETTE.text, bold: true });
  void width;
}

/** Build one draw closure per transcript row so overflow can scroll from top. */
function buildTranscriptRows(state, width) {
  const rows = [];
  const innerX = 2;
  const innerW = Math.max(8, width - 4);

  for (const msg of state.messages) {
    if (msg.role === "user") {
      const lines = String(msg.text ?? "").split("\n").flatMap((l) => wrapLine(l, innerW));
      const total = lines.length + 1;
      const showCursor = msg === state.messages.at(-1) && !state.thinking.active;
      for (let i = 0; i < total; i += 1) {
        const isMeta = i === total - 1;
        rows.push((grid, y) => {
          fill(grid, 1, y, width - 2, 1, { bg: PALETTE.raised });
          put(grid, 1, y, "│", { fg: PALETTE.accent, bg: PALETTE.raised });
          if (isMeta) drawAgentMeta(grid, innerX, y, msg.meta, state, width);
          else {
            drawInline(grid, innerX, y, lines[i], { fg: PALETTE.text, bg: PALETTE.raised });
            if (showCursor && i === total - 2) {
              put(grid, innerX + displayLength(lines[i]), y, STREAM_CURSOR, { fg: PALETTE.accent, bg: PALETTE.raised });
            }
          }
        });
      }
      rows.push(() => {});
    } else if (msg.role === "assistant") {
      for (const line of String(msg.text ?? "").split("\n")) {
        for (const wrapped of wrapLine(line, innerW)) {
          rows.push((grid, y) => drawMarkdownLine(grid, innerX, y, wrapped, { fg: PALETTE.text }));
        }
      }
      if (msg.meta) {
        rows.push(() => {});
        rows.push((grid, y) => {
          const m = msg.meta;
          const label = [m.agent, m.model, m.duration, m.rate].filter(Boolean).join(" · ");
          text(grid, innerX, y, label, { fg: PALETTE.muted });
        });
      }
      rows.push(() => {});
    } else if (msg.role === "tool") {
      const label = msg.meta?.tool || "tool";
      rows.push((grid, y) => {
        fill(grid, 1, y, width - 2, 1, { bg: PALETTE.high });
        put(grid, 1, y, "│", { fg: PALETTE.warning, bg: PALETTE.high });
        text(grid, innerX, y, `${label}  ${msg.text}`, { fg: PALETTE.muted, bg: PALETTE.high });
      });
      rows.push(() => {});
    } else if (msg.role === "reasoning") {
      for (const line of String(msg.text ?? "").split("\n")) {
        for (const wrapped of wrapLine(line, innerW)) {
          rows.push((grid, y) => drawInline(grid, innerX, y, wrapped, { fg: PALETTE.muted }));
        }
      }
    }
  }
  return rows;
}

function drawTabs(grid, state, width) {
  const tabs = state.tabs.length ? state.tabs : ["Stealthcode configuration"];
  fill(grid, 0, 0, width, 1, { bg: PALETTE.bg });
  const last = tabs.length - 1;
  let x = 0;
  for (let i = 0; i < last; i += 1) {
    const active = i === state.activeTab;
    const remaining = i === last - 1 ? Math.max(0, width - x - tabs[last].length - 6) : width - x;
    let label = String(tabs[i]);
    if (label.length > remaining && remaining > 4) label = `${label.slice(0, remaining - 3)}...`;
    if (label.length > remaining) break;
    const seg = ` ${label} `;
    fill(grid, x, 0, seg.length, 1, { bg: active ? PALETTE.high : PALETTE.bg });
    text(grid, x, 0, seg, { fg: active ? PALETTE.text : PALETTE.muted, bold: active });
    x += seg.length + 1;
    put(grid, x - 1, 0, " ", { bg: PALETTE.bg });
  }
  // The tail tab is right-aligned, but it is still a real tab: when it is the
  // active one it must carry the same raised background and bold label.
  const active = last === state.activeTab;
  const rightLabel = ` ${tabs[last]} `;
  const rx = Math.max(x, width - rightLabel.length - 2);
  const rightWidth = Math.min(rightLabel.length, width - rx);
  fill(grid, rx, 0, rightWidth, 1, { bg: active ? PALETTE.high : PALETTE.bg });
  text(grid, rx, 0, rightLabel, { fg: active ? PALETTE.text : PALETTE.muted, bold: active });
  put(grid, width - 1, 0, "+", { fg: PALETTE.accent });
}

function drawPanel(grid, state, x0, width, y0, y1) {
  fill(grid, x0, y0, width, y1 - y0 + 1, { bg: PALETTE.raised });
  for (let y = y0; y <= y1; y += 1) {
    put(grid, x0 + width - 1, y, y % 2 === 0 ? "█" : "░", { fg: PALETTE.scrollbar, bg: PALETTE.raised });
  }
  const x = x0 + 2;
  const panelTitle = String(state.panelTitle || "Stealthcode configuration review")
    .slice(0, Math.max(8, width - 3));
  text(grid, x0 + 1, y0 + 1, panelTitle, { fg: PALETTE.text, bold: true, bg: PALETTE.raised });
  text(grid, x, y0 + 3, "Context", { fg: PALETTE.muted, bg: PALETTE.raised });
  text(grid, x, y0 + 4, `${comma(state.context.tokens)} tokens`, { fg: PALETTE.muted, bg: PALETTE.raised });
  text(grid, x, y0 + 5, `${state.context.percent}% used`, { fg: PALETTE.muted, bg: PALETTE.raised });
  text(grid, x, y0 + 7, "▼ MCP", { fg: PALETTE.text, bg: PALETTE.raised });
  state.mcp.forEach((row, i) => {
    const y = y0 + 8 + i;
    if (y > y1) return;
    const ok = row.status === "connected";
    const bad = row.status === "error";
    put(grid, x, y, ok || bad ? "●" : "◌", { fg: ok ? PALETTE.success : bad ? PALETTE.error : PALETTE.warning, bg: PALETTE.raised });
    const label = ok ? "Connected" : bad ? "Error" : row.status;
    const labelX = x0 + width - 1 - label.length;
    const nameX = x + 2;
    const nameRoom = Math.max(1, labelX - nameX - 1);
    const name = row.name.length > nameRoom ? `${row.name.slice(0, nameRoom - 1)}…` : row.name;
    text(grid, nameX, y, name, { fg: PALETTE.text, bg: PALETTE.raised });
    text(grid, labelX, y, label, { fg: bad ? PALETTE.error : PALETTE.muted, bg: PALETTE.raised });
  });
}

/**
 * Clip one composer line so it never paints into the MCP panel. Leaves the
 * final cell free for the caret; an ellipsis marks a truncated draft.
 */
function composerLine(value, width) {
  const max = Math.max(1, width - 3);
  const raw = String(value ?? "");
  if (raw.length <= max) return raw;
  return `${raw.slice(0, max - 1)}…`;
}

function drawComposer(grid, state, x0, width, top, mainWidth) {
  const rows = 3;
  fill(grid, x0, top, width, rows, { bg: PALETTE.raised });
  for (let y = top; y < top + rows; y += 1) {
    put(grid, x0, y, "│", { fg: PALETTE.accent, bg: PALETTE.raised });
  }
  const input = String(state.composer ?? "").split("\n");
  // The draft grows downward, so show its tail rather than its first lines.
  const shown = input.slice(-2);
  const first = composerLine(shown[0] ?? "", width);
  const second = shown.length > 1 ? composerLine(shown[1], width) : "";
  text(grid, x0 + 2, top, first, { fg: PALETTE.text, bg: PALETTE.raised });
  text(grid, x0 + 2, top + 1, second, { fg: PALETTE.text, bg: PALETTE.raised });
  // The caret is drawn even when the draft is empty so the input never looks
  // unfocused.
  const cy = second ? top + 1 : top;
  const line = second || first;
  put(grid, x0 + 2 + line.length, cy, STREAM_CURSOR, { fg: PALETTE.accent, bg: PALETTE.raised });
  drawAgentMeta(grid, x0 + 2, top + 2, null, state, mainWidth);
  const label = thinkingLabel(state);
  if (label) {
    text(grid, x0 + width - label.length - 1, top + 2, label, { fg: PALETTE.warning, bg: PALETTE.raised });
  }
}

function drawFooter(grid, state, y, mainWidth) {
  const commands = "ctrl+p commands";
  const commandsX = Math.max(1, mainWidth - commands.length - 2);
  text(grid, commandsX, y, commands, { fg: PALETTE.text });
  const usage = `${compactTokens(state.context.tokens)} (${state.context.percent}%)`;
  const usageX = Math.max(1, commandsX - usage.length - 3);
  text(grid, usageX, y, usage, { fg: PALETTE.muted });
  // The notice borrows the left slot instead of overwriting the usage count.
  const left = state.notice ? String(state.notice) : "~/Projects/stealthcode";
  const room = Math.max(0, usageX - 3);
  if (room > 0) {
    text(grid, 1, y, left.length > room ? `${left.slice(0, Math.max(0, room - 1))}…` : left,
      { fg: state.notice ? PALETTE.warning : PALETTE.muted });
  }
}

function drawStatusLine(grid, state, y, width) {
  fill(grid, 0, y, width, 1, { bg: PALETTE.bg });
  let x = 1;
  const seg = (value, style) => {
    text(grid, x, y, value, { fg: PALETTE.muted, ...style });
    x += value.length;
  };
  put(grid, x, y, "✓", { fg: state.status?.server === false ? PALETTE.error : PALETTE.success });
  x += 1;
  seg(" Server");
  seg("  ");
  put(grid, x, y, "◉", { fg: PALETTE.accent });
  x += 1;
  seg(" UI");
  seg("  Theme");
  seg("  Accounts");
  seg("  Tools");
  seg("  Experiments");
  const badge = STEALTHCODE_BADGE.text;
  text(grid, Math.max(x + 2, width - badge.length - 1), y, badge, { fg: PALETTE.accent, bold: true });
}

function drawSlashOverlay(grid, state, x0, width, top) {
  const menu = renderSlashMenu(state.slash.query, {
    selected: state.slash.selected,
    width: Math.min(80, width),
    maxHeight: 8,
  });
  const menuHeight = menu.height;
  const y0 = Math.max(1, top - menuHeight - 1);
  for (let i = 0; i < menu.commands.length; i += 1) {
    const cmd = menu.commands[i];
    const y = y0 + i;
    if (y >= top) break;
    const selected = i === menu.selected;
    fill(grid, x0, y, menu.width, 1, { bg: selected ? PALETTE.high : PALETTE.raised });
    put(grid, x0, y, selected ? "▸" : " ", { fg: PALETTE.accent, bg: selected ? PALETTE.high : PALETTE.raised, bold: selected });
    const name = `/${cmd.name}`;
    text(grid, x0 + 2, y, name, { fg: PALETTE.accent, bg: selected ? PALETTE.high : PALETTE.raised, bold: selected });
    text(grid, x0 + 2 + name.length + 2, y, cmd.description, {
      fg: selected ? PALETTE.text : PALETTE.muted,
      bg: selected ? PALETTE.high : PALETTE.raised,
      bold: selected,
    });
  }
  return { x: x0, y: y0, w: menu.width, h: menuHeight };
}

function gridToLines(grid) {
  const lines = new Array(grid.height);
  for (let y = 0; y < grid.height; y += 1) {
    let line = "";
    for (let x = 0; x < grid.width; x += 1) line += grid.cells[y * grid.width + x].ch;
    lines[y] = line;
  }
  return lines;
}

function gridToAnsi(grid) {
  const lines = new Array(grid.height);
  for (let y = 0; y < grid.height; y += 1) {
    let line = "";
    let fg = null;
    let bg = null;
    let bold = false;
    for (let x = 0; x < grid.width; x += 1) {
      const cell = grid.cells[y * grid.width + x];
      if (cell.fg !== fg || cell.bg !== bg || !!cell.bold !== bold) {
        line += "\x1b[0m";
        if (cell.bold) line += "\x1b[1m";
        if (cell.fg) line += `\x1b[38;5;${hexTo256(cell.fg)}m`;
        if (cell.bg) line += `\x1b[48;5;${hexTo256(cell.bg)}m`;
        fg = cell.fg;
        bg = cell.bg;
        bold = !!cell.bold;
      }
      line += cell.ch;
    }
    lines[y] = `${line}\x1b[0m`;
  }
  return lines;
}

/**
 * Render the full screen.
 * Returns { width, height, lines, ansi, regions }, with plain-text and
 * ANSI-colored rows of exactly `height` entries each.
 */
export function renderTui(state, options = {}) {
  const width = Math.max(60, Math.trunc(options.width ?? 120));
  const height = Math.max(14, Math.trunc(options.height ?? 36));
  const panelWidth = Math.min(35, Math.max(26, Math.round(width * 0.3)));
  const mainWidth = width - panelWidth;
  const grid = makeGrid(width, height);
  fill(grid, 0, 0, width, height, { bg: PALETTE.bg });

  const statusY = height - 1;
  const footerY = height - 2;
  const composerY = height - 5;
  const transcriptY = 1;
  const transcriptHeight = composerY - transcriptY;

  fill(grid, 0, transcriptY, mainWidth, transcriptHeight, { bg: PALETTE.bg });
  const rows = buildTranscriptRows(state, mainWidth);
  const firstRow = Math.max(0, rows.length - transcriptHeight);
  rows.slice(firstRow, firstRow + transcriptHeight).forEach((draw, i) => draw(grid, transcriptY + i));

  drawTabs(grid, state, width);
  drawPanel(grid, state, mainWidth, panelWidth, transcriptY, height - 2);
  drawComposer(grid, state, 0, mainWidth, composerY, mainWidth);
  drawFooter(grid, state, footerY, mainWidth);
  drawStatusLine(grid, state, statusY, width);

  const regions = {
    tabs: { x: 0, y: 0, w: width, h: 1 },
    transcript: { x: 0, y: transcriptY, w: mainWidth, h: transcriptHeight },
    panel: { x: mainWidth, y: transcriptY, w: panelWidth, h: height - 2 },
    composer: { x: 0, y: composerY, w: mainWidth, h: 3 },
    metadata: { x: 0, y: composerY + 2, w: mainWidth, h: 1 },
    footer: { x: 0, y: footerY, w: mainWidth, h: 1 },
    statusLine: { x: 0, y: statusY, w: width, h: 1 },
    slashMenu: null,
  };
  if (state.slash?.open) {
    regions.slashMenu = drawSlashOverlay(grid, state, 1, mainWidth - 2, composerY);
  }

  return {
    width,
    height,
    lines: gridToLines(grid),
    ansi: gridToAnsi(grid),
    regions,
  };
}

export const renderScreen = renderTui;
