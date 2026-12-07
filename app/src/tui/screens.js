/**
 * ADR-0007 §3 — the 25 TUI screens, rendered as deterministic cell grids.
 *
 * Every entry is { id, filename, title, state, render(ctx) } where ctx carries
 * { grid, layout, palette, theme, variant, width, height, screen }. Colors are
 * written as `@token` strings and resolved by cells.applyPalette() before
 * output, so the same geometry works under all three base-2.1.2 themes.
 *
 * Dependency-free ES module: no framework, no terminal handle, no packages.
 */

import { fillRect, drawBorder, drawText, drawBox, setChar } from "./cells.js";

const T = (token) => `@${token}`;
const fg = (token, bold = false) => ({ fg: T(token), bold });
const pair = (fgToken, bgToken, bold = false) => ({ fg: T(fgToken), bg: T(bgToken), bold });

function clip(text, width) {
  const s = String(text ?? "");
  if (width <= 0) return "";
  return s.length > width ? `${s.slice(0, width - 1)}…` : s;
}

function rectOk(r) {
  return !!r && r.w > 0 && r.h > 0;
}

function putLine(ctx, rect, text, x, y, style) {
  if (!rectOk(rect)) return;
  drawText(ctx.grid, rect.x + x, rect.y + y, clip(text, rect.w - x), style);
}

function putRows(ctx, rect, rows, startY, pad, defaultStyle) {
  if (!rectOk(rect)) return;
  rows.forEach((row, i) => {
    const y = startY + i;
    if (y >= rect.h) return;
    const text = typeof row === "string" ? row : row.text;
    const style = (typeof row !== "string" && row.style) || defaultStyle || fg("text");
    putLine(ctx, rect, text, pad, y, style);
  });
}

/** A left accent bar plus a raised message bubble (ADR §1 user prompt). */
function userBubble(ctx, rect, text, top, height) {
  if (!rectOk(rect) || height <= 0) return;
  const w = Math.max(8, rect.w - 4);
  const x = rect.x + 2;
  const y = rect.y + top;
  drawBox(ctx.grid, x, y, w, height, { title: " You ", bg: "raised.high", borderFg: "accent", titleFg: "accent" });
  for (let row = y + 1; row < y + height - 1; row += 1) {
    setChar(ctx.grid, x, row, "▌", pair("accent", "raised.high"));
  }
  putLine(ctx, { x: x + 2, y: y, w: w - 3, h: height }, text, 0, 1, fg("text"));
}

function drawRail(ctx, rail, opts) {
  if (!rectOk(rail)) return;
  fillRect(ctx.grid, rail.x, rail.y, rail.w, rail.h, { ch: " ", bg: "raised" });
  putLine(ctx, rail, "⋮ sessions", 1, 0, fg("text.muted"));
  for (let x = rail.x; x < rail.x + rail.w; x += 1) setChar(ctx.grid, x, rail.y + 1, "─", fg("border"));
  const names = opts.railTabs ?? ["build", "review", "cyber", "abliterate"];
  names.forEach((name, i) => {
    const active = i === (opts.railActive ?? 0);
    putLine(ctx, rail, `${active ? "●" : "○"} ${i + 1} ${name}`, 2, 2 + i, active ? fg("accent", true) : fg("text.muted"));
  });
  putLine(ctx, rail, "+  new session", 2, 2 + names.length + 1, fg("text.muted"));
  for (let y = rail.y; y < rail.y + rail.h; y += 1) {
    setChar(ctx.grid, rail.x + rail.w - 1, y, "│", fg("border"));
  }
}

