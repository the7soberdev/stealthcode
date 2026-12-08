/**
 * Pure state reducers for the interactive interface.
 *
 * Nothing here touches I/O, timers, the clock or the terminal. Every reducer
 * returns a fresh object and leaves its input untouched, including nested
 * arrays and option objects.
 */

import { partKey, toggleReasoning } from "./parts.js"

export const ROLES = Object.freeze(["user", "assistant", "tool", "system"])
export const THINKING_FRAMES = Object.freeze(["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"])

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function int(value, fallback = 0) {
  const n = Math.trunc(Number(value))
  return Number.isFinite(n) ? n : fallback
}

/** Defensive copy of plain block data so frozen inputs are never mutated. */
export function cloneValue(value) {
  if (Array.isArray(value)) return value.map(cloneValue)
  if (value && typeof value === "object") {
    const out = {}
    for (const [key, nested] of Object.entries(value)) out[key] = cloneValue(nested)
    return out
  }
  return value
}

/** Braille spinner frame for a millisecond offset (100 ms per frame). */
export function frameAt(elapsedMs) {
  const ms = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0
  return THINKING_FRAMES[Math.floor(ms / 100) % THINKING_FRAMES.length]
}

/** Human-readable pending-reply label, deterministic when now is supplied. */
export function thinkingLabel(thinking = {}, now = Date.now()) {
  if (!thinking.active) return ""
  const started = Number.isFinite(thinking.startedAt) ? thinking.startedAt : now
  const elapsed = Number.isFinite(thinking.elapsedMs) ? thinking.elapsedMs : Math.max(0, now - started)
  return `${frameAt(elapsed)} Thinking… ${(elapsed / 1000).toFixed(1)}s`
}

export function initialState(overrides = {}) {
  return {
    tabs: [],
    activeTab: 0,
    focus: "composer",
    messages: [],
    blocks: [],
    sessionID: "",
    selectedBlockId: null,
    selection: null,
    scroll: 0,
    mcp: [],
    selectedMCP: 0,
    mcpOpen: true,
    composer: "",
    cursor: 0,
    slash: { open: false, query: "", selected: 0 },
    thinking: { active: false, startedAt: 0, elapsedMs: 0 },
    context: { tokens: 0, percent: 0 },
    agent: "Build",
    permissionMode: "ask",
    model: "Hy4 flash Free",
    theme: "stealthcode",
    panelTitle: "Session review",
    notice: "",
    notifications: [],
    status: { server: true, ui: true, theme: false, tools: false, experiments: false },
    ...overrides,
  }
}

/** Select a tab, clamped to the available range. Resets transcript scroll. */
export function selectTab(state, index) {
  const count = state.tabs.length
  const next = count ? clamp(int(index), 0, count - 1) : 0
  return { ...state, activeTab: next, scroll: 0 }
}

/** Select an MCP row, clamped to the available range. */
export function selectMCP(state, index) {
  const count = state.mcp.length
  const next = count ? clamp(int(index), 0, count - 1) : 0
  return { ...state, selectedMCP: next }
}

/**
 * Scroll the transcript. Positive delta moves toward older messages; negative
 * delta moves toward the newest. `scroll === 0` means follow the tail.
 */
export function scrollTranscript(state, delta, maxScroll = 0) {
  const top = Math.max(0, int(maxScroll))
  return { ...state, scroll: clamp(state.scroll + int(delta), 0, top) }
}

/** Set an absolute transcript offset, clamped by the measured maximum. */
export function setTranscriptScroll(state, value, maxScroll = 0) {
  const top = Math.max(0, int(maxScroll))
  return { ...state, scroll: clamp(int(value), 0, top) }
}

/** Insert text at the caret (default: append) and advance the caret. */
export function insertComposer(state, text, at = state.cursor) {
  const value = String(text ?? "")
  if (!value) return state
  const current = String(state.composer ?? "")
  const pos = clamp(int(at, state.cursor), 0, current.length)
  return {
    ...state,
    composer: current.slice(0, pos) + value + current.slice(pos),
    cursor: pos + value.length,
  }
}

