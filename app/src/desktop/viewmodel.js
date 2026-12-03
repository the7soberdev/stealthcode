/**
 * ADR-0007 §1 / §12 — desktop shell view model.
 * Plain JS state + pure reducers. No DOM, no React, no side effects.
 * The only dependency is the read-only compat flag descriptor.
 */

import { describeStub, isSupported, stubControlProps } from "../compat/feature-flags.js";

export const SESSION_STATUS = Object.freeze({
  IDLE: "idle",
  DONE: "done",
  RUNNING: "running",
  PERMISSION: "permission",
  QUESTION: "question",
  ERROR: "error",
});

export const MESSAGE_KINDS = Object.freeze({
  USER: "user",
  ASSISTANT: "assistant",
  TOOL: "tool",
  STATUS: "status",
  DIFF: "diff",
});

export const REVIEW_MODES = Object.freeze({ UNIFIED: "unified", SPLIT: "split" });
export const COMPOSER_MODES = Object.freeze({ STEER: "steer", QUEUE: "queue" });

export const ACTIONS = Object.freeze({
  SET_COMPOSER_TEXT: "composer/setText",
  SET_AGENT: "composer/setAgent",
  SET_MODEL: "composer/setModel",
  SET_VARIANT: "composer/setVariant",
  SET_MODE: "composer/setMode",
  START_RUN: "session/startRun",
  STOP_RUN: "session/stopRun",
  ADD_MESSAGE: "chat/addMessage",
  ADD_SESSION: "session/add",
  SELECT_SESSION: "session/select",
  RENAME_SESSION: "session/rename",
  SET_HEADER: "header/set",
  SET_REVIEW_MODE: "review/setMode",
  TOGGLE_COLLAPSE_ALL: "review/toggleCollapseAll",
  TOGGLE_FILE: "review/toggleFile",
  SET_META: "meta/set",
});

const BROWSER_FEATURE = "browserV2";
const SPEED_FEATURE = "speedChip";

function merge(base, patch) {
  return patch && typeof patch === "object" && !Array.isArray(patch)
    ? { ...base, ...patch }
    : base;
}

/** Deterministic seed — no Math.random, no clock, identical across runs. */
export function createInitialState(overrides = {}) {
  const sessions = [
    {
      id: "s-1",
      title: "Fix a TODO in the codebase",
      project: "stealthcode",
      avatar: { initials: "SC", color: "#7698fd" },
      status: SESSION_STATUS.DONE,
      marker: null,
      busy: false,
    },
    {
      id: "s-2",
      title: "Review the compat shim",
      project: "app",
      avatar: { initials: "AP", color: "#a2bcff" },
      status: SESSION_STATUS.IDLE,
      marker: "•",
      busy: false,
    },
  ];

  const messages = [
    { id: "msg-1", kind: MESSAGE_KINDS.USER, text: "Fix a TODO in the codebase" },
    {
      id: "msg-2",
      kind: MESSAGE_KINDS.ASSISTANT,
      text: "Found one in the desktop composer. Patching it now.",
    },
    {
      id: "msg-3",
      kind: MESSAGE_KINDS.TOOL,
      tool: "edit",
      text: "src/desktop/render.js",
      state: "done",
    },
    {
      id: "msg-4",
      kind: MESSAGE_KINDS.STATUS,
      text: "All checks passed — 24/24.",
      state: "done",
    },
    {
      id: "msg-5",
      kind: MESSAGE_KINDS.DIFF,
      path: "src/desktop/viewmodel.js",
      additions: 12,
      deletions: 3,
    },
  ];

  const files = [
    { path: "src/desktop/viewmodel.js", additions: 12, deletions: 3, collapsed: false },
    { path: "src/desktop/render.js", additions: 88, deletions: 0, collapsed: false },
    { path: "src/desktop/blank-menu.js", additions: 41, deletions: 1, collapsed: false },
  ];

  const base = {
    sessions: Array.isArray(overrides.sessions) ? overrides.sessions : sessions,
    activeSessionId: overrides.activeSessionId ?? "s-1",
    header: merge(
      { title: "Fix a TODO in the codebase", status: SESSION_STATUS.DONE, statusLabel: "Done" },
      overrides.header,
    ),
    messages: Array.isArray(overrides.messages) ? overrides.messages : messages,
    nextMessageId: overrides.nextMessageId ?? messages.length + 1,
    review: merge(
      {
        viewMode: REVIEW_MODES.UNIFIED,
        collapseAll: false,
        source: "Session changes",
        files,
      },
      merge(overrides.review ?? {}, {}),
    ),
    browser: merge({ feature: BROWSER_FEATURE, stub: true, pane: "browser" }, overrides.browser),
    composer: merge(
      {
        text: "",
        placeholder: "Ask anything, / for commands, @ for context…",
        agent: "build",
        model: "Claude Opus 5.5",
        provider: "OpenCode",
        variant: "default",
        mode: COMPOSER_MODES.STEER,
        running: false,
        speed: speedChipState(),
      },
      overrides.composer,
    ),
    meta: merge(
      {
        project: "stealthcode",
        local: true,
        branch: "main",
        path: "~/Projects/stealthcode",
        context: { tokens: 6500, percent: 3, cost: "$0.42", estimate: true },
      },
      overrides.meta,
    ),
  };

  // review.files stays a plain array so toggles remain a single shallow copy.
  if (overrides.review && Array.isArray(overrides.review.files)) {
    base.review = { ...base.review, files: overrides.review.files };
  }
  return base;
}

