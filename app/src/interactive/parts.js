/**
 * Transcript part normalization.
 *
 * The engine returns a flat `content[]` array with reasoning, text, tool and
 * metadata parts. This module turns that array into ordered, renderable blocks
 * without touching I/O, the clock, or any widget.
 */

/** xterm-256 values matching the palette in widgets.js. */
export const TOOL_COLORS = Object.freeze({
  shell: 108,   // sage green — completed command output
  edit: 179,    // warm brass — file mutation
  read: 245,    // neutral stone — file read
  write: 179,   // warm brass — file create/write
  patch: 179,
  apply_patch: 179,
  error: 167,   // muted crimson
  running: 215, // warm amber
  done: 108,
  default: 245, // C.muted
  dim: 239,     // C.dim
})

const ELLIPSIS = "..."

function finite(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/** Collapse whitespace and clip with ASCII dots so grid cells stay predictable. */
export function clip(text, width) {
  const s = String(text ?? "").replace(/\s+/g, " ").trim()
  const w = Math.max(0, Math.trunc(width))
  if (!w) return ""
  if (s.length <= w) return s
  if (w <= ELLIPSIS.length) return ELLIPSIS.slice(0, w)
  return `${s.slice(0, w - ELLIPSIS.length)}${ELLIPSIS}`
}

function firstMeaningfulLine(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .find((line) => line.length > 0) || ""
}

function textContent(value) {
  if (typeof value === "string") return value
  if (!Array.isArray(value)) return ""
  return value
    .filter((entry) => entry && (entry.type === "text" || typeof entry.text === "string"))
    .map((entry) => String(entry.text ?? ""))
    .join("\n")
}

function toolInput(part) {
  const state = part?.state && typeof part.state === "object" ? part.state : {}
  const input = state.input ?? part?.input ?? {}
  return input && typeof input === "object" ? input : { value: input }
}

function toolExit(part) {
  const state = part?.state && typeof part.state === "object" ? part.state : {}
  const meta = part?.metadata && typeof part.metadata === "object" ? part.metadata : {}
  const stateMeta = state.metadata && typeof state.metadata === "object" ? state.metadata : {}
  const raw = meta.exit ?? meta.exitCode ?? stateMeta.exit ?? stateMeta.exitCode ?? part?.exit
  if (raw === undefined || raw === null || raw === "") return null
  const code = Number(raw)
  return Number.isFinite(code) ? code : null
}

/**
 * One-line shell/edit/read/tool body. Long values are clipped to `width`.
 * shell → `$ <command>`, edit → `<path> · <brief>`, read → `<path>`,
 * everything else → a deterministic JSON subset.
 */
export function formatToolInput(part, width = 96) {
  const name = String(part?.name ?? part?.kind ?? "tool").toLowerCase()
  const input = toolInput(part)
  const w = Math.max(1, Math.trunc(width))

  if (name === "shell" || name === "bash" || name === "terminal") {
    const command = input.command ?? input.cmd ?? input.script ?? input.value ?? ""
    return `$ ${clip(command, w - 2)}`
  }

  if (name === "edit" || name === "patch" || name === "apply_patch") {
    const path = String(input.path ?? input.file ?? input.filePath ?? "")
    let brief = ""
    if (typeof input.description === "string" && input.description.trim()) brief = input.description.trim()
    else if (input.oldString !== undefined || input.newString !== undefined) {
      const removed = String(input.oldString ?? "").split("\n").length
      const added = String(input.newString ?? "").split("\n").length
      brief = `+${added}/-${removed} lines`
    } else if (input.content !== undefined) brief = `${String(input.content).length} chars`
    else if (input.value !== undefined) brief = clip(input.value, 24)
    const text = path ? (brief ? `${path} · ${brief}` : path) : (brief || "edit")
    return clip(text, w)
  }

  if (name === "read" || name === "view" || name === "cat") {
    return clip(input.path ?? input.file ?? input.filePath ?? input.value ?? "", w)
  }
  if (name === "write" || name === "create") {
    const path = String(input.path ?? input.file ?? input.filePath ?? "")
    const size = input.content !== undefined ? ` · ${String(input.content).length} chars` : ""
    return clip(`${path}${size}`, w)
  }

  const keys = ["name", "url", "path", "pattern", "query", "command", "args", "id", "mode", "source", "destination", "value"]
  const subset = {}
  for (const key of keys) {
    if (input[key] !== undefined) subset[key] = input[key]
  }
  if (!Object.keys(subset).length && input.value !== undefined) subset.input = input.value
  return clip(JSON.stringify(subset) ?? "{}", w)
}

/** First meaningful output line, clipped. Nonzero exit gets a visible marker. */
export function formatToolOutput(part, width = 120) {
  const state = part?.state && typeof part.state === "object" ? part.state : {}
  const raw = textContent(part?.content) || textContent(state.output) || String(part?.output ?? "")
  const status = String(state.status ?? part?.status ?? "")
  let line = firstMeaningfulLine(raw)
  const exit = toolExit(part)
  if (!line && status === "error") line = firstMeaningfulLine(state.error ?? part?.error ?? "tool failed")
  if (exit !== null && exit !== 0 && !/^exit\s/i.test(line)) line = `exit ${exit}${line ? ` · ${line}` : ""}`
  return clip(line, Math.max(1, Math.trunc(width)))
}

/** fg color for an output row: red on error/nonzero exit, green on clean exit. */
export function toolOutputColor(part) {
  const state = part?.state && typeof part.state === "object" ? part.state : {}
  const status = String(state.status ?? part?.status ?? "")
  const exit = toolExit(part)
  if (status === "error" || (exit !== null && exit !== 0)) return TOOL_COLORS.error
  if (exit === 0) return TOOL_COLORS.shell
  return TOOL_COLORS.dim
}

/** Human duration used on the trailing line of a tool card. */
export function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(finite(ms, 0) / 1000))
  return `${Math.floor(total / 60)}m ${total % 60}s`
}

