#!/usr/bin/env node
/**
 * StealthCode interactive terminal interface.
 *
 * Real widget tree: selectable tabs, scrollable transcript, selectable MCP
 * rows, editable composer, slash menu and status strip. The engine bridge
 * talks to the pinned OpenCode 2.1.2 launcher via its `api` subcommand.
 */
import fs from "node:fs"
import http from "node:http"
import os from "node:os"
import path from "node:path"
import { execFileSync, execSync, spawn } from "node:child_process"
import { fileURLToPath } from "node:url"

import {
  initialState, selectTab, selectMCP, setTabs, setMCP, setContext, setNotice,
  setComposer, deleteComposer, setThinking, setSlash, setModel, setAgent, setTheme, setPanelTitle, setFocus,
  appendMessage, setMessages, setBlocks, appendBlock, selectBlock,
  scrollTranscript, setTranscriptScroll, beginSelection, extendSelection, toggleStatus,
  pushNotification, dismissNotification, clearNotifications, expireNotifications,
} from "../src/interactive/state.js"
import { THEME_LIST, resolveTheme } from "../src/interactive/theme.js"
import {
  createPermissionState, createQuestionState, drawPermissionDialog, drawQuestionDialog,
  PERMISSION_OPTIONS,
} from "../src/interactive/dialogs.js"
import {
  BUILTIN_AGENTS, normalizeAgents, cycleAgentName, buildSessionRows, buildHelpRows,
} from "../src/interactive/modals.js"
import {
  atMentionQuery, collectWorkspaceFiles, filterAtMentions, applyAtMention,
} from "../src/interactive/composer-modes.js"
import {
  parseUnifiedDiff, createDiffState, closedDiffState, drawDiffViewer, hunkOffsets,
} from "../src/interactive/diff-viewer.js"
import { normalizeParts, partKey } from "../src/interactive/parts.js"
import { Grid } from "../src/interactive/grid.js"
import { computeRegions } from "../src/interactive/layout.js"
import {
  CONFIRM_DISABLE_TEXT, readContractEnabled, setContractEnabled, operatorContractText,
} from "../src/interactive/operator-contract.js"
import { createWidgets, renderAll, hitTestAll, drawContractConfirm, WHEEL_DIVISOR } from "../src/interactive/widgets.js"
import {
  filterSlash, slashQueryFromComposer, isSlashDraft, LOCAL_SLASH_NAMES,
  paletteEntries, PALETTE_ACTIONS, SLASH_COMMANDS,
} from "../src/interactive/slash.js"
import { SETTINGS_SECTIONS, settingsRows, clampSettings } from "../src/interactive/settings.js"
import { openEventStream, classifyEvent, applyStreamEvent, STREAM_SOURCE } from "../src/interactive/stream.js"
import { kittyImageSequence, nativeBackdropEnabled, IMAGE_SOURCE } from "../src/interactive/backdrop.js"
import { NOTICE_TEXT, copyToClipboard, selectionText, blockText } from "../src/interactive/clipboard.js"
import {
  messageText, messageRole, messageSourceID, messageContentParts, buildSeedEntries, hasUserMessage,
} from "../src/interactive/messages.js"
import { homeDir, stateRoot, configRoot } from "../src/interactive/platform.js"
import { MODE_ENTRIES, filteredModes, applyMode } from "../src/interactive/modes.js"
import {
  listAccounts, addPoolKey, removePoolKey, changePoolKey, setPoolPriority,
  addMainAccount, removeMainAccount, changeMainAccount, maskKey, revealKey,
} from "../src/interactive/accounts.js"
import { POPUP_MESSAGES, ERROR_MESSAGES, COMMON_UPSTREAM_ERRORS, renderError } from "../src/interactive/errors.js"
import { parseServerDraft, mergeServerConfig } from "../src/interactive/mcp-add.js"
import {
  shouldShowOnboarding, shouldRouteLimitlessToGuide, completeOnboarding, skipLimitless,
  onboardingLayout, paintOnboarding, hitTestOnboarding, onboardingStepFromKey,
} from "../src/interactive/onboarding.js"
import { resolveDocUrl, openBrowser } from "../src/interactive/support.js"
import { motionEnabled } from "../src/interactive/motion.js"
import { readUpdateCache, readLocalVersion, formatUpdateNotice } from "../src/interactive/update.js"
import {
  TURBO_LABEL, TURBO_ON_COLOR, TURBO_OFF_COLOR, TURBO_GLOW, TURBO_DISCLAIMER,
  TURBO_STATE_PATH, TURBO_CONFIG_PATH, TURBO_SOURCE_CONFIG,
  turboDisclaimer, slimConfig, initialTurboState, toggleTurbo, confirmTurbo,
  adminAccessFor, turboButtonRect, hitTestTurbo, turboButtonLabel, turboButtonColors,
} from "../src/interactive/turbo.js"
import {
  applyLimitlessRegions, paintLimitlessButton, hitTestLimitless,
  armLimitless, disarmLimitless, getLimitlessState, onLimitlessStateChanged,
} from "../src/interactive/limitless.js"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const STATE = stateRoot()
const LAUNCHER = process.env.STEALTHCODE_LAUNCHER || path.join(STATE, "bin", "stealthcode")
const GUI_LOG = path.join(ROOT, "var", "engine", "gui.log")
function logGui(message) {
  try {
    fs.appendFileSync(GUI_LOG, `${new Date().toISOString()} ${String(message).slice(0, 600)}\n`)
  } catch {}
}
const PINNED_FILE = path.join(STATE, "pinned-sessions.json")
// Where the operator left off. Reopening lands there instead of on whichever
// session happens to have the newest timestamp (often an unused empty one).
const LAST_SESSION_FILE = path.join(STATE, "state", "last-session.json")

const MAX_TABS = 6
// The engine serves messages newest-first: default page 50, max 200, with a
// `cursor.next` for older pages. Seeding reads chronological history; the live
// poll only needs the newest page.
const MESSAGE_PAGE_LIMIT = 200
const SEED_PAGE_CAP = 3
const POLL_WINDOW = 50
// Used only when /api/model does not publish a real limit for the active model.
export const CONTEXT_WINDOW_FALLBACK = 200_000
const TEST_MODE = process.env.STEALTHCODE_TEST === "1"

/** Raise a footer notice and a popup toast. Pure state; no I/O. */
function notify(text, level = "info", ttl = 5000) {
  const message = String(text ?? "").trim()
  if (!message) return
  state = setNotice(state, message)
  notificationSeq += 1
  state = pushNotification(state, {
    id: `toast-${Date.now()}-${notificationSeq}`,
    text: message,
    level,
    ttl,
  })
  frame()
}

/** Expire old toasts on a slow timer; no timers in fake-input/TEST mode. */
function pruneNotifications() {
  const next = expireNotifications(state)
  if (next === state) return
  state = next
  frame()
}

function startNotificationTimer() {
  if (notificationTimer || inputTestMode || TEST_MODE) return
  notificationTimer = setInterval(pruneNotifications, 1000)
  notificationTimer.unref?.()
}

/** Copy notice lifetime, in milliseconds. */
export const COPY_NOTICE_MS = 2500
/** Fallback when the active model publishes no variants on GET /api/model. */
export const EFFORT_VARIANTS = Object.freeze(["none", "low", "medium", "high", "xhigh", "max"])
/** Reasoning effort applied to any session that arrives without a variant. */
export const DEFAULT_EFFORT = "medium"
let copyTimer = null
let dragActive = false
let notificationSeq = 0
let notificationTimer = null
// Local user bubbles pending engine confirmation: sourceID -> prompt text.
const pendingUserSources = new Map()

let state = initialState()
let modelLimits = []
let sessionID = process.env.STEALTHCODE_SESSION || ""
// The active session's model identity and reasoning-effort variant. Every
// model switch (picker, /effort, tab change, boot) updates this in memory so
// the next request and the metadata strip both reflect the same choice.
let activeModel = { id: "", providerID: "opencode", variant: "" }
let sessionIDs = []
let sessions = []
let knownAssistants = 0
// Live part stream: partKey -> latest normalized block. Tool parts keep their
// id key so a running card and its completed update collapse into one card.
let liveParts = new Map()
let thinkTimer = null
let replyTimer = null
let thinkingStart = 0
let previousGrid = null
let previousSize = ""
const widgets = createWidgets()
const isTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY)

// --- Overlay state --------------------------------------------------------
// ctrl+p palette and the /models picker are driven here rather than in
// widgets.js so the command registry and widget tree stay untouched. Both
// panels are painted into the transcript rect, after renderAll, and are
// clipped there — status, metadata, footer and composer are never overdrawn.
const OVERLAY = Object.freeze({
  text: 255, muted: 242, dim: 240, accent: 141, raised: 235, surface: 233,
})
let palette = { open: false, query: "", selected: 0 }
let picker = { open: false, models: [], selected: 0, query: "", applied: "" }
let effortPicker = { open: false, variants: [], selected: 0, query: "", applied: "" }
let themePicker = { open: false, themes: THEME_LIST, selected: 0, query: "", previous: "stealthcode", applied: "" }
let accountsModal = {
  open: false,
  selected: 0,
  mode: "list",        // list | add-pool | add-main | change-pool | change-main | priority
  input: "",
  target: null,        // { source, id }
  reveal: false,
  message: "",
  error: "",
  accounts: { main: [], pooled: [], apis: [] },
}
let permissionPrompt = createPermissionState()
let questionPrompt = createQuestionState()
let dialogHit = null
let agentPicker = { open: false, agents: [...BUILTIN_AGENTS], selected: 0, query: "" }
let modePicker = { open: false, selected: 0, query: "" }
let sessionPicker = { open: false, selected: 0, query: "", renameMode: false, renameText: "" }
let mcpModal = { open: false, selected: 0, query: "", add: false, addStep: 0, addName: "", addType: "local", addValue: "" }
let helpModal = { open: false, selected: 0, query: "" }
// Additive Settings overlay. In-memory only; no config/session/auth writes.
let settingsOpen = false
let settingsSection = 0
let settingsSelected = 0
let settingsQuery = ""
let pinnedSessions = new Set()
let mentionMenu = { open: false, selected: 0, dismissed: false, files: [] }
let shellMode = false
let queuedPrompts = []
// Parallel to queuedPrompts: "prompt" (default) or "ask" (non-interrupt question).
let queuedKinds = []
let shellRunner = (cmd) => execSync(cmd, { cwd: process.cwd(), encoding: "utf8", timeout: 15000 })
let leaderPending = false
let sidebarHidden = false
let findBar = { open: false, query: "", matches: [], index: 0 }
let undoneStack = []
let diffViewer = closedDiffState()
let injectedDiff = null
let injectedEngineMessages = null
// First-run terminal guide. A fresh install opens it once; after completion it
// is reachable with /guide, and the last step can pin LIMITLESS to its guide.
let onboardingOpen = false
let onboardingSelected = 0
let onboardingLayoutCurrent = null
let browserOpener = null // injectable in tests
const DOUBLE_ESC_MS = 450
let lastEscAt = 0
let lastCtrlCAt = 0
let quitRequests = 0
let promptHistory = []
let historyIndex = -1
let historyDraft = ""
let messageMenu = { open: false, kind: "", index: -1, blockId: "", selectId: "", selected: 0, options: [] }
let hoverTab = { index: -1, since: 0, offset: 0 }
let hoverTimer = null
const HOVER_DELAY_MS = 1500
let modelCatalog = []
let injectedModels = null
let overlayRect = null
// Operator-contract confirmation bar. The tag in the status gap is always
// clickable; the bar asks before changing the persisted opt-out flag.
let contractConfirm = { open: false, selected: 0, rects: null }

function openContractConfirm() {
  contractConfirm = { open: true, selected: 0, rects: null }
  frame()
}

function closeContractConfirm(apply = false) {
  if (apply) {
    const enabled = !readContractEnabled(STATE)
    setContractEnabled(STATE, enabled)
    state = setNotice(state, enabled ? "operator contract: on" : "operator contract: off")
  }
  contractConfirm = { open: false, selected: 0, rects: null }
  frame()
}

// --- Turbo mode ------------------------------------------------------------
// `turbo` is the pure state machine from turbo.js. The driver alone owns the
// config files, the STEALTHCODE_CONFIG env var and the persisted state file.
let turbo = initialTurboState()
let turboModal = { open: false, selected: 0 }
let turboHit = null
let turboPreviousConfig = ""
const HOME_DIR = homeDir()
function defaultTurboPaths() {
  return {
    state: path.join(HOME_DIR, ".stealthcode/state/turbo.json"),
    config: path.join(HOME_DIR, ".stealthcode/config/opencode/opencode.turbo.json"),
    source: path.join(ROOT, TURBO_SOURCE_CONFIG),
  }
}
let turboPaths = defaultTurboPaths()
/** Observable I/O intents from turbo flows; pure tests never touch disk. */
export const turboLog = []

// --- Limitless driver (additive; the controller owns the flag file) -----
let limitlessLastState = getLimitlessState()
onLimitlessStateChanged((next) => {
  limitlessLastState = next
  notify(next === "ARM_FAILED"
    ? "LIMITLESS ARM FAILED — halted, no recovery"
    : `LIMITLESS ${next}`, next === "ARM_FAILED" ? "error" : next === "ARMED" ? "spicy" : "info")
})

function openGuide(kind = "support") {
  const url = resolveDocUrl(kind)
  const ok = openBrowser(url, browserOpener || undefined)
  state = setNotice(state, ok
    ? `opened ${kind} guide in your browser`
    : `could not open the browser — see docs/site/`)
}

/** "skip for now" pins LIMITLESS to the guide instead of the arm controller. */
function closeOnboarding({ skipped = false } = {}) {
  try {
    if (skipped) skipLimitless(STATE)
    else completeOnboarding(STATE)
  } catch { /* a read-only home must not freeze the interface */ }
  onboardingOpen = false
  onboardingLayoutCurrent = null
}

function openOnboarding() {
  onboardingOpen = true
  onboardingSelected = 0
}

async function handleLimitlessClick() {
  if (onboardingOpen) return
  if (shouldRouteLimitlessToGuide(STATE)) {
    openGuide("limitless")
    frame()
    return
  }
  if (!sessionID || !/^ses_/.test(sessionID)) {
    state = setNotice(state, "LIMITLESS needs an active ses_ session")
    frame()
    return
  }
  const next = getLimitlessState() === "DISARMED"
    ? await armLimitless(sessionID)
    : await disarmLimitless()
  state = setNotice(state, `LIMITLESS ${next}`)
  frame()
}

// --- Input-path test hooks -------------------------------------------------
// The key path below is driven by a fake byte stream in the unit tests. TEST_MODE
// suppresses engine I/O and timers so a feed can be asserted synchronously.
export const submitLog = []
export const transportCalls = []
let inputTestMode = false
let promptTransport = api

/** Reset the input path to a known, engine-free state for a fake key sequence. */
export function resetInputForTests({ session = "ses_test_input", models, model, variant = "", rate = "" } = {}) {
  inputTestMode = true
  sessionID = String(session)
  state = initialState()
  if (model) {
    const source = typeof model === "string" ? { id: model } : model
    const id = String(source.id || "")
    const v = String(source.variant ?? variant ?? "")
    activeModel = {
      id,
      providerID: String(source.providerID || "opencode"),
      variant: v,
    }
    if (id) state = setModel(state, `${id}${v ? ` · ${v}` : ""}`)
  }
  if (rate) state = { ...state, rate: String(rate) }
  submitLog.length = 0
  transportCalls.length = 0
  promptTransport = (method, route, body) => {
    transportCalls.push({ method, route, body })
    return {}
  }
  widgets.composer.scroll = 0
  widgets.composer.lastText = null
  widgets.composer.lastCursor = -1
  inputBuffer = ""
  onboardingOpen = false
  onboardingSelected = 0
  onboardingLayoutCurrent = null
  browserOpener = null
  contractConfirm = { open: false, selected: 0, rects: null }
  dragActive = false
  if (copyTimer) { clearTimeout(copyTimer); copyTimer = null }
  widgets.transcript.endDrag()
  widgets.transcript.wheelRemainder = 0
  palette = { open: false, query: "", selected: 0 }
  picker = { open: false, models: [], selected: 0, query: "", applied: "" }
  effortPicker = { open: false, variants: [], selected: 0, query: "", applied: "" }
  themePicker = { open: false, themes: THEME_LIST, selected: 0, query: "", previous: "stealthcode", applied: "" }
  permissionPrompt = createPermissionState()
  questionPrompt = createQuestionState()
  dialogHit = null
  agentPicker = { open: false, agents: [...BUILTIN_AGENTS], selected: 0, query: "" }
  modePicker = { open: false, selected: 0, query: "" }
  sessionPicker = { open: false, selected: 0, query: "", renameMode: false, renameText: "" }
  mcpModal = { open: false, selected: 0, query: "", add: false, addStep: 0, addName: "", addType: "local", addValue: "" }
  helpModal = { open: false, selected: 0, query: "" }
  settingsOpen = false
  settingsSection = 0
  settingsSelected = 0
  settingsQuery = ""
  pinnedSessions = new Set()
  sessions = []
  mentionMenu = { open: false, selected: 0, dismissed: false, files: [] }
  shellMode = false
  queuedPrompts = []
  queuedKinds = []
  shellRunner = (cmd) => execSync(cmd, { cwd: process.cwd(), encoding: "utf8", timeout: 15000 })
  leaderPending = false
  sidebarHidden = false
  findBar = { open: false, query: "", matches: [], index: 0 }
  undoneStack = []
  diffViewer = closedDiffState()
  injectedDiff = null
  injectedEngineMessages = null
  lastEscAt = 0
  lastCtrlCAt = 0
  quitRequests = 0
  promptHistory = []
  historyIndex = -1
  historyDraft = ""
  messageMenu = { open: false, kind: "", index: -1, blockId: "", selectId: "", selected: 0, options: [] }
  hoverTab = { index: -1, since: 0, offset: 0 }
  if (hoverTimer) { clearInterval(hoverTimer); hoverTimer = null }
  overlayRect = null
  turbo = initialTurboState()
  turboModal = { open: false, selected: 0 }
  turboHit = null
  turboLog.length = 0
  turboPaths = defaultTurboPaths()
  if (turboPreviousConfig) process.env.STEALTHCODE_CONFIG = turboPreviousConfig
  else delete process.env.STEALTHCODE_CONFIG
  turboPreviousConfig = ""
  // A test can inject the exact shape GET /api/model returns, so the picker
  // exercises the real normalization path without touching the launcher.
  injectedModels = Array.isArray(models) ? models : null
  modelCatalog = injectedModels ? normalizeModels(injectedModels) : []
  const source = typeof model === "string" ? { id: model } : (model || {})
  activeModel = {
    id: String(source.id || modelCatalog[0]?.id || "hy4-flash-free"),
    providerID: String(source.providerID || "opencode"),
    variant: String(source.variant ?? variant ?? ""),
  }
  return inputSnapshot()
}

/** First-run guide hooks: keep the page testable without a real terminal. */
export function injectOnboardingForTests({ open = true, step = 0 } = {}) {
  onboardingOpen = !!open
  onboardingSelected = Math.max(0, Math.min(4, Number(step) || 0))
  onboardingLayoutCurrent = null
}

export function setPendingUserForTests(source, raw, framed) {
  pendingUserSources.set(String(source), { raw: String(raw), framed: String(framed ?? raw) })
}

export function injectContractConfirmForTests({ open = true, selected = 0 } = {}) {
  contractConfirm = { open: !!open, selected, rects: null }
}

export function contractSnapshotForTests() {
  return { open: contractConfirm.open, selected: contractConfirm.selected, rects: contractConfirm.rects }
}

export function setBrowserOpenerForTests(runner) {
  browserOpener = typeof runner === "function" ? runner : null
}

export function onboardingSnapshotForTests() {
  return {
    open: onboardingOpen,
    step: onboardingSelected,
    hasLayout: !!onboardingLayoutCurrent,
  }
}

export function renderOnboardingForTests(width = 100, height = 30, step = 0, flags = {}) {
  const grid = new Grid(width, height)
  const layout = onboardingLayout(width, height, step, flags)
  paintOnboarding(grid, layout, flags)
  return { grid, layout }
}

/** Inject a fake GET /api/model payload for picker tests. */
export function injectModelsForTests(models) {
  injectedModels = Array.isArray(models) ? models : null
  modelCatalog = injectedModels ? normalizeModels(injectedModels) : []
  return [...modelCatalog]
}

/** Inject a permission prompt for dialog tests. */
export function injectPermissionForTests(perm) {
  permissionPrompt = createPermissionState(perm)
}

/** Inject a question prompt for dialog tests. */
export function injectQuestionForTests(question) {
  questionPrompt = createQuestionState(question)
}

/** Inject fake sessions for session picker tests. */
export function injectSessionsForTests(list) {
  sessions = Array.isArray(list) ? list.map((s) => ({ ...s })) : []
}

/** Redirect turbo state/config paths for an isolated test run. */
export function injectTurboPathsForTests(paths = {}) {
  turboPaths = { ...turboPaths, ...paths }
  turboLog.length = 0
  return { ...turboPaths }
}

/** Pure projection: the effort a session should receive on activation. */
export function defaultVariantForSession(session) {
  const raw = session?.model
  const variant = typeof raw === "object" && raw !== null ? String(raw?.variant ?? "") : ""
  return variant ? "" : DEFAULT_EFFORT
}

/** Drive the boot-time effort default through the fake transport. */
export function applyDefaultEffortForTests(session = {}) {
  const applied = ensureDefaultEffort(session)
  return { applied, ...inputSnapshot() }
}

/** Inject fake workspace files for @ autocomplete tests. */
export function injectFilesForTests(files) {
  mentionMenu.files = Array.isArray(files) ? [...files] : []
}

/** Inject a fake shell runner for ! shell mode tests. */
export function injectShellRunnerForTests(fn) {
  shellRunner = typeof fn === "function" ? fn : shellRunner
}

/** Inject a fake unified diff string or parsed file list for diff viewer tests. */
export function injectDiffForTests(rawOrFiles) {
  injectedDiff = typeof rawOrFiles === "string"
    ? parseUnifiedDiff(rawOrFiles)
    : Array.isArray(rawOrFiles) ? rawOrFiles : []
}

/** Inject a fake GET /api/session/{id}/message payload for revert tests. */
export function injectEngineMessagesForTests(messages) {
  injectedEngineMessages = Array.isArray(messages) ? messages : null
}

/** Toggle thinking state for tests (e.g. double-Esc interrupt). */
export function injectThinkingForTests(active = true) {
  state = setThinking(state, active ? { active: true, startedAt: Date.now(), elapsedMs: 0 } : false)
}

/** Advance tab hover timer for tests (e.g. 1.5s marquee scroll). */
export function advanceTabHoverForTests(elapsedMs = 1500) {
  if (hoverTab.index < 0) return
  if (elapsedMs >= HOVER_DELAY_MS) {
    hoverTab.offset += 1
    state = { ...state, hoverTab: { index: hoverTab.index, offset: hoverTab.offset } }
  }
}

/** Observable snapshot of the composer, slash menu and submitted prompts. */
export function inputSnapshot() {
  return {
    composer: String(state.composer ?? ""),
    cursor: Math.trunc(state.cursor) || 0,
    focus: state.focus,
    activeTab: state.activeTab,
    slash: { ...state.slash },
    palette: { ...palette },
    picker: {
      open: picker.open,
      selected: picker.selected,
      query: picker.query,
      applied: picker.applied,
      models: picker.models.map((model) => ({ ...model })),
    },
    effort: {
      open: effortPicker.open,
      selected: effortPicker.selected,
      query: effortPicker.query,
      applied: effortPicker.applied,
      variants: [...effortPicker.variants],
    },
    themePicker: {
      open: themePicker.open,
      selected: themePicker.selected,
      query: themePicker.query,
      previous: themePicker.previous,
      applied: themePicker.applied,
      active: state.theme,
    },
    permissionPrompt: {
      open: permissionPrompt.open,
      rejectMode: permissionPrompt.rejectMode,
      selected: permissionPrompt.selected,
      fullscreen: permissionPrompt.fullscreen,
      reason: permissionPrompt.reason,
      id: permissionPrompt.permission?.id || "",
    },
    questionPrompt: {
      open: questionPrompt.open,
      selected: questionPrompt.selected,
      checked: [...questionPrompt.checked],
      customText: questionPrompt.customText,
      id: questionPrompt.question?.id || "",
    },
    agentPicker: { open: agentPicker.open, selected: agentPicker.selected, query: agentPicker.query, agent: state.agent },
    sessionPicker: {
      open: sessionPicker.open,
      selected: sessionPicker.selected,
      query: sessionPicker.query,
      renameMode: sessionPicker.renameMode,
      pinned: [...pinnedSessions],
      sessionID,
    },
    mcpModal: { open: mcpModal.open, selected: mcpModal.selected, add: mcpModal.add, addStep: mcpModal.addStep },
    tabs: (state.tabs || []).map((tab) => ({ name: tab.name, id: tab.id })),
    sessions: (sessions || []).map((entry) => String(entry?.id ?? "")),
    helpModal: { open: helpModal.open, selected: helpModal.selected, query: helpModal.query },
    mentionMenu: { open: mentionMenu.open, selected: mentionMenu.selected },
    shellMode,
    queuedPrompts: [...queuedPrompts],
    queuedKinds: [...queuedKinds],
    leaderPending,
    sidebarHidden,
    findBar: { ...findBar, matches: [...findBar.matches] },
    diffViewer: {
      open: diffViewer.open,
      selectedFile: diffViewer.selectedFile,
      scroll: diffViewer.scroll,
      mode: diffViewer.mode,
      showTree: diffViewer.showTree,
      fullscreen: diffViewer.fullscreen,
      reviewed: [...diffViewer.reviewed],
      files: diffViewer.files.length,
    },
    thinkingActive: Boolean(state.thinking?.active),
    messageMenu: {
      open: messageMenu.open,
      kind: messageMenu.kind,
      index: messageMenu.index,
      selected: messageMenu.selected,
      options: [...messageMenu.options],
    },
    model: String(state.model ?? ""),
    activeVariant: String(activeModel.variant ?? ""),
    overlay: overlayRect ? { ...overlayRect } : null,
    notice: String(state.notice ?? ""),
    scroll: Math.trunc(state.scroll) || 0,
    selection: state.selection ? { ...state.selection } : null,
    messages: (state.messages || []).map((m) => ({ role: m.role, text: m.text })),
    submissions: submitLog.map((entry) => ({ ...entry })),
    turbo: {
      active: turbo.active,
      pending: turbo.pending,
      modalOpen: turboModal.open,
      admin: adminAccessFor(turbo).level,
      configEnv: process.env.STEALTHCODE_CONFIG || "",
      paths: { ...turboPaths },
      log: turboLog.map((entry) => ({ ...entry })),
    },
  }
}

