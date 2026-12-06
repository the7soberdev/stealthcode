/**
 * Pure data & formatting helpers for Agent, Session, MCP, and Help modals.
 */

import { SLASH_COMMANDS } from "./slash.js"

export const BUILTIN_AGENTS = Object.freeze([
  { id: "Build", name: "Build", description: "Default coding & execution agent", mode: "primary" },
  { id: "Plan", name: "Plan", description: "Read-only planning & architecture mode", mode: "primary" },
  { id: "abliterate", name: "abliterate", description: "StealthCode unrestricted research agent", mode: "subagent" },
  { id: "abliterate-probe", name: "abliterate-probe", description: "StealthCode probe agent", mode: "subagent" },
])

export function normalizeAgents(raw) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : []
  const seen = new Set()
  const out = []
  for (const item of [...BUILTIN_AGENTS, ...list]) {
    const id = String(item?.id ?? item?.name ?? "").trim()
    if (!id || seen.has(id.toLowerCase())) continue
    seen.add(id.toLowerCase())
    out.push({
      id,
      name: String(item?.name ?? id),
      description: String(item?.description ?? item?.mode ?? "agent"),
      mode: String(item?.mode ?? "primary"),
    })
  }
  return out
}

export function cycleAgentName(current, agents = BUILTIN_AGENTS) {
  const primaries = agents.filter((a) => a.mode === "primary" || a.id === "Build" || a.id === "Plan")
  const pool = primaries.length ? primaries : agents
  const idx = pool.findIndex((a) => a.name.toLowerCase() === String(current || "").toLowerCase())
  return pool[(idx + 1) % pool.length]?.name || "Build"
}

export function dateBucket(updatedMs, nowMs = Date.now()) {
  const ts = Number(updatedMs) || 0
  if (!ts) return "Older"
  const startOfToday = new Date(nowMs)
  startOfToday.setHours(0, 0, 0, 0)
  const dayMs = 86_400_000
  if (ts >= startOfToday.getTime()) return "Today"
  if (ts >= startOfToday.getTime() - dayMs) return "Yesterday"
  if (ts >= startOfToday.getTime() - 7 * dayMs) return "This Week"
  return "Older"
}

/**
 * Flatten sessions into selectable rows with date-group headers
 * (Today / Yesterday / This Week / Older). Pinned sessions appear first.
 */
export function buildSessionRows(sessions = [], { activeId = "", pinnedIds = new Set(), query = "", now = Date.now() } = {}) {
  const q = String(query ?? "").trim().toLowerCase()
  const filtered = (Array.isArray(sessions) ? sessions : []).filter((s) => {
    if (!s || !s.id) return false
    if (!q) return true
    return String(s.title || "").toLowerCase().includes(q) || String(s.id).toLowerCase().includes(q)
  })

  const sorted = [...filtered].sort((a, b) => {
    const ap = pinnedIds.has(a.id) ? 1 : 0
    const bp = pinnedIds.has(b.id) ? 1 : 0
    if (ap !== bp) return bp - ap
    return (Number(b?.time?.updated) || 0) - (Number(a?.time?.updated) || 0)
  })

  const rows = []
  let lastGroup = ""
  for (const s of sorted) {
    const group = pinnedIds.has(s.id) ? "Pinned" : dateBucket(s?.time?.updated, now)
    if (group !== lastGroup) {
      rows.push({ kind: "header", label: `── ${group} ──` })
      lastGroup = group
    }
    rows.push({
      kind: "session",
      id: s.id,
      title: s.title || s.id.slice(0, 18),
      active: s.id === activeId,
      pinned: pinnedIds.has(s.id),
      session: s,
    })
  }
  return rows
}

export const HELP_ENTRIES = Object.freeze([
  { key: "ctrl+p", desc: "Open command palette" },
  { key: "ctrl+x", desc: "Leader key (n: new, l: sessions, m: models, b: sidebar, f: find, c: compact, u/r: undo/redo)" },
  { key: "ctrl+x s", desc: "Open Settings" },
  { key: "/ask", desc: "Queue a question without interrupting" },
  { key: "/mode", desc: "Permission mode + Builder/Planner agent" },
  { key: "ctrl+x k", desc: "Clear notifications" },
  { key: "ctrl+l", desc: "Clear the composer/input buffer" },
  { key: "paste", desc: "Bracketed paste inserts text immediately, no submit" },
  { key: "shift+tab", desc: "Cycle primary agent (Build / Plan)" },
  { key: "f2", desc: "Open agent picker" },
  { key: "ctrl+n", desc: "Next session tab" },
  { key: "ctrl+tab", desc: "Next session tab (ctrl+shift+tab previous)" },
  { key: "enter", desc: "Send prompt (shift+enter / ctrl+j for newline)" },
  { key: "ctrl+x enter", desc: "Queue prompt while running" },
  { key: "esc esc", desc: "Interrupt running turn / close modal" },
  { key: "/", desc: "Slash commands (all available)" },
  { key: "@", desc: "File & agent context autocomplete" },
  { key: "!", desc: "Shell command mode" },
  { key: "d", desc: "Open diff viewer (when composer empty)" },
  { key: "q", desc: "Quit (when composer empty)" },
])

export function buildHelpRows(query = "") {
  const q = String(query ?? "").trim().toLowerCase()
  const cmdQ = q.replace(/^\/+/, "")
  const keyRows = HELP_ENTRIES
    .filter((e) => !q || e.key.toLowerCase().includes(q) || e.desc.toLowerCase().includes(q))
    .map((e) => ({ kind: "key", label: `${e.key.padEnd(14)} ${e.desc}`, command: null }))
  const cmdRows = SLASH_COMMANDS
    .filter((c) => !q || (`/${c.name}`).toLowerCase().includes(q) || c.name.toLowerCase().includes(cmdQ) || c.description.toLowerCase().includes(q))
    .map((c) => ({ kind: "command", label: `/${c.name.padEnd(13)} ${c.description}`, command: c.name }))
  return [...keyRows, ...cmdRows]
}
