/**
 * Pure state model for the OpenCode TUI clone.
 *
 * No I/O, no timers, no terminal access. Every reducer returns a new state
 * object and leaves the input untouched. The shape mirrors the regions in the
 * supplied screenshot: tab strip, transcript, right MCP panel, composer,
 * footer and status line.
 */

/** Roles accepted as transcript entries. */
export const ROLES = Object.freeze(["user", "assistant", "tool", "reasoning"]);

const TABS = Object.freeze([
  "SoborByte",
  "Stealthcode configuration",
  "Tuning Xiaomi Mi Pro 2 sc...",
  "0sint",
  "Personal PC hacking playg...",
]);

const MCP_ROWS = Object.freeze([
  { name: "blender", status: "connected" },
  { name: "context7", status: "connected" },
  { name: "figma", status: "connected" },
  { name: "headroom", status: "error" },
  { name: "meshy-ai", status: "error" },
  { name: "obsidian", status: "connected" },
  { name: "playwright", status: "connected" },
  { name: "roblox-studio", status: "connected" },
  { name: "threejs-devtools-mcp", status: "connected" },
  { name: "tripo-ai", status: "error" },
]);

/** Fresh, deterministic default state. Overrides are shallow and last-wins. */
export function initialState(overrides = {}) {
  return {
    tabs: [...TABS],
    activeTab: 1,
    panelTitle: "Stealthcode configuration review",
    messages: [],
    composer: "",
    agent: "Build",
    model: "Hy4 flash Free",
    context: { tokens: 0, percent: 0 },
    mcp: MCP_ROWS.map((row) => ({ ...row })),
    status: { server: true, ui: true, theme: false, tools: false, experiments: false },
    thinking: { active: false, startedAt: 0, elapsedMs: 0 },
    slash: { open: false, query: "", selected: 0 },
    notice: "",
    ...overrides,
  };
}

/** Append a transcript entry. Rejects unknown roles with a clear error. */
export function addMessage(state, message) {
  if (!message || !ROLES.includes(message.role)) {
    throw new TypeError(`[model] unknown message role: ${message?.role}`);
  }
  const entry = {
    role: message.role,
    text: typeof message.text === "string" ? message.text : String(message.text ?? ""),
  };
  if (message.meta && typeof message.meta === "object") entry.meta = { ...message.meta };
  return { ...state, messages: [...state.messages, entry] };
}

/** Set composer text without touching any other field. */
export function setComposer(state, text) {
  return { ...state, composer: typeof text === "string" ? text : String(text ?? "") };
}

/**
 * Set thinking state. Accepts a boolean or a partial object
 * { active, startedAt, elapsedMs }. Defaults keep the reducer total.
 */
export function setThinking(state, value) {
  const base = { active: false, startedAt: 0, elapsedMs: 0 };
  let thinking;
  if (typeof value === "boolean") {
    thinking = value ? { active: true, startedAt: 0, elapsedMs: 0 } : base;
  } else if (value && typeof value === "object") {
    thinking = {
      active: value.active === undefined ? true : !!value.active,
      startedAt: Number.isFinite(value.startedAt) ? value.startedAt : 0,
      elapsedMs: Number.isFinite(value.elapsedMs) ? value.elapsedMs : 0,
    };
  } else {
    thinking = base;
  }
  return { ...state, thinking };
}

/** Replace the MCP status rows, normalizing each row's shape. */
export function setMCP(state, rows) {
  return {
    ...state,
    mcp: (Array.isArray(rows) ? rows : []).map((row) => ({
      name: String(row?.name ?? ""),
      status: String(row?.status ?? "connected"),
    })),
  };
}

/** Merge context token/percent values. */
export function setContext(state, context) {
  const next = context && typeof context === "object" ? context : {};
  return {
    ...state,
    context: {
      tokens: Number.isFinite(next.tokens) ? next.tokens : state.context.tokens,
      percent: Number.isFinite(next.percent) ? next.percent : state.context.percent,
    },
  };
}

/** Move the active tab by delta with wraparound in both directions. */
export function cycleTab(state, delta = 1) {
  const n = state.tabs.length || 1;
  const step = Number.isFinite(delta) ? Math.trunc(delta) : 1;
  const activeTab = ((state.activeTab + step) % n + n) % n;
  return { ...state, activeTab };
}

/** Set the tab list and clamp the active index into range. */
export function setTabs(state, tabs) {
  const list = Array.isArray(tabs) ? tabs.map((t) => String(t)) : [];
  return {
    ...state,
    tabs: list,
    activeTab: Math.min(Math.max(state.activeTab, 0), Math.max(list.length - 1, 0)),
  };
}

/** Set the model reported by the engine. */
export function setModel(state, model) {
  return { ...state, model: String(model ?? state.model) };
}

/** Set the right-hand panel heading (active session title + " review"). */
export function setPanelTitle(state, title) {
  return { ...state, panelTitle: String(title ?? state.panelTitle) };
}

/** Open, close, or adjust the slash menu. */
export function setSlash(state, patch = {}) {
  return { ...state, slash: { ...state.slash, ...patch } };
}

/**
 * State that reproduces the supplied screenshot exactly. Used by tests and by
 * the standalone renderer demo; the live interface starts from initialState().
 */
export function demoState() {
  const assistantText = [
    "## What changed for your actual request – the interface is now a frontend over opencode, not a detached CLI:",
    "",
    "- typing then Enter posts to `POST /api/session/{id}/prompt` on the running engine",
    "- replies are polled from `GET /api/session/{id}/message` and rendered inline",
    "- same session, same model, same MCP/tools – opencode 2.1.2 is the system",
    "",
    "## Bugs found and fixed while wiring it (all in the repo, so published installs get them):",
    "",
    "- `q`, `t`, `?` were firing mid-word → now only on an empty input line",
    "- piped input arrived as one chunk → per-character loop with `continue`",
    "- the welcome card duplicated and glyphs fell back → fixed distinct layouts",
    "- the tab strip scrolled off and composer text back → fixed layout + glyphs",
    "- kitty reports zero columns while unfocused → fixed 86-column layout",
    "",
    "the window is [StealthCode v1.0.0](stealthcode) | [OUR INTERFACE](ui), separate from this session. press Enter to send straight into that engine; `ctrl+n/p` cycles screens, `t` switches theme, `q` quits.",
  ].join("\n");

  const userText = "yeah but like this wit the terminal style is pretty ugly, i just want to be opencode but with the stealthcode badge slapped in instead, look rn i have the opencode ful";

  return {
    ...initialState(),
    messages: [
      {
        role: "assistant",
        text: assistantText,
        meta: { agent: "Build", model: "Hy4 flash Free", duration: "14m 55s", rate: "5.1 tok/s" },
      },
      {
        role: "user",
        text: userText,
        meta: { agent: "Build", mode: "auto", model: "Hy4 flash Free" },
      },
    ],
    context: { tokens: 412454, percent: 39 },
    composer: "",
  };
}