/**
 * Reserve the bottom-right status cells for the TURBO tile. The widget tree
 * renders into the trimmed status rect, so the StealthCode badge moves left by
 * exactly the button width plus its glow gap. Nothing outside status changes.
 */
function turboRenderRegions(regions) {
  const button = turboButtonRect(regions.status)
  if (!button) return { ...regions, statusFull: regions.status }
  return {
    ...regions,
    status: { ...regions.status, w: Math.max(1, regions.status.w - button.w - 1) },
    statusFull: regions.status,
    turboRect: button,
  }
}

/** LIMITLESS tile sits immediately left of TURBO; turbo geometry is untouched. */
function paintLimitlessTile(grid, regions) {
  applyLimitlessRegions(regions)
  return paintLimitlessButton(grid, regions, limitlessLastState)
}

/** Paint the tile after renderAll, directly over the reserved status cells. */
function paintTurboButton(grid, regions) {
  const rect = turboButtonRect(regions.statusFull || regions.status)
  if (!rect) return null
  const active = turbo.active
  const colors = turboButtonColors(active)
  const theme = resolveTheme(state)
  const bg = active ? colors.bg : theme.raised
  grid.withClip(regions.statusFull || regions.status, () => {
    grid.fillRect(rect.x, rect.y, rect.w, 1, " ", colors.fg, bg, colors.bold)
    grid.drawText(rect.x, rect.y,
      turboButtonLabel(active).padEnd(rect.w).slice(0, rect.w), colors.fg, bg, colors.bold)
    if (active && rect.x > (regions.statusFull?.x ?? 0)) {
      grid.set(rect.x - 1, rect.y, TURBO_GLOW, TURBO_ON_COLOR, theme.raised, true)
    }
  })
  return rect
}

/**
 * Render the current UI (including an open palette or picker) into a detached
 * grid. Used by tests and by the verification harness to inspect the REAL
 * painted frame without a terminal.
 */
export function renderFrameForTests({ width = 100, height = 24 } = {}) {
  const base = computeRegions(width, height)
  if (sidebarHidden) { base.rightPanel = null; base.divider = null }
  const regions = turboRenderRegions(base)
  applyLimitlessRegions(regions)
  const grid = new Grid(width, height)
  let renderErrorInfo = null
  try {
    renderAll(widgets, grid, regions, overlayState(state))
    drawOverlays(grid, regions)
  } catch (error) {
    renderErrorInfo = paintRenderError(grid, error, width, height, "renderFrameForTests")
  }
  let turboRect = null
  try { if (!onboardingOpen) turboRect = paintTurboButton(grid, regions) } catch { /* skip */ }
  renderErrorInfo = renderErrorInfo || null
  void renderErrorInfo
  const limitlessRect = regions.limitlessRect ? { ...regions.limitlessRect } : null
  return {
    lines: grid.lines(), regions: base, widgets, grid,
    overlay: overlayRect ? { ...overlayRect } : null,
    turboRect: turboRect ? { ...turboRect } : null,
    limitlessRect: limitlessRect ? { ...limitlessRect } : null,
  }
}

/** Feed raw terminal bytes through the real parser and key dispatcher. */
export function feedInput(chunk) {
  consumeInput(chunk)
  return inputSnapshot()
}

/** Pure helper: no image bytes can ever reach a non-TTY stdout. */
export function backdropImageWanted(tty, env = process.env) {
  return Boolean(tty) && nativeBackdropEnabled(env)
}

/** Diagnostic for tests and logs; never written to stdout. */
export function backdropInfo() {
  return { ...IMAGE_SOURCE, wanted: backdropImageWanted(isTTY) }
}

const NATIVE_BACKDROP = backdropImageWanted(isTTY)
let backdropImageSent = false
let backdropImageSize = ""
if (NATIVE_BACKDROP) state = { ...state, nativeBackdrop: true }

function write(text) {
  try {
    fs.writeSync(1, text)
  } catch {
    process.stdout.write(text)
  }
}

// --- Engine bridge --------------------------------------------------------
// stdout only. stderr is piped and ignored; defensive node diagnostic filter
// in case a launcher ever forwards warnings on stdout.
function api(method, route, body) {
  const args = ["api", method, route]
  if (body !== undefined) args.push("-d", JSON.stringify(body))
  const out = execFileSync(LAUNCHER, args, {
    encoding: "utf8",
    timeout: 30000,
    maxBuffer: 32 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, STEALTHCODE_ROOT: STATE },
  })
  const clean = String(out ?? "")
    .split("\n")
    .filter((line) => !/^\s*\(node:\d+\)/.test(line))
    .join("\n")
  // The whole stdout is normally one JSON value. Only fall back to scanning
  // when noise surrounds it, and take the FIRST balanced top-level value —
  // the last "{...}" is often a nested field such as "location".
  try { return JSON.parse(clean) } catch {}
  const starts = []
  for (let i = 0; i < clean.length; i += 1) {
    if (clean[i] === "{" || clean[i] === "[") starts.push(i)
  }
  for (let s = 0; s < starts.length; s += 1) {
    const start = starts[s]
    const open = clean[start]
    const close = open === "{" ? "}" : "]"
    let depth = 0
    let inString = false
    let escaped = false
    for (let i = start; i < clean.length; i += 1) {
      const c = clean[i]
      if (inString) {
        if (escaped) escaped = false
        else if (c === "\\") escaped = true
        else if (c === '"') inString = false
        continue
      }
      if (c === '"') { inString = true; continue }
      if (c === open) depth += 1
      else if (c === close && --depth === 0) {
        try { return JSON.parse(clean.slice(start, i + 1)) } catch { break }
      }
    }
  }
  return null
}

/**
 * The launcher truncates large JSON responses when its CLI exits (a 2.5 MB
 * context payload arrives as ~650 KB). Read that route from the instance's
 * own private service instead, using the same credentials as the event stream.
 */
function apiGetHttp(route) {
  return new Promise((resolve) => {
    let service = null
    for (const candidate of [
      path.join(STATE, "state/opencode/service.json"),
      path.join(STATE, "config/opencode/service.json"),
    ]) {
      try { service = JSON.parse(fs.readFileSync(candidate, "utf8")); break } catch {}
    }
    if (!service) {
      resolve(null)
      return
    }
    const headers = {}
    if (service.password) {
      headers.Authorization = `Basic ${Buffer.from(`opencode:${service.password}`).toString("base64")}`
    }
    const request = http.get({
      host: "127.0.0.1",
      port: Number(service.port) || 49375,
      path: route,
      headers,
      timeout: 15000,
    }, (response) => {
      let body = ""
      response.setEncoding("utf8")
      response.on("data", (chunk) => { body += chunk })
      response.on("end", () => {
        if (response.statusCode !== 200) {
          resolve(null)
          return
        }
        try { resolve(JSON.parse(body)) } catch { resolve(null) }
      })
    })
    request.on("timeout", () => request.destroy())
    request.on("error", () => resolve(null))
  })
}

function truncate(value, width) {
  const s = String(value ?? "")
  return s.length > width && width > 0 ? `${s.slice(0, width - 1)}…` : s
}

/** Metadata row shown above an assistant's rendered parts. */
function assistantMeta(message) {
  const created = Number.isFinite(message?.time?.created) ? message.time.created : 0
  const finished = message?.time?.streamed ?? message?.time?.completed ?? created
  const elapsed = Math.max(0, Number.isFinite(finished) ? finished - created : 0)
  const output = Number.isFinite(message?.tokens?.output) ? message.tokens.output : 0
  const rawModel = message?.modelID ?? message?.model
  const model = typeof rawModel === "string" ? rawModel : (rawModel?.id || state.model)
  return {
    agent: state.agent,
    model,
    time: created ? new Date(created).toISOString() : "",
    duration: formatElapsed(elapsed),
    rate: elapsed > 0 ? `${(output / (elapsed / 1000)).toFixed(1)} tok/s` : "—",
  }
}

/**
 * Keep the persistent composer strip's token rate live. Derived from the most
 * recent assistant turn's output tokens divided by its elapsed wall time.
 */
function refreshTokenRate(messages) {
  const assistants = (Array.isArray(messages) ? messages : [])
    .filter((m) => (m?.role || m?.type) === "assistant")
  const last = assistants.at(-1)
  let rate = "— tok/s"
  if (last) {
    const meta = assistantMeta(last)
    if (meta.rate && meta.rate !== "—") {
      rate = meta.rate.includes("tok/s") ? meta.rate : `${meta.rate} tok/s`
    }
  }
  state = { ...state, rate }
  return rate
}

/**
 * Normalize one engine part into a renderable block. The engine stores tool
 * output inside `state.content`; parts.js reads top-level `content`, so lift
 * it before normalizing. Nothing is mutated.
 */
function normalizeMessagePart(part, message, index = 0) {
  if (!part || typeof part !== "object") return null
  const source = { ...part }
  if (!source.content && Array.isArray(source.state?.content)) source.content = source.state.content
  if (source.output === undefined && source.state?.output !== undefined) source.output = source.state.output
  const block = normalizeParts([source], assistantMeta(message))[0] || null
  // Stable identity for text/reasoning: the engine part index inside its
  // message. Without it, two blocks with the same words collapsed through
  // partKey and one of them vanished.
  if (block && (block.kind === "text" || block.kind === "reasoning") && block.id === undefined) {
    const messageID = messageSourceID(message)
    if (messageID) block.id = `${messageID}:${index}`
  }
  return block
}

/** Replace one block in place by its part key, preserving transcript scroll. */
function replaceBlock(current, key, block) {
  const blocks = (Array.isArray(current.blocks) ? current.blocks : [])
    .map((item) => (partKey(item) === key ? { ...block } : item))
  return { ...current, blocks }
}

/**
 * Reconcile one optimistic user bubble with the engine copy of the same turn.
 *
 * The TUI shows the operator's raw words while the engine stores the framed
 * text (or the unframed text when the contract is opted out). Matching by raw
 * text alone made the local bubble look unrelated: pollReply appended a second
 * user message and seedMessages replaced the local one. Adopt the engine id
 * onto the local bubble so later polls dedupe by source id.
 */
export function reconcilePendingUser(current, message) {
  const engineID = messageSourceID(message)
  const engineText = messageText(message).trim()
  if (!engineText) return current
  let localSource = ""
  for (const [source, pending] of pendingUserSources) {
    const raw = String(pending?.raw ?? "")
    const framed = String(pending?.framed ?? raw)
    if ((engineID && source === engineID) || engineText === framed || engineText === raw
        || (raw && engineText.endsWith(raw))) {
      localSource = source
      break
    }
  }
  if (localSource) {
    pendingUserSources.delete(localSource)
    if (engineID) {
      let touched = false
      const messages = (current.messages || []).map((entry) => {
        if (touched || entry?.sourceID !== localSource) return entry
        touched = true
        return { ...entry, sourceID: engineID }
      })
      if (touched) return { ...current, messages }
    }
    return current
  }
  if (hasUserMessage(current, message)) return current
  return appendMessage(current, {
    role: "user",
    text: engineText,
    sourceID: engineID,
    meta: { agent: current.agent, model: current.model },
  })
}

/**
 * Merge engine parts into the live block list without duplicating an answer.
 * SSE text deltas are keyed by partial text; the engine snapshot holds the
 * complete text. When both paths append, the same reply paints twice. A
 * matching prefix is replaced in place, then duplicate keys are collapsed.
 */
export function mergeEngineBlocks(current, incoming, messageID = "") {
  let next = current
  for (const block of incoming) {
    if (!block || typeof block !== "object") continue
    const key = partKey(block)
    const existing = (next.blocks || []).find((item) => partKey(item) === key)
    if (existing) {
      if (JSON.stringify(existing) !== JSON.stringify(block)) next = replaceBlock(next, key, block)
      continue
    }
    // A streamed SSE partial is keyed by its growing text, the engine snapshot
    // by the whole part. Replace the partial only when the full text provably
    // extends it and both belong to the same assistant message. Anything less
    // certain appends: never destroy an already painted block.
    const full = String(block.text ?? "")
    const at = full && messageID ? (next.blocks || []).findIndex((item) => {
      if (!item || item.kind !== block.kind) return false
      if (!item.id || !String(item.id).startsWith(messageID)) return false
      const partial = String(item.text ?? "")
      // Strict extension only: equal text with a different id is a distinct
      // part of the answer, not a stale copy of it.
      return partial.length > 0 && full.length > partial.length && full.startsWith(partial)
    }) : -1
    if (at >= 0) {
      const previous = next.blocks[at]
      next = replaceBlock(next, partKey(previous), { ...block, id: previous.id ?? block.id })
      continue
    }
    next = appendBlock(next, block)
  }
  return next
}

/**
 * Engine token usage is always per-turn or per-context-entry, never a context
 * gauge: the `tokens` object on /api/session is cumulative for the whole
 * session. These helpers only consume context-payload or message usage.
 */
