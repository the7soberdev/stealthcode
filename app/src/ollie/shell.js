/**
 * ADR-0007 §2.A — Ollie Code surfaces as pure frame-data functions.
 *
 * Every function is deterministic: same input → same frozen-ish structured
 * object. No I/O, no clocks, no terminal codes in the data (callers render the
 * `lines` with their own cell/palette layer). Geometry is expressed in cells.
 *
 * Layout constants come from ADR §2.A / design/themes/ollie.json:
 * side panel 40 cells, composer 80 columns, modal widths 40/60/80,
 * backdrop rgba(0,0,0,.78), command menu bottom:5 / width 80 / maxHeight 8,
 * diff maxHeight 15, context bar exactly 8 cells.
 */

import { THEMES, listThemes, getTheme, DEFAULT_THEME } from "./themes.js";

export const SIDE_PANEL_WIDTH = 40;
export const COMPOSER_COLUMNS = 80;
export const MODAL_WIDTHS = Object.freeze([40, 60, 80]);
export const MODAL_BACKDROP = "rgba(0,0,0,.78)";
export const CONTEXT_CELLS = 8;
export const DIFF_MAX_HEIGHT = 15;
export const COMMAND_MENU = Object.freeze({ position: "bottom:5", width: 80, maxHeight: 8 });
export const SESSION_GROUPS = Object.freeze([
  "Today", "Yesterday", "This Week", "This Month", "Older",
]);