// ── pure reducers ────────────────────────────────────────────────────────────

export function setComposerText(state, text) {
  return { ...state, composer: { ...state.composer, text: String(text) } };
}

export function setAgent(state, agent) {
  return { ...state, composer: { ...state.composer, agent } };
}

export function setModel(state, model) {
  return { ...state, composer: { ...state.composer, model } };
}

export function setVariant(state, variant) {
  return { ...state, composer: { ...state.composer, variant } };
}

export function setComposerMode(state, mode) {
  const next = mode === COMPOSER_MODES.QUEUE ? COMPOSER_MODES.QUEUE : COMPOSER_MODES.STEER;
  return { ...state, composer: { ...state.composer, mode: next } };
}

export function startRun(state) {
  const running = true;
  return {
    ...state,
    composer: { ...state.composer, running },
    header: { ...state.header, status: SESSION_STATUS.RUNNING, statusLabel: "Running" },
    sessions: state.sessions.map((session) =>
      session.id === state.activeSessionId
        ? { ...session, status: SESSION_STATUS.RUNNING, busy: true, marker: null }
        : session,
    ),
  };
}

export function stopRun(state) {
  return {
    ...state,
    composer: { ...state.composer, running: false },
    header: { ...state.header, status: SESSION_STATUS.DONE, statusLabel: "Done" },
    sessions: state.sessions.map((session) =>
      session.id === state.activeSessionId
        ? { ...session, status: SESSION_STATUS.DONE, busy: false }
        : session,
    ),
  };
}

export function addMessage(state, message) {
  const id = message?.id ?? `msg-${state.nextMessageId}`;
  return {
    ...state,
    messages: [...state.messages, { id, ...message }],
    nextMessageId: state.nextMessageId + (message?.id ? 0 : 1),
  };
}

export function addSession(state, session) {
  const id = session?.id ?? `s-${state.sessions.length + 1}`;
  return {
    ...state,
    sessions: [...state.sessions, { id, status: SESSION_STATUS.IDLE, busy: false, ...session }],
    activeSessionId: id,
  };
}

export function selectSession(state, id) {
  const session = state.sessions.find((item) => item.id === id);
  if (!session) return state;
  return {
    ...state,
    activeSessionId: id,
    header: {
      ...state.header,
      title: session.title,
      status: session.status,
      statusLabel: session.status === SESSION_STATUS.DONE ? "Done" : session.status,
    },
    sessions: state.sessions.map((item) =>
      item.id === id ? { ...item, marker: null } : item,
    ),
  };
}

export function renameSession(state, id, title) {
  const nextTitle = String(title);
  return {
    ...state,
    sessions: state.sessions.map((session) =>
      session.id === id ? { ...session, title: nextTitle } : session,
    ),
    header:
      id === state.activeSessionId ? { ...state.header, title: nextTitle } : state.header,
  };
}

export function setHeader(state, patch) {
  return { ...state, header: { ...state.header, ...patch } };
}