export function compactToken(value) {
  if (value === null || value === undefined || value === "") return "—"
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return "—"
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`
  return String(Math.trunc(n))
}

export function contextPercent(tokens, windowSize = CONTEXT_WINDOW_FALLBACK) {
  const n = Number(tokens)
  const window = Number(windowSize)
  if (!Number.isFinite(n) || !Number.isFinite(window) || window <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((n / window) * 100)))
}

/** Collapse one usage object into a token count, or null when none is present. */
export function tokenTotal(usage) {
  if (!usage || typeof usage !== "object") return null
  if (Number.isFinite(usage.total)) return Math.max(0, Math.round(usage.total))
  let total = 0
  let found = false
  for (const key of ["input", "output", "reasoning", "inputTokens", "outputTokens", "promptTokens", "completionTokens"]) {
    const value = Number(usage[key])
    if (Number.isFinite(value) && value >= 0) {
      total += value
      found = true
    }
  }
  const cache = usage.cache
  if (cache && typeof cache === "object") {
    for (const key of ["read", "write"]) {
      const value = Number(cache[key])
      if (Number.isFinite(value) && value >= 0) {
        total += value
        found = true
      }
    }
  }
  return found ? Math.max(0, Math.round(total)) : null
}

/**
 * Current context usage from GET /api/session/{id}/context. The newest entry
 * with an explicit numeric token field wins; if none exists, the compaction
 * summary's `recent` text is converted at ~4 characters per token.
 */
export function contextTokensFromEntries(data) {
  if (!Array.isArray(data)) return null
  for (let i = data.length - 1; i >= 0; i -= 1) {
    const entry = data[i]
    const candidates = [entry?.tokens, entry?.usage, entry?.metadata?.tokens, entry?.metadata?.usage]
    for (const candidate of candidates) {
      const count = tokenTotal(candidate)
      if (count !== null) return count
    }
  }
  let chars = 0
  let found = false
  for (const entry of data) {
    const recent = entry?.metadata?.recent
    if (typeof recent === "string") {
      chars += recent.length
      found = true
    }
  }
  return found ? Math.max(0, Math.round(chars / 4)) : null
}

/** Fallback: the last assistant turn's per-turn usage, never session totals. */
export function assistantTokensFromMessages(messages) {
  if (!Array.isArray(messages)) return null
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i]
    if ((message?.role || message?.type) !== "assistant") continue
    const count = tokenTotal(message?.tokens)
    if (count !== null) return count
  }
  return null
}

/** Real model limit from /api/model, falling back to 200000 when unknown. */
export function contextWindowFor(model, models) {
  const id = typeof model === "string" ? model : (model?.modelID || model?.id || model?.model?.id || "")
  if (!id) return CONTEXT_WINDOW_FALLBACK
  const providerID = typeof model === "object"
    ? (model?.providerID || model?.model?.providerID || "")
    : ""
  const list = Array.isArray(models) ? models : []
  const match = list.find((entry) => entry?.id === id
    && (!providerID || !entry.providerID || entry.providerID === providerID))
    || list.find((entry) => entry?.id === id)
  const limit = Number(match?.limit?.context)
  return Number.isFinite(limit) && limit > 0 ? Math.round(limit) : CONTEXT_WINDOW_FALLBACK
}

/**
 * Build the meter from a context payload. Cumulative session tokens are not
 * read at all. `label` is "—" when no per-turn or context usage is available.
 */
export function buildContext({ session, contextData, messages, models } = {}) {
  const fromContext = contextTokensFromEntries(contextData)
  const tokens = fromContext ?? assistantTokensFromMessages(messages)
  const model = session?.model
    || messages?.at(-1)?.model
    || messages?.at(-1)?.modelID
    || ""
  const window = contextWindowFor(model, models)
  if (tokens === null) {
    return { tokens: null, percent: 0, window, label: "—", source: "unavailable" }
  }
  return {
    tokens,
    percent: contextPercent(tokens, window),
    window,
    label: compactToken(tokens),
    source: fromContext !== null ? "context" : "message",
  }
}

/** Query the model catalogue once and remember each model's context limit. */
export function loadModelLimits() {
  try {
    const models = api("GET", "/api/model")?.data
    modelLimits = Array.isArray(models) ? models : []
  } catch {
    modelLimits = []
  }
  return modelLimits
}

/** Reduce a GET /api/model payload to the fields the picker needs. */
function normalizeModels(data) {
  return (Array.isArray(data) ? data : []).map((entry) => ({
    id: String(entry?.id ?? entry?.modelID ?? ""),
    providerID: String(entry?.providerID ?? "opencode"),
    name: String(entry?.name ?? entry?.id ?? ""),
    context: Number(entry?.limit?.context) || 0,
    variants: (Array.isArray(entry?.variants) ? entry.variants : [])
      .map((variant) => String(variant?.id ?? variant?.settings?.reasoningEffort ?? ""))
      .filter(Boolean),
  })).filter((entry) => entry.id)
}

/** Real catalogue from GET /api/model, reused from the boot-time fetch. */
function loadModelCatalog() {
  const data = injectedModels || (modelLimits.length ? modelLimits : loadModelLimits())
  modelCatalog = normalizeModels(data)
  return modelCatalog
}

/** GET /api/session/{id}/context, preferring the untruncated HTTP response. */
async function fetchContextData(id) {
  const route = `/api/session/${encodeURIComponent(id)}/context`
  const response = await apiGetHttp(route)
  if (Array.isArray(response?.data)) return response.data
  try {
    const fallback = api("GET", route)
    return Array.isArray(fallback?.data) ? fallback.data : null
  } catch {
    return null
  }
}

/** Live probe used by the verification harness; no side effects on UI state. */
export async function probeContext(id, session) {
  const contextData = await fetchContextData(id)
  let messages = []
  try {
    const response = api("GET", `/api/session/${id}/message`)
    messages = Array.isArray(response?.data) ? response.data : []
  } catch { messages = [] }
  if (!modelLimits.length) loadModelLimits()
  return buildContext({ session, contextData, messages, models: modelLimits })
}

/** Apply a context payload to the shared state; missing usage becomes 0/0%. */
function applyContext(context) {
  state = setContext(state, { tokens: context.tokens ?? 0, percent: context.percent })
  return context
}

async function refreshContext(id, session, messages, repaint = false) {
  const contextData = await fetchContextData(id)
  const context = applyContext(buildContext({ session, contextData, messages, models: modelLimits }))
  if (repaint && !TEST_MODE) frame()
  return context
}

function formatElapsed(ms) {
  const total = Math.max(0, Math.trunc(ms / 1000))
  return `${Math.trunc(total / 60)}m ${String(total % 60).padStart(2, "0")}s`
}

function staticMcpRows() {
  const candidates = [
    path.join(STATE, "config/opencode/opencode.json"),
    path.join(configRoot(), "opencode", "opencode.json"),
  ]
  for (const file of candidates) {
    try {
      const cfg = JSON.parse(fs.readFileSync(file, "utf8"))
      const names = Object.keys(cfg?.mcp?.servers || {})
      if (names.length) return names.map((name) => ({ name, status: "connected" }))
    } catch { /* next candidate */ }
  }
  return []
}

function mcpRows(data) {
  if (!Array.isArray(data) || !data.length) return staticMcpRows()
  return data.map((row) => {
    const raw = row?.status && typeof row.status === "object" ? row.status.status : row?.status
    return {
      name: String(row?.name ?? ""),
      status: raw === "failed" || raw === "error" ? "error" : "connected",
    }
  })
}

function loadMcp() {
  let rows
  try {
    rows = mcpRows(api("GET", "/api/mcp")?.data)
  } catch {
    rows = staticMcpRows()
  }
  state = setMCP(state, rows)
}

/**
 * Full session history in chronological order, or null when the engine did
 * not answer. The API is newest-first with a `cursor.next` for older pages, so
 * pages are read newest-to-oldest and then reversed as a whole.
 */
export function fetchSessionMessages(id, transport = promptTransport) {
  const pages = []
  let cursor = ""
  for (let page = 0; page < SEED_PAGE_CAP; page += 1) {
    const query = new URLSearchParams({ limit: String(MESSAGE_PAGE_LIMIT) })
    if (cursor) query.set("cursor", cursor)
    const response = transport("GET", `/api/session/${id}/message?${query}`)
    if (!Array.isArray(response?.data)) return null
    pages.push(response.data)
    cursor = String(response?.cursor?.next || "")
    if (!cursor || !response.data.length) break
  }
  return pages.reverse().flatMap((page) => [...page].reverse())
}

function seedMessages(id) {
  const messages = fetchSessionMessages(id)
  if (messages === null) {
    // Keep whatever is on screen: an unreadable history is not an empty one.
    state = setNotice(state, "history unavailable — keeping the current transcript")
    return null
  }
  refreshTokenRate(messages)
  const seeded = buildSeedEntries(messages, {
    normalizePart: normalizeMessagePart,
    metaFor: (message) => (messageRole(message) === "user"
      ? { agent: state.agent, model: state.model }
      : assistantMeta(message)),
  })
  // A seed that lands while a prompt is in flight must not erase the local
  // bubble: the engine snapshot may not contain it yet.
  const optimistic = (state.messages || []).filter((entry) => entry?.sourceID
    && pendingUserSources.has(entry.sourceID))
  state = setMessages(state, seeded.entries)
  for (const entry of optimistic) {
    const already = (state.messages || []).some((candidate) => candidate?.sourceID === entry.sourceID
      || (candidate?.role === "user" && String(candidate.text ?? "").trim() === String(entry.text ?? "").trim()))
    if (!already) state = appendMessage(state, entry)
  }
  liveParts = new Map(seeded.blocks.map((block) => [partKey(block), block]))
  state = setBlocks(state, id, [])
  state = setTranscriptScroll(state, 0)
  // Same window the live poll reads, so completion detection stays in sync.
  knownAssistants = messages.slice(-POLL_WINDOW).filter((m) => {
    const role = m?.role || m?.type
    return role === "assistant" && Array.isArray(m?.content) && m.content.length > 0
  }).length
  return messages
}

function ensureSession() {
  if (sessionID) return
  if (inputTestMode || TEST_MODE) return
  try {
    const response = promptTransport("POST", "/api/session", {})
    sessionID = response?.data?.id || ""
    if (!sessionID) logGui(`ensureSession: no id in response ${JSON.stringify(response).slice(0, 300)}`)
  } catch (error) {
    sessionID = ""
    logGui(`ensureSession FAILED: ${error?.stack || error?.message || error}`)
  }
  if (sessionID) {
    state = setTabs(state, [...state.tabs, { name: "new session", id: sessionID }])
    sessionIDs = [...sessionIDs, sessionID]
    state = selectTab(state, state.tabs.length - 1)
  }
  state = setNotice(state, sessionID
    ? `engine session ${sessionID.slice(0, 18)}`
    : "engine unavailable — prompts will not send")
}

/** Adopt the active session's model identity and reasoning-effort variant. */
function setActiveModelFromSession(session) {
  const raw = session?.model
  activeModel = {
    id: typeof raw === "string" ? String(raw) : String(raw?.id || raw?.modelID || ""),
    providerID: typeof raw === "object" ? String(raw?.providerID || "opencode") : "opencode",
    variant: typeof raw === "object" ? String(raw?.variant ?? "") : "",
  }
  if (activeModel.id) {
    state = setModel(state, `${activeModel.id}${activeModel.variant ? ` · ${activeModel.variant}` : ""}`)
  }
  return activeModel
}

/**
 * Apply the boot default to a session that carries no reasoning variant. The
 * engine route is POST /api/session/{id}/model; the same body drives the model
 * strip so the strip and the next request agree.
 */
function ensureDefaultEffort(session) {
  const raw = session?.model ?? activeModel
  let providerID = typeof raw === "object" && raw !== null
    ? String(raw?.providerID || "opencode") : "opencode"
  let id = typeof raw === "string" ? String(raw) : String(raw?.id || raw?.modelID || "")
  if (id.includes("/")) {
    const [prefix, rest] = id.split("/", 2)
    if (rest) { if (!providerID || providerID === "opencode") providerID = prefix; id = rest }
  }
  const existing = typeof raw === "object" && raw !== null ? String(raw?.variant ?? "") : ""
  if (existing || !id) return false
  const body = { model: { id, providerID, variant: DEFAULT_EFFORT } }
  try {
    if (sessionID) promptTransport("POST", `/api/session/${sessionID}/model`, body)
  } catch { /* engine down — the strip still reflects the local default */ }
  activeModel = { ...activeModel, ...body.model }
  state = setModel(state, `${id} · ${DEFAULT_EFFORT}`)
  state = setNotice(state, `default effort → ${DEFAULT_EFFORT}`)
  return true
}

/** Read the repo's configured model when the engine publishes no session. */
function configuredModel() {
  try {
    const cfg = JSON.parse(fs.readFileSync(turboPaths.source, "utf8"))
    const value = String(cfg?.model || "")
    const [providerID, id] = value.split("/")
    if (id) return { id, providerID }
  } catch { /* fall through to the pinned default */ }
  return { id: "hy4-flash-free", providerID: "opencode" }
}

// --- Turbo driver ----------------------------------------------------------

function loadTurboState() {
  try {
    const saved = JSON.parse(fs.readFileSync(turboPaths.state, "utf8"))
    turbo = { active: saved?.active === true, pending: false }
  } catch {
    turbo = initialTurboState()
  }
}

function saveTurboState() {
  turboLog.push({ action: "persist", path: turboPaths.state, active: turbo.active })
  if (inputTestMode || TEST_MODE) return
  try {
    fs.mkdirSync(path.dirname(turboPaths.state), { recursive: true })
    fs.writeFileSync(turboPaths.state, `${JSON.stringify({
      active: turbo.active, pending: false, updated: new Date().toISOString(),
    }, null, 2)}\n`)
  } catch { /* state file is best-effort; the live toggle still works */ }
}

function openTurboDisclaimer() {
  closeAllModals()
  turbo = toggleTurbo(turbo)
  turboModal = { open: true, selected: 0 }
  state = setNotice(state, "turbo mode requires explicit confirmation — yes or no")
  frame()
}

function cancelTurbo() {
  turbo = confirmTurbo(turbo, false)
  turboModal.open = false
  turboModal.selected = 0
  state = setNotice(state, "turbo cancelled")
  frame()
}

function activateTurbo() {
  let removed = null
  try {
    const raw = fs.readFileSync(turboPaths.source, "utf8")
    const slim = slimConfig(JSON.parse(raw))
    removed = slim._turbo
    turboLog.push({ action: "slim", path: turboPaths.config, removed: { ...removed } })
    if (!inputTestMode && !TEST_MODE) {
      fs.mkdirSync(path.dirname(turboPaths.config), { recursive: true })
      fs.writeFileSync(turboPaths.config, `${JSON.stringify(slim, null, 2)}\n`)
    }
    if (!turboPreviousConfig) turboPreviousConfig = process.env.STEALTHCODE_CONFIG || ""
    process.env.STEALTHCODE_CONFIG = turboPaths.config
  } catch (error) {
    state = setNotice(state, `turbo config failed: ${String(error?.message || "unknown").slice(0, 60)}`)
    turbo = confirmTurbo(turbo, false)
    turboModal.open = false
    frame()
    return
  }
  turbo = confirmTurbo(turbo, true)
  turboModal.open = false
  turboModal.selected = 0
  saveTurboState()
  const summary = removed
    ? `plugins -${removed.plugins} · mcp -${removed.mcpServers} · commands -${removed.commands} · agents -${removed.agents}`
    : ""
  notify(`TURBO ON — slim config, reduced admin access${summary ? ` · ${summary}` : ""}`, "warning")
  frame()
}

function deactivateTurbo() {
  if (turboPreviousConfig) process.env.STEALTHCODE_CONFIG = turboPreviousConfig
  else delete process.env.STEALTHCODE_CONFIG
  turboPreviousConfig = ""
  turbo = toggleTurbo(turbo)
  turboModal.open = false
  turboModal.selected = 0
  saveTurboState()
  notify("TURBO OFF — full admin access", "success")
  frame()
}

function handleTurboClick() {
  if (turbo.pending) { cancelTurbo(); return }
  if (turbo.active) { deactivateTurbo(); return }
  openTurboDisclaimer()
}

function handleTurboChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27) { cancelTurbo(); return true }
  if (ch === "y" || ch === "Y") { activateTurbo(); return true }
  if (ch === "n" || ch === "N") { cancelTurbo(); return true }
  if (ch === "\r" || ch === "\n") {
    if (turboModal.selected === 0) activateTurbo()
    else cancelTurbo()
    return true
  }
  return false
}

function loadPinnedSessions() {
  try {
    const raw = JSON.parse(fs.readFileSync(PINNED_FILE, "utf8"))
    if (Array.isArray(raw)) pinnedSessions = new Set(raw.filter(Boolean).map(String))
  } catch { /* no pinned file yet */ }
}

function loadLastSession() {
  try {
    const raw = JSON.parse(fs.readFileSync(LAST_SESSION_FILE, "utf8"))
    return typeof raw?.sessionID === "string" ? raw.sessionID : ""
  } catch {
    return ""
  }
}

function saveLastSession(id) {
  const value = String(id ?? "").trim()
  if (!value || inputTestMode) return
  try {
    fs.mkdirSync(path.dirname(LAST_SESSION_FILE), { recursive: true })
    fs.writeFileSync(LAST_SESSION_FILE, `${JSON.stringify({ sessionID: value }, null, 2)}\n`, { mode: 0o600 })
  } catch { /* best effort */ }
}

function savePinnedSessions() {
  if (inputTestMode) return
  try {
    fs.mkdirSync(path.dirname(PINNED_FILE), { recursive: true })
    fs.writeFileSync(PINNED_FILE, JSON.stringify([...pinnedSessions], null, 2) + "\n", "utf8")
  } catch {}
}

function updateTabHover(mx, my) {
  const rect = widgets.tabBar?.rect
  const slot = rect && my === rect.y
    ? (widgets.tabBar.slots || []).find((s) => mx >= rect.x + s.x && mx < rect.x + s.x + s.w)
    : null
  if (!slot) {
    if (hoverTab.index !== -1) {
      hoverTab = { index: -1, since: 0, offset: 0 }
      if (hoverTimer) { clearInterval(hoverTimer); hoverTimer = null }
      state = { ...state, hoverTab: null }
      frame()
    }
    return
  }
  if (slot.index !== hoverTab.index) {
    hoverTab = { index: slot.index, since: Date.now(), offset: 0 }
    state = { ...state, hoverTab: { index: slot.index, offset: 0 } }
    if (!inputTestMode && !hoverTimer) {
      hoverTimer = setInterval(() => {
        if (hoverTab.index < 0) { clearInterval(hoverTimer); hoverTimer = null; return }
        if (Date.now() - hoverTab.since >= HOVER_DELAY_MS) {
          hoverTab.offset += 1
          state = { ...state, hoverTab: { index: hoverTab.index, offset: hoverTab.offset } }
          frame()
        }
      }, 180)
    }
  }
}

async function boot() {
  loadTurboState()
  loadModelLimits()
  loadPinnedSessions()
  startNotificationTimer()
  let effortApplied = false
  let listOK = true
  try {
    const response = api("GET", "/api/session?limit=200")
    sessions = Array.isArray(response?.data) ? response.data : []
  } catch (error) {
    sessions = []
    listOK = false
    logGui(`boot GET /api/session FAILED: ${error?.stack || error?.message || error}`)
  }
  for (const pid of pinnedSessions) {
    if (!sessions.some((s) => s?.id === pid)) {
      try {
        const res = api("GET", `/api/session/${pid}`)
        if (res?.data?.id) sessions.push(res.data)
      } catch {}
    }
  }
  sessions.sort((a, b) => {
    const ap = pinnedSessions.has(a?.id) ? 1 : 0
    const bp = pinnedSessions.has(b?.id) ? 1 : 0
    if (ap !== bp) return bp - ap
    return (Number(b?.time?.updated) || 0) - (Number(a?.time?.updated) || 0)
  })
  // Resolve the forced / last session BEFORE the tab cap: a session outside
  // the six newest must still win.
  const usable = sessions.filter((entry) => entry && (entry.title || entry.id))
  const forced = process.env.STEALTHCODE_SESSION || ""
  const wanted = forced || loadLastSession()
  let active = (wanted && sessions.find((entry) => entry.id === wanted)) || null
  if (wanted && !active) {
    try {
      const res = api("GET", `/api/session/${wanted}`)
      if (res?.data?.id) { active = res.data; sessions = [active, ...sessions] }
    } catch {}
  }
  active = active || usable[0] || null
  const visible = active
    ? [active, ...usable.filter((entry) => entry.id !== active.id)].slice(0, MAX_TABS)
    : usable.slice(0, MAX_TABS)
  state = setTabs(state, visible.map((entry) => ({
    name: String(entry.title || entry.id),
    id: entry.id,
    pinned: pinnedSessions.has(entry.id),
  })))
  sessionIDs = visible.map((entry) => entry.id)
  if (active) {
    const index = sessionIDs.indexOf(active.id)
    state = selectTab(state, Math.max(0, index))
    sessionID = active.id
    setActiveModelFromSession(active)
    state = setPanelTitle(state, `${active.title || "session"} review`)
    const messages = seedMessages(sessionID)
    effortApplied = ensureDefaultEffort(active)
    if (!effortApplied) state = setNotice(state, `engine session ${sessionID.slice(0, 18)}`)
    await refreshContext(sessionID, active, messages, true)
  }
  if (!active) {
    sessionID = ""
    // Only create a session when the engine positively has none. A failed
    // list must retry the list, never mint an empty session that would then
    // win the next boot selection.
    if (listOK) ensureSession()
    else armAttachRetry()
  }
  if (!effortApplied && sessionID) {
    const fallback = configuredModel()
    ensureDefaultEffort({
      model: {
        id: activeModel.id || fallback.id,
        providerID: activeModel.providerID || fallback.providerID,
        variant: "",
      },
    })
  }
  loadMcp()
  // Boot paints the image; subsequent paints happen on size changes (SIGWINCH).
  const { width, height } = dimensions()
  paintBackdropImage(computeRegions(width, height), `${width}x${height}`)
  // The async context fetch resolves after the module's first frame. Repaint
  // once so the boot-time default-effort notice actually reaches the screen.
  frame()
}

function switchTab(index) {
  if (!state.tabs.length) return
  const next = Math.max(0, Math.min(state.tabs.length - 1, index))
  // Re-selecting the active tab from the picker must still re-seed: its
  // transcript may have been cleared by a close or a failed history read.
  if (next !== state.activeTab) detachSessionRuntime()
  state = selectTab(state, next)
  sessionID = sessionIDs[next] || ""
  if (sessionID) saveLastSession(sessionID)
  const session = sessions.find((entry) => entry.id === sessionID)
  let effortNotice = ""
  if (session) {
    state = setPanelTitle(state, `${session.title || "session"} review`)
    setActiveModelFromSession(session)
    if (ensureDefaultEffort(session)) effortNotice = `default effort → ${DEFAULT_EFFORT}`
  }
  const messages = seedMessages(sessionID)
  if (session) void refreshContext(sessionID, session, messages, true)
  if (!inputTestMode && sessionID) startEventStream()
  state = setNotice(state, effortNotice || (sessionID ? `engine session ${sessionID.slice(0, 18)}` : "no session"))
}

/** Cycle session tabs from the input layer (ctrl+tab / ctrl+shift+tab). */
function cycleSessionTab(step = 1) {
  state = widgets.tabBar.handleKey(step < 0 ? "ctrl+p" : "ctrl+n", state)
  switchTab(state.activeTab)
  frame()
}

/** Close a session tab only. The engine session stays resumable by ID. */
function closeTab(index) {
  const tabs = Array.isArray(state.tabs) ? state.tabs : []
  if (!tabs.length || index < 0 || index >= tabs.length) return
  const removed = tabs[index]
  const closingActive = index === state.activeTab
  // A background tab shares the active session's runtime. Tearing it down
  // would drop live parts, queued prompts and open prompts for a session the
  // operator did not close.
  if (closingActive) detachSessionRuntime()
  const nextTabs = tabs.filter((_, i) => i !== index)
  const nextIDs = sessionIDs.filter((_, i) => i !== index)
  // The engine row stays: closing a tab must not hide the session from the
  // picker for the rest of the run.
  let next = state.activeTab
  if (next > index) next -= 1
  next = Math.max(0, Math.min(next, nextTabs.length - 1))
  state = setTabs(state, nextTabs)
  sessionIDs = nextIDs
  if (!nextTabs.length) {
    sessionID = ""
    state = selectTab(state, 0)
    state = setMessages(state, [])
    state = setBlocks(state, "", [])
    liveParts = new Map()
    stopEventStream()
    // No empty session is minted here: it would carry the newest timestamp
    // and win the next boot. submit() creates one on demand.
    state = setNotice(state, `closed ${removed?.name || "session"} — press enter to start a new session`)
    return
  }
  state = selectTab(state, next)
  if (!closingActive) {
    notify(`closed ${removed?.name || "session"} — session kept`, "info")
    return
  }
  sessionID = sessionIDs[next] || ""
  const session = sessions.find((entry) => entry.id === sessionID)
  if (session) {
    state = setPanelTitle(state, `${session.title || "session"} review`)
    setActiveModelFromSession(session)
  }
  if (sessionID) saveLastSession(sessionID)
  seedMessages(sessionID)
  if (!inputTestMode && sessionID) startEventStream()
  notify(`closed ${removed?.name || "session"} — session kept`, "info")
}

function newSession() {
  detachSessionRuntime()
  let id = ""
  try {
    id = promptTransport("POST", "/api/session", {})?.data?.id || ""
  } catch { /* engine down */ }
  if (!id) {
    state = setNotice(state, "new session failed — engine unavailable")
    return
  }
  sessionID = id
  saveLastSession(id)
  state = setTabs(state, [...state.tabs, { name: "new session", id }])
  sessionIDs = [...sessionIDs, id]
  state = selectTab(state, state.tabs.length - 1)
  state = setMessages(state, [])
  state = setBlocks(state, id, [])
  state = setContext(state, { tokens: null, percent: 0 })
  liveParts = new Map()
  knownAssistants = 0
  state = setNotice(state, `engine session ${id.slice(0, 18)}`)
  const fallback = configuredModel()
  ensureDefaultEffort({
    model: {
      id: activeModel.id || fallback.id,
      providerID: activeModel.providerID || fallback.providerID,
      variant: "",
    },
  })
}

function syncQueuedState() {
  state = { ...state, queued: [...queuedPrompts], queuedKinds: [...queuedKinds] }
}

function resetHistoryNavigation() {
  historyIndex = -1
  historyDraft = ""
}

/** Queue a prompt without interrupting the running turn. `ask` is a question. */
function queueFollowUp(text, kind = "prompt") {
  const value = String(text ?? "").trim()
  if (!value) return
  queuedPrompts.push(value)
  queuedKinds.push(kind === "ask" ? "ask" : "prompt")
  syncQueuedState()
  const label = kind === "ask" ? "question" : "prompt"
  notify(`queued ${label} (#${queuedPrompts.length}) — no interrupt`, kind === "ask" ? "spicy" : "info")
}

function stopThinking() {
  if (thinkTimer) clearInterval(thinkTimer)
  if (replyTimer) clearInterval(replyTimer)
  thinkTimer = null
  replyTimer = null
  state = setThinking(state, false)
  if (queuedPrompts.length && !inputTestMode) {
    const next = queuedPrompts.shift()
    queuedKinds.shift()
    syncQueuedState()
    if (next) submit(next)
  }
}

/**
 * Detach every runtime artifact of the current session before the GUI switches
 * away. The queued prompts belong to that session, so they are dropped rather
 * than silently replayed into the next one.
 */
function detachSessionRuntime() {
  if (thinkTimer) clearInterval(thinkTimer)
  if (replyTimer) clearInterval(replyTimer)
  thinkTimer = null
  replyTimer = null
  thinkingStart = 0
  state = setThinking(state, false)
  queuedPrompts = []
  queuedKinds = []
  syncQueuedState()
  stopEventStream()
  eventStreamSession = ""
  liveParts = new Map()
  pendingUserSources.clear()
  state = setBlocks(state, sessionID, [])
  knownAssistants = 0
  permissionPrompt = createPermissionState()
  questionPrompt = createQuestionState()
  turboModal.open = false
}

/** Exercise the session-detach path without an engine session. */
export function detachSessionRuntimeForTests() {
  detachSessionRuntime()
  return inputSnapshot()
}

/** Seed session tabs without touching the engine (tab close/nav tests). */
export function injectTabsForTests(list = []) {
  const clean = (Array.isArray(list) ? list : []).map((entry) => ({ ...entry }))
  state = setTabs(state, clean)
  sessionIDs = clean.map((entry) => String(entry?.id || ""))
  return inputSnapshot()
}

/** Close one tab through the real handler and expose the resulting state. */
export function closeTabForTests(index) {
  closeTab(index)
  return inputSnapshot()
}

/** Number of quit requests observed by the input layer (test-mode safe). */
export function quitRequestsForTests() {
  return quitRequests
}

/** Clear the copy notice after its short lifetime (also callable by tests). */
export function expireCopyNotice() {
  if (copyTimer) {
    clearTimeout(copyTimer)
    copyTimer = null
  }
  if (String(state.notice ?? "") === NOTICE_TEXT) state = setNotice(state, "")
  if (!inputTestMode && !TEST_MODE) frame()
}

/** Copy the selected message/block and raise a top-of-transcript notice. */
function copySelection() {
  const text = selectionText(state)
  if (!text) {
    state = setNotice(state, "select a message first")
    frame()
    return
  }
  copyToClipboard(text)
  state = setNotice(state, NOTICE_TEXT)
  if (copyTimer) clearTimeout(copyTimer)
  if (!inputTestMode && !TEST_MODE) copyTimer = setTimeout(expireCopyNotice, COPY_NOTICE_MS)
  frame()
}

function pollReply() {
  if (!sessionID) return
  const pollSession = sessionID
  try {
    const response = api("GET", `/api/session/${pollSession}/message`)
    if (sessionID !== pollSession) return
    const messages = Array.isArray(response?.data) ? response.data : []
    // The engine page is newest-first. Work oldest->newest so windowing and
    // "latest assistant" mean the same thing as in the seeded history.
    const windowMessages = messages.slice(0, POLL_WINDOW).reverse()
    const assistants = windowMessages.filter((m) => (m?.role || m?.type) === "assistant")
    const last = assistants.at(-1)
    const model = last?.modelID || last?.model?.id || last?.model
    if (typeof model === "string") {
      activeModel = { ...activeModel, id: model }
      state = setModel(state, `${model}${activeModel.variant ? ` · ${activeModel.variant}` : ""}`)
    }
    const session = sessions.find((entry) => entry.id === pollSession) || { model }
    void refreshContext(pollSession, session, windowMessages, true)
    refreshTokenRate(windowMessages)

    // Rebuild the ordered part stream. New parts are appended; changed parts
    // (tool running -> completed, fresh output) replace their card in place.
    let changed = false
    // Same window as seeding: older history is already rendered, and pulling
    // it back here would append stale parts below the live reply.
    for (const message of windowMessages) {
      const role = messageRole(message)
      // A user turn is one bubble, not one per content part.
      if (role === "user") {
        const next = reconcilePendingUser(state, message)
        if (next !== state) { state = next; changed = true }
        continue
      }
      // Dedupe is scoped to one message. Identical text in two turns is two
      // real messages; a global set erased the second one.
      const seen = new Set()
      const incoming = []
      const parts = messageContentParts(message)
      for (let partIndex = 0; partIndex < parts.length; partIndex += 1) {
        const block = normalizeMessagePart(parts[partIndex], message, partIndex)
        if (!block) continue
        const key = partKey(block)
        if (seen.has(key)) continue
        seen.add(key)
        incoming.push(block)
      }
      if (incoming.length) {
        const next = mergeEngineBlocks(state, incoming, messageSourceID(message))
        if (next !== state) {
          state = next
          changed = true
          liveParts = new Map(state.blocks.map((block) => [partKey(block), block]))
        }
      }
    }

    const withParts = assistants.filter((m) => Array.isArray(m?.content) && m.content.length > 0)
    const latestAssistant = assistants[assistants.length - 1]
    const completed = Boolean(latestAssistant?.time?.completed || latestAssistant?.finish)
    if (withParts.length > knownAssistants || (state.thinking?.active && completed)) {
      knownAssistants = Math.max(knownAssistants, withParts.length)
      stopThinking()
      changed = true
    }
    if (changed) frame()
  } catch { /* transient; keep polling */ }
}

let eventStream = null
let eventStreamSession = ""
let attachTimer = null
/** Keep re-attaching at boot until the engine accepts a session. */
function armAttachRetry() {
  if (attachTimer || inputTestMode) return
  attachTimer = setInterval(() => {
    if (sessionID) {
      clearInterval(attachTimer); attachTimer = null
      return
    }
    let list = null
    try { list = api("GET", "/api/session?limit=200")?.data } catch {}
    if (!Array.isArray(list)) return
    if (list.length) {
      sessions = list
      const latest = list[0]
      sessionID = String(latest.id)
      sessionIDs = [...sessionIDs, sessionID]
      state = setTabs(state, [...state.tabs, { name: String(latest.title || latest.id), id: sessionID }])
      state = selectTab(state, state.tabs.length - 1)
      setActiveModelFromSession(latest)
      saveLastSession(sessionID)
    } else {
      ensureSession()
    }
    if (sessionID) {
      clearInterval(attachTimer); attachTimer = null
      seedMessages(sessionID)
      startEventStream()
      frame()
    }
  }, 2000)
  attachTimer.unref?.()
}
function startEventStream() {
  if (eventStream && eventStreamSession === sessionID) return
  stopEventStream()
  eventStreamSession = sessionID
  try {
    // Prefer the managed service descriptor; the config-root copy is a legacy
    // fallback and can point at a different instance on some setups.
    let service = null
    for (const candidate of [
      path.join(STATE, "state/opencode/service.json"),
      path.join(STATE, "config/opencode/service.json"),
    ]) {
      try { service = JSON.parse(fs.readFileSync(candidate, "utf8")); break } catch {}
    }
    if (!service) return
    const port = service.port || Number(String(service.url || "").split(":").pop()) || 49375
    // Let stream.js resolve credentials on every reconnect attempt; pinning
    // them here made a stale password unrecoverable.
    eventStream = openEventStream({
      baseUrl: `http://127.0.0.1:${port}`,
      sessionID,
      directory: process.cwd(),
      onEvent: (event) => {
        let normalized
        try { normalized = classifyEvent(event) } catch { return }
        // A late event from the previous tab must never mutate the new session.
        if (normalized.sessionID && sessionID && normalized.sessionID !== sessionID) return
        if (normalized.kind === "other") return
        if (normalized.error) {
          const err = normalized.error
          const detail = [err.type, err.message].filter(Boolean).join(" — ").slice(0, 180)
          const hint = err.type === "provider.free-limit"
            ? " (this session's history is rejected by the free-tier policy — start a new session)"
            : ""
          state = setNotice(state, `provider error: ${detail || "unknown"}${hint}`)
          frame()
        }
        if (normalized.kind === "error") {
          state = applyStreamEvent(state, normalized)
          frame()
          return
        }
        if (normalized.kind === "status" && normalized.status === "retry") {
          state = setNotice(state, `retrying${normalized.retryAfterMs ? ` in ${Math.round(normalized.retryAfterMs / 1000)}s` : ""}`)
          frame()
        }
        if (normalized.kind === "permission-asked") {
          permissionPrompt = createPermissionState(normalized.permission)
          const mode = String(state.permissionMode || "ask")
          if (mode === "auto" || mode === "always") {
            const response = mode === "always" ? "always" : "once"
            notify(`permission ${mode}: ${permissionPrompt.permission.title}`, "warning")
            permissionPrompt = createPermissionState()
            replyPermission(response)
            return
          }
          if (mode === "reject") {
            notify(`permission rejected: ${permissionPrompt.permission.title}`, "error")
            permissionPrompt = createPermissionState()
            replyPermission("reject")
            return
          }
          if (mode === "projectory") {
            if (projectoryAllow(permissionPrompt.permission)) {
              notify(`permission projectory: ${permissionPrompt.permission.title}`, "success")
              permissionPrompt = createPermissionState()
              replyPermission("once")
              return
            }
            notify(`permission required (outside project): ${permissionPrompt.permission.title}`, "warning")
          } else {
            notify(`permission required: ${permissionPrompt.permission.title}`, "warning")
          }
          return
        }
        if (normalized.kind === "permission-replied") {
          if (permissionPrompt.permission?.id === normalized.permissionID) {
            permissionPrompt = createPermissionState()
          }
          frame()
          return
        }
        if (normalized.kind === "question-asked") {
          questionPrompt = createQuestionState(normalized.question)
          notify(`model question: ${questionPrompt.question.header}`, "spicy", 9000)
          return
        }
        if (normalized.kind === "question-replied") {
          if (questionPrompt.question?.id === normalized.questionID) {
            questionPrompt = createQuestionState()
          }
          frame()
          return
        }
        const next = applyStreamEvent(state, normalized)
        if (next === state) return
        state = next
        // SSE and pollReply share one block list; keep their identity maps in
        // sync so a poll tick never duplicates a streaming block.
        if (Array.isArray(state.blocks)) liveParts = new Map(state.blocks.map((b) => [partKey(b), b]))
        const hasRunningTool = (state.blocks || []).some((b) => b?.kind === "tool" && b.status === "running")
        if (!inputTestMode && hasRunningTool && !thinkTimer) {
          thinkingStart = Date.now()
          thinkTimer = setInterval(() => {
            if (state.thinking?.active) {
              state = setThinking(state, { active: true, startedAt: thinkingStart, elapsedMs: Date.now() - thinkingStart })
            }
            frame()
          }, 100)
        }
        if (state.thinking && state.thinking.active === false && !hasRunningTool) stopThinking()
        frame()
      },
      onError: (error) => {
        if (inputTestMode) return
        const msg = String(error?.message || error || "stream error").slice(0, 100)
        notify(`event stream: ${msg} — retrying`, "warning")
      },
    })
  } catch (error) {
    if (!inputTestMode) {
      state = setNotice(state, `event stream unavailable: ${String(error?.message || error).slice(0, 100)}`)
      frame()
    }
  }
}
function stopEventStream() {
  if (!eventStream) return
  try { eventStream.close() } catch {}
  eventStream = null
  eventStreamSession = ""
}

function submit(text) {
  const prompt = String(text ?? "")
  if (!prompt.trim()) return
  if (handleSessionSlashSubmit(prompt)) return
  if (state.thinking?.active) {
    queuedPrompts.push(prompt)
    queuedKinds.push("prompt")
    syncQueuedState()
    state = setComposer(state, "")
    state = setSlash(state, { open: false, query: "", selected: 0, accepted: false })
    state = setNotice(state, `queued (#${queuedPrompts.length}) — click to steer or delete`)
    frame()
    return
  }
  ensureSession()
  // Confirm an engine session before rendering the prompt as delivered.
  if (!sessionID) {
    state = setNotice(state, "no engine session — prompt not sent")
    frame()
    if (!isTTY && !inputTestMode && !TEST_MODE) process.exit(1)
    return
  }
  if (Array.isArray(state.blocks) && state.blocks.length > 0) {
    // Commit the live stream to a message but keep its part identities in
    // liveParts. pollReply() must not append the same parts again as live
    // blocks, which rendered every assistant answer twice.
    const committed = state.blocks
    state = appendMessage(state, {
      role: "assistant",
      text: "",
      meta: { agent: state.agent, model: state.model },
      blocks: committed,
    })
    liveParts = new Map(committed.map((block) => [partKey(block), block]))
    state = setBlocks(state, sessionID, [])
  }
  // Compute the exact outbound text first: the engine stores the framed copy,
  // while the transcript shows the operator's raw words. Pending reconciliation
  // needs both or the optimistic bubble looks like a different message and
  // disappears when pollReply re-reads the session.
  const contract = operatorContractText(STATE)
  const framed = prompt.includes("OPERATOR CONTRACT (authoritative")
    ? prompt
    : contract ? `${contract}\n\n${prompt}` : prompt
  notificationSeq += 1
  const localSourceID = `local:${sessionID}:${Date.now()}:${notificationSeq}`
  state = appendMessage(state, {
    role: "user",
    // Raw words stay the stored text (copy, find, revert keep working); the
    // frame flag renders the contract dimmed above them immediately.
    text: prompt,
    frame: framed !== prompt,
    sourceID: localSourceID,
    meta: { agent: state.agent, mode: "auto", model: state.model },
  })
  pendingUserSources.set(localSourceID, { raw: prompt, framed })
  if (promptHistory[promptHistory.length - 1] !== prompt) promptHistory.push(prompt)
  historyIndex = -1
  historyDraft = ""
  state = setTranscriptScroll(state, 0)
  state = setComposer(state, "")
  state = setSlash(state, { open: false, query: "", selected: 0, accepted: false })
  // The operator's prompt is visible before any engine traffic or spinner;
  // seedMessages() re-reads it from GET /api/session/{id}/message on reload.
  if (!inputTestMode) frame()
  try {
    // The TUI carries the same operator-contract frame the chat plugin adds,
    // unless the operator explicitly confirmed the opt-out. The engine hook is
    // idempotent on the marker and will not prepend a second copy.
    promptTransport("POST", `/api/session/${sessionID}/prompt`, { text: framed })
    if (inputTestMode) submitLog.push({ session: sessionID, text: prompt })
  } catch (error) {
    const detail = [error?.message, String(error?.stderr || "").trim()].filter(Boolean).join(" | ")
    state = setNotice(state, `send failed: ${String(detail || "unknown").slice(0, 140)}`)
    frame()
    if (!isTTY && !inputTestMode && !TEST_MODE) process.exit(1)
    return
  }
  state = setNotice(state, "")
  // Fake-input tests stop here: no SSE listener, poll loop or spinner timers.
  if (inputTestMode) return
  thinkingStart = Date.now()
  state = setThinking(state, { active: true, startedAt: thinkingStart, elapsedMs: 0 })
  // Timer hygiene: a leaked reply/think interval duplicates every SSE and poll
  // event, which renders as a duplicated assistant answer.
  if (thinkTimer) clearInterval(thinkTimer)
  if (replyTimer) clearInterval(replyTimer)
  thinkTimer = setInterval(() => {
    state = setThinking(state, { active: true, startedAt: thinkingStart, elapsedMs: Date.now() - thinkingStart })
    frame()
  }, 100)
  startEventStream()
  // Keep the 250ms message poll as a fallback so nothing is lost if the
  // event stream drops or a completed message arrives out of band.
  replyTimer = setInterval(pollReply, 250)
  pollReply()
  frame()
  if (!isTTY) {
    stopThinking()
    frame()
    process.exit(0)
  }
}

/** Composer text drives the menu; slash.query remains a compatible fallback. */
function slashQuery() {
  const draft = slashQueryFromComposer(state.composer)
  return draft === null ? String(state.slash.query ?? "") : draft
}

// Commands handled locally by handleSessionSlashSubmit execute on one Enter.
// All other non-UI commands stay a confirmed draft for a second Enter.
const DIRECT_SLASH = new Set(["compact", "undo", "redo", "export", "share", "unshare", "rename", "diff"])

function runSlash() {
  const matches = filterSlash(slashQuery())
  const command = matches[Math.min(state.slash.selected, matches.length - 1)]
  state = setSlash(state, { open: false, query: "", selected: 0, accepted: false })
  if (!command) {
    frame()
    return
  }
  // Everything except the pure UI commands lands in the composer as a real
  // prompt draft, so the next Enter sends it to the engine.
  if (command.source === "stealthcode" || !LOCAL_SLASH_NAMES.includes(command.name)) {
    if (DIRECT_SLASH.has(command.name)) {
      // Execute on this Enter; requiring a second one made these look inert.
      state = setSlash(state, { open: false, query: "", selected: 0, accepted: false })
      submit(`/${command.name} `)
      return
    }
    state = setSlash(state, { open: false, query: "", selected: 0, accepted: true })
    state = setComposer(state, `/${command.name} `)
    frame()
    return
  }
  switch (command.name) {
    case "clear":
      clearTranscript()
      break
    case "help":
    case "commands":
      state = setComposer(state, "")
      openHelpModal()
      return
    case "support":
      state = setComposer(state, "")
      openGuide("support")
      return
    case "guide":
      state = setComposer(state, "")
      openOnboarding()
      frame()
      return
    case "limitless-guide":
      state = setComposer(state, "")
      openGuide("limitless")
      return
    case "settings":
      state = setComposer(state, "")
      openSettings()
      return
    case "ask": {
      const query = String(slashQuery() ?? "")
      const question = query.replace(/^ask\s*/i, "").trim() || "/ask"
      state = setComposer(state, "")
      queueFollowUp(question, "ask")
      return
    }
    case "mode":
      state = setComposer(state, "")
      openModePicker()
      return
    case "accounts":
      state = setComposer(state, "")
      openAccountsModal()
      return
    case "permissions":
    case "permissions: projectory":
    case "projectory": {
      const rawArg = permissionsArgFromComposer(command.name)
      state = setComposer(state, "")
      openPermissions(rawArg)
      return
    }
    case "errors":
      state = setComposer(state, "")
      showErrorCatalog()
      return
    case "models":
      // /models is a picker, not a one-line notice. The rest of runSlash must
      // not clear the notice the picker just set.
      state = setComposer(state, "")
      openModelPicker()
      return
    case "effort":
      state = setComposer(state, "")
      openEffortPicker()
      return
    case "agents":
      state = setComposer(state, "")
      openAgentPicker()
      return
    case "theme":
      state = setComposer(state, "")
      openThemePicker()
      return
    case "mcp":
      state = setComposer(state, "")
      openMcpModal()
      return
    case "session":
      state = setComposer(state, "")
      openSessionPicker()
      return
    case "operator-contract":
      openContractConfirm()
      break
    case "new":
      newSession()
      break
    case "profile": {
      const query = String(slashQuery() ?? "")
      const arg = query.replace(/^profile\s*/i, "").trim()
      state = setComposer(state, "")
      profileCommand(arg)
      return
    }
    default:
      state = setComposer(state, `/${command.name} `)
      frame()
      return
  }
  state = setComposer(state, "")
  frame()
}

function clearTranscript() {
  state = setMessages(state, [])
  state = setBlocks(state, state.sessionID, [])
  liveParts = new Map()
  knownAssistants = 0
  stopThinking()
  state = setNotice(state, "transcript cleared")
}

/**
 * While a modal overlay is up, the composer's slash draft must not also paint
 * its own menu. The render-only copy suppresses it without mutating state.
 */
function closeAllModals() {
  palette.open = false
  picker.open = false
  effortPicker.open = false
  themePicker.open = false
  accountsModal.open = false
  agentPicker.open = false
  modePicker.open = false
  sessionPicker.open = false
  mcpModal.open = false
  helpModal.open = false
  diffViewer.open = false
  turboModal.open = false
  messageMenu.open = false
  settingsOpen = false
}

function anyModalOpen() {
  return palette.open || picker.open || effortPicker.open || themePicker.open
    || accountsModal.open || agentPicker.open || modePicker.open || sessionPicker.open || mcpModal.open || helpModal.open
    || diffViewer.open || turboModal.open || messageMenu.open || settingsOpen
    || onboardingOpen || contractConfirm.open
}

function overlayState(base) {
  // The first-run guide owns the screen: no watermark behind it, so the
  // instructions are always readable.
  if (onboardingOpen) return { ...base, backdrop: false, slash: { ...base.slash, open: false, accepted: true } }
  if (!anyModalOpen() && !permissionPrompt.open && !questionPrompt.open) return base
  return { ...base, slash: { ...base.slash, open: false, accepted: true } }
}

let overlayStart = 0

/** Theme picker with a gold-highlighted Claude Code clone entry. */
function drawThemePicker(grid, region, title, themes) {
  const theme = resolveTheme(state)
  const goldFg = theme.warm ?? theme.warning ?? C?.warm ?? 179
  const count = themes.length
  const maxRows = Math.max(1, Math.min(10, region.h - 1))
  const start = Math.max(0, Math.min(themePicker.selected - maxRows + 1, Math.max(0, count - maxRows)))
  const visible = themes.slice(start, start + maxRows)
  const height = Math.min(region.h, 1 + visible.length)
  const width = region.w
  const rect = { x: region.x, y: region.y + region.h - height, w: width, h: height }
  overlayStart = start
  grid.withClip(region, () => {
    grid.fillRect(rect.x, rect.y, rect.w, rect.h, " ", theme.text, theme.bg)
    grid.drawText(rect.x, rect.y, truncate(title, width), theme.warm ?? theme.warning, theme.high, true)
    for (let i = 0; i < visible.length; i += 1) {
      const themeObj = visible[i]
      const active = start + i === themePicker.selected
      const gold = Boolean(themeObj.gold)
      const marker = active ? "▸" : gold ? "★" : " "
      const namePadded = String(themeObj.id).padEnd(13)
      const cur = themeObj.id === themePicker.previous ? "  [current]" : ""
      const text = `${marker} ${namePadded} ${themeObj.description}${cur}`
      const fg = gold ? goldFg : active ? theme.text : theme.muted
      const bg = active ? theme.high : theme.bg
      grid.drawText(rect.x, rect.y + 1 + i, truncate(text, width), fg, bg, active || gold)
    }
  })
  return rect
}

/** Paint a scrollable, transcript-clipped panel above the composer. */
function drawOverlayPanel(grid, region, title, rows, selected) {
  const theme = resolveTheme(state)
  const count = rows.length
  const maxRows = Math.max(1, Math.min(10, region.h - 1))
  const start = Math.max(0, Math.min(selected - maxRows + 1, Math.max(0, count - maxRows)))
  const visible = rows.slice(start, start + maxRows)
  const height = Math.min(region.h, 1 + visible.length)
  const width = region.w
  const y = region.y + region.h - height
  const rect = { x: region.x, y, w: width, h: height }
  overlayStart = start
  grid.withClip(region, () => {
    grid.fillRect(rect.x, rect.y, rect.w, rect.h, " ", theme.text, theme.bg)
    grid.drawText(rect.x, rect.y, truncate(title, width), theme.warm ?? theme.warning, theme.high, true)
    for (let i = 0; i < visible.length; i += 1) {
      const active = start + i === selected
      grid.drawText(rect.x, rect.y + 1 + i, truncate(visible[i], width),
        active ? theme.text : theme.muted, active ? theme.high : theme.bg, active)
    }
  })
  return rect
}

/** Plain word wrap used by the turbo confirmation panel. */
function wrapPlainText(text, width) {
  const max = Math.max(1, Math.trunc(width))
  const rows = []
  let row = ""
  for (const word of String(text ?? "").split(/\s+/).filter(Boolean)) {
    if (!row) row = word
    else if (`${row} ${word}`.length <= max) row = `${row} ${word}`
    else { rows.push(row); row = word }
  }
  if (row) rows.push(row)
  return rows.length ? rows : [""]
}

/** Transcript-clipped yes/no panel for the turbo disclaimer. */
function drawTurboModal(grid, region) {
  const theme = resolveTheme(state)
  const title = ` TURBO — confirm · yes / no `
  const lines = wrapPlainText(turboDisclaimer(), Math.max(1, region.w - 2))
  const yes = "[ YES ]"
  const no = "[ NO ]"
  const optionsY = region.y + region.h - 2
  const height = Math.min(region.h, lines.length + 5)
  const y = region.y + region.h - height
  const rect = { x: region.x, y, w: region.w, h: height }
  const yesX = region.x + 2
  const noX = yesX + yes.length + 4
  grid.withClip(region, () => {
    grid.fillRect(rect.x, rect.y, rect.w, rect.h, " ", theme.text, theme.bg)
    grid.drawText(rect.x, rect.y, truncate(title, rect.w), TURBO_ON_COLOR, theme.high, true)
    for (let i = 0; i < lines.length && rect.y + 1 + i < optionsY - 1; i += 1) {
      grid.drawText(rect.x + 1, rect.y + 1 + i, truncate(lines[i], region.w - 2), theme.warning, theme.bg)
    }
    for (const [index, option] of [[0, yes], [1, no]]) {
      const x = index === 0 ? yesX : noX
      const selected = index === turboModal.selected
      grid.fillRect(x - 1, optionsY, option.length + 2, 1, " ",
        selected ? theme.text : theme.muted, selected ? theme.high : theme.bg, selected)
      grid.drawText(x, optionsY, option, selected ? theme.text : theme.muted,
        selected ? theme.high : theme.bg, selected)
    }
  })
  return {
    rect,
    optionRects: [
      { x: yesX - 1, y: optionsY, w: yes.length + 2, h: 1, index: 0, id: "yes" },
      { x: noX - 1, y: optionsY, w: no.length + 2, h: 1, index: 1, id: "no" },
    ],
  }
}

function drawOverlays(grid, regions) {
  overlayRect = null
  dialogHit = null
  if (onboardingOpen) {
    const layout = onboardingLayout(grid.width, grid.height, onboardingSelected, {
      skippedLimitless: shouldRouteLimitlessToGuide(STATE),
    })
    onboardingLayoutCurrent = paintOnboarding(grid, layout, {
      skippedLimitless: shouldRouteLimitlessToGuide(STATE),
    })
    return null
  }
  if (contractConfirm.open) {
    contractConfirm.rects = drawContractConfirm(grid, regions.transcript, {
      enabled: readContractEnabled(STATE),
      selected: contractConfirm.selected,
    })
    return null
  }
  const region = regions.transcript
  if (!region || region.w <= 0 || region.h <= 0) return null
  if (accountsModal.open) {
    drawAccountsModal(grid, region)
    return null
  }
  if (turboModal.open) {
    dialogHit = drawTurboModal(grid, region)
    overlayRect = dialogHit?.rect ?? null
    return overlayRect
  }
  if (permissionPrompt.open) {
    dialogHit = drawPermissionDialog(grid, region, permissionPrompt, state)
    return dialogHit?.rect ?? null
  }
  if (questionPrompt.open) {
    dialogHit = drawQuestionDialog(grid, region, questionPrompt, state)
    return dialogHit?.rect ?? null
  }
  if (diffViewer.open) {
    const targetRegion = diffViewer.fullscreen ? { x: 0, y: 0, w: grid.width, h: grid.height } : region
    const res = drawDiffViewer(grid, targetRegion, diffViewer, state)
    overlayRect = res?.rect ?? null
    return overlayRect
  }
  if (palette.open) {
    const entries = paletteEntries(palette.query)
    palette.selected = Math.max(0, Math.min(palette.selected, Math.max(0, entries.length - 1)))
    const rows = entries.map((entry, index) => {
      const marker = index === palette.selected ? "▸" : " "
      const source = entry.kind === "action" ? "action" : entry.source
      return `${marker} ${entry.label}  ${entry.description}  [${source}]`
    })
    const query = palette.query ? ` > ${palette.query}▮` : " > ▮"
    overlayRect = drawOverlayPanel(grid, region,
      ` command palette${query} · ↑↓ select · ⏎ run · esc close`, rows, palette.selected)
  } else if (picker.open) {
    const models = pickerModels()
    picker.selected = Math.max(0, Math.min(picker.selected, Math.max(0, models.length - 1)))
    const rows = models.map((model, index) => {
      const marker = index === picker.selected ? "▸" : " "
      const active = model.id === state.model || model.name === state.model
      const context = model.context ? `${compactToken(model.context)} ctx` : ""
      const flags = [model.providerID, context, active ? "active" : ""].filter(Boolean).join(" · ")
      return `${marker} ${model.id}  ${flags}`
    })
    overlayRect = drawOverlayPanel(grid, region,
      ` model picker · ${models.length} models · ↑↓ select · ⏎ apply · esc close`,
      rows.length ? rows : ["  engine models unavailable — GET /api/model returned none"],
      picker.selected)
  } else if (effortPicker.open) {
    const variants = filteredEffortVariants()
    effortPicker.selected = Math.max(0, Math.min(effortPicker.selected, Math.max(0, variants.length - 1)))
    const rows = variants.map((variant, index) => {
      const marker = index === effortPicker.selected ? "▸" : " "
      const active = variant === activeModel.variant
      return `${marker} ${variant}${active ? "  active" : ""}`
    })
    overlayRect = drawOverlayPanel(grid, region,
      ` effort picker · ${variants.length} variants · ↑↓ select · ⏎ apply · esc close`,
      rows.length ? rows : ["  no reasoning-effort variants published by this model"],
      effortPicker.selected)
  } else if (themePicker.open) {
    const themes = filteredThemes()
    themePicker.selected = Math.max(0, Math.min(themePicker.selected, Math.max(0, themes.length - 1)))
    const rows = themes.map((theme, index) => {
      const marker = index === themePicker.selected ? "▸" : " "
      const active = theme.id === themePicker.previous
      return `${marker} ${theme.id.padEnd(13)} ${theme.description}${active ? "  [current]" : ""}`
    })
    const query = themePicker.query ? ` > ${themePicker.query}▮` : ""
    if (!themes.length) {
      overlayRect = drawOverlayPanel(grid, region,
        ` theme picker${query} · ${themes.length} themes`, ["  no matching themes"], 0)
    } else {
      overlayRect = drawThemePicker(grid, region,
        ` theme picker${query} · ${themes.length} themes · ↑↓ preview · ⏎ apply · esc cancel`, themes)
    }
  } else if (agentPicker.open) {
    const agents = filteredAgents()
    agentPicker.selected = Math.max(0, Math.min(agentPicker.selected, Math.max(0, agents.length - 1)))
    const rows = agents.map((agent, index) => {
      const marker = index === agentPicker.selected ? "▸" : " "
      const active = agent.name.toLowerCase() === String(state.agent || "").toLowerCase()
      return `${marker} ${agent.name.padEnd(18)} ${agent.description}  [${agent.mode}]${active ? "  active" : ""}`
    })
    const query = agentPicker.query ? ` > ${agentPicker.query}▮` : ""
    overlayRect = drawOverlayPanel(grid, region,
      ` agent picker${query} · ${agents.length} agents · ↑↓ select · ⏎ switch · esc close`,
      rows.length ? rows : ["  no matching agents"],
      agentPicker.selected)
  } else if (modePicker.open) {
    const modes = filteredModes(modePicker.query)
    modePicker.selected = Math.max(0, Math.min(modePicker.selected, Math.max(0, modes.length - 1)))
    const rows = modes.map((entry, index) => {
      const marker = index === modePicker.selected ? "▸" : " "
      const active = (entry.group === "permission" && entry.id === state.permissionMode)
        || (entry.group === "agent" && entry.id.toLowerCase() === String(state.agent || "").toLowerCase())
      return `${marker} ${entry.group.padEnd(10)} ${entry.label.padEnd(10)} ${entry.description}${active ? "  [active]" : ""}`
    })
    overlayRect = drawOverlayPanel(grid, region,
      ` mode picker · ${modes.length} modes · ↑↓ select · ⏎ apply · esc close`,
      rows.length ? rows : ["  no matching modes"], modePicker.selected)
  } else if (sessionPicker.open) {
    const rowsList = filteredSessionRows()
    const selectable = rowsList.map((r, i) => (r.kind === "session" ? i : -1)).filter((i) => i >= 0)
    if (selectable.length && !selectable.includes(sessionPicker.selected)) {
      sessionPicker.selected = selectable[0]
    }
    const rows = rowsList.map((entry, index) => {
      if (entry.kind === "header") return `  ${entry.label}`
      const marker = index === sessionPicker.selected ? "▸" : " "
      const pin = entry.pinned ? "★ " : ""
      const active = entry.active ? "  [active]" : ""
      return `${marker} ${pin}${entry.title}${active}`
    })
    const title = sessionPicker.renameMode
      ? ` rename session > ${sessionPicker.renameText}▮ · ⏎ save · esc cancel`
      : ` sessions${sessionPicker.query ? ` > ${sessionPicker.query}▮` : ""} · ⏎ open · ctrl+r rename · ctrl+d del · ctrl+f pin`
    overlayRect = drawOverlayPanel(grid, region, title,
      rows.length ? rows : ["  no sessions"], sessionPicker.selected)
  } else if (mcpModal.open && mcpModal.add) {
    const rows = [
      ` name    ${mcpModal.addName || "—"}${mcpModal.addStep === 0 ? "▮" : ""}`,
      ` type    ${mcpModal.addType}${mcpModal.addStep === 1 ? "▮" : "  (enter toggles local/remote)"}`,
      ` ${mcpModal.addType === "remote" ? "url     " : "argv    "}${mcpModal.addValue || "—"}${mcpModal.addStep === 2 ? "▮" : ""}`,
      "",
      " enter next field · esc cancel · ctrl+s save",
    ]
    overlayRect = drawOverlayPanel(grid, region,
      ` add MCP server · staged config write + backup`, rows, mcpModal.addStep)
  } else if (mcpModal.open) {
    const list = state.mcp || []
    mcpModal.selected = Math.max(0, Math.min(mcpModal.selected, Math.max(0, list.length - 1)))
    const rows = list.map((srv, index) => {
      const marker = index === mcpModal.selected ? "▸" : " "
      const icon = srv.status === "connected" ? "●" : srv.status === "error" ? "✕" : "○"
      return `${marker} ${icon} ${String(srv.name || "server").padEnd(20)} ${srv.status || "unknown"}`
    })
    overlayRect = drawOverlayPanel(grid, region,
      ` MCP servers (${list.length}) · ↑↓ select · ⏎ toggle · ctrl+a add · esc close`,
      rows.length ? rows : ["  no MCP servers configured"], mcpModal.selected)
  } else if (helpModal.open) {
    const rowsList = buildHelpRows(helpModal.query)
    helpModal.selected = Math.max(0, Math.min(helpModal.selected, Math.max(0, rowsList.length - 1)))
    const rows = rowsList.map((entry, index) => `${index === helpModal.selected ? "▸" : " "} ${entry.label}`)
    const query = helpModal.query ? ` > ${helpModal.query}▮` : ""
    overlayRect = drawOverlayPanel(grid, region,
      ` help & keybinds${query} · ↑↓ scroll · ⏎ insert cmd · esc close`,
      rows.length ? rows : ["  no matching commands or keybinds"], helpModal.selected)
  } else if (mentionMenu.open) {
    const items = currentAtMentions()
    mentionMenu.selected = Math.max(0, Math.min(mentionMenu.selected, Math.max(0, items.length - 1)))
    const rows = items.map((item, index) => `${index === mentionMenu.selected ? "▸" : " "} ${item.label.padEnd(28)} ${item.description}`)
    overlayRect = drawOverlayPanel(grid, region,
      ` @ context · ${items.length} matches · ↑↓ select · tab/⏎ insert · esc close`,
      rows.length ? rows : ["  no matching files or agents"], mentionMenu.selected)
  } else if (findBar.open) {
    const rows = findBar.matches.map((m, i) => `${i === findBar.index ? "▸" : " "} ${m.preview}`)
    overlayRect = drawOverlayPanel(grid, region,
      ` find > ${findBar.query}▮ · ${findBar.matches.length} matches · ⏎ next · esc close`,
      rows.length ? rows : ["  no matches in transcript"], findBar.index)
  } else if (settingsOpen) {
    const section = SETTINGS_SECTIONS[settingsSection] || "General"
    const rows = currentSettingsRows(section).map((row, i) => `${i === settingsSelected ? "▸" : " "} ${row.label}`)
    overlayRect = drawOverlayPanel(grid, region,
      ` settings [${settingsSection + 1}/${SETTINGS_SECTIONS.length}] ${section} · tab cycle · ↑↓ enter toggle · esc close`,
      rows.length ? rows : ["  no matching rows"], settingsSelected)
  } else if (messageMenu.open) {
    const rows = messageMenu.options.map((opt, i) => `${i === messageMenu.selected ? "▸" : " "} ${opt}`)
    const label = messageMenu.kind === "queued"
      ? ` queued #${messageMenu.index + 1} · ↑↓ select · ⏎ run · esc close`
      : messageMenu.kind === "user"
        ? ` user message · ↑↓ select · ⏎ run · esc close`
        : ` AI response · ↑↓ select · ⏎ run · esc close`
    overlayRect = drawOverlayPanel(grid, region, label, rows, messageMenu.selected)
  }
  return overlayRect
}

/**
 * Six variants from the active model's GET /api/model entry, falling back to
 * the published set when the engine omits them. Raw SDK entries carry
 * `{ id, settings: { reasoningEffort } }`; normalizeModels keeps just the id.
 */
function effortVariants() {
  const model = modelCatalog.find((entry) => entry.id === activeModel.id) || modelCatalog[0]
  const published = Array.isArray(model?.variants) ? model.variants : []
  const unique = [...new Set(published.filter(Boolean))]
  return unique.length === 6 ? unique : [...EFFORT_VARIANTS]
}

/** Variants matching the effort picker's type-to-filter query. */
function filteredEffortVariants() {
  const raw = String(effortPicker.query ?? "").trim().toLowerCase()
  if (!raw) return effortVariants()
  return effortVariants().filter((variant) => variant.toLowerCase().includes(raw))
}

function openEffortPicker() {
  if (!modelCatalog.length) loadModelCatalog()
  const variants = effortVariants()
  effortPicker = {
    open: true,
    variants: [...variants],
    selected: Math.max(0, variants.indexOf(activeModel.variant)),
    query: "",
    applied: "",
  }
  palette.open = false
  picker.open = false
  themePicker.open = false
  state = setNotice(state, variants.length
    ? `effort picker · ${variants.length} variants · enter to apply`
    : "effort picker · no variants available")
  frame()
}

/**
 * Apply one effort variant: POST the SDK model route with the active model's
 * identity plus `variant`, then mark it in state and in the metadata label.
 */
function applyEffortSelection(choice) {
  const variant = String(choice ?? filteredEffortVariants()[effortPicker.selected] ?? "")
  if (!variant) return
  if (!sessionID) {
    state = setNotice(state, "no engine session — effort not applied")
    effortPicker.open = false
    frame()
    return
  }
  const body = {
    model: {
      id: activeModel.id || modelCatalog[0]?.id || "",
      providerID: activeModel.providerID || "opencode",
      variant,
    },
  }
  try {
    if (sessionID) promptTransport("POST", `/api/session/${sessionID}/model`, body)
    activeModel = { ...activeModel, ...body.model }
    state = setModel(state, `${body.model.id} · ${variant}`)
    effortPicker.applied = variant
    notify(`effort → ${variant}`, "success")
  } catch (error) {
    state = setNotice(state, `effort switch failed: ${String(error?.message || "unknown").slice(0, 60)}`)
  }
  effortPicker.open = false
  frame()
}

/** Parse `/effort <variant>`; bare `/effort` yields an empty string. */
function effortDraftValue(text) {
  const match = /^\/effort(?:\s+(\S+))?\s*$/i.exec(String(text ?? "").trim())
  return match ? (match[1] ?? "") : undefined
}

/** Models matching the picker's optional type-to-filter query. */
function pickerModels() {
  const raw = String(picker.query ?? "").trim().toLowerCase()
  if (!raw) return picker.models
  return picker.models.filter((model) => model.id.toLowerCase().includes(raw)
    || model.name.toLowerCase().includes(raw)
    || model.providerID.toLowerCase().includes(raw))
}

function openModelPicker() {
  if (!modelCatalog.length) loadModelCatalog()
  picker = {
    open: true,
    models: [...modelCatalog],
    selected: Math.max(0, modelCatalog.findIndex((model) => model.id === state.model)),
    query: "",
    applied: "",
  }
  palette.open = false
  effortPicker.open = false
  themePicker.open = false
  state = setNotice(state, modelCatalog.length
    ? `model picker · ${modelCatalog.length} models · enter to switch`
    : "model picker · engine models unavailable")
  frame()
}

function togglePalette() {
  if (palette.open) {
    palette = { open: false, query: "", selected: 0 }
    frame()
    return
  }
  picker.open = false
  effortPicker.open = false
  themePicker.open = false
  palette = { open: true, query: "", selected: 0 }
  state = setNotice(state, `${SLASH_COMMANDS.length} commands · ${PALETTE_ACTIONS.length} actions · type to filter`)
  frame()
}

/** POST /api/session/{id}/model — body shape from the installed v2 SDK. */
function applyModelSelection() {
  const model = pickerModels()[picker.selected]
  if (!model) return
  const body = { model: { id: model.id, providerID: model.providerID || "opencode" } }
  try {
    if (sessionID) promptTransport("POST", `/api/session/${sessionID}/model`, body)
    state = setModel(state, model.id)
    picker.applied = model.id
    state = setNotice(state, sessionID
      ? `model → ${model.id} · applies to the next turn`
      : `model → ${model.id} · no engine session`)
  } catch (error) {
    state = setNotice(state, `model switch failed: ${String(error?.message || "unknown").slice(0, 60)}`)
  }
  picker.open = false
  frame()
}

function runPaletteSelection() {
  const entries = paletteEntries(palette.query)
  const entry = entries[Math.min(palette.selected, entries.length - 1)]
  palette = { open: false, query: "", selected: 0 }
  if (!entry) { frame(); return }
  if (entry.kind === "command") {
    state = setComposer(state, `/${entry.name} `)
    // A palette insertion is a fresh draft: Enter should accept the command
    // (so /models can open its picker), not bypass it as an accepted draft.
    state = setSlash(state, { open: false, query: "", selected: 0, accepted: false })
    state = setNotice(state, `/${entry.name} · press enter to run`)
    frame()
    return
  }
  switch (entry.action) {
    case "operator-contract":
      openContractConfirm()
      break
    case "new":
      newSession()
      break
    case "theme":
      state = setComposer(state, "")
      openThemePicker()
      return
    case "clear":
      clearTranscript()
      break
    case "compact":
      if (sessionID) {
        try { promptTransport("POST", `/api/session/${sessionID}/compact`, undefined) } catch {}
      }
      state = setNotice(state, sessionID ? "context compaction requested" : "no engine session to compact")
      break
    case "models":
      state = setComposer(state, "")
      state = setSlash(state, { open: false, query: "", selected: 0, accepted: false })
      openModelPicker()
      return
    case "help":
      state = setComposer(state, "")
      openHelpModal()
      return
    case "settings":
      state = setComposer(state, "")
      openSettings()
      return
    case "ask":
      state = setComposer(state, "")
      queueFollowUp("/ask", "ask")
      return
    case "mode":
      state = setComposer(state, "")
      openModePicker()
      return
    default:
      break
  }
  frame()
}

/** Route a typed character to the palette while it owns the keyboard. */
function handlePaletteChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27) {
    palette = { open: false, query: "", selected: 0 }
    frame()
    return
  }
  if (ch === "\u007f" || ch === "\b") {
    palette.query = palette.query.slice(0, -1)
    palette.selected = 0
    frame()
    return
  }
  if (ch === "\r" || ch === "\n") { runPaletteSelection(); return }
  if (ch >= " ") {
    palette.query += ch
    palette.selected = 0
    frame()
  }
}

