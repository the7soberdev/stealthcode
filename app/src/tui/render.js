/**
 * ADR-0007 §1 / §12.4.4 — deterministic frame renderer for the 25 TUI screens.
 *
 * renderScreen() returns ANSI-free plain-text lines plus a 256-color ANSI
 * variant and metadata. The theme is selected from the local three-theme
 * registry (stealthcode / opencode / ollie) and loaded through an injected
 * loader: setThemeLoader((path) => themeObject). With no loader installed the
 * built-in copies of design/themes/*.json are used. No packages, no fs, no
 * network, no timestamps — repeated calls with the same inputs are identical.
 */

import { PALETTE, makeGrid, applyPalette, gridToLines } from "./cells.js";
import { computeLayout } from "./layout.js";
import { getScreen, SCREEN_REGISTRY } from "./screens.js";

export const THEME_IDS = Object.freeze(["stealthcode", "opencode", "ollie"]);
export const THEMES_DIR = "design/themes";
export const DEFAULT_THEME = "stealthcode";
export const DEFAULT_VARIANT = "dark";

/** Built-in copies of design/themes/*.json, used when no loader is injected. */
export const BUILTIN_THEMES = Object.freeze({
  stealthcode: Object.freeze({
    id: "stealthcode",
    name: "StealthCode greyscale",
    variants: Object.freeze({
      dark: Object.freeze({
        page: "#0C0C0C", panels: "#161616", subtle: "#1A1A1A", chips: "#242424",
        borders: "#2E2E2E", strong: "#4B4B4B", muted: "#8F8F8F", body: "#AEAEAE",
        headings: "#FAFAFA", link: "#6B8FFF",
      }),
      light: Object.freeze({
        page: "#FBFBFB", panels: "#FFFFFF", subtle: "#F5F5F5", chips: "#EEEEEE",
        borders: "#E0E0E0", strong: "#D2D2D2", muted: "#6B6B6B", body: "#5C5C5C",
        headings: "#161616", link: "#3B5CF6",
      }),
    }),
  }),
  opencode: Object.freeze({
    id: "opencode",
    name: "OpenCode v2 dark",
    variants: Object.freeze({
      dark: Object.freeze({
        background: Object.freeze({ base: "#080808" }),
        raised: Object.freeze({ base: "#141414", high: "#202020", max: "#303030" }),
        text: Object.freeze({ base: "#ffffff", muted: "#808080" }),
        border: Object.freeze({ base: "#484848", scrollbar: "#606060" }),
        accent: Object.freeze({ "400": "#7699fe", "500": "#426097", "600": "#23344b" }),
        status: Object.freeze({ error: "#ef6c6c", warning: "#f5a742", success: "#9ee77a", info: "#7699fe" }),
        diff: Object.freeze({
          add: Object.freeze({ text: "#4fd6be", fill: "#20303b", gutter: "#1b2b34" }),
          removed: Object.freeze({ text: "#c53b53", fill: "#37222c", gutter: "#2d1f26" }),
          context_hunk: "#828bb8", line_numbers: "#8f8f8f",
        }),
      }),
      light: Object.freeze({
        background: Object.freeze({ base: "#ffffff" }),
        raised: Object.freeze({ base: "#f2f2f2" }),
        text: Object.freeze({ base: "#101010" }),
        border: Object.freeze({ base: "#b8b8b8" }),
      }),
    }),
  }),
  ollie: Object.freeze({
    id: "ollie",
    name: "Ollie Code (near-black blue)",
    variants: Object.freeze({
      dark: Object.freeze({
        bg_base: "#0a0a0a", bg_surface: "#141414", bg_input: "#1e1e1e",
        border_base: "#2a2a2a", border_accent: "#5c8ed9",
        text_base: "#e5e5e5", text_muted: "#a0a0a0", text_subtle: "#606060",
        primary: "#5c8ed9", success: "#6fbf73", warning: "#d9a85c",
        error: "#d96b6b", info: "#5cb8d9",
        diff: Object.freeze({ add: "#22c55e", delete: "#ef4444" }),
      }),
      light: Object.freeze({
        bg_base: "#f5f5f5", bg_surface: "#ffffff", text_base: "#171717", primary: "#2563eb",
      }),
    }),
  }),
});

let themeLoader = null;

/** Inject a synchronous theme loader. It receives design/themes/<id>.json. */
export function setThemeLoader(fn) {
  if (fn !== null && typeof fn !== "function") {
    throw new TypeError("[render] theme loader must be a function or null");
  }
  themeLoader = fn;
  return fn;
}

export function getThemeLoader() {
  return themeLoader;
}

export function themePath(id) {
  return `${THEMES_DIR}/${id}.json`;
}

function isPromise(value) {
  return !!value && typeof value === "object" && typeof value.then === "function";
}

