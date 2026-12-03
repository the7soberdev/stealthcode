/**
 * ADR-0007 §1 / §2.B — desktop shell render-to-string.
 * Inline CSS only. Fonts Inter + OpenMono are referenced by name; no assets,
 * no external fonts, no React. Every palette value is emitted verbatim.
 */

import { escapeHtml } from "./html.js";
import { renderBlankMenu } from "./blank-menu.js";
import {
  createInitialState,
  getActiveSession,
  getSubmitControl,
  browserStubReason,
  COMPOSER_MODES,
  REVIEW_MODES,
  SESSION_STATUS,
} from "./viewmodel.js";

/** §2.B olliEcode grey-scale system — both variants, exact hexes. */
export const GREY_SCALE = Object.freeze({
  dark: Object.freeze({
    page: "#0C0C0C",
    panels: "#161616",
    subtle: "#1A1A1A",
    chips: "#242424",
    borders: "#2E2E2E",
    strong: "#4B4B4B",
    muted: "#8F8F8F",
    body: "#AEAEAE",
    headings: "#FAFAFA",
    link: "#6B8FFF",
  }),
  light: Object.freeze({
    page: "#FBFBFB",
    panels: "#FFFFFF",
    subtle: "#F5F5F5",
    chips: "#EEEEEE",
    borders: "#E0E0E0",
    strong: "#D2D2D2",
    muted: "#6B6B6B",
    body: "#5C5C5C",
    headings: "#161616",
    link: "#3B5CF6",
  }),
});

/** §1 web tokens — exact hexes, radii and fonts. */
export const WEB_TOKENS = Object.freeze({
  background: "#161616",
  layer1: "#242424",
  layer2: "#2e2e2e",
  layer3: "#3a3a3a",
  layer4: "#5c5c5c",
  text: "#fafafa",
  textSecondary: "#aeaeae",
  textMuted: "#808080",
  accent: "#7698fd",
  focus: "#a2bcff",
  border: "rgba(255, 255, 255, 0.10)",
  composerRadius: "12px",
  sendRadius: "6px",
  bodyFont: "Inter",
  monoFont: "OpenMono",
});

export const PALETTE = Object.freeze({
  ...GREY_SCALE.dark,
  ...Object.fromEntries(
    Object.entries(GREY_SCALE.light).map(([key, value]) => [`light.${key}`, value]),
  ),
  ...WEB_TOKENS,
});

function safeColor(value, fallback) {
  return /^#[0-9a-fA-F]{3,8}$/.test(String(value)) ? String(value) : fallback;
}

function formatTokens(tokens) {
  const n = Number(tokens) || 0;
  return n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
}

function renderAvatar(session) {
  const avatar = session.avatar ?? {};
  const color = safeColor(avatar.color, WEB_TOKENS.layer4);
  const initials = escapeHtml(avatar.initials ?? (session.project || "?").slice(0, 2).toUpperCase());
  return `<span class="tab__avatar" style="background:${color}" aria-hidden="true">${initials}</span>`;
}

function renderTabs(state) {
  const tabs = state.sessions
    .map((session) => {
      const active = session.id === state.activeSessionId;
      const marker = session.marker
        ? `<span class="tab__marker" aria-label="unread">${escapeHtml(session.marker)}</span>`
        : "";
      const spinner = session.busy
        ? `<span class="tab__spinner" aria-label="busy">◌</span>`
        : "";
      return [
        `<button type="button" role="tab" class="tab${active ? " tab--active" : ""}"`,
        ` data-session-id="${escapeHtml(session.id)}" aria-selected="${active}">`,
        renderAvatar(session),
        `<span class="tab__project">${escapeHtml(session.project)}</span>`,
        `<span class="tab__title">${escapeHtml(session.title)}</span>`,
        marker,
        spinner,
        `</button>`,
      ].join("");
    })
    .join("");
  return `${tabs}<button type="button" class="tab-new" data-action="session-new" aria-label="New session">+</button>`;
}

