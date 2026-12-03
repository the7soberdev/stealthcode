/** Pure helpers for adding MCP servers through the custom TUI. No network. */

function clean(value) {
  return String(value ?? "").trim()
}

/** Validate a staged MCP server. Commands are argv arrays, never shell strings. */
export function parseServerDraft(name, type, value) {
  const id = clean(name).replace(/[^A-Za-z0-9_-]/g, "-")
  if (!id) return { error: "server name required" }
  const mode = clean(type).toLowerCase() === "remote" ? "remote" : "local"
  if (mode === "remote") {
    const url = clean(value)
    if (!/^https?:\/\//i.test(url)) return { error: "remote server needs http(s) URL" }
    return {
      server: {
        id,
        definition: {
          type: "remote",
          url,
          enabled: true,
          timeout: { startup: 60000, catalog: 60000, execution: 600000 },
        },
      },
    }
  }
  const parts = value.split(/\s+/).map(clean).filter(Boolean)
  if (!parts.length) return { error: "local server needs command argv" }
  return {
    server: {
      id,
      definition: {
        type: "local",
        command: parts,
        enabled: true,
        timeout: { startup: 60000, execution: 60000 },
      },
    },
  }
}

/** Insert a server into a parsed config without mutating the input. */
export function mergeServerConfig(config, id, definition) {
  const next = config && typeof config === "object" ? JSON.parse(JSON.stringify(config)) : {}
  if (!next.mcp || typeof next.mcp !== "object") next.mcp = {}
  if (!next.mcp.servers || typeof next.mcp.servers !== "object") next.mcp.servers = {}
  next.mcp.servers[id] = definition
  return next
}

export default { parseServerDraft, mergeServerConfig }
