/**
 * ADR-0007 §1/§3 — TUI screen model tests.
 * Dependency-free: node:test + node:assert only.
 * Run: node --test app/tests/tui.test.mjs
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  PALETTE,
  PALETTE_TOKENS,
  makeGrid,
  cellAt,
  setChar,
  fillRect,
  drawBorder,
  drawText,
  drawBox,
  resolveColor,
  applyPalette,
  gridToLines,
  cloneGrid,
  gridsEqual,
  REGIONS,
  LAYOUT_CONSTANTS,
  computeLayout,
  SCREEN_REGISTRY,
  SCREEN_IDS,
  SCREEN_FILENAMES,
  getScreen,
  screenMap,
  LEADER,
  KEYBINDS,
  CONTEXT_KEYBINDS,
  normalizeKey,
  isLeader,
  isLeaderSequence,
  resolveKey,
  ACTION_TO_KEY,
  THEME_IDS,
  THEMES_DIR,
  BUILTIN_THEMES,
  setThemeLoader,
  getThemeLoader,
  themePath,
  resolveThemePalette,
  hexToAnsi256,
  renderScreen,
  renderScreenAnsi,
  renderAllScreens,
} from "../src/tui/index.js";

// All 25 ADR §3 TUI filenames, in order.
const ADR_FILENAMES = [
  "tui-01-home-idle.png",
  "tui-02-session-user-turn.png",
  "tui-03-session-running.png",
  "tui-04-inline-diff.png",
  "tui-05-shell-tool-output.png",
  "tui-06-permission-allow-once.png",
  "tui-07-permission-reject-reason.png",
  "tui-08-model-selector.png",
  "tui-09-agent-selector.png",
  "tui-10-command-palette.png",
  "tui-11-session-list.png",
  "tui-12-open-recent-projects.png",
  "tui-13-diff-viewer-tree.png",
  "tui-14-diff-viewer-split.png",
  "tui-15-diff-viewer-unified.png",
  "tui-16-theme-list.png",
  "tui-17-settings-dialog.png",
  "tui-18-shell-mode.png",
  "tui-19-at-file-autocomplete.png",
  "tui-20-composer-tabs-panel.png",
  "tui-21-sidebar.png",
  "tui-22-vertical-tabs-rail.png",
  "tui-23-queued-prompts.png",
  "tui-24-highlights-dialog.png",
  "tui-25-terminal-split-pane.png",
];

// ── cells.js / palette ───────────────────────────────────────────────────────

test("PALETTE carries the exact OpenCode v2 dark hex values from ADR §1", () => {
  const expected = {
    background: "#080808",
    "raised.base": "#141414",
    "raised.high": "#202020",
    "raised.max": "#303030",
    "text.base": "#ffffff",
    "text.muted": "#808080",
    "border.base": "#484848",
    "border.scrollbar": "#606060",
    "accent.400": "#7699fe",
    "accent.500": "#426097",
    "accent.600": "#23344b",
    error: "#ef6c6c",
    warning: "#f5a742",
    success: "#9ee77a",
    info: "#7699fe",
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
    "syntax.comment": "#808080",
    "syntax.keyword": "#9d7cd8",
    "syntax.function": "#fab283",
    "syntax.variable": "#e06c75",
    "syntax.string": "#7fd88f",
    "syntax.number": "#f5a742",
    "syntax.type": "#e5c07b",
    "syntax.operator": "#56b6c2",
    "syntax.punctuation": "#eeeeee",
    "markdown.heading": "#9d7cd8",
    "markdown.link": "#fab283",
    "markdown.link_text": "#56b6c2",
    "markdown.code": "#7fd88f",
  };
  for (const [token, hex] of Object.entries(expected)) {
    assert.equal(PALETTE[token], hex, `PALETTE[${token}]`);
  }
  assert.equal(PALETTE["agent.blue"], null, "ADR §1 names agent colors but supplies no hex");
  assert.equal(PALETTE["agent.red"], null);
});

test("PALETTE_TOKENS mirrors the nested design/themes/opencode.json shape", () => {
  assert.equal(PALETTE_TOKENS.background.base, "#080808");
  assert.deepEqual(PALETTE_TOKENS.raised, { base: "#141414", high: "#202020", max: "#303030" });
  assert.deepEqual(PALETTE_TOKENS.accent, { "400": "#7699fe", "500": "#426097", "600": "#23344b" });
  assert.equal(PALETTE_TOKENS.diff.add.gutter, "#1b2b34");
  assert.equal(PALETTE_TOKENS.status.error, "#ef6c6c");
  assert.equal(PALETTE_TOKENS.markdown.code, "#7fd88f");
});

test("makeGrid produces the exact cell shape and dimensions", () => {
  const grid = makeGrid(7, 4);
  assert.equal(grid.width, 7);
  assert.equal(grid.height, 4);
  assert.equal(grid.cells.length, 28);
  assert.deepEqual(grid.cells[0], { ch: " ", fg: null, bg: null, bold: false });
  assert.notStrictEqual(grid.cells[0], grid.cells[1]);
  assert.throws(() => makeGrid(0, 4), RangeError);
  assert.throws(() => makeGrid(4, -1), RangeError);
});

test("setChar / cellAt clip outside the grid and preserve untouched style keys", () => {
  const grid = makeGrid(4, 2);
  assert.equal(setChar(grid, 1, 1, "X", { fg: "@accent", bold: true }), true);
  assert.deepEqual(cellAt(grid, 1, 1), { ch: "X", fg: "@accent", bg: null, bold: true });
  assert.equal(cellAt(grid, 4, 1), null);
  assert.equal(setChar(grid, -1, 0, "N"), false);
  setChar(grid, 2, 1, "Y", { fg: "@error" });
  assert.equal(cellAt(grid, 2, 1).bold, false);
  assert.equal(cellAt(grid, 2, 1).fg, "@error");
});

test("fillRect / drawBorder / drawBox / drawText obey grid clipping", () => {
  const grid = makeGrid(10, 6);
  assert.equal(fillRect(grid, 8, 4, 8, 8, { ch: "#", bg: "@raised" }), 4);
  assert.equal(cellAt(grid, 9, 5).ch, "#");
  assert.equal(cellAt(grid, 10, 5), null);
  assert.ok(drawBorder(grid, 0, 0, 10, 6, { fg: "@border" }) > 0);
  assert.equal(cellAt(grid, 0, 0).ch, "┌");
  assert.equal(cellAt(grid, 9, 5).ch, "┘");
  drawBox(grid, 0, 0, 10, 6, { title: "Test", bg: "@raised.max", borderFg: "@accent" });
  assert.equal(cellAt(grid, 0, 0).ch, "┌");
  assert.equal(gridToLines(grid)[0].includes(" Test "), true);
  drawText(grid, 9, 3, "OVERFLOW", { fg: "@text" });
  assert.equal(cellAt(grid, 9, 3).ch, "O");
  assert.equal(gridToLines(grid).length, 6);
  assert.equal(gridToLines(grid).every((line) => line.length === 10), true);
});

test("applyPalette resolves @tokens and dotted keys, leaves literal hex alone", () => {
  const grid = makeGrid(3, 1);
  setChar(grid, 0, 0, "a", { fg: "@error", bg: "@raised.max" });
  setChar(grid, 1, 0, "b", { fg: "warning", bg: "#123456" });
  setChar(grid, 2, 0, "c", { fg: "@unknown.token" });
  assert.equal(resolveColor("@accent.400"), "#7699fe");
  applyPalette(grid);
  assert.equal(cellAt(grid, 0, 0).fg, "#ef6c6c");
  assert.equal(cellAt(grid, 0, 0).bg, "#303030");
  assert.equal(cellAt(grid, 1, 0).fg, "#f5a742");
  assert.equal(cellAt(grid, 1, 0).bg, "#123456");
  assert.equal(cellAt(grid, 2, 0).fg, null);
});

test("cloneGrid / gridsEqual compare every cell field", () => {
  const grid = makeGrid(2, 2);
  setChar(grid, 0, 0, "A", { fg: "@text", bold: true });
  const copy = cloneGrid(grid);
  assert.deepEqual(copy, grid);
  assert.equal(gridsEqual(grid, copy), true);
  copy.cells[0].bold = false;
  assert.equal(gridsEqual(grid, copy), false);
  assert.equal(gridsEqual(grid, makeGrid(3, 2)), false);
});

// ── layout.js ────────────────────────────────────────────────────────────────

test("computeLayout stacks all six row regions within the frame", () => {
  const layout = computeLayout({ width: 100, height: 30 });
  assert.equal(layout.tabStrip.h, 1);
  assert.equal(layout.composer.h, 1);
  assert.equal(layout.metadata.h, 1);
  assert.equal(layout.decoration.h, 1);
  assert.equal(layout.footer.h, 1);
  assert.equal(layout.transcriptHeight, 25);
  assert.equal(
    layout.tabStrip.h + layout.transcript.h + layout.composer.h +
      layout.metadata.h + layout.decoration.h + layout.footer.h,
    30,
  );
  assert.equal(layout.transcript.y, 1);
  assert.equal(layout.composer.y, 26);
  assert.equal(layout.metadata.y, 27);
  assert.equal(layout.decoration.y, 28);
  assert.equal(layout.footer.y, 29);
});

test("computeLayout honors width breakpoints 44, 80, 106 and 108", () => {
  assert.equal(computeLayout({ width: 43, height: 20 }).metadata, null);
  assert.equal(computeLayout({ width: 43, height: 20 }).footerHints, false);
  assert.equal(computeLayout({ width: 44, height: 20 }).metadata.h, 1);
  assert.equal(computeLayout({ width: 79, height: 20 }).footerHints, false);
  assert.equal(computeLayout({ width: 80, height: 20 }).footerHints, true);
  assert.equal(computeLayout({ width: 105, height: 20 }).railWidth, 0);
  const wide = computeLayout({ width: 106, height: 20 });
  assert.equal(wide.railWidth, 42);
  assert.equal(wide.rail.w, 42);
  assert.equal(wide.contentWidth, 64);
  assert.equal(wide.transcript.x, 42);
  assert.equal(computeLayout({ width: 108, height: 20 }).canSplit, true);
  assert.equal(computeLayout({ width: 107, height: 20 }).canSplit, false);
  assert.equal(LAYOUT_CONSTANTS.RAIL_MIN_WIDTH, 42 + 64);
});

test("computeLayout derives composer height from rows and clamps to H/3", () => {
  const four = computeLayout({ width: 100, height: 30, composer: { rows: 4 } });
  assert.equal(four.composerRows, 4);
  assert.equal(four.transcriptHeight, 22);
  assert.equal(four.maxComposerRows, 10);
  const huge = computeLayout({ width: 100, height: 30, composer: { rows: 99 } });
  assert.equal(huge.composerRows, 10);
  const tiny = computeLayout({ width: 100, height: 3 });
  assert.ok(tiny.composerRows >= 1);
  assert.equal(tiny.transcriptHeight, 0);
});

test("REGIONS exposes every ADR region id", () => {
  assert.equal(REGIONS.TAB_STRIP, "tab-strip");
  assert.equal(REGIONS.TRANSCRIPT, "transcript");
  assert.equal(REGIONS.COMPOSER, "composer");
  assert.equal(REGIONS.METADATA, "metadata");
  assert.equal(REGIONS.BOTTOM_DECORATION, "bottom-decoration");
  assert.equal(REGIONS.FOOTER, "footer");
  assert.equal(REGIONS.VERTICAL_TAB_RAIL, "vertical-tab-rail");
});

// ── keybinds.js ──────────────────────────────────────────────────────────────

test("every exact ADR §1 binding resolves to its action", () => {
  const cases = [
    ["ctrl+x", "leader"],
    ["enter", "submit"],
    ["ctrl+x enter", "queue"],
    ["shift+enter", "newline"],
    ["ctrl+enter", "newline"],
    ["alt+enter", "newline"],
    ["ctrl+j", "newline"],
    ["esc", "interrupt"],
    ["ctrl+c", "clearOrDoubleExit"],
    ["ctrl+p", "commandPalette"],
    ["ctrl+o", "recentProjects"],
    ["ctrl+x n", "newSession"],
    ["ctrl+x l", "sessionList"],
    ["ctrl+tab", "nextTab"],
    ["ctrl+x m", "modelSelector"],
    ["f2", "agentSelector"],
    ["ctrl+t", "variantSelector"],
    ["d", "diffSource"],
    ["b", "diffTree"],
    ["v", "diffViewMode"],
    ["f", "diffFullscreen"],
    ["m", "diffReviewed"],
    ["[", "prevHunk"],
    ["]", "nextHunk"],
    ["n", "nextFile"],
    ["p", "prevFile"],
    ["?", "diffHelp"],
    ["ctrl+x b", "sidebarToggle"],
    ["t", "terminal"],
    ["ctrl+x f", "find"],
    ["ctrl+r", "renameSession"],
    ["ctrl+d", "deleteSession"],
    ["ctrl+f", "pinSession"],
    ["ctrl+x c", "compact"],
    ["ctrl+x u", "undo"],
    ["ctrl+x r", "redo"],
    ["!", "shellMode"],
    ["ctrl+x e", "editor"],
    ["@", "context"],
    ["ctrl+x i", "images"],
    ["mod+shift+a", "autoaccept"],
  ];
  for (const [seq, action] of cases) {
    assert.equal(resolveKey(seq), action, `resolveKey(${seq})`);
  }
  assert.ok(Object.keys(KEYBINDS).length >= 40);
});

test("leader detection covers exact chord, arrays and compact spellings", () => {
  assert.equal(LEADER, "ctrl+x");
  assert.equal(isLeader("ctrl+x"), true);
  assert.equal(isLeader("ctrl+x m"), false);
  assert.equal(isLeaderSequence("ctrl+x m"), true);
  assert.equal(isLeaderSequence(["ctrl", "x"]), true);
  assert.equal(normalizeKey(["ctrl", "x", "m"]), "ctrl+x m");
  assert.equal(normalizeKey(["ctrl+x", "m"]), "ctrl+x m");
  assert.equal(normalizeKey("ctrl+x+m"), "ctrl+x m");
  assert.equal(normalizeKey("CTRL+X M"), "ctrl+x m");
  assert.equal(resolveKey(["ctrl", "x", "m"]), "modelSelector");
  assert.equal(resolveKey("ctrl+x+m"), "modelSelector");
  assert.equal(resolveKey({ key: "p", ctrl: true }), "commandPalette");
});

test("key aliases and context overrides behave deterministically", () => {
  assert.equal(normalizeKey("escape"), "esc");
  assert.equal(resolveKey("escape"), "interrupt");
  assert.equal(resolveKey("return"), "submit");
  assert.equal(resolveKey("ctrl+f"), "pinSession");
  assert.equal(resolveKey("ctrl+f", "permission"), "fullscreen");
  assert.equal(resolveKey("esc", "permission"), "reject");
  assert.equal(resolveKey("enter", "permission"), "select");
  assert.equal(resolveKey("enter", "reject"), "confirmReject");
  assert.equal(resolveKey("ctrl+z"), null);
  assert.equal(resolveKey(""), null);
  assert.equal(CONTEXT_KEYBINDS.permission.left, "prevOption");
  assert.equal(ACTION_TO_KEY.modelSelector, "ctrl+x m");
});

// ── screens.js ───────────────────────────────────────────────────────────────

test("SCREEN_REGISTRY is exactly the 25 ADR §3 screens", () => {
  assert.equal(SCREEN_REGISTRY.length, 25);
  assert.deepEqual(SCREEN_FILENAMES, ADR_FILENAMES);
  assert.deepEqual(SCREEN_IDS, Array.from({ length: 25 }, (_, i) => `tui-${String(i + 1).padStart(2, "0")}`));
  for (const screen of SCREEN_REGISTRY) {
    assert.equal(typeof screen.render, "function", screen.id);
    assert.ok(screen.title.length > 3, screen.id);
    assert.ok(screen.state.length > 2, screen.id);
    assert.equal(screen.filename, `${screen.slug}.png`);
  }
  assert.equal(getScreen("tui-08"), getScreen("tui-08-model-selector"));
  assert.equal(getScreen("tui-08-model-selector.png"), getScreen("tui-08"));
  assert.equal(getScreen("does-not-exist"), null);
  assert.equal(Object.keys(screenMap()).length, 25);
});

test("all 25 screens render non-empty, distinct, dimension-exact frames", () => {
  const frames = renderAllScreens({ width: 100, height: 30 });
  assert.equal(frames.length, 25);
  const texts = new Set();
  for (const frame of frames) {
    assert.equal(frame.lines.length, 30, frame.meta.id);
    assert.ok(frame.lines.every((line) => line.length === 100), frame.meta.id);
    const text = frame.lines.join("\n");
    assert.ok(text.trim().length > 100, `${frame.meta.id} is empty`);
    assert.equal(/screen here|placeholder|TODO_FILL/i.test(text), false, frame.meta.id);
    assert.equal(texts.has(text), false, `duplicate frame for ${frame.meta.id}`);
    texts.add(text);
  }
  assert.equal(texts.size, 25);
});

test("distinct ADR states draw their recognizable labels", () => {
  const expect = {
    "tui-06": ["Permission required", "Allow once", "Always allow", "Reject", "ctrl+f fullscreen"],
    "tui-07": ["Reject permission", "Rejection reason", "Confirm", "Cancel"],
    "tui-08": ["Favorites", "Recent", "Free", "Claude Opus 5.5"],
    "tui-09": ["build", "plan", "explore", "general", "abliterate"],
    "tui-10": ["session.new", "theme.set", "ctrl+p commands"],
    "tui-11": ["Today", "Yesterday", "ctrl+d delete", "ctrl+r rename"],
    "tui-13": ["Session changes", "Committed", "Uncommitted", "Last turn", "b tree"],
    "tui-14": ["Split", "OLD", "NEW", "v unified"],
    "tui-15": ["Unified", "@@", "v split"],
    "tui-16": ["stealthcode", "opencode", "ollie", "default"],
    "tui-17": ["Effective Permissions", "Admin unlock", "requires newer base"],
    "tui-19": ["src/tui/cells.js", "src/tui/layout.js", "@ files"],
    "tui-21": ["Context", "MCP", "Todos", "████████"],
    "tui-22": ["sessions", "cyber", "abliterate"],
    "tui-25": ["terminal", "node --test", "session"],
  };
  for (const [id, needles] of Object.entries(expect)) {
    const text = renderScreen(id, { width: 100, height: 30 }).lines.join("\n");
    for (const needle of needles) {
      assert.ok(text.includes(needle), `${id} missing "${needle}"`);
    }
  }
});

// ── render.js ────────────────────────────────────────────────────────────────

test("renderScreen returns exact dimensions, metadata and an ANSI variant", () => {
  const frame = renderScreen("tui-06", { width: 100, height: 30 });
  assert.equal(frame.meta.id, "tui-06");
  assert.equal(frame.meta.filename, "tui-06-permission-allow-once.png");
  assert.equal(frame.meta.state, "permission");
  assert.equal(frame.meta.theme, "stealthcode");
  assert.equal(frame.meta.variant, "dark");
  assert.equal(frame.meta.width, 100);
  assert.equal(frame.meta.height, 30);
  assert.equal(frame.meta.chars, 3000);
  assert.equal(frame.meta.transcriptHeight ? 30 - frame.meta.transcriptHeight > 0 : true, true);
  assert.equal(frame.lines.length, frame.ansi.length);
  assert.equal(frame.lines.every((l) => l.length === 100 && !l.includes("\x1b")), true);
  assert.equal(frame.ansi.every((l) => l.includes("\x1b[")), true);
  const onlyAnsi = renderScreenAnsi("tui-06", { width: 100, height: 30 });
  assert.deepEqual(onlyAnsi.lines, frame.ansi);
  assert.deepEqual(onlyAnsi.meta, frame.meta);
});

test("renderScreen is deterministic across repeated calls and screen order", () => {
  const a = renderScreen("tui-14", { width: 120, height: 36, theme: "opencode" });
  const b = renderScreen("tui-14", { width: 120, height: 36, theme: "opencode" });
  assert.deepEqual(a, b);
  renderAllScreens({ width: 90, height: 24 });
  const c = renderScreen("tui-14", { width: 120, height: 36, theme: "opencode" });
  assert.deepEqual(a, c);
});

test("all three injected themes load from design/themes and render", () => {
  const previous = getThemeLoader();
  const seen = [];
  setThemeLoader((path) => {
    seen.push(path);
    const id = path.split("/").pop().replace(".json", "");
    return JSON.parse(readFileSync(new URL(`../../design/themes/${id}.json`, import.meta.url), "utf8"));
  });
  try {
    assert.deepEqual(THEME_IDS, ["stealthcode", "opencode", "ollie"]);
    assert.equal(THEMES_DIR, "design/themes");
    assert.equal(themePath("ollie"), "design/themes/ollie.json");
    const frames = THEME_IDS.map((theme) => renderScreen("tui-01", { width: 100, height: 30, theme }));
    assert.equal(frames.length, 3);
    assert.deepEqual(seen, [
      "design/themes/stealthcode.json",
      "design/themes/opencode.json",
      "design/themes/ollie.json",
    ]);
    assert.deepEqual(frames.map((f) => f.meta.paletteSource), [
      "injected-loader", "injected-loader", "injected-loader",
    ]);
    for (const frame of frames) {
      assert.equal(frame.lines.length, 30);
      assert.ok(frame.lines.every((line) => line.length === 100));
    }
    assert.equal(
      resolveThemePalette("opencode", "dark").palette["background.base"],
      "#080808",
      "injected opencode.json equals the ADR palette",
    );
    assert.equal(
      resolveThemePalette("stealthcode", "dark").palette["background.base"],
      "#0C0C0C",
    );
    assert.equal(
      resolveThemePalette("ollie", "dark").palette["background.base"],
      "#0a0a0a",
    );
    assert.throws(() => resolveThemePalette("opencode-classic"), /2\.1\.2/);
  } finally {
    setThemeLoader(previous);
  }
});

test("built-in theme fallback works without an injected loader", () => {
  setThemeLoader(null);
  assert.equal(getThemeLoader(), null);
  const frame = renderScreen("tui-01", { width: 100, height: 30, theme: "ollie" });
  assert.equal(frame.meta.paletteSource, "built-in");
  assert.equal(frame.lines.length, 30);
  assert.equal(BUILTIN_THEMES.stealthcode.variants.dark.link, "#6B8FFF");
  assert.throws(() => setThemeLoader("nope"), TypeError);
});

test("hexToAnsi256 maps palette hex to the 16–231 cube/grayscale range", () => {
  assert.equal(hexToAnsi256("#000000"), 16);
  assert.equal(hexToAnsi256("#ffffff"), 231);
  assert.equal(hexToAnsi256("#080808"), 232);
  const accent = hexToAnsi256("#7699fe");
  assert.ok(Number.isInteger(accent) && accent >= 16 && accent <= 231);
  assert.equal(hexToAnsi256("#12345"), null);
});

test("tiny frames and custom composer/tabs options stay dimension-exact", () => {
  const tiny = renderScreen("tui-25", { width: 8, height: 5 });
  assert.equal(tiny.lines.length, 5);
  assert.ok(tiny.lines.every((line) => line.length === 8));
  const custom = renderScreen("tui-03", {
    width: 110, height: 34, tabs: ["a", "b", "c", "d"], composer: { rows: 5 },
  });
  assert.equal(custom.lines.length, 34);
  assert.equal(custom.meta.layout.composerRows, 5);
  assert.equal(custom.meta.layout.railWidth, 42);
  assert.equal(custom.meta.layout.footerHints, true);
});

test("unknown screen ids fail loudly", () => {
  assert.throws(() => renderScreen("tui-99"), /unknown screen/);
});
