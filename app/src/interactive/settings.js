/**
 * Additive Settings model for the custom TUI.
 *
 * Pure data/helpers only. No filesystem, network, session-store, auth,
 * Turbo, Limitless, or engine writes. Changes are in-memory.
 */

export const SETTINGS_SECTIONS = Object.freeze([
  "General",
  "Appearance",
  "Keys",
  "MCP",
  "Advanced",
  "Spicy",
])

export const STATUS_FLAGS = Object.freeze([
  "server", "ui", "theme", "tools", "experiments",
])

export const KEY_REFERENCE = Object.freeze([
  ["ctrl+p", "command palette"],
  ["ctrl+x s", "settings"],
  ["ctrl+x", "leader"],
  ["ctrl+x m", "model picker"],
  ["ctrl+x b", "toggle sidebar"],
  ["ctrl+x f", "find"],
  ["ctrl+x c", "compact"],
  ["ctrl+x u/r", "undo / redo"],
  ["ctrl+t", "LIMITLESS toggle"],
  ["ctrl+g", "TURBO toggle"],
  ["alt+t", "TURBO toggle"],
  ["esc", "close modal / interrupt (esc esc)"],
  ["q", "quit when composer empty"],
])

/** Build readable rows for a section. `extra` supplies live read-only context. */
export function settingsRows(state, section = "General", extra = {}) {
  const theme = state.theme || "stealthcode"
  const status = state.status || {}
  const session = String(extra.sessionID ?? state.sessionID ?? "").trim()
  if (section === "General") {
    return [
      { kind: "info", label: `engine   OpenCode 2.1.2 core · pinned` },
      { kind: "info", label: `ui       StealthCode custom TUI · 2.4.2-visual` },
      { kind: "info", label: `model    ${state.model || "unknown"}` },
      { kind: "info", label: `agent    ${state.agent || "unknown"}` },
      { kind: "info", label: `mode     ${state.permissionMode || "ask"} · /mode to change` },
      { kind: "info", label: `session  ${session.slice(0, 24) || "none"}` },
      { kind: "info", label: `storage  in-memory only · nothing written` },
      { kind: "info", label: `restart  no automatic restart · staged only` },
    ]
  }
  if (section === "Appearance") {
    return [
      { kind: "action", id: "theme", label: `theme    ${theme}`, action: "theme" },
      ...STATUS_FLAGS.map((name) => ({
        kind: "action",
        id: `status:${name}`,
        label: `${name.padEnd(12)} ${status[name] ? "on" : "off"}`,
        action: `status:${name}`,
      })),
      { kind: "info", label: `sidebar  ${extra.sidebarHidden ? "hidden" : "visible"} · ctrl+x b` },
      { kind: "info", label: `input    ctrl+l clears · paste inserts immediately` },
    ]
  }
  if (section === "Keys") {
    return KEY_REFERENCE.map(([key, desc]) => ({ kind: "info", label: `${key.padEnd(14)} ${desc}` }))
  }
  if (section === "MCP") {
    const list = Array.isArray(state.mcp) ? state.mcp : []
    if (!list.length) return [{ kind: "info", label: "no MCP servers configured" }]
    return list.map((srv) => ({
      kind: "info",
      label: `${srv.status === "connected" ? "●" : srv.status === "error" ? "✕" : "○"} ${String(srv.name || "server").padEnd(20)} ${srv.status || "unknown"}`,
    }))
  }
  if (section === "Advanced") {
    return [
      { kind: "info", label: `permissions  runtime prompts preserved · no config editor` },
      { kind: "info", label: `auth         not readable here · not writable` },
      { kind: "info", label: `session db   not readable here · not writable` },
      { kind: "info", label: `config       ~/.stealthcode/config/opencode · staged only` },
      { kind: "info", label: `community    sealed · untouched` },
      { kind: "info", label: `engine       ${extra.engineLabel || "OpenCode 2.1.2"}` },
    ]
  }
  // Spicy
  return [
    { kind: "info", label: `LIMITLESS   ${extra.limitlessState || "read-only"}` },
    { kind: "info", label: `TURBO       ${extra.turboActive ? "on" : "off"} · untouched` },
    { kind: "info", label: `Limitless   ctrl+t · pre-emptive free-model arm` },
    { kind: "info", label: `Turbo       ctrl+g / alt+t · operator tile` },
    { kind: "info", label: `tabs        [x] close tab · engine session kept` },
    { kind: "info", label: `sections    [x] close Context/MCP · UI-only` },
  ]
}

/** Clamp selection and section safely. */
export function clampSettings(section, selected, rowCount) {
  const s = Math.max(0, Math.min(SETTINGS_SECTIONS.length - 1, section || 0))
  const count = Math.max(0, rowCount || 0)
  return { section: s, selected: count ? Math.max(0, Math.min(count - 1, selected || 0)) : 0 }
}

export default { SETTINGS_SECTIONS, STATUS_FLAGS, KEY_REFERENCE, settingsRows, clampSettings }