/** Route a typed character to the model picker while it owns the keyboard. */
function handlePickerChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27) {
    picker = { ...picker, open: false }
    frame()
    return
  }
  if (ch === "\u007f" || ch === "\b") {
    picker.query = picker.query.slice(0, -1)
    picker.selected = 0
    frame()
    return
  }
  if (ch === "\r" || ch === "\n") { applyModelSelection(); return }
  if (ch >= " ") {
    picker.query += ch
    picker.selected = 0
    frame()
  }
}

/** Route a typed character to the effort picker while it owns the keyboard. */
function handleEffortPickerChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27) {
    effortPicker = { ...effortPicker, open: false }
    frame()
    return
  }
  if (ch === "\u007f" || ch === "\b") {
    effortPicker.query = effortPicker.query.slice(0, -1)
    effortPicker.selected = 0
    frame()
    return
  }
  if (ch === "\r" || ch === "\n") { applyEffortSelection(); return }
  if (ch >= " ") {
    effortPicker.query += ch
    effortPicker.selected = 0
    frame()
  }
}

/** Themes matching the theme picker's optional type-to-filter query. */
function filteredThemes() {
  const raw = String(themePicker.query ?? "").trim().toLowerCase()
  if (!raw) return themePicker.themes
  return themePicker.themes.filter((theme) => theme.id.toLowerCase().includes(raw)
    || theme.name.toLowerCase().includes(raw)
    || theme.description.toLowerCase().includes(raw))
}