function renderMessage(message) {
  switch (message.kind) {
    case "user":
      return `<div class="message message--user"><div class="message__bubble">${escapeHtml(message.text)}</div></div>`;
    case "assistant":
      return `<div class="message message--assistant"><p class="message__prose">${escapeHtml(message.text)}</p></div>`;
    case "tool":
      return [
        `<div class="message message--tool" data-tool-state="${escapeHtml(message.state ?? "done")}">`,
        `<span class="message__tool-name">${escapeHtml(message.tool ?? "tool")}</span>`,
        `<code class="message__tool-target">${escapeHtml(message.text)}</code>`,
        `</div>`,
      ].join("");
    case "status":
      return `<div class="message message--status" data-status="${escapeHtml(message.state ?? "done")}">${escapeHtml(message.text)}</div>`;
    case "diff":
      return [
        `<div class="message message--diff-card diff-card">`,
        `<div class="diff-card__header"><span class="diff-card__path">${escapeHtml(message.path)}</span>`,
        `<span class="diff-card__counts"><span class="diff-add">+${escapeHtml(message.additions ?? 0)}</span>`,
        `<span class="diff-remove">-${escapeHtml(message.deletions ?? 0)}</span></span></div>`,
        `</div>`,
      ].join("");
    default:
      return `<div class="message message--unknown">${escapeHtml(message.text ?? "")}</div>`;
  }
}

function renderReview(state) {
  const { review } = state;
  const unified = review.viewMode === REVIEW_MODES.UNIFIED;
  const split = review.viewMode === REVIEW_MODES.SPLIT;
  const files = review.files
    .map((file) => {
      const caret = file.collapsed ? "▸" : "▾";
      return [
        `<div class="review-file${file.collapsed ? " review-file--collapsed" : ""}"`,
        ` data-path="${escapeHtml(file.path)}" data-collapsed="${file.collapsed}">`,
        `<button type="button" class="review-file__toggle" aria-expanded="${!file.collapsed}">`,
        `<span aria-hidden="true">${caret}</span></button>`,
        `<span class="review-file__path">${escapeHtml(file.path)}</span>`,
        `<span class="review-file__counts">`,
        `<span class="diff-add">+${escapeHtml(file.additions)}</span>`,
        `<span class="diff-remove">-${escapeHtml(file.deletions)}</span>`,
        `</span></div>`,
      ].join("");
    })
    .join("");
  return [
    `<aside class="review-pane" aria-label="Review">`,
    `<div class="review-pane__header">`,
    `<span class="review-pane__title">${escapeHtml(review.source)}</span>`,
    `<div class="review-pane__actions">`,
    `<div class="segmented segmented--view" role="group" aria-label="Diff view mode">`,
    `<button type="button" class="segmented__button${unified ? " is-active" : ""}"`,
    ` data-action="review-unified" aria-pressed="${unified}">Unified</button>`,
    `<button type="button" class="segmented__button${split ? " is-active" : ""}"`,
    ` data-action="review-split" aria-pressed="${split}">Split</button>`,
    `</div>`,
    `<button type="button" class="review-pane__collapse" data-action="review-collapse-all">Collapse all</button>`,
    `</div></div>`,
    `<div class="review-pane__files" data-view="${escapeHtml(review.viewMode)}">${files}</div>`,
    `</aside>`,
  ].join("");
}

function renderBrowser(state) {
  const reason = browserStubReason();
  return [
    `<section class="browser-pane" data-feature-flag="${escapeHtml(state.browser.feature)}"`,
    ` data-stub="true" aria-label="Browser">`,
    `<div class="browser-pane__heading"><span class="browser-pane__title">Browser</span>`,
    `<span class="stub-badge">requires newer base</span></div>`,
    `<p class="browser-pane__reason">${escapeHtml(reason)}</p>`,
    `<button type="button" class="browser-pane__open" disabled aria-disabled="true"`,
    ` data-feature-flag="${escapeHtml(state.browser.feature)}" title="${escapeHtml(reason)}">Open browser</button>`,
    `</section>`,
  ].join("");
}

