#!/usr/bin/env node
/**
 * ADR-0007 §3 — self-contained HTML preview page generator.
 *
 * Reads docs/screenshots/INDEX.md, renders each of the 52 named states into a
 * fixed 1920x1080 HTML page, and writes scripts/capture/PAGES.json. No deps,
 * no binaries, no external assets — every page is inline CSS + text only.
 *
 * Run from anywhere: node scripts/capture/generate-pages.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { renderScreen, setThemeLoader } from "../../app/src/tui/render.js";
import { renderShell } from "../../app/src/desktop/render.js";
import {
  createInitialState,
  COMPOSER_MODES,
  REVIEW_MODES,
  SESSION_STATUS,
} from "../../app/src/desktop/viewmodel.js";
import * as ollie from "../../app/src/ollie/shell.js";
import { getTheme } from "../../app/src/ollie/themes.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const INDEX_FILE = path.join(ROOT, "docs/screenshots/INDEX.md");
const THEMES_DIR = path.join(ROOT, "design/themes");
const PAGES_DIR = path.join(HERE, "pages");
const PAGES_JSON = path.join(HERE, "PAGES.json");

const WIDTH = 1920;
const HEIGHT = 1080;

/* ── palette sources (exact ADR-0007 values, read from design/themes) ─────── */

function themeJson(id) {
  return JSON.parse(fs.readFileSync(path.join(THEMES_DIR, `${id}.json`), "utf8"));
}

const OPENCODE = themeJson("opencode");
const STEALTH = themeJson("stealthcode");
const OLLIE = themeJson("ollie");

const OC_DARK = OPENCODE.variants.dark;
const SC_DARK = STEALTH.variants.dark;
const OL_DARK = OLLIE.variants.dark;

const OC_BG = OC_DARK.background.base; // #080808
const OC_FG = OC_DARK.text.base; // #ffffff

/* The TUI renderer's injected loader resolves design/themes/<id>.json itself. */
setThemeLoader((themePath) => {
  const id = path.basename(String(themePath), ".json");
  return themeJson(id);
});

/* ── small text helpers ───────────────────────────────────────────────────── */

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Strip ANSI CSI/OSC/escape sequences without touching cell alignment. */
function stripAnsi(value) {
  return String(value ?? "")
    .replace(/\x1B\][^\x07\x1B]*(?:\x07|\x1B\\)/g, "")
    .replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/\x1B[@-Z\\-_]/g, "");
}

