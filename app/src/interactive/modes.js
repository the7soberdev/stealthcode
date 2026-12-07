/** Pure permission + agent mode registry for the custom TUI. No I/O. */

export const PERMISSION_MODES = Object.freeze([
  { id: "ask", label: "Ask", group: "permission", description: "Prompt for every permission" },
  { id: "auto", label: "Auto", group: "permission", description: "Auto-approve once; matches opencode --auto" },
  { id: "always", label: "Always", group: "permission", description: "Auto-approve always" },
  { id: "reject", label: "Reject", group: "permission", description: "Auto-reject every permission" },
  { id: "projectory", label: "Projectory", group: "permission", description: "Project-scoped permissions · in-project targets auto-approved, anything outside asks" },
])

export const AGENT_MODES = Object.freeze([
  { id: "Build", label: "Builder", group: "agent", description: "Build agent; execution enabled" },
  { id: "Plan", label: "Planner", group: "agent", description: "Read-only planning agent" },
])

export const MODE_ENTRIES = Object.freeze([...PERMISSION_MODES, ...AGENT_MODES])

export function filteredModes(query = "") {
  const q = String(query ?? "").trim().toLowerCase()
  if (!q) return [...MODE_ENTRIES]
  return MODE_ENTRIES.filter((mode) => mode.id.toLowerCase().includes(q)
    || mode.label.toLowerCase().includes(q)
    || mode.description.toLowerCase().includes(q)
    || mode.group.includes(q))
}

/** Apply a mode entry. Permission modes only touch permissionMode; agent modes only touch agent. */
export function applyMode(state, entry) {
  if (!entry) return state
  if (entry.group === "permission") return { ...state, permissionMode: entry.id }
  if (entry.group === "agent") return { ...state, agent: entry.id }
  return state
}

export default { PERMISSION_MODES, AGENT_MODES, MODE_ENTRIES, filteredModes, applyMode }
