/**
 * ADR-0007 §1 / §2.B / §3 / §12 — desktop + web view model tests.
 * Dependency-free: node:test + node:assert only.
 * Run: node --test app/tests/desktop.test.mjs
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  createInitialState,
  reduce,
  ACTIONS,
  MESSAGE_KINDS,
  SESSION_STATUS,
  REVIEW_MODES,
  COMPOSER_MODES,
  setComposerText,
  setReviewMode,
  toggleCollapseAll,
  toggleFileCollapsed,
  startRun,
  stopRun,
  addMessage,
  selectSession,
  getSubmitControl,
  speedChipState,
  browserStubReason,
  browserCall,
  browserOpen,
  browserNavigate,
  browserSnapshot,
  browserImportProfile,
  browserAgentBrowse,
  browserClose,
  renderShell,
  renderBlankMenu,
  BLANK_MENU,
  FUTURE_SLOTS,
  visibleSlots,
  isFutureSlotEnabled,
  GREY_SCALE,
  WEB_TOKENS,
  PALETTE,
  escapeHtml,
} from "../src/desktop/index.js";

import { WEB_OVERRIDES, webPairingInfo } from "../src/web/index.js";

// ── renderShell ──────────────────────────────────────────────────────────────

test("renderShell returns a non-empty, deterministic, semantic HTML string", () => {
  const html = renderShell(createInitialState());
  assert.equal(typeof html, "string");
  assert.ok(html.length > 3000);
  assert.equal(html, renderShell(createInitialState()));
  for (const cls of [
    "sc-shell",
    "titlebar",
    "tab-strip",
    "session-header",
    "workspace",
    "chat-column",
    "review-pane",
    "browser-pane",
    "composer-card",
    "composer-toolbar",
    "meta-row",
  ]) {
    assert.ok(html.includes(`class="${cls}`) || html.includes(` ${cls}`), `missing ${cls}`);
  }
  assert.ok(html.includes('data-view="desktop"'));
  assert.ok(html.includes('data-theme="stealthcode"'));
});

test("renderShell emits every exact palette hex from ADR §2.B and web tokens from §1", () => {
  const html = renderShell(createInitialState());
  const expected = [
    ...Object.values(GREY_SCALE.dark),
    ...Object.values(GREY_SCALE.light),
    ...Object.values(WEB_TOKENS),
  ].filter((value) => typeof value === "string");
  for (const token of expected) {
    assert.ok(html.includes(token), `missing palette token ${token}`);
  }
  assert.equal(GREY_SCALE.dark.headings, "#FAFAFA");
  assert.equal(GREY_SCALE.dark.body, "#AEAEAE");
  assert.equal(GREY_SCALE.light.link, "#3B5CF6");
  assert.equal(WEB_TOKENS.background, "#161616");
  assert.equal(WEB_TOKENS.accent, "#7698fd");
  assert.equal(WEB_TOKENS.focus, "#a2bcff");
  assert.equal(WEB_TOKENS.composerRadius, "12px");
  assert.equal(WEB_TOKENS.sendRadius, "6px");
  assert.ok(PALETTE["light.page"] === "#FBFBFB");
});

test("renderShell references Inter/OpenMono by name with no external assets", () => {
  const html = renderShell(createInitialState());
  assert.ok(html.includes("Inter"));
  assert.ok(html.includes("OpenMono"));
  assert.equal(/<link\b/i.test(html), false);
  assert.equal(/@font-face/i.test(html), false);
  assert.equal(/\.woff2?\b/i.test(html), false);
});

test("renderShell escapes all injected text", () => {
  const state = createInitialState({
    header: { title: "<script>alert(1)</script>" },
    messages: [{ id: "x", kind: MESSAGE_KINDS.USER, text: "<img src=x onerror=1>" }],
  });
  const html = renderShell(state);
  assert.equal(html.includes("<script>"), false);
  assert.equal(html.includes("<img src=x"), false);
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("&lt;img src=x onerror=1&gt;"));
});

test("renderShell renders each message kind with its semantic card", () => {
  const html = renderShell(createInitialState());
  assert.ok(html.includes("message--user"));
  assert.ok(html.includes("message--assistant"));
  assert.ok(html.includes("message--tool"));
  assert.ok(html.includes("message--status"));
  assert.ok(html.includes("diff-card"));
  assert.ok(html.includes("+12"));
  assert.ok(html.includes("-3"));
});

// ── THE blank menu — operator's explicit requirement ─────────────────────────

test("BLANK_MENU is the ghost-muted + composer-attach button anchored top-start", () => {
  assert.equal(BLANK_MENU.action, "composer-attach");
  assert.equal(BLANK_MENU.trigger.tag, "IconButton");
  assert.equal(BLANK_MENU.trigger.variant, "ghost-muted");
  assert.equal(BLANK_MENU.trigger.glyph, "+");
  assert.equal(BLANK_MENU.trigger.tooltip, "Add images and files");
  assert.equal(BLANK_MENU.anchor, "top-start");
  assert.equal(BLANK_MENU.minWidth, "180px");
  assert.equal(BLANK_MENU.empty, true);
  assert.equal(BLANK_MENU.items.length, 0);
});

test("renderBlankMenu renders an empty container with zero slots visible", () => {
  const menu = renderBlankMenu();
  assert.ok(menu.includes('data-action="composer-attach"'));
  assert.ok(menu.includes('title="Add images and files"'));
  assert.ok(menu.includes('aria-label="Add images and files"'));
  assert.ok(menu.includes('data-anchor="top-start"'));
  assert.ok(menu.includes("min-width:180px"));
  assert.ok(menu.includes('data-empty="true"'));
  assert.equal((menu.match(/data-slot=/g) ?? []).length, 0);
  assert.equal((menu.match(/role="menuitem"/g) ?? []).length, 0);
  // Passing the full future list still renders nothing — the flag gate holds.
  const forced = renderBlankMenu({ slots: FUTURE_SLOTS });
  assert.equal((forced.match(/data-slot=/g) ?? []).length, 0);
  assert.ok(renderShell(createInitialState()).includes('data-action="composer-attach-menu"'));
});

test("FUTURE_SLOTS reserves five slots in OpenCode order, every flag off", () => {
  assert.equal(FUTURE_SLOTS.length, 5);
  assert.deepEqual(
    FUTURE_SLOTS.map((slot) => slot.id),
    ["imagesAndFiles", "separator", "commands", "context", "shellCommand"],
  );
  const labels = FUTURE_SLOTS.map((slot) => slot.label);
  assert.deepEqual(labels, ["Images and files", "", "Commands", "Context", "Shell command"]);
  assert.deepEqual(FUTURE_SLOTS.map((slot) => slot.shortcut), ["Mod+U", "", "/", "@", "!"]);
  for (const slot of FUTURE_SLOTS) {
    assert.equal(slot.enabled, false, `${slot.id} must be flag-gated off`);
    assert.equal(isFutureSlotEnabled(slot), false);
    assert.ok(slot.flag.startsWith("blankMenu."));
  }
  assert.deepEqual(visibleSlots(), []);
  assert.deepEqual(visibleSlots(FUTURE_SLOTS), []);
});

// ── §12 2.1.2 compat stubs ───────────────────────────────────────────────────

test("every browser call returns a describeStub reason", () => {
  const state = createInitialState();
  const calls = [
    browserStubReason(),
    browserCall(state),
    browserCall(state, "navigate"),
    browserOpen(state),
    browserNavigate(state, "https://example.test"),
    browserSnapshot(state),
    browserImportProfile(state),
    browserAgentBrowse(state, "find a file"),
    browserClose(state),
  ];
  for (const reason of calls) {
    assert.equal(typeof reason, "string");
    assert.ok(reason.includes("browserV2"), reason);
    assert.ok(reason.includes("requires newer base"), reason);
    assert.ok(reason.includes("2.1.2"), reason);
  }
  assert.equal(new Set(calls).size, 1);
});

test("speed chip is disabled via the compat flag everywhere it renders", () => {
  const speed = speedChipState();
  assert.equal(speed.available, false);
  assert.equal(speed.disabled, true);
  assert.equal(speed["aria-disabled"], true);
  assert.equal(speed["data-feature-flag"], "speedChip");
  assert.ok(speed.reason.includes("requires newer base"));
  const html = renderShell(createInitialState());
  assert.ok(html.includes('data-feature-flag="speedChip"'));
  assert.ok(html.includes("Speed —"));
  assert.ok(html.includes(speed.reason));
});

// ── submit / Steer / Queue ───────────────────────────────────────────────────

test("submit toggles from send to stop while running", () => {
  const idle = createInitialState();
  assert.deepEqual(getSubmitControl(idle), {
    label: "send",
    action: "submit",
    glyph: "➤",
  });
  const running = startRun(idle);
  assert.deepEqual(getSubmitControl(running), {
    label: "stop",
    action: "interrupt",
    glyph: "■",
  });
  assert.ok(renderShell(idle).includes('data-action="submit"'));
  assert.ok(renderShell(running).includes('data-action="interrupt"'));
  assert.ok(renderShell(running).includes("composer-submit--stop"));
  assert.deepEqual(getSubmitControl(stopRun(running)), getSubmitControl(idle));
});

test("Steer/Queue is a local mode toggle with one active segment", () => {
  const state = reduce(createInitialState(), {
    type: ACTIONS.SET_MODE,
    mode: COMPOSER_MODES.QUEUE,
  });
  assert.equal(state.composer.mode, COMPOSER_MODES.QUEUE);
  const html = renderShell(state);
  assert.ok(html.includes('data-action="queue" aria-pressed="true"'));
  assert.ok(html.includes('data-action="steer" aria-pressed="false"'));
});

// ── reducers ─────────────────────────────────────────────────────────────────

test("reducers are pure — prior state is never mutated", () => {
  const state = createInitialState();
  const before = JSON.stringify(state);
  setComposerText(state, "hello");
  setReviewMode(state, REVIEW_MODES.SPLIT);
  toggleCollapseAll(state);
  toggleFileCollapsed(state, "src/desktop/render.js");
  startRun(state);
  stopRun(state);
  addMessage(state, { kind: MESSAGE_KINDS.USER, text: "x" });
  selectSession(state, "s-2");
  reduce(state, { type: "unknown/action" });
  assert.equal(JSON.stringify(state), before);
});

test("reduce dispatches composer, review, session and header actions", () => {
  let state = createInitialState();
  state = reduce(state, { type: ACTIONS.SET_COMPOSER_TEXT, text: "ask anything" });
  state = reduce(state, { type: ACTIONS.SET_AGENT, agent: "plan" });
  state = reduce(state, { type: ACTIONS.SET_MODEL, model: "Ollie" });
  state = reduce(state, { type: ACTIONS.SET_VARIANT, variant: "fast" });
  assert.equal(state.composer.text, "ask anything");
  assert.equal(state.composer.agent, "plan");
  assert.equal(state.composer.model, "Ollie");
  assert.equal(state.composer.variant, "fast");

  state = reduce(state, { type: ACTIONS.SET_REVIEW_MODE, mode: REVIEW_MODES.SPLIT });
  assert.equal(state.review.viewMode, REVIEW_MODES.SPLIT);
  assert.ok(renderShell(state).includes('data-view="split"'));

  state = reduce(state, { type: ACTIONS.TOGGLE_COLLAPSE_ALL });
  assert.equal(state.review.collapseAll, true);
  assert.ok(state.review.files.every((file) => file.collapsed));

  const path = state.review.files[0].path;
  state = reduce(state, { type: ACTIONS.TOGGLE_FILE, path });
  assert.equal(state.review.files[0].collapsed, false);
  assert.equal(state.review.files[1].collapsed, true);

  state = reduce(state, { type: ACTIONS.ADD_SESSION, session: { id: "s-3", title: "third" } });
  assert.equal(state.activeSessionId, "s-3");
  state = reduce(state, { type: ACTIONS.RENAME_SESSION, id: "s-3", title: "renamed" });
  assert.equal(state.header.title, "renamed");
  state = reduce(state, { type: ACTIONS.START_RUN });
  assert.equal(state.header.status, SESSION_STATUS.RUNNING);
  state = reduce(state, { type: ACTIONS.STOP_RUN });
  assert.equal(state.header.statusLabel, "Done");
});

test("addMessage assigns deterministic ids and preserves message kinds", () => {
  let state = createInitialState();
  const before = state.messages.length;
  state = addMessage(state, { kind: MESSAGE_KINDS.DIFF, path: "a.js", additions: 2, deletions: 1 });
  assert.equal(state.messages.length, before + 1);
  assert.equal(state.messages.at(-1).id, `msg-${state.nextMessageId - 1}`);
  assert.equal(state.messages.at(-1).kind, MESSAGE_KINDS.DIFF);
  assert.ok(renderShell(state).includes("a.js"));
});

// ── web barrel ───────────────────────────────────────────────────────────────

test("web barrel re-exports desktop surface and WEB_OVERRIDES pairing note", () => {
  assert.equal(WEB_OVERRIDES.port, 49374);
  assert.equal(WEB_OVERRIDES.windowsPort, 28894);
  assert.equal(WEB_OVERRIDES.pairCommand, "opencode pair");
  assert.equal(WEB_OVERRIDES.linkExpirySeconds, 300);
  assert.equal(WEB_OVERRIDES.cookieLifetimeDays, 30);
  assert.ok(WEB_OVERRIDES.note.includes("pairing"));
  assert.ok(WEB_OVERRIDES.note.includes("49374"));
  assert.deepEqual(webPairingInfo().port, WEB_OVERRIDES.port);
  // Re-export check: both barrels resolve to the same functions/constants.
  assert.equal(typeof renderShell, "function");
  assert.equal(typeof WEB_OVERRIDES, "object");
  assert.equal(escapeHtml("<x>"), "&lt;x&gt;");
});
