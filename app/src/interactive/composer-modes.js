/**
 * Pure helpers for OpenCode composer modes:
 * - `@` file & agent context autocomplete
 * - `!` shell mode
 * - prompt queue
 */

import fs from "node:fs"
import path from "node:path"

const SKIP_DIRS = new Set(["node_modules", ".git", ".checkpoints", "dist", "build", ".next", "coverage"])

/**
 * Detect an active `@query` token ending at `cursor`.
 * Returns `{ start, end, query }` or `null`.
 */
export function atMentionQuery(text, cursor = String(text ?? "").length) {
  const raw = String(text ?? "")
  const pos = Math.max(0, Math.min(raw.length, Math.trunc(cursor)))
  const before = raw.slice(0, pos)
  const match = /(?:^|\s)@([^\s@]*)$/.exec(before)
  if (!match) return null
  const tokenStart = before.length - match[1].length - 1
  return { start: tokenStart, end: pos, query: match[1] }
}

/** Collect workspace relative file paths, skipping heavy/hidden directories. */
export function collectWorkspaceFiles(rootDir, { maxFiles = 200, maxDepth = 4 } = {}) {
  const out = []
  function walk(dir, depth) {
    if (depth > maxDepth || out.length >= maxFiles) return
    let entries
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      if (out.length >= maxFiles) break
      if (entry.name.startsWith(".") && entry.name !== ".github") continue
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name), depth + 1)
      } else if (entry.isFile()) {
        out.push(path.relative(rootDir, path.join(dir, entry.name)))
      }
    }
  }
  walk(rootDir, 0)
  return out
}

/** Merge matching agents and files for `@` autocomplete. */
export function filterAtMentions(query = "", { files = [], agents = [] } = {}) {
  const q = String(query ?? "").trim().toLowerCase()
  const agentItems = (Array.isArray(agents) ? agents : []).map((a) => ({
    kind: "agent",
    value: a.name || a.id,
    label: `@${a.name || a.id}`,
    description: a.description || "agent",
  }))
  const fileItems = (Array.isArray(files) ? files : []).map((f) => ({
    kind: "file",
    value: f,
    label: `@${f}`,
    description: "file",
  }))
  const all = [...agentItems, ...fileItems]
  if (!q) return all.slice(0, 30)
  const prefix = all.filter((item) => item.value.toLowerCase().startsWith(q))
  const sub = all.filter((item) => !prefix.includes(item) && item.value.toLowerCase().includes(q))
  return [...prefix, ...sub].slice(0, 30)
}

/** Replace the `@query` token at `cursor` with `@value `. */
export function applyAtMention(text, cursor, match) {
  const found = atMentionQuery(text, cursor)
  if (!found || !match) return { composer: String(text ?? ""), cursor: Number(cursor) || 0 }
  const raw = String(text ?? "")
  const inserted = `@${match.value} `
  const next = raw.slice(0, found.start) + inserted + raw.slice(found.end)
  return { composer: next, cursor: found.start + inserted.length }
}