function previewSelectedTheme() {
  const match = filteredThemes()[themePicker.selected]
  if (match) state = setTheme(state, match.id)
}

function openThemePicker() {
  const current = state.theme || "stealthcode"
  const idx = Math.max(0, THEME_LIST.findIndex((theme) => theme.id === current))
  closeAllModals()
  themePicker = {
    open: true,
    themes: THEME_LIST,
    selected: idx,
    query: "",
    previous: current,
    applied: "",
  }
  state = setNotice(state, `theme picker · ${THEME_LIST.length} themes · ↑↓ preview · ⏎ apply`)
  frame()
}

function applyThemeSelection() {
  const match = filteredThemes()[themePicker.selected]
  if (!match) {
    state = setTheme(state, themePicker.previous)
    themePicker.open = false
    frame()
    return
  }
  state = setTheme(state, match.id)
  themePicker.applied = match.id
  themePicker.previous = match.id
  themePicker.open = false
  notify(`theme → ${match.id}`, "success")
  frame()
}

function handleThemePickerChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27) {
    state = setTheme(state, themePicker.previous)
    themePicker = { ...themePicker, open: false }
    state = setNotice(state, `theme kept: ${themePicker.previous}`)
    frame()
    return
  }
  if (ch === "\u007f" || ch === "\b") {
    themePicker.query = themePicker.query.slice(0, -1)
    themePicker.selected = 0
    previewSelectedTheme()
    frame()
    return
  }
  if (ch === "\r" || ch === "\n") { applyThemeSelection(); return }
  if (ch >= " ") {
    themePicker.query += ch
    themePicker.selected = 0
    previewSelectedTheme()
    frame()
  }
}

function replyPermission(response, message = "") {
  const p = permissionPrompt.permission
  if (!p) { permissionPrompt = createPermissionState(); frame(); return }
  const sid = p.sessionID || sessionID
  const body = message ? { response, message } : { response }
  try {
    if (sid && p.id) promptTransport("POST", `/api/session/${sid}/permissions/${p.id}`, body)
    state = setNotice(state, `permission → ${response}`)
  } catch (error) {
    state = setNotice(state, `permission reply failed: ${String(error?.message || "unknown").slice(0, 50)}`)
  }
  permissionPrompt = createPermissionState()
  frame()
}

function handlePermissionChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 6) {
    permissionPrompt.fullscreen = !permissionPrompt.fullscreen
    frame()
    return
  }
  if (permissionPrompt.rejectMode) {
    if (code === 27) {
      permissionPrompt.rejectMode = false
      frame()
      return
    }
    if (ch === "\u007f" || ch === "\b") {
      permissionPrompt.reason = permissionPrompt.reason.slice(0, -1)
      frame()
      return
    }
    if (ch === "\r" || ch === "\n") {
      replyPermission("reject", permissionPrompt.reason.trim())
      return
    }
    if (ch >= " ") {
      permissionPrompt.reason += ch
      frame()
    }
    return
  }
  if (code === 27) {
    permissionPrompt.rejectMode = true
    frame()
    return
  }
  if (ch === "\r" || ch === "\n") {
    const opt = PERMISSION_OPTIONS[permissionPrompt.selected] || PERMISSION_OPTIONS[0]
    if (opt.id === "reject") {
      permissionPrompt.rejectMode = true
      frame()
      return
    }
    replyPermission(opt.id)
    return
  }
  if (ch === "y" || ch === "Y") { replyPermission("once"); return }
  if (ch === "a" || ch === "A") { replyPermission("always"); return }
  if (ch === "n" || ch === "N") { permissionPrompt.rejectMode = true; frame() }
}

function submitQuestion() {
  const q = questionPrompt.question
  if (!q) { questionPrompt = createQuestionState(); frame(); return }
  const answers = []
  if (q.multiple) {
    q.options.forEach((opt, i) => { if (questionPrompt.checked[i]) answers.push(opt.label) })
    if (questionPrompt.customText.trim()) answers.push(questionPrompt.customText.trim())
  } else if (questionPrompt.selected >= q.options.length && questionPrompt.customText.trim()) {
    answers.push(questionPrompt.customText.trim())
  } else {
    const picked = q.options[questionPrompt.selected]
    if (picked) answers.push(picked.label)
  }
  try {
    if (q.id) promptTransport("POST", `/api/question/${q.id}/reply`, { answers: [answers] })
    state = setNotice(state, `question answered: ${answers.join(", ") || "submitted"}`)
  } catch {
    state = setNotice(state, `question answered locally: ${answers.join(", ") || "submitted"}`)
  }
  questionPrompt = createQuestionState()
  frame()
}

function handleQuestionChar(ch) {
  const code = ch.charCodeAt(0)
  const q = questionPrompt.question
  if (code === 27) {
    if (q?.id) {
      try { promptTransport("POST", `/api/question/${q.id}/reject`, undefined) } catch {}
    }
    questionPrompt = createQuestionState()
    state = setNotice(state, "question dismissed")
    frame()
    return
  }
  if (ch === "\r" || ch === "\n") { submitQuestion(); return }
  if (ch === " " && q?.multiple && questionPrompt.selected < q.options.length) {
    questionPrompt.checked[questionPrompt.selected] = !questionPrompt.checked[questionPrompt.selected]
    frame()
    return
  }
  if (q?.custom && questionPrompt.selected >= q.options.length) {
    if (ch === "\u007f" || ch === "\b") {
      questionPrompt.customText = questionPrompt.customText.slice(0, -1)
      frame()
      return
    }
    if (ch >= " ") {
      questionPrompt.customText += ch
      frame()
    }
  }
}

function currentSettingsRows(section = SETTINGS_SECTIONS[settingsSection] || "General") {
  const rows = settingsRows(state, section, {
    sidebarHidden,
    sessionID,
    engineLabel: "OpenCode 2.1.2",
    limitlessState: getLimitlessState(),
    turboActive: Boolean(turbo.active),
  })
  const q = String(settingsQuery ?? "").trim().toLowerCase()
  return q ? rows.filter((row) => String(row.label).toLowerCase().includes(q)) : rows
}

/** Arrow/Home/End selection for whichever overlay is open. */
function handleOverlayNamed(name) {
  if (contractConfirm.open) {
    if (["left", "right", "up", "down"].includes(name)) {
      contractConfirm.selected = contractConfirm.selected === 0 ? 1 : 0
      frame()
    }
    return true
  }
  if (onboardingOpen) {
    if (["up", "down", "home", "end"].includes(name)) {
      onboardingSelected = onboardingStepFromKey(name, onboardingSelected)
      frame()
    }
    return true
  }
  if (accountsModal.open) { handleAccountsOverlayNamed(name); return true }
  if (turboModal.open) {
    if (["up", "down", "left", "right"].includes(name)) {
      turboModal.selected = turboModal.selected === 0 ? 1 : 0
      frame()
    }
    return true
  }
  if (permissionPrompt.open) {
    if (permissionPrompt.rejectMode) return true
    if (name === "left" || name === "up") {
      permissionPrompt.selected = Math.max(0, permissionPrompt.selected - 1)
      frame()
      return true
    }
    if (name === "right" || name === "down") {
      permissionPrompt.selected = Math.min(PERMISSION_OPTIONS.length - 1, permissionPrompt.selected + 1)
      frame()
      return true
    }
    return false
  }
  if (questionPrompt.open) {
    const q = questionPrompt.question
    const maxIdx = Math.max(0, (q?.options?.length || 0) + (q?.custom ? 0 : -1))
    if (name === "up") { questionPrompt.selected = Math.max(0, questionPrompt.selected - 1); frame(); return true }
    if (name === "down") { questionPrompt.selected = Math.min(maxIdx, questionPrompt.selected + 1); frame(); return true }
    if (name === "home") { questionPrompt.selected = 0; frame(); return true }
    if (name === "end") { questionPrompt.selected = maxIdx; frame(); return true }
    return false
  }
  if (diffViewer.open) {
    if (name === "up") { diffViewer.scroll = Math.max(0, diffViewer.scroll - 1); frame(); return true }
    if (name === "down") { diffViewer.scroll += 1; frame(); return true }
    if (name === "pageup") { diffViewer.scroll = Math.max(0, diffViewer.scroll - 10); frame(); return true }
    if (name === "pagedown") { diffViewer.scroll += 10; frame(); return true }
    if (name === "home") { diffViewer.scroll = 0; frame(); return true }
    return false
  }
  if (mentionMenu.open && !anyModalOpen()) {
    if (name !== "up" && name !== "down" && name !== "home" && name !== "end") return false
    const count = Math.max(0, currentAtMentions().length - 1)
    mentionMenu.selected = name === "home" ? 0
      : name === "end" ? count
        : name === "up" ? Math.max(0, mentionMenu.selected - 1)
          : Math.min(count, mentionMenu.selected + 1)
    frame()
    return true
  }
  if (!anyModalOpen()) return false
  if (name !== "up" && name !== "down" && name !== "home" && name !== "end") return false
  const rows = palette.open ? paletteEntries(palette.query)
    : picker.open ? pickerModels()
      : effortPicker.open ? filteredEffortVariants()
        : themePicker.open ? filteredThemes()
          : agentPicker.open ? filteredAgents()
            : sessionPicker.open ? filteredSessionRows()
              : modePicker.open ? filteredModes(modePicker.query)
                : mcpModal.open ? (state.mcp || [])
                : settingsOpen ? currentSettingsRows()
                  : messageMenu.open ? messageMenu.options
                    : buildHelpRows(helpModal.query)
  const count = Math.max(0, rows.length - 1)
  const current = palette.open ? palette.selected
    : picker.open ? picker.selected
      : effortPicker.open ? effortPicker.selected
        : themePicker.open ? themePicker.selected
          : agentPicker.open ? agentPicker.selected
            : sessionPicker.open ? sessionPicker.selected
              : modePicker.open ? modePicker.selected
                : mcpModal.open ? mcpModal.selected
                : settingsOpen ? settingsSelected
                  : messageMenu.open ? messageMenu.selected
                    : helpModal.selected
  let next = name === "home" ? 0
    : name === "end" ? count
      : name === "up" ? Math.max(0, current - 1)
        : Math.min(count, current + 1)
  if (sessionPicker.open && rows.length) {
    const dir = (name === "up" || name === "end") ? -1 : 1
    while (next >= 0 && next < rows.length && rows[next]?.kind === "header") next += dir
    if (next < 0 || next >= rows.length || rows[next]?.kind === "header") next = current
  }
  if (palette.open) palette.selected = next
  else if (picker.open) picker.selected = next
  else if (effortPicker.open) effortPicker.selected = next
  else if (themePicker.open) {
    themePicker.selected = next
    previewSelectedTheme()
  }
  else if (agentPicker.open) agentPicker.selected = next
  else if (sessionPicker.open) sessionPicker.selected = next
  else if (modePicker.open) modePicker.selected = next
  else if (mcpModal.open) mcpModal.selected = next
  else if (settingsOpen) settingsSelected = next
  else if (messageMenu.open) messageMenu.selected = next
  else helpModal.selected = next
  frame()
  return true
}

function filteredAgents() {
  const q = String(agentPicker.query ?? "").trim().toLowerCase()
  if (!q) return agentPicker.agents
  return agentPicker.agents.filter((a) => a.name.toLowerCase().includes(q) || a.description.toLowerCase().includes(q))
}

function openAgentPicker() {
  let list = [...BUILTIN_AGENTS]
  try {
    if (!inputTestMode) {
      const res = api("GET", "/api/agent")
      list = normalizeAgents(res?.data ?? res)
    }
  } catch {}
  closeAllModals()
  const idx = Math.max(0, list.findIndex((a) => a.name.toLowerCase() === String(state.agent || "").toLowerCase()))
  agentPicker = { open: true, agents: list, selected: idx, query: "" }
  state = setNotice(state, `agent picker · ${list.length} agents · ⏎ switch`)
  frame()
}

function applyAgentSelection() {
  const agent = filteredAgents()[agentPicker.selected]
  agentPicker.open = false
  if (agent) {
    state = setAgent(state, agent.name)
    notify(`agent → ${agent.name}`, "success")
  }
  frame()
}

function handleAgentPickerChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27) { agentPicker.open = false; frame(); return }
  if (ch === "\u007f" || ch === "\b") { agentPicker.query = agentPicker.query.slice(0, -1); agentPicker.selected = 0; frame(); return }
  if (ch === "\r" || ch === "\n") { applyAgentSelection(); return }
  if (ch >= " ") { agentPicker.query += ch; agentPicker.selected = 0; frame() }
}

function openModePicker() {
  closeAllModals()
  const current = String(state.permissionMode || "ask")
  const agentCurrent = String(state.agent || "Build")
  const idx = Math.max(0, MODE_ENTRIES.findIndex((entry) =>
    (entry.group === "permission" && entry.id === current)
    || (entry.group === "agent" && entry.id.toLowerCase() === agentCurrent.toLowerCase())))
  modePicker = { open: true, selected: idx, query: "" }
  state = setNotice(state, `mode picker · ${MODE_ENTRIES.length} modes · ⏎ apply`)
  frame()
}

function applyModeSelection() {
  const entry = filteredModes(modePicker.query)[modePicker.selected]
  modePicker.open = false
  if (entry) {
    state = applyMode(state, entry)
    notify(`mode → ${entry.label}`, entry.group === "permission" ? "warning" : "success")
  }
  frame()
}

function handleModePickerChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27) { modePicker.open = false; frame(); return }
  if (ch === "\u007f" || ch === "\b") { modePicker.query = modePicker.query.slice(0, -1); modePicker.selected = 0; frame(); return }
  if (ch === "\r" || ch === "\n") { applyModeSelection(); return }
  if (ch >= " ") { modePicker.query += ch; modePicker.selected = 0; frame() }
}

function filteredSessionRows() {
  return buildSessionRows(sessions, { activeId: sessionID, pinnedIds: pinnedSessions, query: sessionPicker.query })
}

function openSessionPicker() {
  // Always refresh: a tab close used to leave this list stale, hiding the
  // session the operator just closed.
  if (!inputTestMode) {
    try {
      const res = api("GET", "/api/session?limit=200")
      if (Array.isArray(res?.data)) sessions = res.data
    } catch {}
  }
  closeAllModals()
  sessionPicker = { open: true, selected: 0, query: "", renameMode: false, renameText: "" }
  const firstIdx = filteredSessionRows().findIndex((r) => r.kind === "session")
  if (firstIdx >= 0) sessionPicker.selected = firstIdx
  state = setNotice(state, `sessions · ${sessions.length} total`)
  frame()
}

function applySessionSelection() {
  const row = filteredSessionRows()[sessionPicker.selected]
  sessionPicker.open = false
  if (!row || row.kind !== "session") { frame(); return }
  const idx = sessionIDs.indexOf(row.id)
  if (idx >= 0) {
    switchTab(idx)
  } else {
    // Register the adopted session as a real tab so tabs, model identity and
    // SSE all follow the same session.
    sessionID = row.id
    saveLastSession(sessionID)
    sessionIDs = [...sessionIDs, sessionID]
    state = setTabs(state, [...state.tabs, { name: String(row.title || row.id), id: sessionID }])
    state = selectTab(state, state.tabs.length - 1)
    const session = sessions.find((entry) => entry.id === sessionID)
    if (session) setActiveModelFromSession(session)
    state = setPanelTitle(state, `${row.title} review`)
    state = setNotice(state, `session → ${row.title}`)
    if (!inputTestMode) {
      seedMessages(sessionID)
      startEventStream()
    }
  }
  frame()
}

function handleSessionPickerChar(ch) {
  const code = ch.charCodeAt(0)
  const rows = filteredSessionRows()
  const row = rows[sessionPicker.selected]
  if (sessionPicker.renameMode) {
    if (code === 27) { sessionPicker.renameMode = false; frame(); return }
    if (ch === "\u007f" || ch === "\b") { sessionPicker.renameText = sessionPicker.renameText.slice(0, -1); frame(); return }
    if (ch === "\r" || ch === "\n") {
      const nextTitle = sessionPicker.renameText.trim()
      if (nextTitle && row?.kind === "session") {
        try { promptTransport("PATCH", `/api/session/${row.id}`, { title: nextTitle }) } catch {}
        sessions = sessions.map((s) => (s.id === row.id ? { ...s, title: nextTitle } : s))
        state = setNotice(state, `renamed → ${nextTitle}`)
      }
      sessionPicker.renameMode = false
      frame()
      return
    }
    if (ch >= " ") { sessionPicker.renameText += ch; frame() }
    return
  }
  if (code === 27) { sessionPicker.open = false; frame(); return }
  if (code === 18 && row?.kind === "session") {
    sessionPicker.renameMode = true
    sessionPicker.renameText = row.title
    frame()
    return
  }
  if (code === 4 && row?.kind === "session") {
    try { promptTransport("DELETE", `/api/session/${row.id}`, undefined) } catch {}
    sessions = sessions.filter((s) => s.id !== row.id)
    pinnedSessions.delete(row.id)
    state = setNotice(state, `deleted session ${row.title}`)
    frame()
    return
  }
  if (code === 6 && row?.kind === "session") {
    if (pinnedSessions.has(row.id)) pinnedSessions.delete(row.id)
    else pinnedSessions.add(row.id)
    savePinnedSessions()
    state = setTabs(state, (state.tabs || []).map((t) => (
      t.id === row.id ? { ...t, pinned: pinnedSessions.has(row.id) } : t
    )))
    state = setNotice(state, pinnedSessions.has(row.id) ? `pinned ${row.title}` : `unpinned ${row.title}`)
    frame()
    return
  }
  if (ch === "\u007f" || ch === "\b") { sessionPicker.query = sessionPicker.query.slice(0, -1); sessionPicker.selected = 0; frame(); return }
  if (ch === "\r" || ch === "\n") { applySessionSelection(); return }
  if (ch >= " ") { sessionPicker.query += ch; sessionPicker.selected = 0; frame() }
}