/** Delete the character before the caret. */
export function backspaceComposer(state) {
  const current = String(state.composer ?? "")
  const pos = clamp(int(state.cursor, current.length), 0, current.length)
  if (!pos) return state
  return { ...state, composer: current.slice(0, pos - 1) + current.slice(pos), cursor: pos - 1 }
}

/** Delete the character at the caret (forward delete). */
export function deleteComposer(state) {
  const current = String(state.composer ?? "")
  const pos = clamp(int(state.cursor, current.length), 0, current.length)
  if (pos >= current.length) return state
  return { ...state, composer: current.slice(0, pos) + current.slice(pos + 1), cursor: pos }
}

/** Move the caret by a relative number of characters. */
export function moveComposerCursor(state, delta) {
  const current = String(state.composer ?? "")
  return { ...state, cursor: clamp(int(state.cursor) + int(delta), 0, current.length) }
}

/** Replace the whole draft and park the caret at the end. */
export function setComposer(state, text) {
  const value = String(text ?? "")
  return { ...state, composer: value, cursor: value.length }
}

/** Thinking state accepts a boolean or a partial object. */
export function setThinking(state, value) {
  const base = { active: false, startedAt: 0, elapsedMs: 0 }
  let thinking = base
  if (typeof value === "boolean") {
    thinking = value ? { ...base, active: true } : base
  } else if (value && typeof value === "object") {
    thinking = {
      active: value.active === undefined ? true : !!value.active,
      startedAt: Number.isFinite(value.startedAt) ? value.startedAt : 0,
      elapsedMs: Number.isFinite(value.elapsedMs) ? value.elapsedMs : 0,
    }
  }
  return { ...state, thinking }
}

/** Append a transcript entry. Unknown roles throw instead of corrupting state. */
export function appendMessage(state, message) {
  if (!message || !ROLES.includes(message.role)) {
    throw new TypeError(`[interactive/state] unknown role: ${message?.role}`)
  }
  // Monotonic across undo/delete: length+1 reused IDs after removal and broke
  // selection/menu identity.
  const used = state.messages
    .map((m) => /^m(\d+)$/.exec(String(m?.id ?? "")))
    .filter(Boolean)
    .map((m) => Number(m[1]))
  const entry = {
    id: `m${Math.max(0, ...used) + 1}`,
    role: message.role,
    text: String(message.text ?? ""),
  }
  if (message.frame) entry.frame = true
  if (message.meta && typeof message.meta === "object") entry.meta = { ...message.meta }
  if (message.sourceID !== undefined && message.sourceID !== null) entry.sourceID = String(message.sourceID)
  if (Array.isArray(message.blocks)) entry.blocks = message.blocks.map(cloneValue)
  return { ...state, messages: [...state.messages, entry], scroll: 0 }
}

/** Replace all transcript entries. */
export function setMessages(state, messages) {
  const list = Array.isArray(messages)
    ? messages.map((m) => {
      const copy = { ...m }
      if (Array.isArray(copy.blocks)) copy.blocks = copy.blocks.map(cloneValue)
      return copy
    })
    : []
  return { ...state, messages: list, scroll: 0 }
}

/**
 * Replace the live ordered block stream for a session. Blocks are cloned so a
 * frozen input array can be reused safely by the caller.
 */
export function setBlocks(state, sessionID, blocks) {
  return {
    ...state,
    sessionID: sessionID === undefined || sessionID === null ? state.sessionID : String(sessionID),
    blocks: Array.isArray(blocks) ? blocks.map(cloneValue) : [],
    scroll: 0,
  }
}

/** Append one block to the live stream, following the tail when already there. */
export function appendBlock(state, block) {
  if (!block || typeof block !== "object") return state
  const live = Array.isArray(state.blocks) ? state.blocks : []
  const scroll = state.scroll > 0 ? state.scroll : 0
  return { ...state, blocks: [...live, cloneValue(block)], scroll }
}