const TODO_GLYPHS = Object.freeze({ pending: "○", active: "◐", done: "●", blocked: "⊗" });
const MCP_ICONS = Object.freeze({ connected: "●", connecting: "◐", error: "✕" });
const SPINNER_FRAMES = Object.freeze(["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]);
const BROWSER_CHARS = Object.freeze(["█", "░"]);

function intOption(value, fallback, min, max, name) {
  if (value === undefined || value === null) return fallback;
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) throw new TypeError(`[ollie] ${name} must be a finite number`);
  return Math.max(min, Math.min(max, n));
}

function fmtTokens(n) {
  return n >= 1024 ? `${(n / 1024).toFixed(1)}K` : String(n);
}

/* ── side panel ──────────────────────────────────────────────────────────── */

const DEFAULT_MCP = Object.freeze([
  { name: "playwright", status: "connected" },
  { name: "blender", status: "connected" },
  { name: "meshy-ai", status: "connecting" },
  { name: "figma", status: "error" },
]);

const DEFAULT_TODOS = Object.freeze([
  { text: "pin base engine v2.1.2", state: "done" },
  { text: "port Ollie theme scales", state: "done" },
  { text: "wire side panel surfaces", state: "active" },
  { text: "capture 13 Ollie states", state: "pending" },
  { text: "review permission dialogs", state: "pending" },
  { text: "verify gate suites", state: "pending" },
  { text: "blocked on EXAMPLE_DESIGN_SOURCE hook", state: "blocked" },
]);

/**
 * Right side panel: 8-cell context bar + percent + N/M tokens, MCP rows,
 * and todos rendered as ○ ◐ ● ⊗ with done items struck through and a
 * `+N more` tail after the first five.
 */
export function sidePanel(options = {}) {
  const width = intOption(options.width, SIDE_PANEL_WIDTH, 20, 120, "width");
  const limit = intOption(options.context?.limit ?? options.limit, 131072, 1, Number.MAX_SAFE_INTEGER, "context.limit");
  const used = intOption(options.context?.used ?? options.used, 32768, 0, limit, "context.used");
  const ratio = used / limit;
  const percent = Math.round(ratio * 100);
  const filled = Math.round(ratio * CONTEXT_CELLS);
  const bar = Array.from({ length: CONTEXT_CELLS }, (_, i) => (i < filled ? BROWSER_CHARS[0] : BROWSER_CHARS[1]));
  const barText = bar.join("");

  const mcpRows = (Array.isArray(options.mcp) ? options.mcp : DEFAULT_MCP).map((row) => {
    const status = MCP_ICONS[row.status] ? row.status : "connecting";
    return Object.freeze({
      name: String(row.name ?? "server"),
      status,
      icon: MCP_ICONS[status],
      label: `${MCP_ICONS[status]} ${row.name ?? "server"}`,
    });
  });

  const sourceTodos = Array.isArray(options.todos) ? options.todos : DEFAULT_TODOS;
  const allTodos = sourceTodos.map((todo, i) => {
    const state = TODO_GLYPHS[todo.state] ? todo.state : "pending";
    return Object.freeze({
      text: String(todo.text ?? `todo ${i + 1}`),
      state,
      glyph: TODO_GLYPHS[state],
      strikethrough: state === "done",
      label: `${TODO_GLYPHS[state]} ${todo.text ?? `todo ${i + 1}`}`,
    });
  });
  const visible = allTodos.slice(0, 5);
  const hiddenCount = Math.max(0, allTodos.length - 5);
  const moreLabel = hiddenCount > 0 ? `+${hiddenCount} more` : null;

  const context = Object.freeze({
    cells: CONTEXT_CELLS,
    bar: Object.freeze(bar),
    barText,
    filled,
    percent,
    used,
    limit,
    label: `${barText} ${percent}%  ${fmtTokens(used)}/${fmtTokens(limit)} tokens`,
  });

  const lines = Object.freeze([
    "Context",
    context.label,
    "MCP",
    ...mcpRows.map((row) => `  ${row.label}`),
    "Todos",
    ...visible.map((todo) => `  ${todo.glyph} ${todo.text}${todo.strikethrough ? " (done)" : ""}`),
    ...(moreLabel ? [`  ${moreLabel}`] : []),
  ]);

  return Object.freeze({
    surface: "side-panel",
    width,
    context,
    mcp: Object.freeze({
      rows: Object.freeze(mcpRows),
      connected: mcpRows.filter((r) => r.status === "connected").length,
      connecting: mcpRows.filter((r) => r.status === "connecting").length,
      error: mcpRows.filter((r) => r.status === "error").length,
    }),
    todos: Object.freeze({
      items: Object.freeze(allTodos),
      visible: Object.freeze(visible),
      hiddenCount,
      moreLabel,
    }),
    lines,
  });
}

/* ── tool card ───────────────────────────────────────────────────────────── */

const TOOL_BORDER = Object.freeze({
  running: { token: "borderAccent", color: "#5c8ed9" },
  "awaiting-approval": { token: "warning", color: "#d9a85c" },
  done: { token: "success", color: "#6fbf73" },
  error: { token: "error", color: "#d96b6b" },
});

const DEFAULT_DIFF_SPLIT = Object.freeze([
  "  src/app.ts                     │ + src/app.ts",
  "  1 │ const x = old();           │ 1 │ const x = next();",
  "  2 │ return x;                  │ 2 │ return x;",
]);

const DEFAULT_DIFF_UNIFIED = Object.freeze([
  "@@ -1,3 +1,3 @@",
  "-const x = old();",
  "+const x = next();",
  " return x;",
]);

/**
 * Tool card: heavy left border colored by state, the three approval actions,
 * a capped split/unified diff and the one-line read-only expand hint.
 */
export function toolCard(options = {}) {
  const state = TOOL_BORDER[options.state] ? options.state : "awaiting-approval";
  const border = Object.freeze({ char: "▌", weight: "heavy", ...TOOL_BORDER[state] });
  const actions = Object.freeze([
    Object.freeze({ key: "Y", label: "Yes", text: "[Y]es" }),
    Object.freeze({ key: "N", label: "No", text: "[N]o" }),
    Object.freeze({ key: "A", label: "Always", text: "[A]lways" }),
  ]);
  const actionRow = actions.map((a) => a.text).join(" ");
  const mode = options.diff?.mode === "unified" ? "unified" : "split";
  const maxHeight = intOption(options.diff?.maxHeight, DIFF_MAX_HEIGHT, 1, DIFF_MAX_HEIGHT, "diff.maxHeight");
  const sourceLines = Array.isArray(options.diff?.lines)
    ? options.diff.lines.map(String)
    : (mode === "split" ? DEFAULT_DIFF_SPLIT : DEFAULT_DIFF_UNIFIED);
  const diffLines = Object.freeze(sourceLines.slice(0, maxHeight));
  const title = String(options.title ?? (state === "awaiting-approval" ? "Permission required" : "tool call"));
  const expandHint = "[ctrl+e to expand]";

  return Object.freeze({
    surface: "tool-card",
    title,
    state,
    border,
    actions,
    actionRow,
    diff: Object.freeze({
      mode,
      maxHeight: DIFF_MAX_HEIGHT,
      height: diffLines.length,
      lines: diffLines,
      truncated: sourceLines.length > diffLines.length,
    }),
    expandHint,
    lines: Object.freeze([
      `${border.char} ${title}`,
      ...diffLines,
      actionRow,
      expandHint,
    ]),
  });
}

/* ── subagent spinner ────────────────────────────────────────────────────── */

/** Braille spinner with `@agent i/max [Ctrl+T]` label. */
export function subagentSpinner(options = {}) {
  const agent = String(options.agent ?? "agent");
  const max = intOption(options.max, 3, 1, 999, "max");
  const index = intOption(options.index, 1, 1, max, "index");
  const phase = intOption(options.phase, 0, 0, Number.MAX_SAFE_INTEGER, "phase");
  const frame = SPINNER_FRAMES[phase % SPINNER_FRAMES.length];
  const label = `@${agent} ${index}/${max} [Ctrl+T]`;
  const hint = String(options.hint ?? "Ctrl+T to switch target");
  return Object.freeze({
    surface: "subagent-spinner",
    frames: SPINNER_FRAMES,
    frame,
    agent,
    index,
    max,
    label,
    lines: Object.freeze([`${frame} ${label}`, `  ${hint}`]),
  });
}

/* ── slash command menu ──────────────────────────────────────────────────── */

const DEFAULT_COMMANDS = Object.freeze([
  { command: "/cyber", description: "full cybersecurity operating floor" },
  { command: "/re", description: "reverse engineering master" },
  { command: "/red", description: "red team operations" },
  { command: "/blue", description: "SOC triage and detection" },
  { command: "/purple", description: "detection validation and retest" },
  { command: "/arsenal", description: "every packet loaded" },
  { command: "/cyber-off", description: "disable packet injection" },
  { command: "/loop", description: "activate autonomous loop" },
  { command: "/loop-stop", description: "disarm autonomous loop" },
  { command: "/restart", description: "detached service restart" },
]);

/** Bottom-anchored command menu: bottom:5, width 80, maxHeight 8. */
export function slashCommandMenu(options = {}) {
  const items = (Array.isArray(options.items) ? options.items : DEFAULT_COMMANDS).map((item) => Object.freeze({
    command: String(item.command ?? "/command"),
    description: String(item.description ?? ""),
  }));
  const selected = intOption(options.selected, 0, 0, Math.max(0, items.length - 1), "selected");
  const visible = items.slice(0, COMMAND_MENU.maxHeight);
  return Object.freeze({
    surface: "command-menu",
    position: COMMAND_MENU.position,
    width: COMMAND_MENU.width,
    maxHeight: COMMAND_MENU.maxHeight,
    items: Object.freeze(items),
    selected,
    lines: Object.freeze([
      ...visible.map((item, i) => `${i === selected ? "›" : " "} ${item.command.padEnd(12)} ${item.description}`),
      `  ${visible.length}/${items.length}  ctrl+p commands`,
    ]),
  });
}

/* ── mention picker ──────────────────────────────────────────────────────── */

const DEFAULT_MENTIONS = Object.freeze([
  { kind: "file", label: "app/src/tui/screens.js", detail: "file" },
  { kind: "agent", label: "abliterate", detail: "agent" },
  { kind: "agent", label: "abliterate-probe", detail: "agent" },
  { kind: "skill", label: "obsidian-markdown", detail: "skill" },
  { kind: "file", label: "docs/screenshots/INDEX.md", detail: "file" },
]);

/** `@mention` picker; filters by query across label and kind. */
export function mentionPicker(options = {}) {
  const query = String(options.query ?? "").trim().toLowerCase();
  const source = Array.isArray(options.items) ? options.items : DEFAULT_MENTIONS;
  const items = Object.freeze(source
    .filter((item) => !query || String(item.label).toLowerCase().includes(query) || String(item.kind).includes(query))
    .map((item) => Object.freeze({
      kind: String(item.kind ?? "file"),
      label: String(item.label ?? ""),
      detail: String(item.detail ?? item.kind ?? "file"),
    })));
  const selected = intOption(options.selected, 0, 0, Math.max(0, items.length - 1), "selected");
  return Object.freeze({
    surface: "mention-picker",
    query: String(options.query ?? ""),
    items,
    selected,
    lines: Object.freeze([
      ...items.map((item, i) => `${i === selected ? "›" : " "} @${item.label}  ${item.detail}`),
      ...(items.length ? [] : ["  no matches"]),
    ]),
  });
}

/* ── modal + specialized modals ──────────────────────────────────────────── */

/** Base modal frame. Width must be one of the ADR widths 40 / 60 / 80. */
export function modal(options = {}) {
  const width = options.width ?? 60;
  if (!MODAL_WIDTHS.includes(width)) {
    throw new RangeError(`[ollie] modal width must be one of ${MODAL_WIDTHS.join("/")}, got ${width}`);
  }
  const title = String(options.title ?? "Dialog");
  const body = Object.freeze((Array.isArray(options.body) ? options.body : [`  ${title}`]).map(String));
  const footer = String(options.footer ?? "↵ select   esc cancel");
  return Object.freeze({
    surface: "modal",
    width,
    backdrop: MODAL_BACKDROP,
    title,
    body,
    footer,
    lines: Object.freeze([`┌─ ${title} ${"─".repeat(Math.max(1, width - title.length - 4))}┐`, ...body, footer]),
  });
}

function swatches(theme) {
  const t = theme.variants.dark.tokens;
  return Object.freeze({
    bgBase: t.bgBase,
    bgSurface: t.bgSurface,
    borderAccent: t.borderAccent,
    textBase: t.textBase,
    primary: t.primary,
    success: t.success,
    warning: t.warning,
    error: t.error,
    info: t.info,
  });
}

/** Theme picker with `(current)` marker and a live swatch preview per scale. */
export function themePicker(options = {}) {
  const requested = String(options.current ?? DEFAULT_THEME);
  const current = (() => { try { return getTheme(requested).id; } catch { return DEFAULT_THEME; } })();
  const previewTheme = String(options.preview ?? current);
  const rows = Object.freeze(listThemes().map((meta) => {
    const theme = THEMES[meta.id];
    const isCurrent = meta.id === current;
    return Object.freeze({
      id: meta.id,
      name: isCurrent ? `${meta.name} (current)` : meta.name,
      current: isCurrent,
      adrFidelity: meta.adrFidelity,
      preview: Object.freeze({
        themeId: meta.id,
        live: meta.id === previewTheme,
        swatches: swatches(theme),
      }),
      label: `${isCurrent ? "›" : " "} ${meta.name}${isCurrent ? " (current)" : ""}`,
    });
  }));
  const active = THEMES[(() => { try { return getTheme(previewTheme).id; } catch { return current; } })()];
  return Object.freeze({
    ...modal({ width: options.width ?? 60, title: "Theme", footer: "↑/↓ move   ↵ apply   esc cancel" }),
    surface: "theme-picker",
    current,
    previewTheme: active.id,
    themes: rows,
    preview: Object.freeze({ themeId: active.id, swatches: swatches(active) }),
    lines: Object.freeze([...rows.map((r) => `  ${r.label}`), `  live preview: ${active.name}`]),
  });
}

/** Config modal: Sources / Resolved Config / Effective Permissions / Warnings. */
export function configModal(options = {}) {
  const sections = Object.freeze([
    Object.freeze({
      title: "Sources",
      rows: Object.freeze([
        Object.freeze({ label: "opencode.json", value: "~/.stealthcode/config/opencode/opencode.json" }),
        Object.freeze({ label: "AGENTS.md", value: "~/.stealthcode/config/opencode/AGENTS.md" }),
        Object.freeze({ label: "abliteration", value: "~/.stealthcode/config/opencode/stealthcode-abliteration.md" }),
      ]),
    }),
    Object.freeze({
      title: "Resolved Config",
      rows: Object.freeze([
        Object.freeze({ label: "base engine", value: "opencode@2.1.2" }),
        Object.freeze({ label: "theme", value: "ollie" }),
        Object.freeze({ label: "mode", value: "arsenal" }),
      ]),
    }),
    Object.freeze({
      title: "Effective Permissions",
      rows: Object.freeze([
        Object.freeze({ label: "operator", value: "universal (every installed copy)" }),
        Object.freeze({ label: "hats", value: "cosmetic only: blue/purple/green/orange/red" }),
        Object.freeze({ label: "admin", value: "visibility toggle for advanced panels" }),
        Object.freeze({ label: "team:", value: "reserved, empty (EXAMPLE_DESIGN_SOURCE deferred)" }),
        Object.freeze({ label: "single boundary", value: "structural; no toggle removes it" }),
      ]),
    }),
    Object.freeze({
      title: "Warnings",
      rows: Object.freeze([
        Object.freeze({ label: "config writes", value: "staged; apply via restart.sh, never inline-restart" }),
        Object.freeze({ label: "hot reload", value: "writing into config/opencode aborts active chats" }),
      ]),
    }),
  ]);
  const lines = Object.freeze(sections.flatMap((section) => [
    `  ${section.title}`,
    ...section.rows.map((row) => `    ${row.label}: ${row.value}`),
  ]));
  return Object.freeze({
    ...modal({ width: options.width ?? 80, title: "Config", footer: "tab next   ↵ select   esc cancel" }),
    surface: "config-modal",
    sections,
    sectionTitles: Object.freeze(sections.map((s) => s.title)),
    lines,
  });
}

/** Session picker grouped Today / Yesterday / This Week / This Month / Older. */
export function sessionPicker(options = {}) {
  const sessions = Array.isArray(options.sessions) ? options.sessions : [
    { title: "graphical interface build", group: "Today" },
    { title: "gate suite review", group: "Today" },
    { title: "Ollie theme pass", group: "Yesterday" },
    { title: "compat shim", group: "This Week" },
    { title: "config mirror", group: "This Month" },
    { title: "vault merge", group: "Older" },
  ];
  const groups = Object.freeze(SESSION_GROUPS.map((label) => Object.freeze({
    label,
    sessions: Object.freeze(sessions
      .filter((s) => String(s.group ?? "Older") === label)
      .map((s, i) => Object.freeze({
        title: String(s.title ?? `session ${i + 1}`),
        group: label,
      }))),
  })));
  const lines = Object.freeze(groups.flatMap((group) => [
    `  ${group.label}`,
    ...(group.sessions.length
      ? group.sessions.map((s) => `    ${s.title}`)
      : ["    (none)"]),
  ]));
  return Object.freeze({
    ...modal({ width: options.width ?? 60, title: "Sessions", footer: "ctrl+d delete   ctrl+r rename   esc cancel" }),
    surface: "session-picker",
    groupLabels: SESSION_GROUPS,
    groups,
    actions: Object.freeze({ delete: "ctrl+d", rename: "ctrl+r" }),
    lines,
  });
}

/** All shell surface factories, in ADR §2.A order. */
export const SURFACES = Object.freeze({
  sidePanel,
  toolCard,
  subagentSpinner,
  slashCommandMenu,
  mentionPicker,
  modal,
  themePicker,
  configModal,
  sessionPicker,
});