export function setReviewMode(state, mode) {
  const next = mode === REVIEW_MODES.SPLIT ? REVIEW_MODES.SPLIT : REVIEW_MODES.UNIFIED;
  return { ...state, review: { ...state.review, viewMode: next } };
}

export function toggleCollapseAll(state) {
  const collapseAll = !state.review.collapseAll;
  return {
    ...state,
    review: {
      ...state.review,
      collapseAll,
      files: state.review.files.map((file) => ({ ...file, collapsed: collapseAll })),
    },
  };
}

export function toggleFileCollapsed(state, path) {
  return {
    ...state,
    review: {
      ...state.review,
      files: state.review.files.map((file) =>
        file.path === path ? { ...file, collapsed: !file.collapsed } : { ...file },
      ),
    },
  };
}

export function setMeta(state, patch) {
  return { ...state, meta: { ...state.meta, ...patch } };
}

/** Action dispatcher. Unknown actions return the same object untouched. */
export function reduce(state, action) {
  switch (action?.type) {
    case ACTIONS.SET_COMPOSER_TEXT:
      return setComposerText(state, action.text);
    case ACTIONS.SET_AGENT:
      return setAgent(state, action.agent);
    case ACTIONS.SET_MODEL:
      return setModel(state, action.model);
    case ACTIONS.SET_VARIANT:
      return setVariant(state, action.variant);
    case ACTIONS.SET_MODE:
      return setComposerMode(state, action.mode);
    case ACTIONS.START_RUN:
      return startRun(state);
    case ACTIONS.STOP_RUN:
      return stopRun(state);
    case ACTIONS.ADD_MESSAGE:
      return addMessage(state, action.message);
    case ACTIONS.ADD_SESSION:
      return addSession(state, action.session);
    case ACTIONS.SELECT_SESSION:
      return selectSession(state, action.id);
    case ACTIONS.RENAME_SESSION:
      return renameSession(state, action.id, action.title);
    case ACTIONS.SET_HEADER:
      return setHeader(state, action.patch);
    case ACTIONS.SET_REVIEW_MODE:
      return setReviewMode(state, action.mode);
    case ACTIONS.TOGGLE_COLLAPSE_ALL:
      return toggleCollapseAll(state);
    case ACTIONS.TOGGLE_FILE:
      return toggleFileCollapsed(state, action.path);
    case ACTIONS.SET_META:
      return setMeta(state, action.patch);
    default:
      return state;
  }
}

// ── selectors and 2.1.2 stub surfaces ────────────────────────────────────────

export function getActiveSession(state) {
  return state.sessions.find((session) => session.id === state.activeSessionId) ?? null;
}

export function isRunning(state) {
  return state.composer.running === true;
}

/** The submit button becomes Stop while the session is running. */
export function getSubmitControl(state) {
  return isRunning(state)
    ? { label: "stop", action: "interrupt", glyph: "■" }
    : { label: "send", action: "submit", glyph: "➤" };
}

/** Speed chip is absent at 2.1.2 (model_speeds count 0) — always disabled. */
export function speedChipState() {
  return {
    label: "Speed",
    available: isSupported(SPEED_FEATURE),
    ...stubControlProps(SPEED_FEATURE),
    reason: describeStub(SPEED_FEATURE),
  };
}

/** Every browser call is a describeStub string under the pinned 2.1.2 base. */
export function browserStubReason() {
  return describeStub(BROWSER_FEATURE);
}

export function browserCall(_state, _operation = "open") {
  return describeStub(BROWSER_FEATURE);
}

export const browserOpen = (_state) => describeStub(BROWSER_FEATURE);
export const browserNavigate = (_state, _url) => describeStub(BROWSER_FEATURE);
export const browserSnapshot = (_state) => describeStub(BROWSER_FEATURE);
export const browserImportProfile = (_state) => describeStub(BROWSER_FEATURE);
export const browserAgentBrowse = (_state, _goal) => describeStub(BROWSER_FEATURE);
export const browserClose = (_state) => describeStub(BROWSER_FEATURE);

export function visibleReviewFiles(state) {
  return state.review.files.filter((file) => !file.collapsed || !state.review.collapseAll);
}