/** Standard chrome shared by the idle/session screens. */
function drawChrome(ctx, opts = {}) {
  const { grid, layout } = ctx;
  const tabs = opts.tabs ?? ["build", "review", "cyber"];
  const ts = layout.tabStrip;
  if (rectOk(ts)) {
    fillRect(grid, ts.x, ts.y, ts.w, ts.h, { ch: " ", bg: "raised.max" });
    drawText(grid, ts.x + 1, ts.y, "|", fg("text.muted"));
    let x = ts.x + 3;
    tabs.forEach((tab, i) => {
      const active = i === (opts.activeTab ?? 0);
      drawText(grid, x, ts.y, clip(`${i + 1} ${tab}`, layout.tabWidth), active ? fg("text", true) : fg("text.muted"));
      x += layout.tabWidth + 1;
    });
    drawText(grid, ts.x + Math.max(3, ts.w - 2), ts.y, "+", fg("text.muted"));
  }

  const tr = layout.transcript;
  if (rectOk(tr)) fillRect(grid, tr.x, tr.y, tr.w, tr.h, { ch: " ", bg: "background" });
  if (layout.rail) drawRail(ctx, layout.rail, opts);

  const cr = layout.composer;
  if (rectOk(cr)) {
    fillRect(grid, cr.x, cr.y, cr.w, cr.h, { ch: " ", bg: "raised.high" });
    putLine(ctx, cr, opts.composerText ?? 'Ask anything… "Fix a TODO in the codebase"', layout.padding, 0, fg("text.muted"));
  }
  const d = layout.decoration;
  if (rectOk(d)) {
    for (let i = 1; i < d.w; i += 1) setChar(grid, d.x + i, d.y, "-", fg("raised.max"));
  }
  const md = layout.metadata;
  if (rectOk(md)) {
    fillRect(grid, md.x, md.y, md.w, md.h, { ch: " ", bg: "raised" });
    putLine(ctx, md, opts.metadata ?? "StealthCode 1.0.0 · opencode 2.1.2 · operator", layout.padding, 0, pair("accent", "raised"));
  }
  const ft = layout.footer;
  if (rectOk(ft)) {
    fillRect(grid, ft.x, ft.y, ft.w, ft.h, { ch: " ", bg: "background" });
    // [Accounts] button — rendered on every screen; dispatch lives in the
    // interactive TUI's Accounts modal.
    putLine(ctx, ft, "[Accounts]", 1, 0, fg("accent", true));
    putLine(ctx, ft, opts.footerLeft ?? "~/my-app:main", 12, 0, fg("text.muted"));
    if (opts.busy) putLine(ctx, ft, `${opts.spinner ?? "⠋"} esc interrupt`, 20, 0, fg("warning", true));
    const right = layout.footerHints
      ? opts.footerRight ?? "ctrl+p commands  ctrl+x m model  f2 agent"
      : "ctrl+p commands";
    drawText(grid, ft.x + Math.max(0, ft.w - right.length), ft.y, clip(right, ft.w), fg("text.muted"));
  }
}

/** Centered modal over the transcript. Returns {rect, inner}. */
function drawModal(ctx, opts = {}) {
  const area = ctx.layout.transcript;
  const w = Math.max(10, Math.min(opts.width ?? 64, area.w - 4));
  const h = Math.max(4, Math.min(opts.height ?? 15, Math.max(4, area.h - 1)));
  const mx = area.x + Math.max(0, Math.floor((area.w - w) / 2));
  const my = area.y + Math.max(0, Math.floor((area.h - h) / 2));
  const rect = { x: mx, y: my, w, h };
  drawBox(ctx.grid, mx, my, w, h, {
    title: opts.title,
    bg: "raised.max",
    borderFg: opts.accent ?? "accent",
    titleFg: opts.accent ?? "accent",
  });
  if (opts.footer && h >= 2) {
    drawText(ctx.grid, mx + 2, my + h - 1, clip(opts.footer, w - 4), pair("text.muted", "raised.max"));
  }
  return { rect, inner: { x: mx + 1, y: my + 1, w: w - 2, h: h - 2 } };
}

/** A diff line with an old/new gutter, colored by sign (ADR §1 inline patch). */
function diffLine(ctx, rect, y, gutter, sign, text, kind) {
  if (!rectOk(rect) || y >= rect.h || y < 0) return;
  const x = rect.x;
  const styles = {
    add: pair("diff.add.text", "diff.add.fill"),
    remove: pair("diff.removed.text", "diff.removed.fill"),
    hunk: fg("diff.context_hunk"),
    context: fg("diff.line_numbers"),
  };
  drawText(ctx.grid, x, rect.y + y, clip(gutter, 5), styles[kind] ?? styles.context);
  drawText(ctx.grid, x + 6, rect.y + y, sign, styles[kind] ?? styles.context);
  drawText(ctx.grid, x + 8, rect.y + y, clip(text, rect.w - 8), styles[kind] ?? styles.context);
}