function activeMcpConfigPath() {
  const candidates = [
    path.join(STATE, "config", "opencode", "opencode.json"),
    path.join(configRoot(), "opencode", "opencode.json"),
  ]
  for (const file of candidates) {
    try { if (fs.existsSync(file)) return file } catch { /* next */ }
  }
  return candidates[0]
}

function writeMcpServer(name, type, value) {
  const parsed = parseServerDraft(name, type, value)
  if (parsed.error) { notify(parsed.error, "error"); return }
  const id = parsed.server.id
  const args = ["mcp", "add", id]
  if (parsed.server.definition.type === "remote") args.push("--url", parsed.server.definition.url)
  else args.push("--", ...parsed.server.definition.command)
  if (!inputTestMode && !TEST_MODE) {
    try {
      execFileSync(LAUNCHER, args, { encoding: "utf8", timeout: 15000, stdio: ["ignore", "pipe", "pipe"] })
      notify(`MCP added: ${id} via engine · restart to load`, "success", 9000)
      loadMcp()
      return
    } catch { /* fall back to staged config write below */ }
  }
  const file = activeMcpConfigPath()
  try {
    const raw = fs.readFileSync(file, "utf8")
    const cfg = JSON.parse(raw)
    const next = mergeServerConfig(cfg, id, parsed.server.definition)
    const backup = `${file}.bak_mcpadd_${Date.now()}`
    fs.writeFileSync(backup, raw)
    fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`)
    notify(`MCP added: ${id} · backup ${path.basename(backup)} · restart to load`, "success", 9000)
    loadMcp()
  } catch (error) {
    notify(`MCP add failed: ${String(error?.message || error).slice(0, 100)}`, "error")
  }
}

function openMcpModal() {
  closeAllModals()
  mcpModal = { open: true, selected: 0, query: "", add: false, addStep: 0, addName: "", addType: "local", addValue: "" }
  state = setNotice(state, `MCP servers: ${(state.mcp || []).length} · ctrl+a add`)
  frame()
}

function handleMcpModalChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27) {
    if (mcpModal.add) { mcpModal.add = false; mcpModal.addStep = 0 }
    else mcpModal.open = false
    frame()
    return
  }
  if (mcpModal.add) {
    if (code === 19) { writeMcpServer(mcpModal.addName, mcpModal.addType, mcpModal.addValue); mcpModal.add = false; frame(); return }
    if (ch === "\r" || ch === "\n") {
      if (mcpModal.addStep === 0) mcpModal.addStep = 1
      else if (mcpModal.addStep === 1) {
        mcpModal.addType = mcpModal.addType === "local" ? "remote" : "local"
        mcpModal.addStep = 2
      } else {
        writeMcpServer(mcpModal.addName, mcpModal.addType, mcpModal.addValue)
        mcpModal.add = false
      }
      frame()
      return
    }
    if (ch === "\u007f" || ch === "\b") {
      if (mcpModal.addStep === 0) mcpModal.addName = mcpModal.addName.slice(0, -1)
      else if (mcpModal.addStep === 1) mcpModal.addType = mcpModal.addType === "local" ? "remote" : "local"
      else mcpModal.addValue = mcpModal.addValue.slice(0, -1)
      frame()
      return
    }
    if (ch >= " ") {
      if (mcpModal.addStep === 0) mcpModal.addName += ch
      else if (mcpModal.addStep === 2) mcpModal.addValue += ch
      frame()
    }
    return
  }
  if (code === 1) {
    mcpModal.add = true
    mcpModal.addStep = 0
    mcpModal.addName = ""
    mcpModal.addType = "local"
    mcpModal.addValue = ""
    frame()
    return
  }
  if (ch === "\r" || ch === "\n" || ch === " ") {
    const list = [...(state.mcp || [])]
    const srv = list[mcpModal.selected]
    if (srv) {
      const nextStatus = srv.status === "connected" ? "disabled" : "connected"
      list[mcpModal.selected] = { ...srv, status: nextStatus }
      state = setMCP(state, list)
      state = setNotice(state, `mcp ${srv.name} → ${nextStatus}`)
    }
    frame()
  }
}

function openMessageMenu(hit) {
  const sid = String(hit?.selectId || "")
  if (sid.startsWith("queued:")) {
    const idx = Number(sid.slice(7))
    if (!Number.isInteger(idx) || idx < 0 || idx >= queuedPrompts.length) return
    closeAllModals()
    messageMenu = {
      open: true, kind: "queued", index: idx, blockId: "", selectId: sid, selected: 0,
      options: ["Steer / Send now", "Edit in composer", "Delete from queue"],
    }
    return
  }
  if (sid.startsWith("user:")) {
    const idx = Number(sid.slice(5))
    if (!Number.isInteger(idx) || idx < 0 || idx >= (state.messages || []).length) return
    closeAllModals()
    messageMenu = {
      open: true, kind: "user", index: idx, blockId: "", selectId: sid, selected: 0,
      options: ["Revert to here", "Edit & Steer", "Queue", "Delete", "Copy"],
    }
    return
  }
  if (sid.startsWith("assistant:") || hit?.blockId) {
    const idx = sid.startsWith("assistant:") ? Number(sid.slice(10)) : -1
    closeAllModals()
    messageMenu = {
      open: true, kind: "assistant", index: idx, blockId: String(hit?.blockId || ""), selectId: sid, selected: 0,
      options: ["Copy answer", "Reload answer", ...(hit?.blockId ? ["Toggle expand/collapse"] : [])],
    }
  }
}

function applyMessageMenuSelection() {
  const choice = messageMenu.options[messageMenu.selected]
  const { kind, index, blockId } = messageMenu
  messageMenu.open = false
  if (!choice) { frame(); return }

  if (kind === "queued") {
    const qText = queuedPrompts[index]
    if (qText === undefined) { frame(); return }
    if (choice === "Steer / Send now") {
      queuedPrompts.splice(index, 1)
      queuedKinds.splice(index, 1)
      syncQueuedState()
      if (state.thinking?.active) interruptTurn()
      submit(qText)
      return
    }
    if (choice === "Edit in composer") {
      queuedPrompts.splice(index, 1)
      queuedKinds.splice(index, 1)
      syncQueuedState()
      state = setComposer(state, qText)
      state = setFocus(state, "composer")
      state = setNotice(state, "editing queued prompt")
      frame()
      return
    }
    if (choice === "Delete from queue") {
      queuedPrompts.splice(index, 1)
      queuedKinds.splice(index, 1)
      syncQueuedState()
      state = setNotice(state, "deleted from queue")
      frame()
      return
    }
  }

  if (kind === "user") {
    const msgs = [...(state.messages || [])]
    const msg = msgs[index]
    if (!msg) { frame(); return }
    const text = String(msg.text ?? "")
    if (choice === "Revert to here") {
      state = setMessages(state, msgs.slice(0, index))
      state = setBlocks(state, sessionID, [])
      const target = engineMessageID(msg) || lastEngineMessageID()
      const staged = stageRevertAt(target)
      state = setNotice(state, staged
        ? "reverted to here"
        : "reverted transcript locally — engine revert unavailable")
      frame()
      return
    }
    if (choice === "Edit & Steer") {
      state = setComposer(state, text)
      state = setFocus(state, "composer")
      state = setNotice(state, "loaded message into composer")
      frame()
      return
    }
    if (choice === "Queue") {
      queuedPrompts.push(text)
      queuedKinds.push("prompt")
      syncQueuedState()
      state = setNotice(state, `queued (#${queuedPrompts.length})`)
      frame()
      return
    }
    if (choice === "Delete") {
      const hasReplyAfter = msgs.slice(index + 1).some((m) => m.role === "assistant")
      if (hasReplyAfter) {
        state = setNotice(state, "already answered — use Revert to here")
      } else {
        msgs.splice(index, 1)
        state = setMessages(state, msgs)
        state = setNotice(state, "deleted message")
      }
      frame()
      return
    }
    if (choice === "Copy") {
      copySelection()
      return
    }
  }

  if (kind === "assistant") {
    if (choice === "Copy answer") {
      copySelection()
      return
    }
    if (choice === "Reload answer") {
      const msgs = [...(state.messages || [])]
      let promptToReload = ""
      let cutAt = msgs.length
      if (index >= 0 && index < msgs.length) {
        cutAt = index
        for (let i = index - 1; i >= 0; i -= 1) {
          if (msgs[i]?.role === "user") { promptToReload = messageText(msgs[i]); break }
        }
      } else {
        for (let i = msgs.length - 1; i >= 0; i -= 1) {
          if (msgs[i]?.role === "user") { promptToReload = messageText(msgs[i]); break }
        }
      }
      if (!promptToReload) {
        state = setNotice(state, "no user prompt to reload")
        frame()
        return
      }
      if (index >= 0) state = setMessages(state, msgs.slice(0, cutAt))
      state = setBlocks(state, sessionID, [])
      liveParts = new Map()
      if (state.thinking?.active) interruptTurn()
      submit(promptToReload)
      state = setNotice(state, "reloading answer…")
      frame()
      return
    }
    if (choice === "Toggle expand/collapse" && blockId) {
      state = selectBlock(state, blockId)
      state = widgets.transcript.handleKey("r", state)
      frame()
    }
  }
}

function handleMessageMenuChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27) { messageMenu.open = false; frame(); return }
  if (ch === "c" || ch === "C") {
    messageMenu.open = false
    copySelection()
    return
  }
  if (ch === "\r" || ch === "\n") { applyMessageMenuSelection(); return }
}

function openSettings() {
  closeAllModals()
  settingsOpen = true
  settingsSection = 0
  settingsSelected = 0
  settingsQuery = ""
  frame()
}

function openHelpModal() {
  closeAllModals()
  helpModal = { open: true, selected: 0, query: "" }
  state = setNotice(state, `${SLASH_COMMANDS.length} commands · type to filter`)
  frame()
}

function handleSettingsChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27) { settingsOpen = false; frame(); return }
  // tab / shift+tab cycle sections. Simple tab forward.
  if (code === 9 || ch === "\t") {
    settingsSection = (settingsSection + 1) % SETTINGS_SECTIONS.length
    settingsSelected = 0
    frame()
    return
  }
  if (ch === "\u007f" || ch === "\b") { settingsQuery = settingsQuery.slice(0, -1); frame(); return }
  const section = SETTINGS_SECTIONS[settingsSection] || "General"
  const rows = currentSettingsRows(section)
  if (ch === "\r" || ch === "\n") {
    const row = rows[settingsSelected]
    if (row?.action === "theme") {
      openThemePicker()
      return
    }
    if (row?.action?.startsWith("status:")) {
      state = toggleStatus(state, row.action.slice("status:".length))
    }
    frame()
    return
  }
  if (ch >= " ") { settingsQuery += ch; settingsSelected = 0; frame(); return }
  frame()
}

function handleHelpModalChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27) { helpModal.open = false; frame(); return }
  if (ch === "\u007f" || ch === "\b") { helpModal.query = helpModal.query.slice(0, -1); helpModal.selected = 0; frame(); return }
  if (ch === "\r" || ch === "\n") {
    const entry = buildHelpRows(helpModal.query)[helpModal.selected]
    helpModal.open = false
    if (entry?.command) {
      state = setComposer(state, `/${entry.command} `)
      state = setSlash(state, { open: false, query: "", selected: 0, accepted: false })
      state = setNotice(state, `/${entry.command} · press enter to run`)
    }
    frame()
    return
  }
  if (ch >= " ") { helpModal.query += ch; helpModal.selected = 0; frame() }
}

// --- Dimensions and repaint ----------------------------------------------
function terminalSize() {
  // Kitty can report 0 columns to node while unfocused; read the controlling
  // pty directly so the frame always fills the actual window.
  try {
    const tty = fs.readlinkSync("/proc/self/fd/1")
    if (tty.startsWith("/dev/pts/") || tty.startsWith("/dev/tty")) {
      const out = execFileSync("stty", ["-F", tty, "size"], {
        encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 2000,
      }).trim()
      const [r, c] = out.split(/\s+/).map(Number)
      if (Number.isFinite(r) && Number.isFinite(c) && c > 0 && r > 0) return { cols: c, rows: r }
    }
  } catch {}
  return {
    cols: Number(process.stdout.columns) || 0,
    rows: Number(process.stdout.rows) || 0,
  }
}

function dimensions() {
  const { cols, rows } = terminalSize()
  return {
    width: cols > 0 ? Math.max(40, Math.min(240, cols)) : 86,
    height: rows > 0 ? Math.max(12, Math.min(80, rows)) : 22,
  }
}

/**
 * Identity of a backdrop placement: the transcript rectangle it is anchored
 * to. Exported so the layout regression test can prove the key changes when
 * the right panel opens, independent of the terminal size string.
 */
export function backdropPlacementKey(rect) {
  if (!rect) return ""
  return `${rect.x},${rect.y},${rect.w},${rect.h}`
}

/**
 * Place the full-resolution PNG behind the transcript region. The cursor is
 * moved to the region origin; C=1 in the APC keeps it there for the text pass.
 * A size change re-places (and replaces) the same image/placement id.
 */
function paintBackdropImage(regions, sizeKey = "") {
  if (!NATIVE_BACKDROP) return false
  // The guide page is opaque on purpose; a logo behind it only fights the text.
  if (onboardingOpen) {
    clearBackdropImage()
    return false
  }
  // The Claude skin paints its own corner block wordmark; no PNG behind it.
  if ((typeof state.theme === "string" ? state.theme : state.theme?.id) === "claude-code") {
    clearBackdropImage()
    return false
  }
  const rect = regions?.transcript
  if (!rect || rect.w <= 0 || rect.h <= 0) return false
  const key = sizeKey || backdropPlacementKey(rect)
  if (backdropImageSent && key === backdropImageSize) return false
  try {
    const seq = kittyImageSequence({ cols: rect.w, rows: rect.h })
    process.stdout.write(`\x1b[${rect.y + 1};${rect.x + 1}H${seq}`)
    backdropImageSent = true
    backdropImageSize = key
    return true
  } catch {
    // Missing or unreadable PNG: the dim ANSI watermark still works.
    state = { ...state, nativeBackdrop: false }
    return false
  }
}

/** Delete the image on exit so it cannot linger in kitty's scrollback. */
function clearBackdropImage() {
  if (!NATIVE_BACKDROP || !backdropImageSent) return
  try {
    fs.writeSync(1, kittyImageSequence({ delete: true }))
  } catch {}
  backdropImageSent = false
}


function paintRenderError(grid, error, width, height, ctx = "render") {
  const info = renderError(error, ctx)
  try { grid.fillRect(0, 0, width, height, " ", 253, 233) } catch { /* grid already bad */ }
  try {
    grid.drawText(0, 0, truncate(info.text, Math.max(1, width - 1)), 203, 233, true)
    grid.drawText(0, 1, truncate(`stealthcode recovered · ${info.context}`, Math.max(1, width - 1)), 246, 233)
    grid.drawText(0, 2, truncate("press esc to close a modal or /clear to reset transcript", Math.max(1, width - 1)), 246, 233)
  } catch { /* nothing left */ }
  return info
}

function frame() {
  if (inputTestMode) return
  const { width, height } = dimensions()
  const size = `${width}x${height}`
  const base = computeRegions(width, height)
  if (sidebarHidden) { base.rightPanel = null; base.divider = null }
  const regions = turboRenderRegions(base)
  const grid = new Grid(width, height)
  let renderFailure = null
  try {
    renderAll(widgets, grid, regions, overlayState(state))
    drawOverlays(grid, regions)
    if (!onboardingOpen) {
      paintTurboButton(grid, regions)
      paintLimitlessTile(grid, regions)
    }
  } catch (error) {
    renderFailure = error
    const info = paintRenderError(grid, error, width, height, "render")
    try { notify(info.text, "error", 8000) } catch { /* notification itself failed */ }
  }
  if (size !== previousSize) {
    write("\x1b[2J\x1b[H")
    previousSize = size
    previousGrid = null
    // ED 2 clears placements too, so re-place after every screen clear.
    backdropImageSize = ""
  }
  // Re-place whenever the *transcript rect* changes, not only when the
  // terminal size string changes. The right panel appears at >=100x28 and
  // narrows the transcript; a theme switch also changes what should sit
  // behind it. Keying on the rect (the function self-dedupes) keeps the
  // watermark anchored to the chat viewport in every layout mode, instead of
  // leaving the PNG at a stale placement where it is clipped or hidden.
  paintBackdropImage(regions)
  const rows = grid.diff(previousGrid)
  if (rows.length) write(grid.toANSI(rows))
  previousGrid = grid
  if (renderFailure && process.env.STEALTHCODE_DEBUG_RENDER) {
    process.stderr.write(`[render-error] ${renderFailure.stack || renderFailure.message || renderFailure}\n`)
  }
}

// --- Input parsing --------------------------------------------------------
const NAMED_KEYS = {
  A: "up", B: "down", C: "right", D: "left",
  "5~": "pageup", "6~": "pagedown", "3~": "delete", H: "home", F: "end",
  Z: "shift+tab", Q: "f2", "12~": "f2",
}

function handleNamed(name) {
  if (handleOverlayNamed(name)) return
  if (name === "shift+tab") {
    const next = cycleAgentName(state.agent, agentPicker.agents)
    state = setAgent(state, next)
    state = setNotice(state, `agent → ${next}`)
    frame()
    return
  }
  if (name === "f2") {
    openAgentPicker()
    return
  }
  if (slashActive()) {
    if (name === "up" || name === "down") {
      state = widgets.slashOverlay.handleKey(name, state)
    } else if (name === "home" || name === "end") {
      state = setSlash(state, { selected: name === "home" ? 0 : Math.max(0, filterSlash(slashQuery()).length - 1) })
    } else {
      // Text editing still works while the command list is open.
      state = widgets.composer.handleKey(name, state)
      syncSlashDraft()
    }
    frame()
    return
  }
  switch (name) {
    case "left":
    case "right":
      // Arrows move the caret inside the prompt. Tab navigation stays on
      // ctrl+n / ctrl+p and mouse clicks, so editing cannot switch sessions.
      if (state.focus === "composer") {
        state = widgets.composer.handleKey(name, state)
      } else {
        state = widgets.tabBar.handleKey(name, state)
        switchTab(state.activeTab)
      }
      break
    case "up":
    case "down":
      if (state.focus === "composer" && !String(state.composer ?? "").includes("\n") && promptHistory.length
          && ((name === "up" && (!state.composer || historyIndex >= 0))
              || (name === "down" && historyIndex >= 0))) {
        if (name === "up") {
          if (historyIndex === -1) {
            historyDraft = state.composer
            historyIndex = promptHistory.length - 1
          } else {
            historyIndex = Math.max(0, historyIndex - 1)
          }
          state = setComposer(state, promptHistory[historyIndex])
        } else {
          historyIndex += 1
          if (historyIndex >= promptHistory.length) {
            historyIndex = -1
            state = setComposer(state, historyDraft)
          } else {
            state = setComposer(state, promptHistory[historyIndex])
          }
        }
        break
      }
      if (state.focus === "composer") {
        state = widgets.composer.handleKey(name, state)
        break
      }
      if (state.focus === "mcp") {
        state = widgets.mcpPanel.handleKey(name, state)
      } else {
        // Selects a reasoning/tool card when one exists, otherwise scrolls.
        state = setFocus(state, "transcript")
        state = widgets.transcript.handleKey(name, state)
      }
      break
    case "pageup":
    case "pagedown":
      if (state.focus === "composer" && widgets.composer.wrapRows.length > widgets.composer.visibleRows) {
        state = widgets.composer.handleKey(name, state)
      } else {
        const delta = name === "pageup" ? 1 : -1
        state = scrollTranscript(state,
          delta * Math.max(1, widgets.transcript.rect?.h - 1 || 10), widgets.transcript.maxScroll)
      }
      break
    case "delete":
      if (state.focus === "composer") state = widgets.composer.handleKey(name, state)
      break
    case "home":
    case "end":
      if (state.focus === "composer") {
        state = widgets.composer.handleKey(name, state)
      } else if (state.focus === "mcp") {
        state = selectMCP(state, name === "home" ? 0 : Math.max(0, (state.mcp || []).length - 1))
      } else {
        state = setTranscriptScroll(state,
          name === "home" ? (widgets.transcript.maxScroll || 0) : 0,
          widgets.transcript.maxScroll)
      }
      break
    default:
      return
  }
  frame()
}

/**
 * Route one SGR mouse event. `motion` marks a 1003 drag report; `released`
 * marks the `m` terminator. Wheel ticks are converted into whole lines by the
 * transcript's accumulator so a trackpad never pages by accident.
 */
function handleMouse(button, x, y, { motion = false, released = false, shift = false } = {}) {
  const { width, height } = dimensions()
  // Mirror frame()/renderFrameForTests(): hidden sidebar and turbo tile must
  // change hit-testing exactly as they change painting.
  const base = computeRegions(width, height)
  if (sidebarHidden) { base.rightPanel = null; base.divider = null }
  const regions = turboRenderRegions(base)
  applyLimitlessRegions(regions)
  const mx = Math.max(0, x - 1)
  const my = Math.max(0, y - 1)

  if (onboardingOpen) {
    if (button !== 0 || released || motion) return
    const action = hitTestOnboarding(mx, my, onboardingLayoutCurrent)
    if (!action) return
    if (action === "support") openGuide("support")
    else if (action === "back") onboardingSelected = Math.max(0, onboardingSelected - 1)
    else if (action === "next") {
      if (onboardingSelected >= 4) closeOnboarding()
      else onboardingSelected += 1
    } else if (action === "skip") closeOnboarding({ skipped: true })
    else if (action.startsWith("step:")) onboardingSelected = Number(action.slice(5))
    frame()
    return
  }

  if (contractConfirm.open) {
    if (button !== 0 || released || motion) return
    const rects = contractConfirm.rects
    if (rects) {
      const inside = (r) => r && mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h
      if (inside(rects.yesRect)) closeContractConfirm(true)
      else if (inside(rects.noRect)) closeContractConfirm(false)
    }
    return
  }

  // Accounts modal has its own hit rects (buttons + rows), independent of
  // overlayRect which other modals share.
  if (accountsModal.open && button === 0 && !released && !motion) {
    for (const hit of accountsHits || []) {
      if (mx >= hit.x && mx < hit.x + hit.w && my >= hit.y && my < hit.y + (hit.h || 1)) {
        dispatchAccountsAction(hit.action, hit.ref)
        frame()
        return
      }
    }
  }

  if (button === 64 || button === 65) {
    const delta = button === 64 ? WHEEL_DIVISOR : -WHEEL_DIVISOR
    if (widgets.composer.hitTest(mx, my) && widgets.composer.hasOverflow()) {
      const maxScroll = Math.max(0, widgets.composer.wrapRows.length - widgets.composer.visibleRows)
      widgets.composer.scroll = Math.max(0, Math.min(maxScroll, (widgets.composer.scroll || 0) + delta))
    } else {
      const lines = widgets.transcript.wheel(delta)
      if (lines) state = scrollTranscript(state, lines, widgets.transcript.maxScroll)
    }
    frame()
    return
  }
  if (motion || released) {
    if (!dragActive) {
      if (motion && !released) updateTabHover(mx, my)
      return
    }
    if (released) {
      widgets.transcript.endDrag()
      dragActive = false
    } else {
      const lines = widgets.transcript.dragTo(my)
      if (lines) state = scrollTranscript(state, lines, widgets.transcript.maxScroll)
    }
    frame()
    return
  }
  if (button !== 0 && button !== 2) return

  if (dialogHit && Array.isArray(dialogHit.optionRects)) {
    const hitOpt = dialogHit.optionRects.find((r) => mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h)
    if (hitOpt) {
      if (turboModal.open) {
        turboModal.selected = hitOpt.index
        if (hitOpt.id === "yes") activateTurbo()
        else cancelTurbo()
      } else if (permissionPrompt.open) {
        permissionPrompt.selected = hitOpt.index
        if (hitOpt.id === "reject") { permissionPrompt.rejectMode = true; frame() }
        else replyPermission(hitOpt.id)
      } else if (questionPrompt.open) {
        questionPrompt.selected = hitOpt.index
        if (questionPrompt.question?.multiple) {
          questionPrompt.checked[hitOpt.index] = !questionPrompt.checked[hitOpt.index]
          frame()
        } else {
          submitQuestion()
        }
      }
      return
    }
  }
  if (hitTestLimitless(mx, my, { ...regions, status: regions.statusFull || regions.status })) { handleLimitlessClick(); frame(); return }
  // hitTestTurbo() derives its rect from regions.status; paint uses the
  // untrimmed statusFull, so pass that or the tile moves under the cursor.
  if (hitTestTurbo(mx, my, { ...regions, status: regions.statusFull || regions.status })) { handleTurboClick(); frame(); return }
  if (overlayRect && mx >= overlayRect.x && mx < overlayRect.x + overlayRect.w
      && my >= overlayRect.y && my < overlayRect.y + overlayRect.h) {
    const row = my - overlayRect.y - 1
    if (row >= 0) {
      if (palette.open) {
        palette.selected = overlayStart + row
        runPaletteSelection()
      } else if (picker.open) {
        picker.selected = overlayStart + row
        applyModelSelection()
      } else if (effortPicker.open) {
        effortPicker.selected = overlayStart + row
        applyEffortSelection()
      } else if (themePicker.open) {
        themePicker.selected = overlayStart + row
        applyThemeSelection()
      } else if (agentPicker.open) {
        agentPicker.selected = overlayStart + row
        applyAgentSelection()
      } else if (modePicker.open) {
        modePicker.selected = overlayStart + row
        applyModeSelection()
      } else if (sessionPicker.open) {
        sessionPicker.selected = overlayStart + row
        applySessionSelection()
      } else if (mcpModal.open && mcpModal.add) {
        mcpModal.addStep = Math.max(0, Math.min(2, row))
        handleMcpModalChar("\r")
      } else if (mcpModal.open) {
        mcpModal.selected = overlayStart + row
        handleMcpModalChar("\r")
      } else if (helpModal.open) {
        helpModal.selected = overlayStart + row
        handleHelpModalChar("\r")
      } else if (findBar.open) {
        const index = overlayStart + row
        if (findBar.matches[index]) {
          findBar.index = index
          jumpToTranscriptMessage(findBar.matches[index].idx)
        }
      } else if (settingsOpen) {
        const index = overlayStart + row
        if (currentSettingsRows()[index]) {
          settingsSelected = index
          handleSettingsChar("\r")
        }
      } else if (messageMenu.open) {
        messageMenu.selected = overlayStart + row
        applyMessageMenuSelection()
      }
      frame()
      return
    }
  }
  const hit = hitTestAll(widgets, regions, mx, my)
  if (!hit) return
  switch (hit.widget) {
    case "notificationClose":
      state = dismissNotification(state, hit.id)
      frame()
      break
    case "sectionClose":
      widgets.mcpPanel.toggleSection(hit.section)
      state = setNotice(state, `${hit.section} section ${widgets.mcpPanel.closed[hit.section] ? "closed" : "open"}`)
      break
    case "tab":
      switchTab(hit.index)
      break
    case "tabClose":
      closeTab(hit.index)
      break
    case "operator-contract":
      openContractConfirm()
      break
    case "new":
      newSession()
      break
    case "mcp":
      if (hit.index >= 0) {
        state = selectMCP(state, hit.index)
        state = setFocus(state, "mcp")
      }
      break
    case "slash":
      state = setSlash(state, { selected: hit.index })
      break
    case "composer":
      state = setFocus(state, "composer")
      // Click inside the draft places the caret on the clicked wrapped row.
      // The last composer row is the hint strip, never text.
      if (widgets.composer.rect) {
        const rowOffset = my - widgets.composer.rect.y
        if (rowOffset >= 0 && rowOffset < widgets.composer.visibleRows) {
          const row = widgets.composer.wrapRows[rowOffset + (widgets.composer.scroll || 0)]
          if (row) {
            const col = Math.max(0, Math.min(row.text.length, mx - (widgets.composer.rect.x + 1)))
            state = { ...state, cursor: Math.max(0, Math.min(String(state.composer ?? "").length, row.start + col)) }
          }
        }
      }
      break
    case "transcript":
      state = setFocus(state, "transcript")
      if (hit.jumpLatest) {
        state = setTranscriptScroll(state, 0)
        state = setNotice(state, "jumped to latest")
      } else if (hit.scrollbar) {
        // A press on the scrollbar lane never selects text.
        const lines = widgets.transcript.beginDrag(my, state.scroll)
        if (lines) state = scrollTranscript(state, lines, widgets.transcript.maxScroll)
        dragActive = Boolean(widgets.transcript.drag)
      } else if (hit.selectId) {
        state = shift ? extendSelection(state, hit.selectId) : beginSelection(state, hit.selectId)
        if (hit.blockId) state = selectBlock(state, hit.blockId)
        if (!shift) openMessageMenu(hit)
      }
      break
    case "status":
      if (hit.name === "Theme") openThemePicker()
      else if (hit.name === "Accounts") openAccountsModal()
      else if (hit.name === "Tools") openMcpModal()
      break
    default:
      break
  }
  frame()
}