/** Parse every filename row from INDEX.md, keeping the table's own metadata. */
function parseIndex() {
  const text = fs.readFileSync(INDEX_FILE, "utf8");
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^\|\s*`([^`]+\.png)`\s*\|(.*)$/.exec(line);
    if (!match) continue;
    const cells = match[2].split("|").map((cell) => cell.trim());
    const command = cells[2] ?? "";
    const state = /state=([a-z0-9-]+)/i.exec(command)?.[1] ?? "default";
    rows.push({
      filename: match[1],
      label: cells[0] ?? "",
      theme: cells[1] ?? "opencode",
      command,
      state,
    });
  }
  return rows;
}

function categoryOf(filename) {
  if (filename.startsWith("tui-")) return "tui";
  if (filename.startsWith("app-") || filename.startsWith("mobile-")) return "desktop";
  if (filename.startsWith("ollie_")) return "ollie";
  if (filename.startsWith("stealth-")) return "stealth";
  throw new Error(`[capture] uncategorized filename: ${filename}`);
}

/* ── shared page shell ────────────────────────────────────────────────────── */

function htmlPage({ filename, state, theme, source, category, body, extraStyle = "" }) {
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=1920, initial-scale=1">',
    `<title>${esc(filename)} — ${esc(state)}</title>`,
    "<style>",
    ":root { color-scheme: dark; }",
    "*, *::before, *::after { box-sizing: border-box; }",
    `html, body { margin:0; padding:0; width:${WIDTH}px; height:${HEIGHT}px; overflow:hidden; background:${OC_BG}; }`,
    `.viewport { position:relative; width:${WIDTH}px; height:${HEIGHT}px; overflow:hidden; background:${OC_BG}; }`,
    ".caption { position:absolute; top:0; left:0; width:1920px; height:56px; display:flex; align-items:center; gap:18px; padding:0 28px; background:#141414; border-bottom:1px solid #2e2e2e; color:#ffffff; font:600 20px/1 'OpenMono', ui-monospace, monospace; z-index:30; }",
    ".caption__file { color:#ffffff; white-space:nowrap; }",
    ".caption__tag { color:#808080; font-size:13px; font-weight:400; text-transform:uppercase; letter-spacing:.08em; white-space:nowrap; }",
    ".caption__meta { margin-left:auto; color:#808080; font-size:13px; font-weight:400; white-space:nowrap; }",
    ".stage { position:absolute; top:56px; left:0; width:1920px; height:1024px; display:flex; align-items:center; justify-content:center; overflow:hidden; }",
    extraStyle,
    "</style>",
    "</head>",
    "<body>",
    '<div class="viewport">',
    `<div class="caption"><span class="caption__file">${esc(filename)}</span>` +
      `<span class="caption__tag">${esc(category)} · ${esc(theme)} · ${esc(state)}</span>` +
      `<span class="caption__meta">ADR-0007 §3 · 1920×1080 · ${esc(source)}</span></div>`,
    `<div class="stage">${body}</div>`,
    "</div>",
    "</body>",
    "</html>",
    "",
  ].join("\n");
}

/* ── 25 TUI frames — real renderScreen(), injected theme loader ──────────── */

function tuiPage(row) {
  const rendered = renderScreen(row.filename, { width: 100, height: 30, theme: "opencode" });
  const preLines = rendered.lines
    .map((line) => {
      const clean = stripAnsi(line);
      return `<pre class="tui-line" style="background:${OC_BG};color:${OC_FG}">${esc(clean) || " "}</pre>`;
    })
    .join("\n");
  const body = `<div class="tui-frame" style="background:${OC_BG};color:${OC_FG}">${preLines}</div>`;
  return htmlPage({
    filename: row.filename,
    state: row.state,
    theme: "opencode",
    source: "app/src/tui/render.js",
    category: "tui",
    body,
    extraStyle: [
      ".tui-frame { padding:14px 18px; border:1px solid #484848; box-shadow:0 18px 60px rgba(0,0,0,.6); }",
      ".tui-line { margin:0; font:440 16px/20px 'OpenMono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space:pre; tab-size:1; letter-spacing:0; }",
    ].join("\n"),
  });
}

/* ── 9 desktop + 1 mobile frames — real renderShell() demo states ────────── */

function desktopState(filename) {
  const base = createInitialState();
  switch (filename) {
    case "app-01-new-session.png":
      return createInitialState({
        messages: [],
        review: { ...base.review, files: [] },
        header: { title: "New session", status: SESSION_STATUS.IDLE, statusLabel: "Idle" },
        composer: { ...base.composer, text: "" },
      });
    case "app-02-session-review-split.png":
      return createInitialState({ review: { ...base.review, viewMode: REVIEW_MODES.SPLIT } });
    case "app-03-review-inline-comment.png":
      return createInitialState({
        messages: [
          ...base.messages,
          {
            kind: "status",
            state: "done",
            text: "Inline comment saved on src/desktop/render.js:118 — align card with composer",
          },
        ],
        review: { ...base.review, viewMode: REVIEW_MODES.SPLIT },
      });
    case "app-04-browser-pane.png":
      return createInitialState({
        messages: [
          ...base.messages,
          { kind: "status", state: "error", text: "Browser v2 requires newer base (2.4) — stub shown" },
        ],
      });
    case "app-05-add-menu-open.png":
      return createInitialState({
        composer: { ...base.composer, text: "" },
        header: { title: "New session", status: SESSION_STATUS.IDLE, statusLabel: "Idle" },
      });
    case "app-06-model-dropdown.png":
      return createInitialState({
        composer: { ...base.composer, model: "Claude Opus 5.5" },
      });
    case "app-07-question-dock.png":
      return createInitialState({
        header: { title: "Clarify the diff scope", status: SESSION_STATUS.QUESTION, statusLabel: "Needs input" },
        messages: [
          ...base.messages,
          { kind: "status", state: "running", text: "Question 1 of 3 — Enter to go to next question" },
        ],
      });
    case "app-08-web-two-pane.png":
      return createInitialState({
        header: { title: "Two-pane web review", status: SESSION_STATUS.DONE, statusLabel: "Done" },
      });
    case "app-09-settings-providers.png":
      return createInitialState({
        header: { title: "Settings — providers", status: SESSION_STATUS.IDLE, statusLabel: "Idle" },
      });
    case "mobile-01-session-steer.png":
      return createInitialState({
        header: { title: "Steer the running session", status: SESSION_STATUS.RUNNING, statusLabel: "Running" },
        messages: [
          ...base.messages,
          { kind: "status", state: "running", text: "Steer enabled — queued input goes to the active turn" },
        ],
        composer: { ...base.composer, mode: COMPOSER_MODES.STEER, running: true, text: "Also add a regression test" },
      });
    default:
      return base;
  }
}

function desktopAnnotation(filename) {
  switch (filename) {
    case "app-05-add-menu-open.png":
      return `<div class="demo-note demo-note--menu">composer “+” menu open — reserved container, 0 items rendered</div>`;
    case "app-06-model-dropdown.png":
      return [
        '<div class="demo-dropdown">',
        '<div class="demo-dropdown__head">Model</div>',
        '<div class="demo-dropdown__row is-active">Claude Opus 5.5 · anthropic</div>',
        '<div class="demo-dropdown__row">GPT-5 · openai</div>',
        '<div class="demo-dropdown__row">Claude Sonnet 4.7 · anthropic</div>',
        '<div class="demo-dropdown__row">Qwen 3 32B · local</div>',
        "</div>",
      ].join("");
    case "app-09-settings-providers.png":
      return [
        '<div class="demo-dropdown">',
        '<div class="demo-dropdown__head">Providers</div>',
        '<div class="demo-dropdown__row is-active">OpenCode · built-in</div>',
        '<div class="demo-dropdown__row">anthropic · configured</div>',
        '<div class="demo-dropdown__row">openai · configured</div>',
        '<div class="demo-dropdown__row">ollama · local</div>',
        "</div>",
      ].join("");
    default:
      return "";
  }
}

function desktopPage(row) {
  const filename = row.filename;
  let shell = renderShell(desktopState(filename));
  if (filename === "app-05-add-menu-open.png") {
    shell = shell.replace('aria-expanded="false"', 'aria-expanded="true"');
  }
  const isMobile = filename.startsWith("mobile-");
  const inner = isMobile ? `<div class="mobile-pane">${shell}</div>` : shell;
  const body = `${inner}${desktopAnnotation(filename)}`;

  const extraStyle = [
    ".stage .sc-shell { min-height:0; height:100%; width:100%; }",
    ".stage > .sc-shell { width:1920px; }",
    ".demo-note { position:absolute; left:48px; bottom:36px; padding:8px 14px; border:1px solid #484848; border-radius:6px; background:#242424; color:#aeaeae; font:400 14px/1.4 'OpenMono', ui-monospace, monospace; z-index:25; }",
    ".demo-dropdown { position:absolute; right:64px; top:120px; width:360px; padding:6px; background:#242424; border:1px solid #484848; border-radius:10px; box-shadow:0 18px 50px rgba(0,0,0,.55); z-index:25; font:400 14px/1.5 'OpenMono', ui-monospace, monospace; color:#aeaeae; }",
    ".demo-dropdown__head { padding:6px 10px; color:#7698fd; text-transform:uppercase; font-size:12px; letter-spacing:.08em; border-bottom:1px solid #3a3a3a; }",
    ".demo-dropdown__row { padding:8px 10px; border-radius:6px; }",
    ".demo-dropdown__row.is-active { background:#23344b; color:#ffffff; }",
    ".mobile-pane { position:relative; width:390px; height:844px; overflow:hidden; border:1px solid #484848; border-radius:24px; background:#161616; box-shadow:0 24px 70px rgba(0,0,0,.7); }",
    ".mobile-pane .sc-shell { width:390px; min-height:0; height:844px; font-size:14px; }",
    ".mobile-pane .stage { position:static; width:390px; height:844px; }",
    ".mobile-pane .tab { min-width:44px; min-height:44px; }",
    ".mobile-pane .tab-new, .mobile-pane .composer-submit, .mobile-pane .composer-attach__trigger, .mobile-pane .segmented__button { min-width:44px; min-height:44px; }",
    ".mobile-pane .review-pane { display:none; }",
    ".mobile-pane .composer-attach__menu[data-empty='true'] { position:static; display:block; min-height:44px; }",
    ".mobile-pane .meta-row { flex-wrap:wrap; }",
    filename === "app-05-add-menu-open.png"
      ? ".composer-attach__menu { position:static; display:block; min-height:44px; border:1px solid #484848; border-radius:8px; padding:6px; } .composer-attach__menu::after { content:'reserved · 0 items'; color:#808080; font:400 12px/1.4 'OpenMono', ui-monospace, monospace; padding:4px 8px; display:block; } .chip--model { outline:2px solid #7698fd; outline-offset:2px; }"
      : "",
  ].join("\n");

  return htmlPage({
    filename,
    state: row.state,
    theme: "opencode",
    source: "app/src/desktop/render.js",
    category: "desktop",
    body,
    extraStyle,
  });
}

/* ── 13 Ollie frames — shell.js surface factories, structured HTML ───────── */

function chatLines(subject) {
  return [
    `  You: ${subject}`,
    "  Ollie: here is the change, in small pieces.",
    "",
    "  - keep the renderer dependency-free",
    "  - pin the palette to the ADR seeds",
    "  - verify with a logged command and a number",
    "",
    "  Streaming ▌",
  ];
}

function ollieSurface(filename) {
  switch (filename) {
    case "ollie_welcome_default_dark.png":
      return ollie.modal({
        width: 80,
        title: "Welcome",
        body: [
          "  ██████  Ollie Code",
          "  ────────────────────────────────────────────────",
          "  Welcome. Ask anything, / for commands, @ for context.",
          "  80-column composer · side panel 40 cells · dark seed",
          "  ctrl+p commands   @ mention   ! shell",
          "  ▌",
        ],
        footer: "↵ send   esc cancel",
      });
    case "ollie_chat_streaming_markdown_dark.png":
      return ollie.modal({
        width: 80,
        title: "Chat",
        body: chatLines("Summarise the ADR-0007 palette"),
        footer: "marginLeft:2   ↵ send   esc cancel",
      });
    case "ollie_tool_confirmation_diff_dark.png":
      return ollie.toolCard({
        state: "awaiting-approval",
        title: "Permission required — patch src/app.ts",
        diff: { mode: "split" },
      });
    case "ollie_tool_card_running_dark.png":
      return ollie.toolCard({ state: "running", title: "Running tool — read src/app.ts" });
    case "ollie_subagent_spinner_dark.png":
      return ollie.subagentSpinner({ agent: "agent", index: 2, max: 3, phase: 4 });
    case "ollie_side_panel_context_todos_mcp.png":
      return ollie.sidePanel({ width: 40 });
    case "ollie_command_menu_dark.png":
      return ollie.slashCommandMenu({ selected: 0 });
    case "ollie_mention_picker_dark.png":
      return ollie.mentionPicker({ selected: 0 });
    case "ollie_theme_picker_live_preview.png":
      return ollie.themePicker({ current: "ollie", preview: "ollie" });
    case "ollie_config_modal_large.png":
      return ollie.configModal({ width: 80 });
    case "ollie_session_picker_grouped.png":
      return ollie.sessionPicker({ width: 60 });
    case "ollie_light_theme_chat.png":
      return ollie.modal({
        width: 80,
        title: "Chat — light seed",
        body: chatLines("Show the light palette in chat"),
        footer: "light: #f5f5f5 / #ffffff / #171717 / #2563eb",
      });
    case "ollie_catppuccin_chat.png":
      return ollie.modal({
        width: 80,
        title: "Chat — Catppuccin Mocha scale",
        body: chatLines("Show the Catppuccin scale in chat"),
        footer: "scale: catppuccin · adrFidelity false",
      });
    default:
      throw new Error(`[capture] unknown ollie state: ${filename}`);
  }
}

function olliePaletteFor(filename) {
  if (filename === "ollie_light_theme_chat.png") {
    const t = getTheme("ollie").variants.light.tokens;
    return { bg: t.bgBase, surface: t.bgSurface, accent: t.primary, fg: t.textBase, muted: t.textMuted };
  }
  if (filename === "ollie_catppuccin_chat.png") {
    const t = getTheme("catppuccin").variants.dark.tokens;
    return { bg: t.bgBase, surface: t.bgSurface, accent: t.primary, fg: t.textBase, muted: t.textSubtle };
  }
  return {
    bg: OL_DARK.bg_base, // #0a0a0a
    surface: OL_DARK.bg_surface, // #141414
    accent: OL_DARK.border_accent, // #5c8ed9
    fg: OL_DARK.text_base,
    muted: OL_DARK.text_muted,
  };
}

/** Render the structured surface object into a readable <dl>, skipping lines. */
function renderOllieData(value, depth = 0) {
  if (value === null || value === undefined) return '<span class="o-null">null</span>';
  if (typeof value !== "object") {
    const cls = typeof value === "number" ? "o-num" : typeof value === "boolean" ? "o-bool" : "o-str";
    return `<span class="${cls}">${esc(value)}</span>`;
  }
  if (Array.isArray(value)) {
    const shown = value.slice(0, 8).map((item) => `<li>${renderOllieData(item, depth + 1)}</li>`).join("");
    const tail = value.length > 8 ? `<li class="o-null">+${value.length - 8} more</li>` : "";
    return `<ul class="o-list">${shown}${tail}</ul>`;
  }
  if (depth >= 3) return '<span class="o-null">[object]</span>';
  const entries = Object.entries(value).filter(([key]) => key !== "lines");
  return `<dl class="o-map">${entries
    .map(([key, val]) => `<dt>${esc(key)}</dt><dd>${renderOllieData(val, depth + 1)}</dd>`)
    .join("")}</dl>`;
}

function olliePage(row) {
  const surface = ollieSurface(row.filename);
  const p = olliePaletteFor(row.filename);
  const lines = surface.lines
    .map((line) => `<div class="o-line">${esc(stripAnsi(line)) || "&nbsp;"}</div>`)
    .join("\n");
  const swatches = surface.preview?.swatches ?? surface.swatches ?? null;
  const swatchHtml = swatches
    ? `<div class="o-swatches">${Object.entries(swatches)
        .map(
          ([name, color]) =>
            `<span class="o-swatch"><i style="background:${esc(color)}"></i>${esc(name)} <code>${esc(color)}</code></span>`,
        )
        .join("")}</div>`
    : "";
  const body = [
    `<div class="o-card" style="--o-bg:${p.bg};--o-surface:${p.surface};--o-accent:${p.accent};--o-fg:${p.fg};--o-muted:${p.muted}">`,
    `<div class="o-card__head"><span class="o-surface">${esc(surface.surface)}</span><span class="o-state">${esc(row.filename)}</span></div>`,
    `<div class="o-lines">${lines}</div>`,
    swatchHtml,
    `<div class="o-data">${renderOllieData(surface)}</div>`,
    "</div>",
  ].join("");

  return htmlPage({
    filename: row.filename,
    state: row.state,
    theme: "ollie",
    source: "app/src/ollie/shell.js",
    category: "ollie",
    body,
    extraStyle: [
      ".o-card { width:1180px; max-height:960px; overflow:auto; background:var(--o-bg); color:var(--o-fg); border:1px solid #2a2a2a; border-left:6px solid var(--o-accent); border-radius:10px; box-shadow:0 24px 70px rgba(0,0,0,.6); font:440 15px/1.55 'OpenMono', ui-monospace, monospace; }",
      ".o-card__head { display:flex; align-items:center; justify-content:space-between; padding:12px 20px; background:var(--o-surface); border-bottom:1px solid #2a2a2a; }",
      ".o-surface { color:var(--o-accent); font-weight:600; text-transform:uppercase; letter-spacing:.08em; font-size:13px; }",
      ".o-state { color:var(--o-muted); font-size:12px; }",
      ".o-lines { padding:16px 20px; white-space:pre; background:var(--o-surface); border-bottom:1px solid #2a2a2a; font-size:15px; line-height:1.5; }",
      ".o-line { min-height:22px; }",
      ".o-swatches { display:flex; flex-wrap:wrap; gap:8px; padding:12px 20px; border-bottom:1px solid #2a2a2a; }",
      ".o-swatch { display:inline-flex; align-items:center; gap:6px; padding:4px 8px; background:var(--o-surface); border-radius:999px; font-size:12px; color:var(--o-muted); }",
      ".o-swatch i { width:12px; height:12px; border-radius:3px; border:1px solid rgba(255,255,255,.15); }",
      ".o-swatch code { color:var(--o-fg); }",
      ".o-data { padding:14px 20px 22px; font-size:13px; }",
      ".o-map { display:grid; grid-template-columns:200px 1fr; gap:2px 14px; margin:0; }",
      ".o-map dt { color:var(--o-accent); }",
      ".o-map dd { margin:0; min-width:0; overflow-wrap:anywhere; }",
      ".o-list { margin:0; padding-left:18px; list-style:'· '; }",
      ".o-str { color:var(--o-fg); } .o-num { color:#d9a85c; } .o-bool { color:#6fbf73; } .o-null { color:var(--o-muted); }",
    ].join("\n"),
  });
}

/* ── 4 stealthcode permission/brand placeholder panels ───────────────────── */

function stealthPage(row) {
  const paletteRows = Object.entries(SC_DARK)
    .filter(([, value]) => typeof value === "string")
    .map(
      ([name, color]) =>
        `<span class="s-swatch"><i style="background:${esc(color)}"></i>${esc(name)} <code>${esc(color)}</code></span>`,
    )
    .join("");
  const body = [
    `<div class="s-panel" style="--s-page:${SC_DARK.page};--s-panels:${SC_DARK.panels};--s-subtle:${SC_DARK.subtle};--s-chips:${SC_DARK.chips};--s-borders:${SC_DARK.borders};--s-strong:${SC_DARK.strong};--s-muted:${SC_DARK.muted};--s-body:${SC_DARK.body};--s-headings:${SC_DARK.headings};--s-link:${SC_DARK.link}">`,
    `<div class="s-bar">STEALTHCODE · PERMISSION / BRAND STATE · ADR-0007 §3</div>`,
    '<div class="s-main">',
    '<div class="s-badge" aria-hidden="true">◈</div>',
    `<h2>${esc(row.filename)}</h2>`,
    `<p class="s-state">state: <code>${esc(row.state)}</code></p>`,
    '<p class="s-note">Placeholder panel. This state is named in ADR-0007 §3 but has no UI module in the build yet; it is rendered here with the exact StealthCode greyscale palette so the frame is capturable and auditable.</p>',
    `<div class="s-swatches">${paletteRows}</div>`,
    "</div></div>",
  ].join("");

  return htmlPage({
    filename: row.filename,
    state: row.state,
    theme: "stealthcode",
    source: "scripts/capture/generate-pages.mjs (placeholder; palette from design/themes/stealthcode.json)",
    category: "stealth",
    body,
    extraStyle: [
      ".s-panel { width:1240px; max-height:960px; overflow:auto; background:var(--s-page); color:var(--s-body); border:1px solid var(--s-borders); border-radius:12px; box-shadow:0 24px 70px rgba(0,0,0,.7); font:440 15px/1.6 'OpenMono', ui-monospace, monospace; }",
      ".s-bar { padding:12px 24px; background:var(--s-panels); border-bottom:1px solid var(--s-borders); color:var(--s-muted); font-size:12px; letter-spacing:.1em; }",
      ".s-main { padding:36px 48px 44px; }",
      ".s-badge { display:grid; place-items:center; width:96px; height:96px; border-radius:18px; background:var(--s-chips); border:1px solid var(--s-strong); color:var(--s-link); font-size:48px; }",
      ".s-main h2 { margin:24px 0 4px; color:var(--s-headings); font-size:30px; font-weight:600; }",
      ".s-state { margin:0 0 18px; color:var(--s-muted); }",
      ".s-state code { color:var(--s-link); }",
      ".s-note { max-width:900px; margin:0 0 28px; color:var(--s-body); }",
      ".s-swatches { display:flex; flex-wrap:wrap; gap:8px; }",
      ".s-swatch { display:inline-flex; align-items:center; gap:6px; padding:5px 9px; background:var(--s-subtle); border:1px solid var(--s-borders); border-radius:999px; font-size:12px; color:var(--s-muted); }",
      ".s-swatch i { width:12px; height:12px; border-radius:3px; border:1px solid var(--s-strong); }",
      ".s-swatch code { color:var(--s-headings); }",
    ].join("\n"),
  });
}

/* ── main ─────────────────────────────────────────────────────────────────── */

function main() {
  const rows = parseIndex();
  if (rows.length !== 52) {
    throw new Error(`[capture] expected 52 filename rows in INDEX.md, got ${rows.length}`);
  }

  fs.mkdirSync(PAGES_DIR, { recursive: true });

  const mapping = {};
  const counts = { tui: 0, desktop: 0, ollie: 0, stealth: 0, app: 0, mobile: 0 };

  for (const row of rows) {
    const category = categoryOf(row.filename);
    let html;
    let source;
    switch (category) {
      case "tui":
        html = tuiPage(row);
        source = "app/src/tui/render.js";
        break;
      case "desktop":
        html = desktopPage(row);
        source = "app/src/desktop/render.js";
        break;
      case "ollie":
        html = olliePage(row);
        source = "app/src/ollie/shell.js";
        break;
      case "stealth":
        html = stealthPage(row);
        source = "scripts/capture/generate-pages.mjs";
        break;
    }

    const stem = row.filename.replace(/\.png$/i, "");
    const relPage = `scripts/capture/pages/${stem}.html`;
    fs.writeFileSync(path.join(PAGES_DIR, `${stem}.html`), html, "utf8");
    mapping[row.filename] = {
      page: relPage,
      theme: category === "stealth" ? "stealthcode" : row.theme,
      source,
      state: row.state,
      category,
    };
    counts[category] += 1;
    if (row.filename.startsWith("app-")) counts.app += 1;
    if (row.filename.startsWith("mobile-")) counts.mobile += 1;
  }

  fs.writeFileSync(PAGES_JSON, `${JSON.stringify(mapping, null, 2)}\n`, "utf8");

  console.log(`pages generated: ${Object.keys(mapping).length}`);
  console.log(`  tui: ${counts.tui}`);
  console.log(`  desktop/web: ${counts.desktop} (app: ${counts.app}, mobile: ${counts.mobile})`);
  console.log(`  ollie: ${counts.ollie}`);
  console.log(`  stealth: ${counts.stealth}`);
  console.log(`PAGES.json: ${path.relative(ROOT, PAGES_JSON)}`);
}

main();