const DEFS = [
  {
    id: "tui-01",
    filename: "tui-01-home-idle.png",
    slug: "tui-01-home-idle",
    title: "Home — idle",
    state: "idle",
    render(ctx) {
      drawChrome(ctx, { activeTab: 0 });
      const t = ctx.layout.transcript;
      const w = Math.min(58, t.w - 4);
      const h = Math.min(9, Math.max(5, t.h - 2));
      const x = t.x + Math.max(0, Math.floor((t.w - w) / 2));
      const y = t.y + 1;
      drawBox(ctx.grid, x, y, w, h, { title: " StealthCode ", bg: "raised", borderFg: "accent.500", titleFg: "accent" });
      putLine(ctx, { x: x + 1, y: y, w: w - 2, h }, "OpenCode v2.1.2 base · v2.4.2 visual", 2, 2, fg("text.muted"));
      putLine(ctx, { x: x + 1, y: y, w: w - 2, h }, "One copy. One operator. No gate.", 2, 3, fg("text", true));
      putLine(ctx, { x: x + 1, y: y, w: w - 2, h }, "type below and press enter to send", 2, 5, fg("text.muted"));
    },
  },
  {
    id: "tui-02",
    filename: "tui-02-session-user-turn.png",
    slug: "tui-02-session-user-turn",
    title: "Session — user turn",
    state: "user-turn",
    render(ctx) {
      drawChrome(ctx, { activeTab: 0, composerText: "Add a regression test for that TODO" });
      const t = ctx.layout.transcript;
      userBubble(ctx, t, "Fix a TODO in the codebase", 1, 4);
      putRows(ctx, t, [
        { text: "I found 3 TODOs in src/tui/.", style: fg("text") },
        { text: "The first one is in layout.ts:42.", style: fg("text.muted") },
        { text: "I'll patch it and add a test.", style: fg("text") },
      ], 6, 2);
    },
  },
  {
    id: "tui-03",
    filename: "tui-03-session-running.png",
    slug: "tui-03-session-running",
    title: "Session — running",
    state: "running",
    render(ctx) {
      drawChrome(ctx, { activeTab: 0, busy: true, footerLeft: "~/my-app:main", composerText: "▌" });
      const t = ctx.layout.transcript;
      putLine(ctx, t, "⠋ Working…  esc interrupt", 2, 1, fg("warning", true));
      drawBox(ctx.grid, t.x + 2, t.y + 3, Math.max(12, t.w - 4), Math.min(5, Math.max(3, t.h - 4)), {
        title: " read ", bg: "raised", borderFg: "accent.500", titleFg: "accent",
      });
      putLine(ctx, t, "src/tui/layout.js", 4, 4, fg("syntax.string"));
      putLine(ctx, t, "streaming ▌", 4, 5, fg("accent", true));
    },
  },
  {
    id: "tui-04",
    filename: "tui-04-inline-diff.png",
    slug: "tui-04-inline-diff",
    title: "Inline diff",
    state: "inline-diff",
    render(ctx) {
      drawChrome(ctx, { activeTab: 1, composerText: "Looks good, commit it" });
      const t = ctx.layout.transcript;
      putLine(ctx, t, "┌ patch src/tui/layout.ts", 2, 1, fg("accent", true));
      diffLine(ctx, t, 2, " 41", " ", "const width = 80;", "context");
      diffLine(ctx, t, 3, " 42", "−", "const h = Math.floor(H / 3);", "remove");
      diffLine(ctx, t, 4, " 42", "+", "const h = Math.max(6, Math.floor(H / 3));", "add");
      diffLine(ctx, t, 5, " 43", " ", "return clamp(rows, 1, h);", "context");
      putLine(ctx, t, "└ 1 insertion · 1 deletion", 2, 6, fg("text.muted"));
    },
  },
  {
    id: "tui-05",
    filename: "tui-05-shell-tool-output.png",
    slug: "tui-05-shell-tool-output",
    title: "Shell tool output",
    state: "shell-output",
    render(ctx) {
      drawChrome(ctx, { activeTab: 0, composerText: "Run the tests too" });
      const t = ctx.layout.transcript;
      putLine(ctx, t, "┌ bash   $ ls -la src/tui", 2, 1, fg("warning", true));
      putRows(ctx, t, [
        { text: "drwxr-xr-x  cells.js      4.2K", style: fg("syntax.type") },
        { text: "drwxr-xr-x  layout.js     2.8K", style: fg("syntax.type") },
        { text: "-rw-r--r--  screens.js   18.6K", style: fg("text") },
        { text: "✓ exit 0", style: fg("success") },
      ], 2, 4);
      drawText(ctx.grid, t.x + 2, t.y + 7, "└ 4 lines", fg("text.muted"));
    },
  },
  {
    id: "tui-06",
    filename: "tui-06-permission-allow-once.png",
    slug: "tui-06-permission-allow-once",
    title: "Permission required — allow once",
    state: "permission",
    render(ctx) {
      drawChrome(ctx);
      const { inner } = drawModal(ctx, {
        title: " Permission required ", width: 68, height: 15,
        footer: "ctrl+f fullscreen   ↵ select   ←/→",
      });
      putLine(ctx, inner, "△ Permission required", 1, 1, fg("error", true));
      putLine(ctx, inner, "Bash wants to run a command", 1, 3, fg("text"));
      putLine(ctx, inner, "$ npm run build", 1, 4, fg("warning"));
      const opts = ["Allow once", "Always allow", "Reject"];
      let x = inner.x + 1;
      opts.forEach((opt, i) => {
        const selected = i === 0;
        const style = selected ? pair("text", "accent.600", true) : pair("text.muted", "raised");
        const label = ` ${selected ? "▸" : " "} ${opt} `;
        drawText(ctx.grid, x, inner.y + 7, clip(label, Math.floor(inner.w / 3) - 1), style);
        x += Math.floor(inner.w / 3);
      });
    },
  },
  {
    id: "tui-07",
    filename: "tui-07-permission-reject-reason.png",
    slug: "tui-07-permission-reject-reason",
    title: "Reject permission — reason",
    state: "permission-reject",
    render(ctx) {
      drawChrome(ctx);
      const { inner } = drawModal(ctx, {
        title: " Reject permission ", width: 62, height: 14, accent: "error",
        footer: "↵ confirm   esc cancel",
      });
      putLine(ctx, inner, "△ Reject permission", 1, 1, fg("error", true));
      putLine(ctx, inner, "Rejection reason", 1, 3, fg("text.muted"));
      const box = { x: inner.x + 1, y: inner.y + 4, w: inner.w - 2, h: 4 };
      drawBox(ctx.grid, box.x, box.y, box.w, box.h, { bg: "raised", borderFg: "border" });
      putLine(ctx, box, "Describe why this permission is rejected…", 1, 1, fg("text.muted"));
      putLine(ctx, inner, "< Confirm >   Cancel", 1, 9, fg("error", true));
    },
  },
  {
    id: "tui-08",
    filename: "tui-08-model-selector.png",
    slug: "tui-08-model-selector",
    title: "Model selector",
    state: "model-selector",
    render(ctx) {
      drawChrome(ctx);
      const { inner } = drawModal(ctx, {
        title: " Select model ", width: 66, height: 17, footer: "↵ select   esc close   ctrl+x m model",
      });
      putLine(ctx, inner, "Favorites", 1, 0, fg("accent", true));
      putRows(ctx, inner, [
        { text: "▸ Claude Opus 5.5      anthropic", style: pair("text", "accent.600", true) },
        { text: "  GPT-5                 openai", style: fg("text") },
        { text: "  Claude Sonnet 4.7     anthropic", style: fg("text") },
      ], 1, 1);
      putLine(ctx, inner, "Recent", 1, 4, fg("accent", true));
      putRows(ctx, inner, [
        { text: "  Gemini 3 Pro          google", style: fg("text.muted") },
      ], 5, 1);
      putLine(ctx, inner, "Free", 1, 7, fg("accent", true));
      putRows(ctx, inner, [
        { text: "  Qwen 3 32B            local", style: fg("success") },
        { text: "  Llama 4 Scout         local", style: fg("success") },
      ], 8, 1);
    },
  },
  {
    id: "tui-09",
    filename: "tui-09-agent-selector.png",
    slug: "tui-09-agent-selector",
    title: "Agent selector",
    state: "agent-selector",
    render(ctx) {
      drawChrome(ctx);
      const { inner } = drawModal(ctx, {
        title: " Select agent ", width: 58, height: 15, footer: "f2 agent   ↵ select",
      });
      putLine(ctx, inner, "● build       general purpose", 1, 0, pair("accent", "accent.600", true));
      putLine(ctx, inner, "● plan        read-only planning", 1, 1, fg("syntax.keyword"));
      putLine(ctx, inner, "● explore     codebase search", 1, 2, fg("success"));
      putLine(ctx, inner, "● general     fallback agent", 1, 3, fg("warning"));
      putLine(ctx, inner, "● abliterate  local operator hat", 1, 4, fg("error"));
      putLine(ctx, inner, "agent colors: blue · purple · green · orange · red", 1, 6, fg("text.muted"));
    },
  },
  {
    id: "tui-10",
    filename: "tui-10-command-palette.png",
    slug: "tui-10-command-palette",
    title: "Command palette",
    state: "command-palette",
    render(ctx) {
      drawChrome(ctx);
      const { inner } = drawModal(ctx, {
        title: " Commands ", width: 70, height: 16, footer: "ctrl+p commands   ↵ run   esc close",
      });
      putLine(ctx, inner, "> sess▌", 1, 0, fg("accent", true));
      putRows(ctx, inner, [
        { text: "▸ session.new        New session", style: pair("text", "accent.600", true) },
        { text: "  session.list       List sessions", style: fg("text") },
        { text: "  session.rename     Rename session", style: fg("text") },
        { text: "  theme.set          Switch theme", style: fg("text") },
        { text: "  permission.apply   Apply permissions", style: fg("text.muted") },
        { text: "  mcp.status         MCP connection status", style: fg("text.muted") },
      ], 2, 1);
      putLine(ctx, inner, "skills: autoinvoke unavailable on 2.1.2", 1, 9, fg("warning"));
    },
  },
  {
    id: "tui-11",
    filename: "tui-11-session-list.png",
    slug: "tui-11-session-list",
    title: "Session list",
    state: "session-list",
    render(ctx) {
      drawChrome(ctx);
      const { inner } = drawModal(ctx, {
        title: " Sessions ", width: 72, height: 17, footer: "ctrl+x l sessions   ctrl+r rename   ctrl+d delete",
      });
      putLine(ctx, inner, "Today", 1, 0, fg("accent", true));
      putRows(ctx, inner, [
        { text: "▸ ses_8f2a   Fix a TODO in the codebase", style: pair("text", "accent.600", true) },
        { text: "  ses_71cd   Diff viewer pass", style: fg("text") },
      ], 1, 1);
      putLine(ctx, inner, "Yesterday", 1, 4, fg("accent", true));
      putRows(ctx, inner, [
        { text: "  ses_5a90   Port cell grid primitives", style: fg("text.muted") },
        { text: "  ses_39b1   Compat shim verification", style: fg("text.muted") },
      ], 5, 1);
    },
  },
  {
    id: "tui-12",
    filename: "tui-12-open-recent-projects.png",
    slug: "tui-12-open-recent-projects",
    title: "Open recent projects",
    state: "recent-projects",
    render(ctx) {
      drawChrome(ctx);
      const { inner } = drawModal(ctx, {
        title: " Open recent project ", width: 74, height: 15, footer: "ctrl+o recent   ↵ open",
      });
      putRows(ctx, inner, [
        { text: "▸ ~/my-app                      main", style: pair("text", "accent.600", true) },
        { text: "  ~/Projects/stealthcode        main", style: fg("text") },
        { text: "  ~/EXAMPLE_DESIGN_SOURCE                    dev", style: fg("text") },
        { text: "  ~/.stealthcode/config/opencode", style: fg("text.muted") },
        { text: "  ~/Documents/EXAMPLE_KNOWLEDGE", style: fg("text.muted") },
      ], 1, 1);
    },
  },
  {
    id: "tui-13",
    filename: "tui-13-diff-viewer-tree.png",
    slug: "tui-13-diff-viewer-tree",
    title: "Diff viewer — tree",
    state: "diff-tree",
    render(ctx) {
      drawChrome(ctx, { activeTab: 1, footerLeft: "~/my-app:main  diff" });
      const t = ctx.layout.transcript;
      putLine(ctx, t, "Session changes — All", 1, 0, fg("accent", true));
      putLine(ctx, t, "All │ Committed │ Uncommitted │ Last turn   Base: HEAD", 1, 1, fg("text.muted"));
      for (let x = 1; x < t.w - 1; x += 1) setChar(ctx.grid, t.x + x, t.y + 2, "─", fg("border"));
      putRows(ctx, t, [
        { text: "▾ src/tui/", style: fg("text", true) },
        { text: "  M layout.ts        +12 −3", style: pair("diff.add.text", "diff.add.fill") },
        { text: "  M cells.js         +40 −1", style: pair("diff.add.text", "diff.add.fill") },
        { text: "  ? screens.js       +220 −0", style: fg("warning") },
        { text: "▾ tests/", style: fg("text", true) },
        { text: "  M tui.test.mjs     +96 −0", style: pair("diff.add.text", "diff.add.fill") },
      ], 3, 2);
      putLine(ctx, t, "b tree  v split  ] hunk  n file  m reviewed  ? help", 1, t.h - 2, fg("text.muted"));
    },
  },
  {
    id: "tui-14",
    filename: "tui-14-diff-viewer-split.png",
    slug: "tui-14-diff-viewer-split",
    title: "Diff viewer — split",
    state: "diff-split",
    render(ctx) {
      drawChrome(ctx, { activeTab: 1, footerLeft: "~/my-app:main  diff/split" });
      const t = ctx.layout.transcript;
      putLine(ctx, t, "src/tui/layout.ts — Split   v unified", 1, 0, fg("accent", true));
      const mid = t.x + Math.floor(t.w / 2);
      for (let y = t.y + 2; y < t.y + t.h - 1; y += 1) setChar(ctx.grid, mid, y, "│", fg("border"));
      const left = { x: t.x + 1, y: t.y + 2, w: mid - t.x - 2, h: t.h - 3 };
      const right = { x: mid + 1, y: t.y + 2, w: t.w - Math.floor(t.w / 2) - 2, h: t.h - 3 };
      putLine(ctx, left, "OLD", 0, 0, fg("error", true));
      putLine(ctx, right, "NEW", 0, 0, fg("success", true));
      diffLine(ctx, left, 1, " 42", "−", "const h = Math.floor(H / 3);", "remove");
      diffLine(ctx, right, 1, " 42", "+", "const h = Math.max(6, Math.floor(H / 3));", "add");
      diffLine(ctx, left, 2, " 43", " ", "return clamp(rows, 1, h);", "context");
      diffLine(ctx, right, 2, " 43", " ", "return clamp(rows, 1, h);", "context");
      putLine(ctx, t, "n/p files   [/] hunks   m reviewed   d source", 1, t.h - 1, fg("text.muted"));
    },
  },
  {
    id: "tui-15",
    filename: "tui-15-diff-viewer-unified.png",
    slug: "tui-15-diff-viewer-unified",
    title: "Diff viewer — unified",
    state: "diff-unified",
    render(ctx) {
      drawChrome(ctx, { activeTab: 1, footerLeft: "~/my-app:main  diff/unified" });
      const t = ctx.layout.transcript;
      putLine(ctx, t, "src/tui/layout.ts — Unified   v split", 1, 0, fg("accent", true));
      diffLine(ctx, t, 2, "@@", " ", "-42,6 +42,8 @@ computeLayout", "hunk");
      diffLine(ctx, t, 3, " 41", " ", "const width = 80;", "context");
      diffLine(ctx, t, 4, " 42", "−", "const h = Math.floor(H / 3);", "remove");
      diffLine(ctx, t, 5, " 42", "+", "const h = Math.max(6, Math.floor(H / 3));", "add");
      diffLine(ctx, t, 6, " 43", " ", "return clamp(rows, 1, h);", "context");
      putLine(ctx, t, "[ prev hunk   ] next hunk   f fullscreen   ? help", 1, t.h - 1, fg("text.muted"));
    },
  },
  {
    id: "tui-16",
    filename: "tui-16-theme-list.png",
    slug: "tui-16-theme-list",
    title: "Theme list",
    state: "theme-list",
    render(ctx) {
      drawChrome(ctx);
      const { inner } = drawModal(ctx, {
        title: " Theme ", width: 64, height: 14, footer: "↵ apply theme   esc close",
      });
      putLine(ctx, inner, "● stealthcode    ██████  greyscale · default", 1, 0, pair("text", "accent.600", true));
      putLine(ctx, inner, "  opencode       ██████  v2 dark", 1, 1, fg("accent"));
      putLine(ctx, inner, "  ollie          ██████  near-black blue", 1, 2, fg("syntax.keyword"));
      putLine(ctx, inner, "base 2.1.2: theme v2 ids unavailable — local registry", 1, 4, fg("warning"));
      putLine(ctx, inner, "variants: dark / light", 1, 5, fg("text.muted"));
    },
  },
  {
    id: "tui-17",
    filename: "tui-17-settings-dialog.png",
    slug: "tui-17-settings-dialog",
    title: "Settings dialog",
    state: "settings",
    render(ctx) {
      drawChrome(ctx);
      const { inner } = drawModal(ctx, {
        title: " Settings ", width: 76, height: 18, footer: "esc close   tab next section",
      });
      putLine(ctx, inner, "Sources │ Resolved Config │ Effective Permissions │ Warnings", 1, 0, fg("accent", true));
      putRows(ctx, inner, [
        { text: "Operator           universal · every install is an operator", style: fg("text") },
        { text: "Admin unlock       off  (visibility only, not an access grant)", style: fg("text.muted") },
        { text: "Hat                stealth  [ blue purple green orange red ]", style: fg("text.muted") },
        { text: "Autoaccept         off   mod+shift+a", style: fg("text.muted") },
        { text: "Config guard       strip 2.4 fields · buffer % → tokens", style: fg("success") },
        { text: "Speed chip         requires newer base (2.4)", style: fg("warning") },
        { text: "MCP push           requires newer base (2.4)", style: fg("warning") },
        { text: "Browser v2         requires newer base (2.4)", style: fg("warning") },
      ], 2, 1);
    },
  },
  {
    id: "tui-18",
    filename: "tui-18-shell-mode.png",
    slug: "tui-18-shell-mode",
    title: "Shell mode",
    state: "shell-mode",
    render(ctx) {
      drawChrome(ctx, { activeTab: 0, composerText: "! git status --short" });
      const t = ctx.layout.transcript;
      putLine(ctx, t, "! shell mode   esc exit", 2, 1, fg("warning", true));
      putLine(ctx, t, "$ git status --short", 2, 3, fg("syntax.string"));
      putRows(ctx, t, [
        { text: " M src/tui/layout.ts", style: fg("error") },
        { text: "?? src/tui/screens.js", style: fg("success") },
        { text: "?? tests/tui.test.mjs", style: fg("success") },
      ], 4, 3);
      putLine(ctx, t, "↵ run   ctrl+c clear", 2, 8, fg("text.muted"));
    },
  },
  {
    id: "tui-19",
    filename: "tui-19-at-file-autocomplete.png",
    slug: "tui-19-at-file-autocomplete",
    title: "@ file autocomplete",
    state: "autocomplete",
    render(ctx) {
      drawChrome(ctx, { composerText: "@src/tui/" });
      const tr = ctx.layout.transcript;
      const cr = ctx.layout.composer;
      const popupH = Math.min(8, Math.max(4, tr.h - 2));
      const popupW = Math.min(58, tr.w - 4);
      const px = tr.x + 2;
      const py = Math.max(tr.y, cr.y - popupH - 1);
      drawBox(ctx.grid, px, py, popupW, popupH, {
        title: " @ files ", bg: "raised.max", borderFg: "accent.500", titleFg: "accent",
      });
      const pop = { x: px, y: py, w: popupW, h: popupH };
      putRows(ctx, pop, [
        { text: "▸ src/tui/cells.js      primitives", style: pair("text", "accent.600", true) },
        { text: "  src/tui/layout.js     regions", style: fg("text") },
        { text: "  src/tui/keybinds.js   bindings", style: fg("text") },
        { text: "  src/tui/screens.js    25 states", style: fg("text") },
        { text: "  src/tui/render.js     frames", style: fg("text.muted") },
      ], 1, 1);
      putLine(ctx, pop, "@ mention · ↵ insert · esc dismiss", 1, popupH - 1, fg("text.muted"));
    },
  },
  {
    id: "tui-20",
    filename: "tui-20-composer-tabs-panel.png",
    slug: "tui-20-composer-tabs-panel",
    title: "Composer tabs panel",
    state: "composer-tabs",
    render(ctx) {
      drawChrome(ctx, { composerText: "Review these files before answering" });
      const tr = ctx.layout.transcript;
      putLine(ctx, tr, "attachments · 4 items", 2, 1, fg("accent", true));
      const panelH = Math.min(6, Math.max(4, tr.h - 3));
      const panelW = Math.min(70, tr.w - 4);
      const px = tr.x + 2;
      const py = tr.y + 3;
      drawBox(ctx.grid, px, py, panelW, panelH, {
        title: " context ", bg: "raised", borderFg: "border", titleFg: "accent",
      });
      putRows(ctx, { x: px, y: py, w: panelW, h: panelH }, [
        { text: "@file src/tui/cells.js", style: fg("accent") },
        { text: "@agent build", style: fg("syntax.keyword") },
        { text: "#skill review-diff", style: fg("success") },
        { text: "[paste: 3 lines]", style: fg("text.muted") },
      ], 1, 2);
      putLine(ctx, tr, "+ add images and files", 2, py - tr.y + panelH + 1, fg("text.muted"));
    },
  },
  {
    id: "tui-21",
    filename: "tui-21-sidebar.png",
    slug: "tui-21-sidebar",
    title: "Sidebar",
    state: "sidebar",
    render(ctx) {
      drawChrome(ctx, { activeTab: 2, footerRight: "6.5K (3%)  shift+tab agents" });
      const t = ctx.layout.transcript;
      const sw = Math.min(42, Math.max(20, t.w - 4));
      const sx = t.x + t.w - sw;
      fillRect(ctx.grid, sx, t.y, sw, t.h, { ch: " ", bg: "raised" });
      for (let y = t.y; y < t.y + t.h; y += 1) setChar(ctx.grid, sx, y, "│", fg("border"));
      const side = { x: sx, y: t.y, w: sw, h: t.h };
      putLine(ctx, side, "Context  6.5K / 16K", 2, 1, fg("accent", true));
      putLine(ctx, side, "████████░░░░░░░  41%", 2, 2, fg("success"));
      putLine(ctx, side, "MCP", 2, 4, fg("accent", true));
      putRows(ctx, side, [
        { text: "● playwright  connected", style: fg("success") },
        { text: "● blender     connected", style: fg("success") },
        { text: "○ figma       connecting", style: fg("warning") },
        { text: "● obsidian    connected", style: fg("success") },
      ], 5, 2);
      putLine(ctx, side, "Todos", 2, 10, fg("accent", true));
      putRows(ctx, side, [
        { text: "● port cells      done", style: fg("success") },
        { text: "◐ layout regions  active", style: fg("warning") },
        { text: "○ render frames   pending", style: fg("text.muted") },
        { text: "⊗ stale shim      skipped", style: fg("error") },
      ], 11, 2);
      putLine(ctx, t, "Session transcript — sidebar open", 2, 1, fg("text"));
    },
  },
  {
    id: "tui-22",
    filename: "tui-22-vertical-tabs-rail.png",
    slug: "tui-22-vertical-tabs-rail",
    title: "Vertical tabs rail",
    state: "tabs-rail",
    render(ctx) {
      drawChrome(ctx, { activeTab: 0, tabs: ["build", "review", "cyber"] });
      const t = ctx.layout.transcript;
      const railW = Math.min(42, Math.max(16, Math.floor(t.w / 2)));
      const rail = { x: t.x, y: t.y, w: railW, h: t.h };
      drawRail(ctx, rail, { railTabs: ["build", "review", "cyber", "abliterate"], railActive: 2 });
      const main = { x: t.x + railW, y: t.y, w: t.w - railW, h: t.h };
      putLine(ctx, main, "cyber — /arsenal", 1, 1, fg("accent", true));
      putRows(ctx, main, [
        { text: "45 packets loaded", style: fg("success") },
        { text: "3 plugins · 10 commands", style: fg("text") },
        { text: "single boundary: structural", style: fg("warning") },
      ], 2, 1);
    },
  },
  {
    id: "tui-23",
    filename: "tui-23-queued-prompts.png",
    slug: "tui-23-queued-prompts",
    title: "Queued prompts",
    state: "queued",
    render(ctx) {
      drawChrome(ctx, { busy: true, composerText: "Third queued prompt…" });
      const t = ctx.layout.transcript;
      putLine(ctx, t, "⠋ running   ·   2 queued", 2, 1, fg("warning", true));
      const cards = [
        { n: 1, text: "Fix a TODO in the codebase", style: pair("text", "accent.600") },
        { n: 2, text: "Add the diff viewer gutters", style: pair("text", "raised") },
      ];
      cards.forEach((card, i) => {
        const y = t.y + 3 + i * 4;
        drawBox(ctx.grid, t.x + 2, y, Math.max(14, t.w - 4), 3, { bg: card.style.bg ? card.style.bg.slice(1) : "raised", borderFg: "accent.500" });
        putLine(ctx, t, `${card.n}  ${card.text}`, 4, 3 + i * 4, fg("text"));
      });
      putLine(ctx, t, "ctrl+x ↵ queue   esc interrupt", 2, t.h - 1, fg("text.muted"));
    },
  },
  {
    id: "tui-24",
    filename: "tui-24-highlights-dialog.png",
    slug: "tui-24-highlights-dialog",
    title: "Highlights dialog",
    state: "highlights",
    render(ctx) {
      drawChrome(ctx);
      const { inner } = drawModal(ctx, {
        title: " Highlights ", width: 70, height: 16, footer: "ctrl+x f find   ↵ jump   esc close",
      });
      putLine(ctx, inner, "/ TODO▌", 1, 0, fg("accent", true));
      putRows(ctx, inner, [
        { text: "▸ src/tui/layout.ts:42     const h = … TODO", style: pair("text", "accent.600", true) },
        { text: "  src/tui/cells.js:18      // TODO resolve token", style: fg("text") },
        { text: "  tests/tui.test.mjs:96    TODO: grid dims", style: fg("text") },
        { text: "  docs/screenshots/INDEX.md:7  TODO capture", style: fg("text.muted") },
      ], 2, 1);
      putLine(ctx, inner, "4 results in 3 files", 1, 8, fg("text.muted"));
    },
  },
  {
    id: "tui-25",
    filename: "tui-25-terminal-split-pane.png",
    slug: "tui-25-terminal-split-pane",
    title: "Terminal split pane",
    state: "terminal-split",
    render(ctx) {
      drawChrome(ctx, { activeTab: 0, footerLeft: "~/my-app:main  split" });
      const t = ctx.layout.transcript;
      const split = ctx.layout.splitPane ?? {
        left: { x: t.x, y: t.y, w: Math.floor(t.w / 2), h: t.h },
        divider: { x: t.x + Math.floor(t.w / 2), y: t.y, w: 1, h: t.h },
        right: { x: t.x + Math.floor(t.w / 2) + 1, y: t.y, w: t.w - Math.floor(t.w / 2) - 1, h: t.h },
      };
      fillRect(ctx.grid, split.left.x, split.left.y, split.left.w, split.left.h, { ch: " ", bg: "background" });
      for (let y = split.divider.y; y < split.divider.y + split.divider.h; y += 1) {
        setChar(ctx.grid, split.divider.x, y, "│", fg("border"));
      }
      putLine(ctx, split.left, "terminal — bash", 1, 0, fg("warning", true));
      putRows(ctx, split.left, [
        { text: "$ node --test tests/tui.test.mjs", style: fg("syntax.string") },
        { text: "# tests 24", style: fg("text") },
        { text: "# pass 24", style: fg("success") },
        { text: "# fail 0", style: fg("success") },
      ], 1, 1);
      putLine(ctx, split.right, "session — build", 1, 0, fg("accent", true));
      putRows(ctx, split.right, [
        { text: "Fix a TODO in the codebase", style: fg("text") },
        { text: "▸ patched layout.ts:42", style: fg("diff.add.text") },
        { text: "▌", style: fg("accent", true) },
      ], 2, 1);
      putLine(ctx, t, "t terminal   ctrl+x b sidebar   esc interrupt", 1, t.h - 1, fg("text.muted"));
    },
  },
];

/** The 25 screen definitions, keyed by id with slug/filename aliases in render.js. */
export const SCREEN_REGISTRY = Object.freeze(
  DEFS.map((def) => Object.freeze({
    id: def.id,
    filename: def.filename,
    slug: def.slug,
    title: def.title,
    state: def.state,
    render: def.render,
  })),
);

export const SCREEN_IDS = Object.freeze(DEFS.map((d) => d.id));
export const SCREEN_FILENAMES = Object.freeze(DEFS.map((d) => d.filename));

export function getScreen(id) {
  if (!id) return null;
  const key = String(id).replace(/\.png$/, "");
  return SCREEN_REGISTRY.find(
    (s) => s.id === key || s.slug === key || s.filename === key || s.filename === `${key}.png`,
  ) ?? null;
}

/** Screen definitions grouped by the ADR §3 numeric suffix. */
export function screenMap() {
  return Object.freeze(
    SCREEN_REGISTRY.reduce((acc, screen) => {
      acc[screen.id] = screen;
      return acc;
    }, {}),
  );
}