/**
 * Replace one block in place by id/key/part key. `cloneValue` carries every
 * field through, including `expanded`, so a streaming update never resets a
 * reasoning block to collapsed. When the replacement omits `expanded`, the
 * prior value is inherited instead of being dropped.
 */
export function replaceBlock(state, id, block) {
  if (!block || typeof block !== "object") return state
  const target = String(id ?? block.id ?? block.key ?? partKey(block))
  const live = Array.isArray(state.blocks) ? state.blocks : []
  let found = false
  const blocks = live.map((item) => {
    const itemId = item && String(item.id ?? item.key ?? partKey(item))
    if (itemId !== target) return item
    found = true
    const copy = cloneValue(block)
    if (copy.expanded === undefined && item.expanded !== undefined) copy.expanded = item.expanded
    return copy
  })
  return found ? { ...state, blocks } : state
}

/** Update a tool block's status in place without mutating the old state. */
export function setBlockStatus(state, id, status) {
  const live = Array.isArray(state.blocks) ? state.blocks : []
  const blocks = live.map((block) => {
    if (!block || block.kind !== "tool" || String(block.id) !== String(id)) return block
    return { ...block, status: String(status) }
  })
  return { ...state, blocks }
}

/** Expand/collapse a block by id. Reasoning uses the shared reasoning toggle. */
export function toggleBlock(state, id) {
  const live = Array.isArray(state.blocks) ? state.blocks : []
  const blocks = live.map((block) => {
    if (!block || String(block.id ?? block.key ?? partKey(block)) !== String(id)) return block
    return block.kind === "reasoning" ? toggleReasoning(block) : { ...block, collapsed: !block.collapsed }
  })
  return { ...state, blocks }
}

/** Select a block card for keyboard toggling with `r`. */
export function selectBlock(state, id) {
  return { ...state, selectedBlockId: id === undefined || id === null ? null : String(id) }
}

/**
 * Start a copy selection on one rendered unit (user message, assistant prose,
 * reasoning block or tool card). `anchor`/`head` keep the shape extensible for
 * character ranges without changing callers.
 */
export function beginSelection(state, id, anchor = 0, head = anchor) {
  if (id === undefined || id === null) return clearSelection(state)
  return {
    ...state,
    selection: {
      kind: "block",
      id: String(id),
      anchor: int(anchor),
      head: int(head, anchor),
    },
  }
}

/** Extend the current selection, or begin one when the id differs. */
export function extendSelection(state, id, head = 0) {
  if (!state.selection || String(state.selection.id) !== String(id)) {
    return beginSelection(state, id, head, head)
  }
  return { ...state, selection: { ...state.selection, head: int(head) } }
}

/** Drop the copy selection highlight. */
export function clearSelection(state) {
  if (!state.selection) return state
  return { ...state, selection: null }
}

/** Replace MCP rows and keep the selected row in range. */
export function setMCP(state, rows) {
  const list = Array.isArray(rows) ? rows.map((row) => ({ ...row })) : []
  return { ...state, mcp: list, selectedMCP: clamp(state.selectedMCP, 0, Math.max(0, list.length - 1)) }
}

/** Replace the context meter. */
export function setContext(state, context = {}) {
  return {
    ...state,
    context: {
      tokens: Number.isFinite(context.tokens) ? context.tokens : 0,
      percent: clamp(int(context.percent), 0, 100),
    },
  }
}

/** Replace tabs and keep the active tab in range. */
export function setTabs(state, tabs) {
  const list = Array.isArray(tabs) ? tabs.map((tab) => ({ ...tab })) : []
  return { ...state, tabs: list, activeTab: clamp(state.activeTab, 0, Math.max(0, list.length - 1)) }
}

/** Partial update of the slash-menu state. */
export function setSlash(state, patch = {}) {
  return { ...state, slash: { ...state.slash, ...patch } }
}