function renderChips(state) {
  const { composer } = state;
  const speed = composer.speed;
  const speedTitle = escapeHtml(speed.reason);
  const steer = composer.mode === COMPOSER_MODES.STEER;
  const queue = composer.mode === COMPOSER_MODES.QUEUE;
  return [
    `<div class="composer-toolbar" role="toolbar" aria-label="Composer toolbar">`,
    renderBlankMenu({ slots: [] }),
    `<div class="composer-chips">`,
    `<span class="chip chip--agent" data-chip="agent">${escapeHtml(composer.agent)}</span>`,
    `<span class="chip chip--model" data-chip="model">${escapeHtml(composer.model)} · ${escapeHtml(composer.provider)}</span>`,
    `<span class="chip chip--variant" data-chip="variant">${escapeHtml(composer.variant)}</span>`,
    `<span class="chip chip--speed chip--disabled" data-chip="speed" data-feature-flag="speedChip"`,
    ` disabled aria-disabled="true" title="${speedTitle}">Speed — ${escapeHtml(speed.label)}</span>`,
    `</div>`,
    `<div class="segmented segmented--mode" role="group" aria-label="Submit mode">`,
    `<button type="button" class="segmented__button${steer ? " is-active" : ""}"`,
    ` data-action="steer" aria-pressed="${steer}">Steer</button>`,
    `<button type="button" class="segmented__button${queue ? " is-active" : ""}"`,
    ` data-action="queue" aria-pressed="${queue}">Queue</button>`,
    `</div>`,
    renderSubmit(composer.running),
    `</div>`,
  ].join("");
}

function renderSubmit(running) {
  const control = getSubmitControl({ composer: { running } });
  return [
    `<button type="button" class="composer-submit${running ? " composer-submit--stop" : ""}"`,
    ` data-action="${control.action}" aria-label="${control.label}" title="${control.label}">`,
    `<span aria-hidden="true">${control.glyph}</span>`,
    `</button>`,
  ].join("");
}

function renderComposer(state) {
  const { composer } = state;
  return [
    `<section class="composer-card" aria-label="Composer">`,
    `<div class="composer-editor">`,
    `<textarea class="composer-editor__input" rows="3" placeholder="${escapeHtml(composer.placeholder)}"`,
    ` aria-label="Message">${escapeHtml(composer.text)}</textarea>`,
    `</div>`,
    renderChips(state),
    `</section>`,
  ].join("");
}

function renderMetaRow(state) {
  const { meta } = state;
  const context = meta.context ?? {};
  return [
    `<footer class="meta-row">`,
    `<span class="meta-row__project"><span class="meta-row__badge">[A]</span> ${escapeHtml(meta.project)}</span>`,
    `<span class="meta-row__sep">/</span>`,
    `<span class="meta-row__local">◺ Local <span class="meta-row__dot">●</span></span>`,
    `<span class="meta-row__sep">/</span>`,
    `<span class="meta-row__branch">⑂ ${escapeHtml(meta.branch)}</span>`,
    `<span class="meta-row__sep">/</span>`,
    `<code class="meta-row__path">${escapeHtml(meta.path)}</code>`,
    `<span class="meta-row__context"${context.estimate ? ' data-estimate="true"' : ""}>`,
    `${escapeHtml(formatTokens(context.tokens))} (${escapeHtml(context.percent)}%)`,
    `</span>`,
    `<span class="meta-row__cost">${escapeHtml(context.cost ?? "")}</span>`,
    `</footer>`,
  ].join("");
}