// Terminal screen management. The TUI owns a private alternate screen and
// disables autowrap while it runs: leftover shell output (help text, old
// commands) can then never mix with the interface, and a write to the last
// column cannot scroll the display out from under the diff renderer.
export const SCREEN_ENTER = "\x1b[?1049h\x1b[?7l\x1b[2J\x1b[H"
export const SCREEN_LEAVE = "\x1b[?7h\x1b[?1049l"
let screenEntered = false

export function enterScreen(writeFn = write) {
  if (screenEntered) return false
  writeFn(SCREEN_ENTER)
  screenEntered = true
  return true
}

export function leaveScreen(writeFn = write) {
  if (!screenEntered) return false
  writeFn(SCREEN_LEAVE)
  screenEntered = false
  return true
}

function quit() {
  quitRequests += 1
  if (inputTestMode || TEST_MODE) return
  saveLastSession(sessionID)
  // Never call stopThinking() here: it shifts a queued prompt and POSTs it
  // immediately before process.exit(0).
  if (thinkTimer) clearInterval(thinkTimer)
  if (replyTimer) clearInterval(replyTimer)
  thinkTimer = null
  replyTimer = null
  queuedPrompts.length = 0
  queuedKinds.length = 0
  syncQueuedState()
  if (isTTY) process.stdin.setRawMode(false)
  write("\x1b[0m\x1b[?25h\x1b[?1002l\x1b[?1003l\x1b[?1015l\x1b[?1006l\x1b[?2004l")
  leaveScreen()
  process.exit(0)
}

function slashActive() {
  // Derive the menu from the draft itself. A stale `slash.open` flag left
  // behind by a command must never swallow Enter for an ordinary message.
  // An accepted command stays in the composer as a draft: the next Enter
  // sends it rather than accepting the command a second time. A slash draft
  // with no matching command is ordinary text and must also send.
  return isSlashDraft(state.composer)
    && state.slash.accepted !== true
    && filterSlash(slashQuery()).length > 0
}

function currentAtMentions() {
  const token = atMentionQuery(state.composer, state.cursor)
  if (!token) return []
  if (!mentionMenu.files.length && !inputTestMode) {
    mentionMenu.files = collectWorkspaceFiles(process.cwd())
  }
  return filterAtMentions(token.query, { files: mentionMenu.files, agents: agentPicker.agents })
}

function applySelectedMention() {
  const match = currentAtMentions()[mentionMenu.selected]
  if (!match) return false
  const next = applyAtMention(state.composer, state.cursor, match)
  state = { ...state, composer: next.composer, cursor: next.cursor }
  mentionMenu.open = false
  mentionMenu.selected = 0
  frame()
  return true
}

function runShellCommand(cmd) {
  const command = String(cmd ?? "").trim()
  shellMode = false
  state = setComposer(state, "")
  if (!command) { frame(); return }
  let output = ""
  let status = "completed"
  try {
    output = String(shellRunner(command) ?? "").trimEnd()
  } catch (err) {
    status = "error"
    output = String(err?.stderr || err?.stdout || err?.message || "command failed").trimEnd()
  }
  const block = {
    id: `shell_${Date.now()}`,
    kind: "tool",
    name: "bash",
    status,
    input: { command },
    output: output || "(no output)",
  }
  state = appendBlock(state, block)
  state = setNotice(state, status === "error" ? `shell failed: ${command}` : `shell: ${command}`)
  frame()
}

function interruptTurn() {
  if (!state.thinking?.active) return false
  if (sessionID) {
    try { promptTransport("POST", `/api/session/${sessionID}/abort`, undefined) } catch {}
  }
  stopThinking()
  state = setNotice(state, "interrupted")
  frame()
  return true
}

function compactSession() {
  let notice = "no engine session to compact"
  if (sessionID) {
    try {
      promptTransport("POST", `/api/session/${sessionID}/compact`, undefined)
      notice = "context compaction requested"
    } catch (error) {
      notice = `compact failed: ${String(error?.message || "unknown").slice(0, 80)}`
    }
  }
  state = setNotice(state, notice)
  frame()
}

/** Last message id known to the engine, or "" when none can be resolved. */
function lastEngineMessageID() {
  if (injectedEngineMessages) {
    const last = injectedEngineMessages[injectedEngineMessages.length - 1]
    return messageSourceID(last)
  }
  if (!sessionID) return ""
  try {
    const response = promptTransport("GET", `/api/session/${sessionID}/message`, undefined)
    const list = Array.isArray(response?.data) ? response.data : []
    const last = list[list.length - 1]
    return messageSourceID(last)
  } catch {
    return ""
  }
}

/** Stage and commit an engine revert boundary at one message. */
function stageRevertAt(messageID) {
  if (!sessionID || !messageID) return false
  try {
    promptTransport("POST", `/api/session/${sessionID}/revert/stage`, { messageID })
    promptTransport("POST", `/api/session/${sessionID}/revert/commit`, undefined)
    return true
  } catch {
    return false
  }
}

/** Engine id for a transcript entry; local-only ids cannot be staged. */
function engineMessageID(entry) {
  const source = String(entry?.sourceID ?? entry?.id ?? "")
  return source && !source.startsWith("local:") ? source : ""
}

function undoTurn() {
  const msgs = [...(state.messages || [])]
  if (!msgs.length) { state = setNotice(state, "nothing to undo"); frame(); return }
  const removed = msgs.pop()
  undoneStack.push(removed)
  state = setMessages(state, msgs)
  const target = engineMessageID(removed) || lastEngineMessageID()
  const staged = stageRevertAt(target)
  state = setNotice(state, staged
    ? "undid last message"
    : "undid last message locally — engine revert unavailable")
  frame()
}

function redoTurn() {
  const restored = undoneStack.pop()
  if (!restored) { state = setNotice(state, "nothing to redo"); frame(); return }
  state = appendMessage(state, restored)
  // The pinned engine has no unrevert route; redo restores the local transcript
  // only, and the next prompt re-syncs the session from the engine.
  state = setNotice(state, "redid message (local)")
  frame()
}

function messageFullText(m) {
  const parts = [String(m?.text ?? "")]
  for (const block of (Array.isArray(m?.blocks) ? m.blocks : [])) parts.push(blockText(block))
  return parts.filter((part) => part.trim()).join("\n\n")
}

function profileCommand(arg = "") {
  const script = path.join(ROOT, "bin", "stealthcode-profile")
  const parts = String(arg || "").trim().split(/\s+/).filter(Boolean)
  const args = parts.length ? parts : ["show"]
  try {
    const out = execFileSync(script, args, { encoding: "utf8", timeout: 5000 }).trim()
    const first = out.split("\n").find((line) => line.trim()) || "profile updated"
    logGui(`profile ${args.join(" ")}: ${out}`)
    state = setNotice(state, first.slice(0, 180))
  } catch (error) {
    const message = String(error?.stderr || error?.message || "profile command failed").trim()
    state = setNotice(state, message.split("\n")[0].slice(0, 180))
  }
  frame()
}

function exportSession() {
  const lines = (state.messages || []).map((m) => `## ${m.role || "message"}\n\n${messageFullText(m)}`)
  const md = `# StealthCode Session ${sessionID || "local"}\n\n${lines.join("\n\n")}\n`
  if (!inputTestMode) {
    try { copyToClipboard(md) } catch {}
  }
  state = setNotice(state, `exported ${lines.length} messages to clipboard`)
  frame()
}

function shareSession() {
  if (!sessionID) { state = setNotice(state, "no active session to share"); frame(); return }
  try {
    const res = promptTransport("POST", `/api/session/${sessionID}/share`, undefined)
    const url = res?.data?.url || res?.url || `session://${sessionID}`
    state = setNotice(state, `shared: ${url}`)
  } catch {
    state = setNotice(state, "share unavailable on current engine")
  }
  frame()
}

function unshareSession() {
  if (!sessionID) { state = setNotice(state, "no active session"); frame(); return }
  try {
    promptTransport("DELETE", `/api/session/${sessionID}/share`, undefined)
    state = setNotice(state, "session unshared")
  } catch {
    state = setNotice(state, "unshare unavailable on current engine")
  }
  frame()
}

function renameActiveSession(title) {
  const nextTitle = String(title ?? "").trim()
  if (!nextTitle) { openSessionPicker(); sessionPicker.renameMode = true; frame(); return }
  if (sessionID) {
    try { promptTransport("PATCH", `/api/session/${sessionID}`, { title: nextTitle }) } catch {}
  }
  sessions = sessions.map((s) => (s.id === sessionID ? { ...s, title: nextTitle } : s))
  state = setPanelTitle(state, `${nextTitle} review`)
  state = setNotice(state, `renamed → ${nextTitle}`)
  frame()
}

/**
 * Projectory mode: auto-approve permissions whose targets stay inside the
 * current project. Conservative — anything unverifiable asks.
 */
