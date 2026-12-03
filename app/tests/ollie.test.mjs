/**
 * ADR-0007 §2.A — Ollie Code theme + shell surface tests.
 * Dependency-free: node:test + node:assert only.
 * Run: node --test app/tests/ollie.test.mjs
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  THEMES,
  THEME_IDS,
  DEFAULT_THEME,
  OKLCH_STEPS,
  getTheme,
  listThemes,
  expandScale,
  SIDE_PANEL_WIDTH,
  COMPOSER_COLUMNS,
  MODAL_WIDTHS,
  MODAL_BACKDROP,
  CONTEXT_CELLS,
  DIFF_MAX_HEIGHT,
  COMMAND_MENU,
  SESSION_GROUPS,
  SURFACES,
  sidePanel,
  toolCard,
  subagentSpinner,
  slashCommandMenu,
  mentionPicker,
  modal,
  themePicker,
  configModal,
  sessionPicker,
} from "../src/ollie/index.js";

// ── themes ─────────────────────────────────────────────────────────────────

test("six theme scales are registered, Ollie first and default", () => {
  assert.deepEqual(THEME_IDS, [
    "ollie", "dracula", "tokyo-night", "nord", "catppuccin", "monokai",
  ]);
  assert.equal(Object.keys(THEMES).length, 6);
  assert.equal(DEFAULT_THEME, "ollie");
  assert.equal(THEMES.ollie.default, true);
  for (const id of THEME_IDS.slice(1)) assert.equal(THEMES[id].default, false);
});

test("Ollie dark carries the exact ADR §2.A seeds", () => {
  const t = THEMES.ollie.variants.dark.tokens;
  const expected = {
    bgBase: "#0a0a0a",
    bgSurface: "#141414",
    bgInput: "#1e1e1e",
    borderBase: "#2a2a2a",
    borderAccent: "#5c8ed9",
    textBase: "#e5e5e5",
    textMuted: "#a0a0a0",
    textSubtle: "#606060",
    primary: "#5c8ed9",
    success: "#6fbf73",
    warning: "#d9a85c",
    error: "#d96b6b",
    info: "#5cb8d9",
  };
  for (const [token, hex] of Object.entries(expected)) {
    assert.equal(t[token], hex, `tokens.${token}`);
  }
  assert.equal(t.diff.add, "#22c55e");
  assert.equal(t.diff.delete, "#ef4444");
});

test("Ollie light maps the four ADR seeds positionally", () => {
  const l = THEMES.ollie.variants.light.tokens;
  assert.equal(l.bgBase, "#f5f5f5");
  assert.equal(l.bgSurface, "#ffffff");
  assert.equal(l.textBase, "#171717");
  assert.equal(l.primary, "#2563eb");
});

test("the other five themes document published sources and claim no ADR fidelity", () => {
  const expectedBases = {
    dracula: { base: "#282a36", url: "draculatheme.com" },
    "tokyo-night": { base: "#1a1b26", url: "enkia/tokyo-night" },
    nord: { base: "#2e3440", url: "nordtheme.com" },
    catppuccin: { base: "#1e1e2e", url: "catppuccin/catppuccin" },
    monokai: { base: "#272822", url: "monokai.nl" },
  };
  for (const [id, spec] of Object.entries(expectedBases)) {
    const theme = THEMES[id];
    assert.equal(theme.source.type, "published", `${id} source type`);
    assert.equal(theme.source.adrFidelity, false, `${id} ADR fidelity`);
    assert.ok(theme.source.url?.includes(spec.url), `${id} source url`);
    assert.ok(theme.source.note.length > 20, `${id} source note`);
    assert.equal(theme.variants.dark.tokens.bgBase, spec.base, `${id} published base`);
    assert.equal(theme.variants.light, undefined, `${id} invents no light variant`);
  }
  assert.equal(THEMES.ollie.source.adrFidelity, true);
  assert.equal(THEMES.ollie.source.ref, "ADR-0007 §2.A");
});

test("OKLCH scales have 11 steps with the exact seed pinned at 500", () => {
  assert.deepEqual([...OKLCH_STEPS], [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]);
  for (const id of THEME_IDS) {
    const scale = THEMES[id].scales.primary;
    assert.equal(Object.keys(scale).length, 11, `${id} scale length`);
    assert.equal(scale[500], THEMES[id].variants.dark.tokens.primary, `${id} seed pinned`);
    for (const step of OKLCH_STEPS) {
      assert.match(scale[step], /^#[0-9a-f]{6}$/, `${id}.primary.${step}`);
    }
  }
  const derived = expandScale("#5c8ed9", "#141414", "#e5e5e5");
  assert.equal(derived[500], "#5c8ed9");
  assert.notEqual(derived[50], derived[950]);
});

test("getTheme accepts aliases and rejects unknown ids", () => {
  assert.equal(getTheme("OLLIE").id, "ollie");
  assert.equal(getTheme("tokyo-night").id, "tokyo-night");
  assert.equal(getTheme("tokyonight").id, "tokyo-night");
  assert.equal(getTheme("catppuccin-mocha").id, "catppuccin");
  assert.throws(() => getTheme("solarized"), /unknown theme/);
});

test("listThemes returns registry metadata in order", () => {
  const list = listThemes();
  assert.deepEqual(list.map((t) => t.id), THEME_IDS);
  assert.equal(list[0].default, true);
  assert.deepEqual(list.slice(1).map((t) => t.sourceType), Array(5).fill("published"));
});

// ── shell surfaces ─────────────────────────────────────────────────────────

test("every shell surface returns non-empty structured data", () => {
  for (const [name, factory] of Object.entries(SURFACES)) {
    const frame = factory();
    assert.ok(frame && typeof frame === "object", `${name} is an object`);
    assert.equal(typeof frame.surface, "string", `${name}.surface`);
    assert.ok(frame.surface.length > 0, `${name}.surface non-empty`);
    assert.ok(Array.isArray(frame.lines) && frame.lines.length > 0, `${name}.lines non-empty`);
    assert.ok(frame.lines.every((line) => typeof line === "string" && line.length > 0), `${name} lines are strings`);
    assert.ok(Object.keys(frame).length >= 3, `${name} has multiple fields`);
  }
  assert.deepEqual(Object.keys(SURFACES), [
    "sidePanel", "toolCard", "subagentSpinner", "slashCommandMenu",
    "mentionPicker", "modal", "themePicker", "configModal", "sessionPicker",
  ]);
});

test("side panel context bar is exactly 8 cells with percent and N/M tokens", () => {
  const frame = sidePanel();
  assert.equal(SIDE_PANEL_WIDTH, 40);
  assert.equal(frame.width, 40);
  assert.equal(CONTEXT_CELLS, 8);
  assert.equal(frame.context.cells, 8);
  assert.equal(frame.context.bar.length, 8);
  assert.equal(frame.context.barText.length, 8);
  assert.equal(frame.context.barText, "██░░░░░░");
  assert.equal(frame.context.percent, 25);
  assert.equal(frame.context.used, 32768);
  assert.equal(frame.context.limit, 131072);
  assert.match(frame.context.label, /25%.*32\.0K\/128\.0K tokens/);
});

test("side panel todos use ○ ◐ ● ⊗, first five plus +N more", () => {
  const frame = sidePanel();
  assert.deepEqual(frame.todos.items.map((t) => t.glyph), ["●", "●", "◐", "○", "○", "○", "⊗"]);
  assert.equal(frame.todos.visible.length, 5);
  assert.equal(frame.todos.hiddenCount, 2);
  assert.equal(frame.todos.moreLabel, "+2 more");
  assert.ok(frame.todos.items.filter((t) => t.strikethrough).every((t) => t.state === "done"));
  assert.deepEqual(["connected", "connecting", "error"].map((k) => frame.mcp[k]), [2, 1, 1]);
  assert.ok(frame.mcp.rows.every((row) => "●◐✕".includes(row.icon)));
});

test("tool card has three actions, heavy state border, capped diff and expand hint", () => {
  const frame = toolCard({ state: "awaiting-approval" });
  assert.equal(frame.actions.length, 3);
  assert.deepEqual(frame.actions.map((a) => a.text), ["[Y]es", "[N]o", "[A]lways"]);
  assert.equal(frame.actionRow, "[Y]es [N]o [A]lways");
  assert.equal(frame.border.char, "▌");
  assert.equal(frame.border.weight, "heavy");
  assert.equal(frame.border.token, "warning");
  assert.equal(frame.expandHint, "[ctrl+e to expand]");
  assert.equal(DIFF_MAX_HEIGHT, 15);
  assert.equal(frame.diff.maxHeight, 15);
  assert.equal(frame.diff.mode, "split");

  const running = toolCard({ state: "running" });
  assert.equal(running.border.token, "borderAccent");
  assert.equal(toolCard({ state: "done" }).border.token, "success");
  assert.equal(toolCard({ state: "error" }).border.token, "error");

  const long = toolCard({ diff: { mode: "unified", lines: Array.from({ length: 40 }, (_, i) => `line ${i}`) } });
  assert.equal(long.diff.mode, "unified");
  assert.equal(long.diff.lines.length, 15);
  assert.equal(long.diff.truncated, true);
});

test("subagent spinner renders a braille frame and @agent i/max label", () => {
  const frame = subagentSpinner({ agent: "research", index: 2, max: 4, phase: 0 });
  assert.equal(frame.frame, "⠋");
  assert.ok(frame.frames.every((f) => "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏".includes(f)));
  assert.equal(frame.label, "@research 2/4 [Ctrl+T]");
  assert.match(frame.lines[0], /⠋ @research 2\/4 \[Ctrl\+T\]/);
});

test("slash command menu is anchored bottom:5 at width 80, maxHeight 8", () => {
  const frame = slashCommandMenu();
  assert.deepEqual(COMMAND_MENU, { position: "bottom:5", width: 80, maxHeight: 8 });
  assert.equal(frame.position, "bottom:5");
  assert.equal(frame.width, 80);
  assert.equal(frame.maxHeight, 8);
  assert.equal(COMPOSER_COLUMNS, 80);
  assert.equal(frame.items.length, 10);
  assert.ok(frame.lines.length <= 9);
});

test("mention picker filters by query and keeps a selection", () => {
  const all = mentionPicker();
  assert.ok(all.items.length >= 5);
  assert.equal(all.selected, 0);
  const filtered = mentionPicker({ query: "agent" });
  assert.ok(filtered.items.length > 0);
  assert.ok(filtered.items.every((i) => i.kind === "agent" || i.label.includes("agent")));
  assert.equal(mentionPicker({ query: "zzzz-nothing" }).lines[0], "  no matches");
});

test("modal widths are exactly 40/60/80 with the ADR backdrop", () => {
  assert.deepEqual([...MODAL_WIDTHS], [40, 60, 80]);
  assert.equal(MODAL_BACKDROP, "rgba(0,0,0,.78)");
  for (const width of MODAL_WIDTHS) assert.equal(modal({ width }).width, width);
  assert.equal(modal().backdrop, "rgba(0,0,0,.78)");
  assert.throws(() => modal({ width: 50 }), /width must be one of 40\/60\/80/);
});

test("theme picker marks the current theme and exposes live swatches", () => {
  const frame = themePicker({ current: "ollie", preview: "catppuccin" });
  assert.equal(frame.themes.length, 6);
  assert.deepEqual(frame.themes.filter((t) => t.current).map((t) => t.id), ["ollie"]);
  assert.match(frame.themes[0].name, /\(current\)$/);
  assert.equal(frame.previewTheme, "catppuccin");
  assert.equal(frame.preview.themeId, "catppuccin");
  assert.equal(frame.preview.swatches.textBase, "#cdd6f4");
  assert.equal(frame.themes.find((t) => t.id === "catppuccin").preview.live, true);
  assert.equal(frame.preview.swatches.bgBase, "#1e1e2e");
  assert.ok(frame.lines.some((line) => line.includes("(current)")));
});

test("config modal carries exactly the four ADR sections", () => {
  const frame = configModal();
  assert.deepEqual([...frame.sectionTitles], [
    "Sources", "Resolved Config", "Effective Permissions", "Warnings",
  ]);
  assert.equal(frame.width, 80);
  assert.ok(frame.sections.every((s) => s.rows.length > 0));
  assert.ok(frame.lines.some((line) => line.includes("single boundary")));
  assert.ok(frame.lines.some((line) => line.includes("restart.sh")));
});

test("session picker uses the exact five group labels", () => {
  assert.deepEqual([...SESSION_GROUPS], ["Today", "Yesterday", "This Week", "This Month", "Older"]);
  const frame = sessionPicker();
  assert.deepEqual(frame.groupLabels, SESSION_GROUPS);
  assert.deepEqual(frame.groups.map((g) => g.label), [...SESSION_GROUPS]);
  assert.ok(frame.groups.every((g) => Array.isArray(g.sessions)));
  assert.deepEqual(frame.actions, { delete: "ctrl+d", rename: "ctrl+r" });
  assert.ok(frame.lines.some((line) => line.includes("This Month")));
});

test("surface factories are deterministic under repeated calls", () => {
  for (const [name, factory] of Object.entries(SURFACES)) {
    assert.deepEqual(factory(), factory(), `${name} is deterministic`);
  }
});