function renderStyles() {
  return `<style>
:root {
  color-scheme: dark;
  /* StealthCode grey-scale, ADR §2.B dark */
  --sc-page: ${GREY_SCALE.dark.page};
  --sc-panels: ${GREY_SCALE.dark.panels};
  --sc-subtle: ${GREY_SCALE.dark.subtle};
  --sc-chips: ${GREY_SCALE.dark.chips};
  --sc-borders: ${GREY_SCALE.dark.borders};
  --sc-strong: ${GREY_SCALE.dark.strong};
  --sc-muted: ${GREY_SCALE.dark.muted};
  --sc-body: ${GREY_SCALE.dark.body};
  --sc-headings: ${GREY_SCALE.dark.headings};
  --sc-link: ${GREY_SCALE.dark.link};
  /* StealthCode grey-scale, ADR §2.B light */
  --sc-light-page: ${GREY_SCALE.light.page};
  --sc-light-panels: ${GREY_SCALE.light.panels};
  --sc-light-subtle: ${GREY_SCALE.light.subtle};
  --sc-light-chips: ${GREY_SCALE.light.chips};
  --sc-light-borders: ${GREY_SCALE.light.borders};
  --sc-light-strong: ${GREY_SCALE.light.strong};
  --sc-light-muted: ${GREY_SCALE.light.muted};
  --sc-light-body: ${GREY_SCALE.light.body};
  --sc-light-headings: ${GREY_SCALE.light.headings};
  --sc-light-link: ${GREY_SCALE.light.link};
  /* Web tokens, ADR §1 */
  --web-bg: ${WEB_TOKENS.background};
  --web-layer-1: ${WEB_TOKENS.layer1};
  --web-layer-2: ${WEB_TOKENS.layer2};
  --web-layer-3: ${WEB_TOKENS.layer3};
  --web-layer-4: ${WEB_TOKENS.layer4};
  --web-text: ${WEB_TOKENS.text};
  --web-text-secondary: ${WEB_TOKENS.textSecondary};
  --web-text-muted: ${WEB_TOKENS.textMuted};
  --web-accent: ${WEB_TOKENS.accent};
  --web-focus: ${WEB_TOKENS.focus};
  --web-border: ${WEB_TOKENS.border};
  --composer-radius: ${WEB_TOKENS.composerRadius};
  --send-radius: ${WEB_TOKENS.sendRadius};
  --font-body: ${WEB_TOKENS.bodyFont}, system-ui, sans-serif;
  --font-mono: ${WEB_TOKENS.monoFont}, ui-monospace, monospace;
}
* { box-sizing: border-box; }
.sc-shell {
  display: flex; flex-direction: column; min-height: 100vh;
  background: var(--web-bg); color: var(--web-text);
  font-family: var(--font-body); font-size: 15px; line-height: 1.5;
}
.titlebar {
  background: var(--web-layer-2); border-bottom: 1px solid var(--web-border);
  padding: 4px 8px;
}
.tab-strip { display: flex; align-items: center; gap: 4px; height: 36px; }
.tab {
  display: inline-flex; align-items: center; gap: 6px; height: 28px;
  padding: 0 8px; border: 0; border-radius: 6px; cursor: pointer;
  background: transparent; color: var(--web-text-secondary); font: inherit;
}
.tab--active { background: var(--web-layer-3); color: var(--web-text); font-weight: 530; }
.tab__avatar {
  display: inline-grid; place-items: center; width: 18px; height: 18px;
  border-radius: 999px; color: var(--web-text); font-size: 10px;
}
.tab__project { font-family: var(--font-mono); font-size: 11px; text-transform: uppercase; letter-spacing: .06em; }
.tab__title { max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tab__marker, .tab__spinner { color: var(--web-accent); }
.tab-new {
  width: 28px; height: 28px; border: 0; border-radius: 6px; cursor: pointer;
  background: var(--web-layer-1); color: var(--web-text-secondary); font-size: 18px;
}
.session-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 16px; border-bottom: 1px solid var(--web-border);
  background: var(--web-layer-1);
}
.session-header__title { font-size: 17px; font-weight: 530; color: var(--sc-headings); }
.session-header__status {
  font-family: var(--font-mono); font-size: 12px; text-transform: uppercase;
  letter-spacing: .06em; color: var(--web-accent);
}
.workspace { display: flex; flex: 1; min-height: 240px; }
.chat-column {
  flex: 1; min-width: 0; overflow-y: auto; padding: 16px;
  display: flex; flex-direction: column; gap: 12px;
  background: var(--web-bg);
}
.message { max-width: 760px; }
.message--user { align-self: flex-end; }
.message__bubble {
  background: var(--web-layer-3); border-left: 3px solid var(--web-accent);
  border-radius: 10px; padding: 8px 12px; color: var(--web-text);
}
.message__prose { margin: 0; color: var(--web-text-secondary); white-space: pre-wrap; }
.message--tool, .message--status {
  border: 1px solid var(--web-border); border-left: 2px solid var(--web-layer-4);
  border-radius: 6px; padding: 6px 10px; background: var(--web-layer-1);
  font-size: 13px; color: var(--web-text-muted);
}
.message__tool-name { font-family: var(--font-mono); color: var(--web-accent); margin-right: 8px; }
.message__tool-target { font-family: var(--font-mono); color: var(--web-text-secondary); }
.diff-card { border: 1px solid var(--web-border); border-radius: 8px; background: var(--web-layer-2); }
.diff-card__header { display: flex; justify-content: space-between; padding: 8px 10px; }
.diff-card__path { font-family: var(--font-mono); font-size: 13px; }
.diff-add { color: var(--sc-link); }
.diff-remove { color: var(--web-text-muted); }
.diff-card__counts, .review-file__counts { display: inline-flex; gap: 8px; font-family: var(--font-mono); font-size: 12px; }
.review-pane {
  width: 340px; flex: 0 0 340px; border-left: 1px solid var(--web-border);
  background: var(--web-layer-1); padding: 12px;
}
.review-pane__header { display: flex; flex-direction: column; gap: 8px; }
.review-pane__title { font-weight: 530; color: var(--sc-headings); }
.review-pane__actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.segmented { display: inline-flex; border: 1px solid var(--web-border); border-radius: 6px; overflow: hidden; }
.segmented__button {
  border: 0; background: transparent; color: var(--web-text-muted);
  padding: 4px 10px; font: inherit; font-size: 12px; cursor: pointer;
}
.segmented__button.is-active { background: var(--web-layer-3); color: var(--web-text); }
.review-pane__collapse { border: 0; background: transparent; color: var(--web-accent); cursor: pointer; font: inherit; font-size: 12px; }
.review-pane__files { margin-top: 10px; display: flex; flex-direction: column; }
.review-file { display: flex; align-items: center; gap: 6px; padding: 6px 2px; border-bottom: 1px solid var(--web-border); }
.review-file__toggle { border: 0; background: transparent; color: var(--web-text-muted); cursor: pointer; }
.review-file__path { flex: 1; font-family: var(--font-mono); font-size: 12px; color: var(--web-text-secondary); overflow: hidden; text-overflow: ellipsis; }
.browser-pane {
  margin: 0 16px 12px; border: 1px dashed var(--web-border); border-radius: 8px;
  background: var(--web-layer-1); padding: 10px 12px;
}
.browser-pane__heading { display: flex; align-items: center; gap: 8px; }
.browser-pane__title { font-weight: 530; }
.stub-badge { font-family: var(--font-mono); font-size: 11px; color: var(--web-text-muted); }
.browser-pane__reason { margin: 6px 0; font-size: 13px; color: var(--web-text-secondary); }
.browser-pane__open { border: 0; border-radius: 6px; padding: 4px 10px; background: var(--web-layer-2); color: var(--web-text-muted); cursor: not-allowed; }
.composer-card {
  margin: 0 16px; border: 1px solid var(--web-border);
  border-radius: var(--composer-radius); background: var(--web-layer-1);
  padding: 10px; display: flex; flex-direction: column; gap: 8px;
}
.composer-editor__input {
  width: 100%; resize: vertical; min-height: 60px; border: 0; outline: 0;
  background: transparent; color: var(--web-text); font: inherit;
}
.composer-editor__input:focus-visible { outline: 2px solid var(--web-focus); outline-offset: 2px; }
.composer-toolbar { display: flex; align-items: center; gap: 8px; min-height: 44px; }
.composer-chips { display: flex; flex-wrap: wrap; gap: 6px; flex: 1; }
.chip {
  display: inline-flex; align-items: center; height: 24px; padding: 0 8px;
  border-radius: 999px; background: var(--web-layer-3); color: var(--web-text-secondary);
  font-family: var(--font-mono); font-size: 11px;
}
.chip--agent { color: var(--web-accent); }
.chip--variant { color: var(--web-text-secondary); }
.chip--disabled { cursor: not-allowed; opacity: .6; }
.icon-button--ghost-muted {
  border: 0; background: transparent; color: var(--web-text-muted);
  width: 28px; height: 28px; border-radius: 6px; cursor: pointer; font-size: 18px;
}
.icon-button--ghost-muted:hover { background: var(--web-layer-2); color: var(--web-text); }
.composer-attach { position: relative; }
.composer-attach__menu {
  position: absolute; top: 100%; left: 0; z-index: 20;
  background: var(--web-layer-2); border: 1px solid var(--web-border);
  border-radius: 8px; padding: 4px;
}
.composer-attach__slot { display: flex; justify-content: space-between; padding: 6px 8px; font-size: 13px; }
.composer-attach__shortcut { font-family: var(--font-mono); color: var(--web-text-muted); }
.composer-submit {
  width: 28px; height: 28px; border: 0; border-radius: var(--send-radius);
  background: var(--web-accent); color: var(--web-bg); cursor: pointer;
}
.composer-submit--stop { border-radius: 2px; background: var(--web-text-secondary); }
.meta-row {
  display: flex; align-items: center; gap: 8px; padding: 8px 16px;
  font-family: var(--font-mono); font-size: 12px; color: var(--web-text-muted);
}
.meta-row__badge { color: var(--web-accent); }
.meta-row__dot { color: var(--sc-link); }
.meta-row__path { color: var(--web-text-secondary); }
.meta-row__context, .meta-row__cost { margin-left: auto; }
:focus-visible { outline: 2px solid var(--web-focus); outline-offset: 2px; }
</style>`;
}

/** ADR §1 desktop/web shell, rendered entirely to an HTML string. */
export function renderShell(state) {
  const view = state ?? createInitialState();
  const session = getActiveSession(view);
  const title = view.header.title ?? session?.title ?? "New session";
  const statusLabel = view.header.statusLabel ?? view.header.status ?? SESSION_STATUS.IDLE;
  return [
    `<div class="sc-shell" data-theme="stealthcode" data-view="desktop">`,
    renderStyles(),
    `<header class="titlebar" role="banner"><div class="tab-strip" role="tablist">${renderTabs(view)}</div></header>`,
    `<section class="session-header">`,
    `<h1 class="session-header__title">${escapeHtml(title)}</h1>`,
    `<span class="session-header__status" data-status="${escapeHtml(view.header.status)}">${escapeHtml(statusLabel)}</span>`,
    `</section>`,
    `<div class="workspace">`,
    `<main class="chat-column" aria-label="Chat">${view.messages.map(renderMessage).join("")}</main>`,
    renderReview(view),
    `</div>`,
    renderBrowser(view),
    renderComposer(view),
    renderMetaRow(view),
    `</div>`,
  ].join("");
}

export default renderShell;
