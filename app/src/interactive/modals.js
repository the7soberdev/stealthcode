// Community edition stub. Implementation is operator-only.
// modals.js — exported names and signatures preserved, behavior omitted.

export const BUILTIN_AGENTS = Object.freeze([]);

export function normalizeAgents(raw) {
  throw new Error("Not implemented in community edition")
}

export function cycleAgentName(current, agents = BUILTIN_AGENTS) {
  throw new Error("Not implemented in community edition")
}

export function dateBucket(updatedMs, nowMs = Date.now()) {
  throw new Error("Not implemented in community edition")
}

export function buildSessionRows(sessions = [], { activeId = "", pinnedIds = new Set(), query = "", now = Date.now() } = {}) {
  throw new Error("Not implemented in community edition")
}

export const HELP_ENTRIES = Object.freeze([]);

export function buildHelpRows(query = "") {
  throw new Error("Not implemented in community edition")
}