/** Deterministic short hash used for dedupe keys. */
function hash(text) {
  const s = String(text ?? "")
  let h = 5381
  for (let i = 0; i < s.length; i += 1) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0
  return h.toString(16)
}

/**
 * Stable identity for a part. Tool parts key on their call id so a running
 * tool and its completed update dedupe to one card; text-like parts key on
 * their kind and content.
 */
export function partKey(part) {
  if (!part || typeof part !== "object") return `unknown:${hash(part)}`
  const kind = String(part.kind ?? part.type ?? "unknown")
  if (kind === "tool") {
    const id = part.id ?? part.callID ?? part.name ?? hash(part.input ?? part.name ?? "")
    return `tool:${id}`
  }
  if (kind === "reasoning" || kind === "text") {
    // A part id is stable while text streams; the text hash is not, and two
    // identical short replies would collide on it. Prefer the id when present.
    const id = part.id ?? part.key
    return id !== undefined && id !== null && String(id) !== ""
      ? `${kind}:${id}`
      : `${kind}:${hash(part.text ?? "")}`
  }
  if (kind === "step-meta") return `step-meta:${hash([part.agent, part.model, part.elapsed, part.tokPerSec].join("|"))}`
  return `${kind}:${hash(part.text ?? part.output ?? part.name ?? "")}`
}

/** Expand/collapse a reasoning block. Pure; returns the same object otherwise. */
export function toggleReasoning(block) {
  if (!block || typeof block !== "object" || block.kind !== "reasoning") return block
  return { ...block, collapsed: !block.collapsed, expanded: !block.expanded }
}

/**
 * Convert engine `content[]` parts into ordered blocks. Unknown parts with
 * text degrade to prose; parts with no payload are dropped. Order is preserved.
 */
export function normalizeParts(content, meta = {}) {
  const list = Array.isArray(content)
    ? content
    : Array.isArray(content?.content) ? content.content
      : Array.isArray(content?.parts) ? content.parts : []
  const info = meta && typeof meta === "object" ? meta : {}
  const out = []

  for (let i = 0; i < list.length; i += 1) {
    const part = list[i] && typeof list[i] === "object" ? list[i] : {}
    const type = String(part.type ?? part.kind ?? "")

    if (type === "reasoning" || type === "thinking") {
      // Full reasoning is visible by default. Collapsing is an explicit user
      // action; the text is kept verbatim with no truncation or summarization.
      out.push({
        kind: "reasoning",
        text: String(part.text ?? part.content ?? ""),
        collapsed: false,
        expanded: true,
      })
      continue
    }

    if (type === "text") {
      out.push({ kind: "text", text: String(part.text ?? "") })
      continue
    }

    if (type === "tool") {
      const state = part.state && typeof part.state === "object" ? part.state : {}
      const timing = state.time && typeof state.time === "object" ? state.time : {}
      const startedAt = finite(timing.start, finite(part.startedAt, 0))
      const ended = finite(timing.completed, finite(timing.end, NaN))
      const elapsed = Number.isFinite(ended) && ended >= startedAt
        ? ended - startedAt
        : Math.max(0, finite(part.elapsed, 0))
      out.push({
        kind: "tool",
        id: String(part.id ?? part.callID ?? part.name ?? `tool-${i}`),
        name: String(part.name ?? part.tool ?? "tool"),
        status: String(state.status ?? part.status ?? "completed"),
        input: state.input ?? part.input ?? {},
        output: formatToolOutput(part),
        elapsed,
        startedAt,
        collapsed: false,
      })
      continue
    }

    if (type === "idle" || type === "step" || type === "step-meta" || type === "meta") {
      out.push({
        kind: "step-meta",
        agent: String(part.agent ?? info.agent ?? "Build"),
        model: String(part.model ?? info.model ?? ""),
        elapsed: String(part.elapsed ?? info.elapsed ?? "0m 0s"),
        tokPerSec: String(part.tokPerSec ?? part.rate ?? info.tokPerSec ?? info.rate ?? "0 tok/s"),
      })
      continue
    }

    if (part.text !== undefined) out.push({ kind: "text", text: String(part.text) })
  }

  return out
}

export default {
  normalizeParts, formatToolInput, formatToolOutput, toolOutputColor,
  formatElapsed, partKey, toggleReasoning, clip, TOOL_COLORS,
}