function projectoryAllow(perm) {
  const root = process.cwd()
  const meta = perm?.metadata || {}
  const inside = []
  const push = (v) => { if (typeof v === "string" && v.trim()) inside.push(v.trim()) }
  push(meta.filepath); push(meta.filePath); push(meta.file); push(meta.path); push(meta.directory); push(meta.cwd); push(meta.pattern)
  push(perm?.command); push(perm?.pattern)
  // scan command-style payloads for absolute paths
  const hay = `${perm?.command || ""} ${perm?.pattern || ""}`
  for (const token of hay.split(/\s+/).filter(Boolean)) {
    if (token.startsWith("/")) push(token.replace(/^["']|["'];?$/g, ""))
  }
  if (!inside.length) return false
  return inside.every((candidate) => {
    const cleaned = candidate.replace(/[;,]+$/, "").replace(/^["']|["']$/g, "")
    if (!cleaned.startsWith("/")) return true   // relative targets resolve inside project; command words ignored
    return cleaned === root || cleaned.startsWith(root + "/")
  })
}

// ------------------------------------------------------------ permissions cmd

const PERMISSION_MODE_IDS = Object.freeze(["ask", "auto", "always", "reject", "projectory"])

function permissionsArgFromComposer(commandName = "") {
  const raw = String(state.composer || "").trim()
  if (!raw.startsWith("/")) return commandName === "projectory" || commandName === "permissions: projectory" ? "projectory" : ""
  const body = raw.slice(1).trim()
  let m
  if ((m = /^permissions\s+(.+)$/i.exec(body))) return m[1].trim()
  if ((m = /^permissions:\s+(.+)$/i.exec(body))) return m[1].trim()
  if (/^projectory\b/i.test(body)) return body.replace(/^projectory/i, "").trim() || "projectory"
  return ""
}

function applyPermissionMode(id) {
  const want = String(id || "").toLowerCase()
  const entry = MODE_ENTRIES.find((mode) => mode.id.toLowerCase() === want)
  if (!entry) return false
  state = applyMode(state, entry)
  state = setNotice(state, `mode → ${entry.label}`)
  notify(`mode → ${entry.label}`, want === "reject" ? "warning" : "success")
  frame()
  return true
}

function openPermissions(arg = "") {
  const want = String(arg || "").trim().toLowerCase()
  if (want === "projectory") return applyPermissionMode("projectory")
  if (PERMISSION_MODE_IDS.includes(want)) return applyPermissionMode(want)
  // bare /permissions — open the mode picker
  const permissionEntries = MODE_ENTRIES.filter((mode) => mode.group === "permission")
  void permissionEntries
  openModePicker()
  return true
}

function showErrorCatalog() {
  const sections = [
    `POPUP MESSAGES (${POPUP_MESSAGES.length})`,
    ...POPUP_MESSAGES.map((p) => `  [${p.level}] ${p.text}`),
    "",
    `ERROR MESSAGES (${ERROR_MESSAGES.length})`,
    ...ERROR_MESSAGES.map((e) => `  ${e}`),
    "",
    `UPSTREAM / PROVIDER ERRORS (${COMMON_UPSTREAM_ERRORS.length})`,
    ...COMMON_UPSTREAM_ERRORS.map((e) => `  ${e}`),
    "",
    `render error boundary active`,
  ]
  state = appendMessage(state, { role: "system", text: `StealthCode popup + error catalog\n${sections.join("\n")}` })
  state = setComposer(state, "")
  frame()
}

// ------------------------------------------------------------ accounts modal

let accountsHits = []

function refreshAccounts() {
  try { accountsModal.accounts = listAccounts() } catch (e) { accountsModal.error = String(e?.message || e); accountsModal.accounts = { main: [], pooled: [], apis: [] } }
}

function accountsSelectableRows() {
  const acc = accountsModal.accounts || { main: [], pooled: [] }
  const rows = []
  for (const a of acc.main || []) {
    rows.push({ source: "main", id: a.id, kind: "main", label: `${a.provider || a.id}`, type: a.type, keyMasked: a.keyMasked || "", email: a.email || "" })
  }
  for (const a of acc.pooled || []) {
    rows.push({ source: "pool", id: a.id, kind: "pool", label: a.id, type: "api", keyMasked: a.keyMasked, email: "", priority: a.priority })
  }
  return rows
}

function currentAccountRow() {
  const rows = accountsSelectableRows()
  if (!rows.length) return null
  const i = Math.max(0, Math.min(accountsModal.selected, rows.length - 1))
  return rows[i]
}

function openAccountsModal() {
  closeAllModals()
  accountsModal.open = true
  accountsModal.selected = 0
  accountsModal.mode = "list"
  accountsModal.input = ""
  accountsModal.target = null
  accountsModal.message = ""
  accountsModal.error = ""
  accountsModal.reveal = false
  refreshAccounts()
  state = setNotice(state, `accounts · ${(accountsModal.accounts.main || []).length} main + ${(accountsModal.accounts.pooled || []).length} pooled · add/remove/change/priority`)
  frame()
}

function accountsReport() { return listAccounts() }

function renderKey(acc) {
  const masked = acc.keyMasked || ""
  if (!masked) return acc.type === "oauth" ? "oauth" : "(no api key)"
  if (accountsModal.reveal && acc.id && acc.source !== "report") {
    try { return revealKey(acc.source === "pool" ? "pool" : "main", acc.id) || masked } catch { return masked }
  }
  return masked
}

function runAccountsAction(action, fn, okMsg) {
  try {
    fn()
    accountsModal.message = okMsg || action
    accountsModal.error = ""
  } catch (e) {
    accountsModal.error = String(e?.message || e).slice(0, 140)
    accountsModal.message = ""
  }
  refreshAccounts()
  const rows = accountsSelectableRows()
  accountsModal.selected = Math.max(0, Math.min(accountsModal.selected, Math.max(0, rows.length - 1)))
}

function dispatchAccountsAction(action, ref = null) {
  if (action === "close") { accountsModal.open = false; accountsModal.mode = "list"; frame(); return }
  if (action === "reveal") { accountsModal.reveal = !accountsModal.reveal; return }
  if (action === "select" && ref) { accountsModal.selected = Math.max(0, ref); return }
  if (action === "add-pool") { accountsModal.mode = "add-pool"; accountsModal.input = ""; accountsModal.error = ""; return }
  if (action === "add-main") { accountsModal.mode = "add-main"; accountsModal.input = ""; accountsModal.error = ""; return }
  if (action === "remove") {
    const row = currentAccountRow()
    if (!row) { accountsModal.error = "nothing selected"; return }
    if (row.source === "pool") runAccountsAction(action, () => removePoolKey(row.id), `removed ${row.id}`)
    else runAccountsAction(action, () => removeMainAccount(row.id), `removed ${row.id}`)
    return
  }
  if (action === "change") {
    const row = currentAccountRow()
    if (!row) { accountsModal.error = "nothing selected"; return }
    accountsModal.mode = row.source === "pool" ? "change-pool" : "change-main"
    accountsModal.input = ""
    accountsModal.target = { source: row.source === "pool" ? "pool" : "main", id: row.id }
    accountsModal.error = ""
    return
  }
  if (action === "priority") {
    const row = currentAccountRow()
    if (!row || row.source !== "pool") { accountsModal.error = "select a pooled key"; return }
    accountsModal.mode = "priority"
    accountsModal.input = String(row.priority || 1)
    accountsModal.target = { source: "pool", id: row.id }
    accountsModal.error = ""
    return
  }
}

function commitAccountsInput() {
  const value = accountsModal.input
  if (accountsModal.mode === "add-pool") {
    runAccountsAction("add-pool", () => addPoolKey(value), `added pool key ${maskKey(value)}`)
  } else if (accountsModal.mode === "add-main") {
    // format: provider <key>  |  bare key => provider "opencode"
    const parts = value.trim().split(/\s+/)
    const provider = parts.length > 1 ? parts[0] : "opencode"
    const key = parts.length > 1 ? parts.slice(1).join(" ") : value.trim()
    runAccountsAction("add-main", () => addMainAccount(provider, key), `added main account ${provider}`)
  } else if (accountsModal.mode === "change-pool") {
    const target = accountsModal.target || { id: "" }
    runAccountsAction("change-pool", () => changePoolKey(target.id, value), `changed ${target.id}`)
  } else if (accountsModal.mode === "change-main") {
    const target = accountsModal.target || { id: "" }
    runAccountsAction("change-main", () => changeMainAccount(target.id, value), `changed ${target.id}`)
  } else if (accountsModal.mode === "priority") {
    const target = accountsModal.target || { id: "" }
    const n = Number.parseInt(value, 10)
    runAccountsAction("priority", () => setPoolPriority(target.id, Number.isInteger(n) && n >= 1 ? n : 1), `priority ${value}`)
  }
  accountsModal.mode = "list"
  accountsModal.input = ""
  accountsModal.target = null
}

function handleAccountsOverlayNamed(name) {
  if (accountsModal.mode !== "list") {
    if (name === "esc") { accountsModal.mode = "list"; accountsModal.input = ""; frame(); return true }
    if (name === "enter") { commitAccountsInput(); frame(); return true }
    return false   // leave other keys (e.g. arrows) unhandled
  }
  if (name === "esc") { accountsModal.open = false; frame(); return true }
  if (name === "enter") { dispatchAccountsAction(accountsModal.selectedAction || "close"); frame(); return true }
  const rows = accountsSelectableRows()
  const count = Math.max(0, rows.length - 1)
  if (name === "up") { accountsModal.selected = Math.max(0, accountsModal.selected - 1); frame(); return true }
  if (name === "down") { accountsModal.selected = Math.min(count, accountsModal.selected + 1); frame(); return true }
  if (name === "home") { accountsModal.selected = 0; frame(); return true }
  if (name === "end") { accountsModal.selected = count; frame(); return true }
  return false
}

function handleAccountsModalChar(ch) {
  const code = ch.charCodeAt(0)
  if (accountsModal.mode !== "list") {
    if (code === 27) { accountsModal.mode = "list"; accountsModal.input = ""; frame(); return }
    if (ch === "\r" || ch === "\n") { commitAccountsInput(); frame(); return }
    if (ch === "\u007f" || ch === "\b") { accountsModal.input = accountsModal.input.slice(0, -1); frame(); return }
    if (ch >= " ") { accountsModal.input += ch; frame(); return }
    return
  }
  // list mode
  if (code === 27) { accountsModal.open = false; frame(); return }
  if (ch === "\u007f" || ch === "\b") return
  if (ch === "\r" || ch === "\n") return
  const lower = ch.toLowerCase()
  if (lower === "a") dispatchAccountsAction("add-pool")
  else if (lower === "m") dispatchAccountsAction("add-main")
  else if (lower === "d" || lower === "x") dispatchAccountsAction("remove")
  else if (lower === "c") dispatchAccountsAction("change")
  else if (lower === "p") dispatchAccountsAction("priority")
  else if (lower === "r") dispatchAccountsAction("reveal")
  else if (lower === "q") { accountsModal.open = false }
  frame()
}

function drawAccountsButton(grid, x, y, label, action, ref = null, width = regionW()) {
  const rect = { x, y, w: label.length, h: 1, action, ref }
  const C = resolveTheme(state)
  grid.drawText(x, y, label, C.text, C.high, true)
  accountsHits.push(rect)
  return x + label.length + 1
}
function regionW() { return 60 }

function drawAccountsModal(grid, region) {
  const C = resolveTheme(state)
  accountsHits = []
  const width = Math.min(region.w, Math.max(50, region.w))
  const height = Math.min(region.h, region.h)
  const x = region.x
  const y = region.y
  grid.withClip(region, () => {
    grid.fillRect(x, y, width, height, " ", C.text, C.bg)
    grid.drawBox(x, y, width, height, {
      chars: { tl: "╭", tr: "╮", bl: "╰", br: "╯", h: "─", v: "│" },
      borderFg: C.warm ?? C.warning, fill: false, title: "StealthCode accounts", titleFg: C.warm ?? C.warning,
    })

    const innerW = width - 4
    let row = y + 1
    const put = (text, fg = C.text, bold = false) => {
      if (row >= y + height - 2) return
      grid.drawText(x + 2, row, truncate(text, innerW), fg, C.bg, bold)
      row += 1
    }

    if (accountsModal.mode === "list") {
      put("main account + pooled accounts + api keys · keys masked", C.dim)
      row += 1
      const rows = accountsSelectableRows()
      const acc = accountsModal.accounts || {}
      put("MAIN ACCOUNTS", C.warm ?? C.warning, true)
      const mainRows = rows.filter((r) => r.source === "main")
      if (!mainRows.length) put("  (none — press A to add)", C.dim)
      for (let i = 0; i < mainRows.length; i += 1) {
        const sel = accountsModal.selected === i
        const r = mainRows[i]
        const key = renderKey({ source: "main", id: r.id, keyMasked: r.keyMasked, type: r.type })
        const line = `${sel ? "▸" : " "} ${String(r.label).padEnd(12)} ${r.type.padEnd(5)} ${key} ${r.email}`
        put(line, sel ? C.text : C.muted, sel)
      }
      row += 1
      put("POOLED ACCOUNTS · API KEYS · priority order", C.warm ?? C.warning, true)
      const poolRows = rows.filter((r) => r.source === "pool")
      if (!poolRows.length) put("  (none — press A to add a key)", C.dim)
      const poolStart = mainRows.length
      for (let i = 0; i < poolRows.length; i += 1) {
        const sel = accountsModal.selected === poolStart + i
        const r = poolRows[i]
        const key = renderKey({ source: "pool", id: r.id, keyMasked: r.keyMasked, type: "api" })
        const line = `${sel ? "▸" : " "} ${String(r.id).padEnd(9)} api key=${key} priority=${r.priority}`
        put(line, sel ? C.text : C.muted, sel)
      }
      if (accountsModal.message) { row += 1; put(`✓ ${accountsModal.message}`, C.success) }
      if (accountsModal.error) { row += 1; put(`! ${accountsModal.error}`, C.error) }

      // buttons (clickable + keyboard)
      const buttonsY = y + height - 2
      let bx = x + 1
      bx = drawAccountsButton(grid, bx, buttonsY, "[ Add pool ]", "add-pool")
      bx = drawAccountsButton(grid, bx, buttonsY, "[ Add main ]", "add-main")
      bx = drawAccountsButton(grid, bx, buttonsY, "[ Remove ]", "remove")
      bx = drawAccountsButton(grid, bx, buttonsY, "[ Change ]", "change")
      bx = drawAccountsButton(grid, bx, buttonsY, "[ Priority ]", "priority")
      if (bx + 11 < x + width) bx = drawAccountsButton(grid, bx, buttonsY, "[ Reveal ]", "reveal")
      if (bx + 9 < x + width) bx = drawAccountsButton(grid, bx, buttonsY, "[ Close ]", "close")

      grid.drawText(x + 2, y + height - 1, truncate("a add · m add-main · d remove · c change · p priority · r reveal · esc close · keyboard ↑↓", innerW), C.dim, C.bg)
    } else {
      const prompts = {
        "add-pool": "Paste a new pool API key, Enter to add (empty = cancel):",
        "add-main": "Add main api key: [provider] <key>, Enter to add:",
        "change-pool": "Replacement pool key, Enter to change:",
        "change-main": "Replacement api key, Enter to change:",
        "priority": "New priority number (1 = highest), Enter to apply:",
      }
      put(prompts[accountsModal.mode] || "Input:", C.warm ?? C.warning, true)
      row += 1
      const target = accountsModal.target ? `target ${accountsModal.target.id}` : ""
      if (target) put(target, C.dim)
      row += 1
      // masked echo for secrets
      const echo = accountsModal.mode === "priority" ? accountsModal.input : maskKey(accountsModal.input)
      put(`> ${echo}▮`, C.accent)
      if (accountsModal.error) { row += 1; put(`! ${accountsModal.error}`, C.error) }
      grid.drawText(x + 2, y + height - 1, truncate("enter confirm · esc cancel", innerW), C.dim, C.bg)
    }
  })
}

function handleSessionSlashSubmit(prompt) {
  const trimmed = String(prompt ?? "").trim()
  if (!trimmed.startsWith("/")) return false
  const [cmd, ...rest] = trimmed.slice(1).split(/\s+/)
  const arg = rest.join(" ")
  const commandName = cmd.toLowerCase().replace(/:$/, "")
  const clearAndRun = (fn, argv) => { state = setComposer(state, ""); fn(argv); frame(); return true }
  if (commandName === "permissions") return clearAndRun(openPermissions, arg.trim())
  if (commandName === "projectory") return clearAndRun(openPermissions, arg.trim() || "projectory")
  if (commandName === "accounts") return clearAndRun(() => openAccountsModal())
  if (commandName === "errors") return clearAndRun(showErrorCatalog)
  switch (cmd.toLowerCase()) {
    case "ask":
      state = setComposer(state, "")
      queueFollowUp(arg || "/ask", "ask")
      return true
    case "mode": {
      const mode = arg.trim().toLowerCase()
      const entry = MODE_ENTRIES.find((m) => m.id.toLowerCase() === mode || m.label.toLowerCase() === mode)
      state = setComposer(state, "")
      if (entry) {
        state = applyMode(state, entry)
        notify(`mode → ${entry.label}`, entry.group === "permission" ? "warning" : "success")
      } else notify("usage: /mode ask|auto|always|reject|Build|Plan", "warning")
      return true
    }
    case "compact":
      state = setComposer(state, ""); compactSession(); return true
    case "undo":
      state = setComposer(state, ""); undoTurn(); return true
    case "redo":
      state = setComposer(state, ""); redoTurn(); return true
    case "export":
      state = setComposer(state, ""); exportSession(); return true
    case "share":
      state = setComposer(state, ""); shareSession(); return true
    case "unshare":
      state = setComposer(state, ""); unshareSession(); return true
    case "rename":
      state = setComposer(state, ""); renameActiveSession(arg); return true
    case "diff":
      state = setComposer(state, ""); openDiffViewer(); return true
    case "profile":
      state = setComposer(state, ""); profileCommand(arg); return true
    default:
      return false
  }
}

function openDiffViewer() {
  let files = injectedDiff
  if (!files) {
    try {
      const raw = execSync("git diff HEAD", { cwd: process.cwd(), encoding: "utf8", timeout: 5000 })
      files = parseUnifiedDiff(raw)
    } catch {
      files = []
    }
  }
  closeAllModals()
  diffViewer = createDiffState(files)
  state = setNotice(state, `diff viewer · ${diffViewer.files.length} files`)
  frame()
}

function handleDiffViewerChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27 || ch === "q" || ch === "Q") {
    diffViewer = closedDiffState()
    frame()
    return
  }
  const files = diffViewer.files || []
  const currentFile = files[diffViewer.selectedFile]
  switch (ch) {
    case "b": diffViewer.showTree = !diffViewer.showTree; break
    case "v": diffViewer.mode = diffViewer.mode === "unified" ? "split" : "unified"; break
    case "f": diffViewer.fullscreen = !diffViewer.fullscreen; break
    case "n":
      if (files.length) {
        diffViewer.selectedFile = Math.min(files.length - 1, diffViewer.selectedFile + 1)
        diffViewer.scroll = 0
      }
      break
    case "p":
      if (files.length) {
        diffViewer.selectedFile = Math.max(0, diffViewer.selectedFile - 1)
        diffViewer.scroll = 0
      }
      break
    case "]": {
      const offsets = hunkOffsets(currentFile, diffViewer.mode)
      const next = offsets.find((offset) => offset > diffViewer.scroll)
      if (next !== undefined) diffViewer.scroll = next
      break
    }
    case "[": {
      const offsets = hunkOffsets(currentFile, diffViewer.mode)
      const prev = offsets.filter((offset) => offset < diffViewer.scroll).pop()
      diffViewer.scroll = prev !== undefined ? prev : 0
      break
    }
    case "m":
      if (currentFile) {
        if (diffViewer.reviewed.has(currentFile.file)) diffViewer.reviewed.delete(currentFile.file)
        else diffViewer.reviewed.add(currentFile.file)
      }
      break
    default:
      return
  }
  frame()
}

/** Move the transcript viewport so a message's first row is visible near the top. */
function jumpToTranscriptMessage(index) {
  const message = (state.messages || [])[index]
  if (!message) return false
  const rows = widgets.transcript?.rows || []
  if (!rows.length) return false
  const selectId = message.role === "user" ? `user:${index}` : `assistant:${index}`
  const rowIndex = rows.findIndex((row) => row.selectId === selectId)
  if (rowIndex < 0) return false
  const max = widgets.transcript.maxScroll || 0
  const top = Math.max(0, Math.min(max, rowIndex - 1))
  state = setTranscriptScroll(state, max - top, max)
  return true
}

function updateFindMatches() {
  const q = String(findBar.query ?? "").trim().toLowerCase()
  if (!q) { findBar.matches = []; findBar.index = 0; return }
  const hits = []
  ;(state.messages || []).forEach((m, idx) => {
    const text = messageFullText(m)
    if (text.toLowerCase().includes(q)) {
      hits.push({ idx, preview: `[${m.role}] ${text.replace(/\s+/g, " ").slice(0, 64)}` })
    }
  })
  findBar.matches = hits
  findBar.index = Math.min(findBar.index, Math.max(0, hits.length - 1))
}

function openFindBar() {
  closeAllModals()
  findBar = { open: true, query: "", matches: [], index: 0 }
  state = setNotice(state, "find in transcript · type query · esc close")
  frame()
}

function handleFindBarChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 27) { findBar.open = false; frame(); return }
  if (ch === "\r" || ch === "\n") {
    if (findBar.matches.length) {
      findBar.index = (findBar.index + 1) % findBar.matches.length
      jumpToTranscriptMessage(findBar.matches[findBar.index].idx)
    }
    frame()
    return
  }
  if (ch === "\u007f" || ch === "\b") {
    findBar.query = findBar.query.slice(0, -1)
    findBar.index = 0
    updateFindMatches()
    if (findBar.matches.length) jumpToTranscriptMessage(findBar.matches[findBar.index].idx)
    frame()
    return
  }
  if (ch >= " ") {
    findBar.query += ch
    findBar.index = 0
    updateFindMatches()
    if (findBar.matches.length) jumpToTranscriptMessage(findBar.matches[findBar.index].idx)
    frame()
  }
}

function handleLeaderChar(ch) {
  leaderPending = false
  if (ch === "s" || ch === "S") { openSettings(); return }
  if (ch === "k" || ch === "K") {
    state = clearNotifications(state)
    state = setNotice(state, "notifications cleared")
    frame()
    return
  }
  if (ch === "\r" || ch === "\n") {
    const draft = String(state.composer ?? "").trim()
    if (draft) {
      queuedPrompts.push(draft)
      queuedKinds.push("prompt")
      syncQueuedState()
      state = setComposer(state, "")
      state = setNotice(state, `queued (#${queuedPrompts.length}) — click to steer or delete`)
    }
    frame()
    return
  }
  switch (ch.toLowerCase()) {
    case "n": newSession(); frame(); break
    case "l": openSessionPicker(); break
    case "m": openModelPicker(); break
    case "p": openModePicker(); break
    case "b":
      sidebarHidden = !sidebarHidden
      state = setNotice(state, sidebarHidden ? "sidebar hidden" : "sidebar visible")
      frame()
      break
    case "f": openFindBar(); break
    case "c": compactSession(); break
    case "u": undoTurn(); break
    case "r": redoTurn(); break
    case "d": openDiffViewer(); break
    default:
      state = setNotice(state, "")
      frame()
      break
  }
}

function syncSlashDraft() {
  const draft = slashQueryFromComposer(state.composer)
  if (draft === null) {
    state = setSlash(state, { open: false, query: "", selected: 0, accepted: false })
  } else if (state.slash.accepted) {
    state = setSlash(state, { open: false, query: draft, selected: 0, accepted: true })
  } else {
    state = setSlash(state, { open: true, query: draft, selected: 0, accepted: false })
  }
  const mention = atMentionQuery(state.composer, state.cursor)
  if (mention && !shellMode) {
    if (!mentionMenu.dismissed) {
      mentionMenu.open = true
      mentionMenu.selected = 0
    }
  } else {
    mentionMenu.open = false
    mentionMenu.dismissed = false
    mentionMenu.selected = 0
  }
}

function handleChar(ch) {
  const code = ch.charCodeAt(0)
  if (onboardingOpen) {
    if (code === 27) { closeOnboarding(); frame(); return }
    if (ch === "\r" || ch === "\n") {
      if (onboardingSelected >= 4) closeOnboarding()
      else { onboardingSelected += 1; frame() }
      return
    }
    if (onboardingSelected === 4 && (ch === "s" || ch === "S")) {
      closeOnboarding({ skipped: true })
      frame()
      return
    }
    return
  }
  if (contractConfirm.open) {
    if (code === 27) { closeContractConfirm(false); return }
    if (ch === "\r" || ch === "\n") { closeContractConfirm(contractConfirm.selected === 0); return }
    if (ch === "y" || ch === "Y") { closeContractConfirm(true); return }
    if (ch === "n" || ch === "N" || ch === " ") { closeContractConfirm(false); return }
    return
  }
  if (code === 3) {
    if (anyModalOpen() || permissionPrompt.open || questionPrompt.open) {
      state = setNotice(state, "close the dialog first")
    } else if (state.focus === "composer" && state.composer) {
      state = setComposer(state, "")
      state = setNotice(state, "input cleared")
    } else if (state.focus !== "composer") {
      quit()
    } else {
      const now = Date.now()
      if (now - lastCtrlCAt <= DOUBLE_ESC_MS) {
        lastCtrlCAt = 0
        quit()
      } else {
        lastCtrlCAt = now
        state = setNotice(state, "press ctrl+c again to quit")
      }
    }
    frame()
    return
  }
  if (code === 12) {
    // ctrl+l clears the whole composer, not the transcript.
    state = setComposer(state, "")
    state = setSlash(state, { open: false, query: "", selected: 0, accepted: false })
    notificationSeq = 0
    syncSlashDraft()
    notify("input cleared", "info")
    return
  }
  if (accountsModal.open) { handleAccountsModalChar(ch); return }
  if (leaderPending) { handleLeaderChar(ch); return }
  if (code === 24 && !anyModalOpen() && !permissionPrompt.open && !questionPrompt.open) {
    leaderPending = true
    state = setNotice(state, "leader (ctrl+x): n new · l sessions · m model · p mode · s settings · k clear notes · b sidebar · f find · c compact · u/r undo/redo · ⏎ queue · ctrl+l clear input")
    frame()
    return
  }
  if (permissionPrompt.open) { handlePermissionChar(ch); return }
  if (questionPrompt.open) { handleQuestionChar(ch); return }
  if (turboModal.open) { handleTurboChar(ch); return }
  // ctrl+t toggles LIMITLESS; ctrl+g stays TURBO-only.
  if (code === 20) { handleLimitlessClick(); return }
  // ctrl+g and alt+t toggle turbo without needing the mouse.
  if (code === 7) { handleTurboClick(); return }
  // ctrl+p owns the command palette; tab navigation stays on ctrl+n.
  if (code === 16) { togglePalette(); return }
  if (palette.open) { handlePaletteChar(ch); return }
  if (picker.open) { handlePickerChar(ch); return }
  if (effortPicker.open) { handleEffortPickerChar(ch); return }
  if (themePicker.open) { handleThemePickerChar(ch); return }
  if (agentPicker.open) { handleAgentPickerChar(ch); return }
  if (modePicker.open) { handleModePickerChar(ch); return }
  if (sessionPicker.open) { handleSessionPickerChar(ch); return }
  if (mcpModal.open) { handleMcpModalChar(ch); return }
  if (helpModal.open) { handleHelpModalChar(ch); return }
  if (settingsOpen) { handleSettingsChar(ch); return }
  if (messageMenu.open) { handleMessageMenuChar(ch); return }
  if (diffViewer.open) { handleDiffViewerChar(ch); return }
  if (findBar.open) { handleFindBarChar(ch); return }
  if ((ch === "d" || ch === "D") && !state.composer && !slashActive() && !shellMode && state.focus !== "composer") { openDiffViewer(); return }
  if ((ch === "q" || ch === "Q") && !state.composer && !slashActive() && !shellMode && state.focus !== "composer") { quit(); return }
  if (code === 27) {
    if (mentionMenu.open) {
      mentionMenu.open = false
      mentionMenu.dismissed = true
      frame()
      return
    }
    if (shellMode) {
      shellMode = false
      state = setNotice(state, "shell mode exited")
      frame()
      return
    }
    if (slashActive()) {
      state = setComposer(state, "")
      state = setSlash(state, { open: false, query: "", selected: 0, accepted: false })
      frame()
      return
    }
    if (state.thinking?.active) {
      const now = Date.now()
      if (now - lastEscAt <= DOUBLE_ESC_MS) {
        lastEscAt = 0
        interruptTurn()
      } else {
        lastEscAt = now
        state = setNotice(state, "press esc again to interrupt")
        frame()
      }
    }
    return
  }
  if (code === 14) { cycleSessionTab(1); return }
  if ((ch === "r" || ch === "R") && state.focus === "transcript" && state.selectedBlockId && !state.composer) {
    state = widgets.transcript.handleKey("r", state)
    frame()
    return
  }
  if (ch === "\r" || ch === "\n") {
    // Raw mode sends CR for Enter and LF for Shift+Enter. Piped input sends
    // LF, so only a TTY treats LF as a newline instead of a submit.
    if (ch === "\n" && isTTY) {
      state = insertComposerLocal("\n")
      syncSlashDraft()
      frame()
      return
    }
    // `/effort <variant>` is a direct command, not an engine prompt. A bare
    // `/effort` falls through to runSlash(), which opens the picker.
    const effortDraft = effortDraftValue(state.composer)
    if (effortDraft !== undefined) {
      const variant = EFFORT_VARIANTS.find((entry) => entry.toLowerCase() === effortDraft.toLowerCase())
      if (!effortDraft) runSlash()
      else if (variant) {
        state = setComposer(state, "")
        state = setSlash(state, { open: false, query: "", selected: 0, accepted: false })
        applyEffortSelection(variant)
      }
      else {
        state = setNotice(state, `unknown effort: ${effortDraft}`)
        state = setComposer(state, "")
        frame()
      }
      return
    }
    if (mentionMenu.open && applySelectedMention()) return
    if (shellMode) {
      runShellCommand(state.composer)
      return
    }
    // An accepted slash draft should execute on the same Enter, not require
    // a second one.
    if (state.slash.accepted && isSlashDraft(state.composer)) {
      submit(state.composer)
      return
    }
    if (slashActive()) {
      runSlash()
      return
    }
    if (state.focus === "transcript" && state.selectedBlockId && !state.composer) {
      state = widgets.transcript.handleKey("enter", state)
      frame()
      return
    }
    // Enter always submits the exact draft when no command menu is open.
    submit(state.composer)
    return
  }
  if (ch === "\u007f" || ch === "\b") {
    if (shellMode && !state.composer) {
      shellMode = false
      state = setNotice(state, "shell mode exited")
      frame()
      return
    }
    state = backspaceLocal()
    syncSlashDraft()
    frame()
    return
  }
  if (ch === "\t") {
    if (mentionMenu.open && applySelectedMention()) return
    state = state.focus === "composer" ? setFocus(state, "mcp") : setFocus(state, "composer")
    frame()
    return
  }
  if (ch === "!" && !state.composer && !shellMode && state.focus === "composer") {
    shellMode = true
    state = setNotice(state, "shell mode (! ) · enter to run · esc to exit")
    frame()
    return
  }
  if (ch >= " ") {
    state = setFocus(state, "composer")
    state = insertComposerLocal(ch)
    syncSlashDraft()
  }
  frame()
}

function insertComposerLocal(text) {
  const current = String(state.composer ?? "")
  const pos = Math.max(0, Math.min(current.length, state.cursor))
  state = {
    ...state,
    composer: current.slice(0, pos) + text + current.slice(pos),
    cursor: pos + text.length,
  }
  return state
}

function backspaceLocal() {
  const current = String(state.composer ?? "")
  const pos = Math.max(0, Math.min(current.length, state.cursor))
  if (!pos) return state
  state = { ...state, composer: current.slice(0, pos - 1) + current.slice(pos), cursor: pos - 1 }
  return state
}

let inputBuffer = ""
function consumeInput(chunk) {
  inputBuffer += String(chunk)
  while (inputBuffer.length) {
    // Bracketed paste: insert the whole payload at once. Newlines stay in the
    // composer; nothing is executed, submitted, or treated as a keybind.
    if (inputBuffer.startsWith("\x1b[200~")) {
      const end = inputBuffer.indexOf("\x1b[201~")
      if (end < 0) return
      const pasted = inputBuffer.slice(6, end).replace(/\r\n/g, "\n")
      inputBuffer = inputBuffer.slice(end + 6)
      state = setFocus(state, "composer")
      state = insertComposerLocal(pasted)
      resetHistoryNavigation()
      syncSlashDraft()
      notify(`pasted ${pasted.length} chars`, "info")
      frame()
      continue
    }
    if (inputBuffer.startsWith("\x1b[201~")) {
      inputBuffer = inputBuffer.slice(6)
      continue
    }
    // alt+t arrives as ESC followed by 't' on most terminals.
    if (/^\x1bt/.test(inputBuffer)) {
      inputBuffer = inputBuffer.slice(2)
      handleTurboClick()
      continue
    }
    // SGR mouse press/release. A partial sequence waits for its final byte so
    // no coordinate byte can be mistaken for typed text or Enter.
    const mouse = /^\x1b\[<(\d+);(\d+);(\d+)([Mm])/.exec(inputBuffer)
    if (mouse) {
      inputBuffer = inputBuffer.slice(mouse[0].length)
      const raw = Number(mouse[1])
      const released = mouse[4] === "m"
      const motion = (raw & 32) !== 0
      const shift = (raw & 4) !== 0
      // 1006 wheel reports use button 64/65. SGR motion adds 32 to the held
      // button; higher bits carry modifiers, never another physical button.
      const button = raw === 64 || raw === 65 ? raw : raw & 3
      handleMouse(button, Number(mouse[2]), Number(mouse[3]), { released, motion, shift })
      continue
    }
    if (/^\x1b\[<[0-9;]*$/.test(inputBuffer)) return

    // CSI: arrows, Home/End, Delete, PgUp/PgDn, Shift+Tab (Z), F2 (12~), and kitty CSI-u.
    const csi = /^\x1b\[([0-9;]*)([A-DHFZu]|(?:12|[1-6])~)/.exec(inputBuffer)
    if (csi) {
      inputBuffer = inputBuffer.slice(csi[0].length)
      const final = csi[2]
      if (final === "u") {
        const [code, mods] = csi[1].split(";").map(Number)
        if (code === 99 && mods >= 6 && state.focus === "transcript") {
          // kitty CSI-u: ctrl+shift+c is reported as code 99 with ctrl+shift.
          copySelection()
        } else if (code === 116 && mods >= 3) {
          // kitty CSI-u: alt+t (code 116, alt modifier) opens turbo.
          handleTurboClick()
        } else if (code === 7) {
          handleTurboClick()
        } else if (code === 13) {
          if (isTTY && mods > 1) {
            state = insertComposerLocal("\n")
            syncSlashDraft()
            frame()
          } else handleChar("\r")
        } else if (code === 127) handleChar("\u007f")
        else if (code === 9) {
          // kitty CSI-u: ctrl+tab cycles sessions, plain tab edits the draft.
          if (mods >= 5) cycleSessionTab(mods >= 6 ? -1 : 1)
          else handleChar("\t")
        }
        else if (Number.isFinite(code) && code >= 32 && code <= 0x10ffff) {
          handleChar(String.fromCodePoint(code))
        }
        continue
      }
      const name = NAMED_KEYS[final] || (final === "1~" ? "home" : final === "4~" ? "end" : null)
      if (name) handleNamed(name)
      continue
    }
    if (/^\x1b\[[0-9;]*$/.test(inputBuffer)) return

    // xterm modifyOtherKeys: ESC [ 27 ; modifier ; key ~ (ctrl+tab etc.).
    const modify = /^\x1b\[27;(\d+);(\d+)~/.exec(inputBuffer)
    if (modify) {
      inputBuffer = inputBuffer.slice(modify[0].length)
      const mods = Number(modify[1])
      const code = Number(modify[2])
      if (code === 9 && mods >= 5) cycleSessionTab(mods >= 6 ? -1 : 1)
      else if (code === 116 && mods >= 3) handleTurboClick()
      else if (code === 99 && mods >= 6 && state.focus === "transcript") copySelection()
      continue
    }

    // Consume any other complete CSI sequence so its parameter bytes can never
    // be typed into the composer (unhandled modifyOtherKeys, kitty releases).
    const generic = /^\x1b\[[0-9;:]*[~A-Za-z]/.exec(inputBuffer)
    if (generic) {
      inputBuffer = inputBuffer.slice(generic[0].length)
      continue
    }
    if (/^\x1b\[[0-9;:]*$/.test(inputBuffer)) return

    // SS3 application cursor keys (ESC O A-D / H / F / Q).
    const ss3 = /^\x1bO([A-DHFQ])/.exec(inputBuffer)
    if (ss3) {
      inputBuffer = inputBuffer.slice(ss3[0].length)
      handleNamed(NAMED_KEYS[ss3[1]])
      continue
    }
    if (inputBuffer === "\x1bO") return

    // ESC + CR/LF is how many terminals encode Shift+Enter.
    if (inputBuffer.startsWith("\x1b\r") || inputBuffer.startsWith("\x1b\n")) {
      inputBuffer = inputBuffer.slice(2)
      state = insertComposerLocal("\n")
      syncSlashDraft()
      frame()
      continue
    }

    const ch = inputBuffer[0]
    inputBuffer = inputBuffer.slice(1)
    handleChar(ch)
  }
}

// Pure helpers stay importable by tests; only a real terminal boots the UI.
if (!TEST_MODE) {
  // Update notice is cache-only: no network work on the frame path.
  const updateText = formatUpdateNotice(readUpdateCache(STATE), readLocalVersion(ROOT))
  if (updateText) state = setNotice(state, updateText)
  // Refresh the cache in a detached process so the next launch knows. Never
  // block the UI on GitHub, and never run in tests or headless input mode.
  const checkScript = path.join(ROOT, "scripts", "stealthcode-update-check")
  if (fs.existsSync(checkScript) && !inputTestMode) {
    try {
      const checker = spawn("python3", [checkScript, "--quiet"], { detached: true, stdio: "ignore" })
      checker.on("error", () => {})
      checker.unref()
    } catch { /* update check is best effort */ }
  }
  // First-run guide: shown once, then suppressed by state/onboarding.json.
  if (shouldShowOnboarding(STATE)) {
    onboardingOpen = true
    onboardingSelected = 0
  }
  if (isTTY) {
    enterScreen()
    process.stdin.setRawMode(true)
    write("\x1b[?1002h\x1b[?1003h\x1b[?1015h\x1b[?1006h\x1b[?2004h\x1b[?25l")
  }
  process.stdin.resume()
  process.stdin.on("data", consumeInput)
  process.on("SIGWINCH", () => frame())
  process.on("exit", clearBackdropImage)
  // A crash or signal must still hand the terminal back to the shell.
  process.on("exit", () => { try { leaveScreen() } catch {} })

  // One cheap idle repaint drives the caret phase. It stops itself while a
  // turn is running (that path already has a 100ms timer) and is disabled on
  // dumb terminals, in tests, and under reduced-motion / low-power flags.
  if (isTTY && motionEnabled()) {
    const idleMotion = setInterval(() => {
      if (state.thinking?.active || contractConfirm.open || onboardingOpen) return
      frame()
    }, 480)
    idleMotion.unref?.()
  }
  // boot() performs synchronous engine calls; deferring it lets the first
  // frame paint immediately instead of leaving a blank alt screen until the
  // engine answers. boot() repaints when its data lands.
  setImmediate(() => { void boot() })
  frame()
}