function validateThemeId(id) {
  const key = String(id ?? "");
  if (/classic/i.test(key)) {
    throw new Error(`[render] theme "${key}" is unavailable on the pinned 2.1.2 base (ADR §12.1)`);
  }
  if (!THEME_IDS.includes(key)) {
    throw new Error(`[render] unknown theme "${key}". Supported: ${THEME_IDS.join(", ")}`);
  }
  return key;
}

function loadThemeData(id) {
  const key = validateThemeId(id);
  if (themeLoader) {
    const data = themeLoader(themePath(key));
    if (isPromise(data)) {
      throw new TypeError("[render] theme loader must return a theme object synchronously");
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error(`[render] theme loader returned a non-object for "${key}"`);
    }
    return { data, source: "injected-loader" };
  }
  return { data: BUILTIN_THEMES[key], source: "built-in" };
}

/** Recursively flatten a theme variant into dotted token keys. */
function flattenTokens(obj, prefix = "", out = {}) {
  for (const [key, value] of Object.entries(obj)) {
    if (key.startsWith("_") || value === null || value === undefined) continue;
    if (typeof value === "object" && !Array.isArray(value)) {
      flattenTokens(value, prefix ? `${prefix}.${key}` : key, out);
    } else if (typeof value === "string") {
      out[prefix ? `${prefix}.${key}` : key] = value;
    }
  }
  return out;
}

function mapStealth(v) {
  const m = {
    background: v.page, backgroundBase: v.page,
    "background.base": v.page,
    raised: v.panels, "raised.base": v.panels, "raised.high": v.subtle, "raised.max": v.chips,
    text: v.headings, "text.base": v.headings, muted: v.body, "text.muted": v.body,
    border: v.borders, "border.base": v.borders, scrollbar: v.strong, "border.scrollbar": v.strong,
    accent: v.link, "accent.400": v.link, "accent.500": v.muted, "accent.600": v.chips,
    accent400: v.link, accent500: v.muted, accent600: v.chips,
    error: v.strong, warning: v.body, success: v.muted, info: v.link,
    "status.error": v.strong, "status.warning": v.body, "status.success": v.muted, "status.info": v.link,
    "diff.add.text": v.link, "diff.add.fill": v.subtle, "diff.add.gutter": v.panels,
    "diff.removed.text": v.strong, "diff.removed.fill": v.chips, "diff.removed.gutter": v.subtle,
    "diff.context_hunk": v.body, "diff.line_numbers": v.muted,
    "syntax.comment": v.muted, "syntax.keyword": v.link, "syntax.function": v.body,
    "syntax.variable": v.strong, "syntax.string": v.muted, "syntax.number": v.body,
    "syntax.type": v.headings, "syntax.operator": v.muted, "syntax.punctuation": v.headings,
    "markdown.heading": v.link, "markdown.link": v.link,
    "markdown.link_text": v.body, "markdown.code": v.headings,
  };
  return m;
}

function mapOllie(v) {
  const diff = v.diff ?? {};
  return {
    background: v.bg_base, backgroundBase: v.bg_base, "background.base": v.bg_base,
    raised: v.bg_surface, "raised.base": v.bg_surface, "raised.high": v.bg_input, "raised.max": v.bg_input,
    text: v.text_base, "text.base": v.text_base, muted: v.text_muted, "text.muted": v.text_muted,
    border: v.border_base, "border.base": v.border_base,
    scrollbar: v.text_subtle, "border.scrollbar": v.text_subtle,
    accent: v.primary, "accent.400": v.border_accent, "accent.500": v.primary, "accent.600": v.bg_input,
    accent400: v.border_accent, accent500: v.primary, accent600: v.bg_input,
    error: v.error, warning: v.warning, success: v.success, info: v.info,
    "status.error": v.error, "status.warning": v.warning, "status.success": v.success, "status.info": v.info,
    "diff.add.text": diff.add, "diff.add.fill": v.bg_surface, "diff.add.gutter": v.bg_input,
    "diff.removed.text": diff.delete, "diff.removed.fill": v.bg_input, "diff.removed.gutter": v.bg_surface,
    "diff.context_hunk": v.text_muted, "diff.line_numbers": v.text_subtle,
    "syntax.comment": v.text_subtle, "syntax.keyword": v.border_accent,
    "syntax.function": v.info, "syntax.variable": v.error, "syntax.string": v.success,
    "syntax.number": v.warning, "syntax.type": v.text_base,
    "syntax.operator": v.info, "syntax.punctuation": v.text_base,
    "markdown.heading": v.border_accent, "markdown.link": v.info,
    "markdown.link_text": v.success, "markdown.code": v.text_base,
  };
}

/** Build the flat palette used by cells for a given theme + variant. */
export function resolveThemePalette(id, variant = DEFAULT_VARIANT) {
  const key = validateThemeId(id);
  const { data, source } = loadThemeData(key);
  const v = (data.variants && (data.variants[variant] ?? data.variants.dark)) ?? data;
  let mapped;
  if (key === "opencode") mapped = flattenTokens(v);
  else if (key === "stealthcode") mapped = mapStealth(v);
  else mapped = mapOllie(v);
  const defined = Object.fromEntries(Object.entries(mapped).filter(([, value]) => value !== undefined));
  const palette = Object.freeze({ ...PALETTE, ...defined });
  return { palette, source, themeId: key, variant: data.variants && data.variants[variant] ? variant : DEFAULT_VARIANT };
}