/** Set keyboard focus to a widget name. */
export function setFocus(state, focus) {
  return { ...state, focus: String(focus || "composer") }
}

/** Set the one-line notice shown in the footer. */
export function setNotice(state, notice) {
  return { ...state, notice: String(notice ?? "") }
}

export const NOTIFICATION_LEVELS = Object.freeze(["info", "success", "warning", "error", "spicy"])

/** Push a toast. Pure: ids come from the caller so reducers stay deterministic. */
export function pushNotification(state, input = {}) {
  const level = NOTIFICATION_LEVELS.includes(input.level) ? input.level : "info"
  const text = String(input.text ?? input.message ?? "").trim()
  if (!text) return state
  const current = Array.isArray(state.notifications) ? state.notifications : []
  const item = {
    id: String(input.id ?? `n${Date.now()}`),
    text: text.slice(0, 240),
    level,
    at: Number.isFinite(input.at) ? input.at : Date.now(),
    ttl: Number.isFinite(input.ttl) ? Math.max(0, input.ttl) : 5000,
  }
  // Replace an existing id, keep newest first, cap at four visible toasts.
  const next = [item, ...current.filter((entry) => entry?.id !== item.id)].slice(0, 4)
  return { ...state, notifications: next }
}

export function dismissNotification(state, id) {
  const current = Array.isArray(state.notifications) ? state.notifications : []
  const next = current.filter((entry) => entry?.id !== id)
  return next.length === current.length ? state : { ...state, notifications: next }
}

export function clearNotifications(state) {
  const current = Array.isArray(state.notifications) ? state.notifications : []
  return current.length ? { ...state, notifications: [] } : state
}

/** Drop expired toasts. `now` is injected for deterministic tests. */
export function expireNotifications(state, now = Date.now()) {
  const current = Array.isArray(state.notifications) ? state.notifications : []
  const next = current.filter((entry) => !Number.isFinite(entry?.at) || !Number.isFinite(entry?.ttl)
    || entry.ttl <= 0 || now - entry.at < entry.ttl)
  return next.length === current.length ? state : { ...state, notifications: next }
}

/** Set the right-panel title. */
export function setPanelTitle(state, title) {
  return { ...state, panelTitle: String(title ?? "") }
}

/** Set the model label used in assistant metadata. */
export function setModel(state, model) {
  return { ...state, model: String(model || state.model) }
}

/** Set the active agent name (e.g. Build, Plan). */
export function setAgent(state, agent) {
  return { ...state, agent: String(agent || state.agent) }
}

/** Set the permission mode: ask, auto, always, reject. */
export function setPermissionMode(state, mode) {
  const allowed = ["ask", "auto", "always", "reject", "projectory"]
  const next = String(mode ?? "").toLowerCase()
  return allowed.includes(next) ? { ...state, permissionMode: next } : state
}

/** Set the active UI theme id. */
export function setTheme(state, theme) {
  return { ...state, theme: String(theme || "stealthcode") }
}

/** Toggle a status flag by name. */
export function toggleStatus(state, name) {
  if (!Object.prototype.hasOwnProperty.call(state.status, name)) return state
  return { ...state, status: { ...state.status, [name]: !state.status[name] } }
}

export default {
  initialState, selectTab, selectMCP, scrollTranscript, setTranscriptScroll, insertComposer,
  backspaceComposer, deleteComposer, moveComposerCursor, setComposer,
  setThinking, appendMessage, setMessages, setBlocks, appendBlock, replaceBlock, setBlockStatus,
  toggleBlock, selectBlock, beginSelection, extendSelection, clearSelection,
  cloneValue, setMCP, setContext, setTabs,
  setSlash, setFocus, setNotice, setModel, setAgent, setTheme, toggleStatus, frameAt, thinkingLabel,
  pushNotification, dismissNotification, clearNotifications, expireNotifications, NOTIFICATION_LEVELS,
  setPermissionMode,
}