const ANSI_LEVELS = [0, 95, 135, 175, 215, 255];

function nearestLevel(value) {
  let best = 0;
  let distance = Infinity;
  for (let i = 0; i < ANSI_LEVELS.length; i += 1) {
    const d = Math.abs(value - ANSI_LEVELS[i]);
    if (d < distance) {
      distance = d;
      best = i;
    }
  }
  return best;
}

/** Hex → nearest xterm-256 color index. Returns null for non-hex input. */
export function hexToAnsi256(hex) {
  if (typeof hex !== "string") return null;
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = parseInt(match[1], 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  if (r === g && g === b) {
    if (r < 8) return 16;
    if (r > 248) return 231;
    return 232 + Math.round((r - 8) / 10);
  }
  return 16 + 36 * nearestLevel(r) + 6 * nearestLevel(g) + nearestLevel(b);
}

/** Colorize a grid's cells into 256-color ANSI lines (deterministic). */
export function colorizeGrid(grid) {
  const lines = [];
  for (let y = 0; y < grid.height; y += 1) {
    let line = "";
    let curFg = null;
    let curBg = null;
    let curBold = false;
    for (let x = 0; x < grid.width; x += 1) {
      const cell = grid.cells[y * grid.width + x];
      if (cell.fg !== curFg) {
        const code = cell.fg ? hexToAnsi256(cell.fg) : null;
        line += code === null ? "\x1b[39m" : `\x1b[38;5;${code}m`;
        curFg = cell.fg;
      }
      if (cell.bg !== curBg) {
        const code = cell.bg ? hexToAnsi256(cell.bg) : null;
        line += code === null ? "\x1b[49m" : `\x1b[48;5;${code}m`;
        curBg = cell.bg;
      }
      if (cell.bold !== curBold) {
        line += cell.bold ? "\x1b[1m" : "\x1b[22m";
        curBold = cell.bold;
      }
      line += cell.ch;
    }
    lines.push(`${line}\x1b[0m`);
  }
  return lines;
}

/**
 * Render a screen to deterministic plain-text lines plus metadata and ANSI.
 * @param {string} id screen id, slug, or filename (tui-01 … tui-25)
 * @param {object} [opts] { width, height, theme, variant, tabs, composer }
 */
export function renderScreen(id, opts = {}) {
  const screen = getScreen(id);
  if (!screen) {
    throw new Error(`[render] unknown screen "${id}". Expected one of ${SCREEN_REGISTRY.map((s) => s.id).join(", ")}`);
  }
  const width = Math.max(1, Math.floor(Number(opts.width ?? 100)) || 1);
  const height = Math.max(1, Math.floor(Number(opts.height ?? 30)) || 1);
  const theme = THEME_IDS.includes(opts.theme) ? opts.theme : DEFAULT_THEME;
  const variant = typeof opts.variant === "string" ? opts.variant : DEFAULT_VARIANT;
  const tabs = Array.isArray(opts.tabs) ? opts.tabs : ["build", "review", "cyber"];
  const composer = opts.composer && typeof opts.composer === "object" ? opts.composer : {};

  const layout = computeLayout({ width, height, tabs, composer });
  const { palette, source, variant: resolvedVariant } = resolveThemePalette(theme, variant);
  const grid = makeGrid(width, height);
  const ctx = { grid, layout, palette, theme, variant: resolvedVariant, width, height, screen, tabs, composer };
  screen.render(ctx);
  applyPalette(grid, palette);

  const lines = gridToLines(grid);
  const ansi = colorizeGrid(grid);
  const meta = Object.freeze({
    id: screen.id,
    slug: screen.slug,
    filename: screen.filename,
    title: screen.title,
    state: screen.state,
    theme,
    variant: resolvedVariant,
    paletteSource: source,
    width,
    height,
    columns: width,
    rows: height,
    chars: width * height,
    layout: Object.freeze({
      tabStripHeight: layout.tabStrip.h,
      transcriptHeight: layout.transcriptHeight,
      composerRows: layout.composerRows,
      metadataVisible: layout.metadataVisible,
      footerHints: layout.footerHints,
      railWidth: layout.railWidth,
      canSplit: layout.canSplit,
      padding: layout.padding,
    }),
  });
  return { lines, meta, ansi };
}

/** ANSI-only convenience wrapper around renderScreen(). */
export function renderScreenAnsi(id, opts = {}) {
  const result = renderScreen(id, opts);
  return { lines: result.ansi, meta: result.meta };
}

/** Render all 25 screens with identical options; ids stay in ADR §3 order. */
export function renderAllScreens(opts = {}) {
  return SCREEN_REGISTRY.map((screen) => renderScreen(screen.id, opts));
}
