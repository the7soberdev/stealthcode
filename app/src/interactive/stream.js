/**
 * Live transcript stream for OpenCode 2.1.2.
 *
 * Evidence gathered from the pinned build (opencode v2.1.2, binary at
 * ~/.opencode/bin/opencode) and a live capture against the stealthcode service:
 *
 *   GET /api/event?directory=<dir>   -> 200 text/event-stream
 *   GET /api/session/{id}/event      -> 404 (does not exist on this build)
 *
 * The SSE envelope on this build is flat, not the 1.x `{type,properties}` form:
 *
 *   data: {"id":"evt_...","created":1795979206707,
 *          "type":"session.reasoning.delta",
 *          "location":{"directory":"~/project"},
 *          "data":{"sessionID":"ses_...","assistantMessageID":"msg_...",
 *                  "ordinal":0,"delta":"[C]\nsimple one"}}
 *
 * Observed event types: session.reasoning.started / .delta / .ended,
 * session.text.started / .delta / .ended, session.step.*, session.tool.input.started,
 * session.tool.input.ended, session.tool.called, session.tool.progress,
 * session.tool.success, session.tool.failed, session.execution.started / .succeeded /
 * .failed / .interrupted, session.message.content.updated, server.connected.
 *
 * The locally installed @opencode-ai/sdk@1.19.3 exposes `client.event.subscribe()`
 * on `/event` and `client.event()` on `/global/event`, with `{type,properties}`
 * payloads. That SDK is older than the pinned 2.1.2 server, so this module uses
 * raw fetch and accepts both shapes.
 *
 * No external dependencies. Block shapes mirror parts.js normalizeParts().
 */

import { readFileSync } from "node:fs"
import path from "node:path"
import { homeDir, stateRoot, configRoot } from "./platform.js"

export const STREAM_SOURCE =
  "GET /api/event?directory=<dir> — OpenCode 2.1.2 global SSE event bus " +
  "(text/event-stream, Basic auth user 'opencode' + service.json password, " +
  "filtered client-side by data.sessionID). Per-session " +
  "/api/session/{id}/event returns 404 on this build."

const DEFAULT_BASE_URL = "http://127.0.0.1:49375"
const DEFAULT_INITIAL_DELAY = 250
const DEFAULT_MAX_DELAY = 8000

function safeCall(fn, value) {
  if (typeof fn !== "function") return
  try {
    fn(value)
  } catch {
    // A consumer throwing must never kill the reconnect loop.
  }
}

// --- SSE frame parsing -----------------------------------------------------

function boundaryIndex(text) {
  const lf = text.indexOf("\n\n")
  return lf < 0 ? -1 : lf
}

function parseFrame(frame, eventHint = "") {
  let event = eventHint
  let id = ""
  const dataLines = []

  for (const line of frame.split("\n")) {
    if (!line || line.startsWith(":")) continue // comment / heartbeat
    const colon = line.indexOf(":")
    const field = colon === -1 ? line : line.slice(0, colon)
    let value = colon === -1 ? "" : line.slice(colon + 1)
    if (value.startsWith(" ")) value = value.slice(1)

    if (field === "data") dataLines.push(value)
    else if (field === "event" && !event) event = value
    else if (field === "id") id = value
    // `retry` and unknown fields are deliberately ignored.
  }

  if (!dataLines.length) return null
  const raw = dataLines.join("\n")
  try {
    const obj = JSON.parse(raw)
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      if (event && obj.type === undefined) obj.type = event
      if (id && obj.id === undefined) obj.id = id
      return obj
    }
    return { type: event || "message", data: raw }
  } catch {
    return { type: event || "message", data: raw, raw }
  }
}

/**
 * Incremental parser. Feed it the current remainder plus a fresh decoded
 * chunk; it returns every complete frame and the unparsed tail.
 */
export function parseSSEChunk(buffer = "", chunk = "") {
  let rest = `${buffer ?? ""}${chunk ?? ""}`.replace(/\r\n/g, "\n")
  // A CR left at a chunk boundary pairs with the next chunk's leading LF.
  if (rest.endsWith("\r")) rest = rest.slice(0, -1)
  const events = []
  let at
  while ((at = boundaryIndex(rest)) >= 0) {
    const frame = rest.slice(0, at)
    rest = rest.slice(at + 2)
    const parsed = parseFrame(frame)
    if (parsed) events.push(parsed)
  }
  return { events, rest }
}

/** Convenience parser for a complete SSE body (tests, replay fixtures). */
export function parseSSEFrames(raw = "") {
  return parseSSEChunk("", raw).events
}

// --- Event normalization ---------------------------------------------------

function unwrap(obj) {
  if (!obj || typeof obj !== "object") return { type: "", data: {}, properties: null }
  // SDK 1.x /global/event wraps the event in {directory, payload}.
  const source = obj.payload && typeof obj.payload === "object" ? obj.payload : obj
  const data = source.data && typeof source.data === "object" && !Array.isArray(source.data)
    ? source.data
    : null
  const properties = source.properties && typeof source.properties === "object"
    ? source.properties
    : null
  return {
    type: String(source.type ?? ""),
    data: data ?? properties ?? source,
    properties,
    envelope: obj,
  }
}

function textOf(value) {
  if (typeof value === "string") return value
  if (Array.isArray(value)) {
    return value
      .filter((part) => part && (part.type === "text" || typeof part.text === "string"))
      .map((part) => String(part.text ?? ""))
      .join("\n")
  }
  if (value && typeof value === "object") {
    if (typeof value.message === "string") return value.message
    if (typeof value.text === "string") return value.text
  }
  return ""
}

function sessionOf(obj, data) {
  return data?.sessionID ?? obj?.sessionID ?? data?.info?.sessionID ?? ""
}

const TOOL_STATUSES = Object.freeze({
  "session.tool.input.started": "running",
  "session.tool.input.ended": "running",
  "session.tool.called": "running",
  "session.tool.progress": "running",
  "session.tool.success": "completed",
  "session.tool.failed": "error",
})

/** Extract the provider/transport error payload from an SSE envelope. */
function errorFrom(value) {
  if (!value || typeof value !== "object") return null
  const err = value.error && typeof value.error === "object" ? value.error : value
  const message = String(err?.message ?? err?.data?.message ?? value?.message ?? "")
  if (!message && !err?.type && !err?.name) return null
  return {
    type: String(err?.type ?? err?.name ?? value?.type ?? "provider.error"),
    name: String(err?.name ?? value?.name ?? ""),
    message,
    status: Number(err?.status ?? err?.statusCode ?? value?.status ?? 0) || undefined,
    retryAfterMs: Number(err?.retryAfterMs ?? err?.retryAfter ?? value?.retryAfterMs ?? 0) || undefined,
  }
}

/**
 * Normalize one SSE envelope into a reducer-friendly action.
 * Kinds: reasoning-delta, text-delta, tool, message-updated, status, error, other.
 */
export function classifyEvent(obj) {
  const { type, data, properties, envelope } = unwrap(obj)
  const sessionID = sessionOf(envelope, data)
  const messageID = data?.assistantMessageID ?? data?.messageID ?? properties?.messageID ?? ""
  const ordinal = data?.ordinal
  const base = { type, sessionID, messageID, ordinal }

  // SDK 1.x message.part.updated: {type,properties:{part,delta}}.
  if (type === "message.part.updated") {
    const part = properties?.part ?? data?.part ?? data
    const delta = properties?.delta ?? data?.delta ?? ""
    if (part?.type === "reasoning" || part?.type === "thinking") {
      const full = part?.text ?? part?.reasoning ?? part?.thinking ?? ""
      return {
        ...base,
        kind: "reasoning-delta",
        id: `${messageID}:${part?.id ?? ordinal ?? 0}`,
        text: String(delta || full),
        replace: !delta && Boolean(full),
      }
    }
    if (part?.type === "text") {
      const full = part?.text ?? ""
      return {
        ...base,
        kind: "text-delta",
        id: `${messageID}:${part?.id ?? ordinal ?? 0}`,
        text: String(delta || full),
        replace: !delta && Boolean(full),
      }
    }
    if (part?.type === "tool") {
      const state = part.state && typeof part.state === "object" ? part.state : {}
      const status = String(state.status ?? "running")
      return {
        ...base,
        kind: "tool",
        id: String(part.id ?? part.callID ?? ""),
        name: String(part.name ?? "tool"),
        status: status === "completed" ? "completed" : status === "error" ? "error" : "running",
        input: state.input ?? part.input ?? {},
        output: textOf(state.output ?? part.content ?? part.output),
      }
    }
    return { ...base, kind: "other" }
  }

  if (type === "session.reasoning.delta" || type === "session.reasoning.started") {
    return {
      ...base,
      kind: "reasoning-delta",
      id: `${messageID}:${ordinal ?? 0}`,
      text: String(data?.delta ?? ""),
      phase: type.endsWith("started") ? "start" : "delta",
    }
  }
  if (type === "session.text.delta" || type === "session.text.started") {
    return {
      ...base,
      kind: "text-delta",
      id: `${messageID}:${ordinal ?? 0}`,
      text: String(data?.delta ?? ""),
      phase: type.endsWith("started") ? "start" : "delta",
    }
  }

  if (Object.prototype.hasOwnProperty.call(TOOL_STATUSES, type)) {
    const id = String(data?.id ?? data?.callID ?? "")
    const output = textOf(data?.content ?? data?.output ?? data?.error ?? "")
    return {
      ...base,
      kind: "tool",
      id,
      name: String(data?.name ?? ""),
      status: TOOL_STATUSES[type],
      input: data?.input ?? {},
      output,
      metadata: data?.metadata ?? {},
      error: data?.error ?? undefined,
    }
  }

  if (type === "message.updated" || type === "session.message.content.updated") {
    const info = properties?.info ?? data?.message ?? data?.info ?? data
    const error = errorFrom(info?.error ?? data?.error)
    return {
      ...base,
      kind: "message-updated",
      messageID: data?.messageID ?? info?.id ?? messageID,
      message: info,
      content: data?.content ?? info?.content,
      ...(error ? { error } : {}),
    }
  }

  if (type === "session.status") {
    const raw = data?.status ?? data?.properties?.status ?? properties?.status ?? data
    const status = typeof raw === "string" ? raw : raw?.type
    return {
      ...base,
      kind: "status",
      status: status || "idle",
      ...(raw?.retryAfterMs ? { retryAfterMs: Number(raw.retryAfterMs) } : {}),
    }
  }
  if (type === "session.idle") return { ...base, kind: "status", status: "idle" }
  if (type === "session.execution.started") return { ...base, kind: "status", status: "busy" }
  if (type === "session.execution.succeeded" || type === "session.execution.interrupted") {
    return { ...base, kind: "status", status: "idle" }
  }
  if (type === "session.error") {
    const error = errorFrom(properties?.error ?? data?.error ?? data) ?? {
      type: "provider.error", name: "AI.Error", message: String(data?.message ?? "Unknown provider error"),
    }
    return { ...base, kind: "error", status: "error", error }
  }
  if (type === "session.execution.failed") {
    return { ...base, kind: "status", status: "error", error: errorFrom(properties?.error ?? data?.error ?? data) ?? undefined }
  }

  if (type === "permission.updated" || type === "permission.asked" || type === "session.permission.asked") {
    const perm = properties?.info ?? properties?.permission ?? data
    return {
      ...base,
      kind: "permission-asked",
      permission: {
        id: String(perm?.id ?? perm?.permissionID ?? ""),
        sessionID: String(perm?.sessionID ?? base.sessionID ?? ""),
        title: String(perm?.title ?? perm?.message ?? "Permission required"),
        tool: String(perm?.type ?? perm?.tool ?? perm?.permission ?? ""),
        command: String(perm?.metadata?.command ?? perm?.pattern ?? perm?.command ?? ""),
        pattern: Array.isArray(perm?.patterns) ? perm.patterns.join(", ") : String(perm?.pattern ?? ""),
        metadata: perm?.metadata ?? {},
      },
    }
  }
  if (type === "permission.replied" || type === "session.permission.replied") {
    return {
      ...base,
      kind: "permission-replied",
      permissionID: String(data?.permissionID ?? data?.id ?? ""),
    }
  }
  if (type === "question.asked" || type === "session.question.asked") {
    const q = Array.isArray(data?.questions) ? data.questions[0] : data
    return {
      ...base,
      kind: "question-asked",
      question: {
        id: String(data?.id ?? data?.requestID ?? q?.id ?? ""),
        sessionID: String(data?.sessionID ?? base.sessionID ?? ""),
        header: String(q?.header ?? "Question"),
        question: String(q?.question ?? q?.prompt ?? data?.message ?? ""),
        options: Array.isArray(q?.options) ? q.options : [],
        multiple: Boolean(q?.multiple),
        custom: q?.custom !== false,
      },
    }
  }
  if (type === "question.replied" || type === "question.rejected") {
    return {
      ...base,
      kind: "question-replied",
      questionID: String(data?.requestID ?? data?.id ?? ""),
    }
  }

  return { ...base, kind: "other" }
}

// --- Pure reducer ----------------------------------------------------------

/**
 * Append a normalized event to transcript blocks. Accepts a plain block array
 * or `{blocks:[...]}`. Never mutates the input or its blocks.
 */
export function applyStreamEvent(state, normalized) {
  if (!normalized || typeof normalized !== "object") return state
  const isArray = Array.isArray(state)
  const isWrapper = !isArray && state && typeof state === "object"
  if (!isArray && !isWrapper) return state
  const blocks = isArray ? state : Array.isArray(state.blocks) ? state.blocks : []
  let next = blocks

  if (normalized.kind === "reasoning-delta" || normalized.kind === "text-delta") {
    const kind = normalized.kind === "reasoning-delta" ? "reasoning" : "text"
    const delta = String(normalized.text ?? "")
    const id = normalized.id
    let at = id ? next.findIndex((block) => block?.kind === kind && block.id === id) : -1
    if (at < 0 && !id) {
      for (let i = next.length - 1; i >= 0; i -= 1) {
        if (next[i]?.kind === kind) { at = i; break }
      }
    }
    if (at >= 0) {
      const block = next[at]
      next = next.slice()
      next[at] = { ...block, text: normalized.replace ? delta : `${block.text ?? ""}${delta}` }
    } else {
      const block = kind === "reasoning"
        ? { kind: "reasoning", text: delta, expanded: true, collapsed: false }
        : { kind: "text", text: delta }
      if (id) block.id = id
      next = [...next, block]
    }
  } else if (normalized.kind === "tool") {
    const id = String(normalized.id ?? "")
    const at = next.findIndex((block) => block?.kind === "tool" && String(block.id) === id)
    if (at >= 0) {
      const prev = next[at]
      const incoming = String(normalized.status ?? "")
      const status = incoming === "running" && (prev.status === "completed" || prev.status === "error")
        ? prev.status
        : incoming || prev.status
      const prevStarted = prev.startedAt || (prev.status === "running" ? Date.now() : 0)
      const finished = prev.status === "running" && status !== "running"
      const elapsed = Number.isFinite(normalized.elapsed)
        ? normalized.elapsed
        : finished && prevStarted
          ? Math.max(0, Date.now() - prevStarted)
          : prev.elapsed ?? 0
      const merged = {
        ...prev,
        name: normalized.name || prev.name,
        status,
        startedAt: status === "running" ? prevStarted || Date.now() : prevStarted,
        elapsed,
        input: normalized.input && typeof normalized.input === "object" && Object.keys(normalized.input).length
          ? normalized.input
          : prev.input,
        output: normalized.output !== undefined && normalized.output !== "" ? String(normalized.output) : prev.output,
      }
      if (normalized.error !== undefined && normalized.error !== null) merged.error = normalized.error
      next = next.slice()
      next[at] = merged
    } else {
      const st = normalized.status || "running"
      next = [...next, {
        kind: "tool",
        id,
        name: normalized.name || "tool",
        status: st,
        input: normalized.input ?? {},
        output: normalized.output ?? "",
        elapsed: Number(normalized.elapsed) || 0,
        startedAt: st === "running" ? (Number(normalized.startedAt) || Date.now()) : 0,
      }]
    }
  } else if (isWrapper && (normalized.kind === "status" || normalized.kind === "error")) {
    if (normalized.kind === "error" || normalized.status === "idle" || normalized.status === "error") {
      if (!state.thinking?.active) return state
      return { ...state, thinking: { active: false, startedAt: 0, elapsedMs: 0 } }
    }
    if (normalized.status === "busy") {
      if (state.thinking?.active) return state
      return { ...state, thinking: { active: true, startedAt: Date.now(), elapsedMs: 0 } }
    }
    return state
  } else if (isWrapper && normalized.kind === "message-updated") {
    const msg = normalized.message
    const role = msg?.role || msg?.type
    if (role === "assistant" && (msg?.time?.completed || msg?.finish) && state.thinking?.active) {
      return { ...state, thinking: { active: false, startedAt: 0, elapsedMs: 0 } }
    }
    return state
  } else {
    return state
  }

  return isArray ? next : { ...state, blocks: next }
}

// --- HTTP client -----------------------------------------------------------

function serviceCredential() {
  try {
    const home = homeDir()
    const root = stateRoot()
    const xdg = configRoot()
    // The managed service descriptor is authoritative; the config-root copy
    // is a legacy fallback and ${xdg} may be the MAIN instance's credentials.
    const candidates = [
      path.join(root, "state", "opencode", "service.json"),
      path.join(root, "config", "opencode", "service.json"),
      path.join(xdg, "opencode", "service.json"),
      path.join(home, ".config", "opencode", "service.json"),
    ]
    for (const file of candidates) {
      try {
        const cfg = JSON.parse(readFileSync(file, "utf8"))
        if (cfg && typeof cfg.password === "string" && cfg.password) {
          return `${cfg.username || "opencode"}:${cfg.password}`
        }
      } catch {
        // Missing/unreadable candidate: try the next one.
      }
    }
  } catch {
    // Non-Node host: caller must pass `auth` or `headers`.
  }
  return null
}

function resolveHeaders(auth, headers) {
  const out = {}
  for (const [key, value] of Object.entries(headers || {})) out[key.toLowerCase()] = String(value)
  if (out.accept === undefined) out.accept = "text/event-stream"

  if (auth === false) return out
  let credential = null
  if (typeof auth === "string") credential = auth
  else if (auth && typeof auth === "object") {
    credential = `${auth.username ?? "opencode"}:${auth.password ?? ""}`
  } else if (out.authorization === undefined) {
    credential = serviceCredential()
  }
  if (credential && out.authorization === undefined) {
    out.authorization = `Basic ${Buffer.from(credential).toString("base64")}`
  }
  return out
}

function eventSessionID(obj) {
  const data = obj?.data && typeof obj.data === "object" ? obj.data : obj?.properties
  return data?.sessionID ?? obj?.sessionID ?? null
}

function accepts(obj, sessionID) {
  if (!sessionID) return true
  const sid = eventSessionID(obj)
  return !sid || sid === sessionID
}

export function backoffDelay(attempt = 0, initial = DEFAULT_INITIAL_DELAY, max = DEFAULT_MAX_DELAY) {
  const n = Math.max(0, Math.trunc(attempt))
  return Math.min(max, Math.max(0, initial) * 2 ** n)
}

/**
 * Open the SSE stream, parse frames, reconnect with exponential backoff.
 *
 * Options beyond the required set: `directory`, `auth` (false | string |
 * {username,password}), `headers`, `fetchImpl`, `sleepImpl`, `initialDelayMs`,
 * `maxDelayMs`, `maxRetries`. `closed` is a Promise resolved when the loop ends.
 */
export function openEventStream(options = {}) {
  const {
    baseUrl = DEFAULT_BASE_URL,
    sessionID,
    onEvent,
    onError,
    signal,
    directory,
    auth,
    headers,
    fetchImpl,
    sleepImpl = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    initialDelayMs = DEFAULT_INITIAL_DELAY,
    maxDelayMs = DEFAULT_MAX_DELAY,
    maxRetries = Infinity,
  } = options

  const doFetch = fetchImpl || globalThis.fetch
  if (typeof doFetch !== "function") {
    throw new TypeError("openEventStream: no fetch implementation available")
  }

  const url = directory
    ? `${String(baseUrl).replace(/\/$/, "")}/api/event?directory=${encodeURIComponent(directory)}`
    : `${String(baseUrl).replace(/\/$/, "")}/api/event`
  // Re-resolve credentials per attempt when the caller did not pin headers,
  // so a corrected service.json is picked up after a 401 instead of replaying
  // a stale Basic header forever.
  const refreshHeaders = auth === undefined && !headers
  const requestHeaders = refreshHeaders ? null : resolveHeaders(auth, headers)

  const controller = new AbortController()
  let closedFlag = false
  let finish
  const closed = new Promise((resolve) => { finish = resolve })
  const isAborted = () => closedFlag || controller.signal.aborted || Boolean(signal?.aborted)
  const abort = () => { if (!controller.signal.aborted) controller.abort() }
  const onExternalAbort = () => abort()
  if (signal) {
    if (signal.aborted) abort()
    else signal.addEventListener?.("abort", onExternalAbort, { once: true })
  }

  let failures = 0
  const pump = (async () => {
    while (!isAborted()) {
      try {
        const response = await doFetch(url, {
          method: "GET",
          headers: requestHeaders || resolveHeaders(auth, headers),
          signal: controller.signal,
        })
        if (!response || !response.ok) {
          throw new Error(`event stream HTTP ${response?.status ?? "no response"}`)
        }
        if (!response.body || typeof response.body.getReader !== "function") {
          throw new Error("event stream response has no readable body")
        }
        failures = 0
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ""
        while (!isAborted()) {
          const { done, value } = await reader.read()
          if (done) break
          const parsed = parseSSEChunk(buffer, decoder.decode(value, { stream: true }))
          buffer = parsed.rest
          for (const obj of parsed.events) {
            if (isAborted()) break
            if (accepts(obj, sessionID)) safeCall(onEvent, obj)
          }
        }
        // Flush the TextDecoder and the final SSE event (a split multibyte
        // character or a last frame without trailing newline was lost).
        const tail = parseSSEChunk(buffer, decoder.decode())
        buffer = tail.rest
        for (const obj of tail.events) {
          if (isAborted()) break
          if (accepts(obj, sessionID)) safeCall(onEvent, obj)
        }
        try {
          const cancellation = reader.cancel?.()
          if (cancellation && typeof cancellation.catch === "function") {
            cancellation.catch(() => {}) // aborting mid-read can reject cancel()
          }
        } catch { /* reader already released */ }
      } catch (error) {
        if (isAborted()) break
        safeCall(onError, error)
      }
      if (isAborted()) break
      failures += 1
      if (failures > maxRetries) break
      try {
        await sleepImpl(backoffDelay(failures - 1, initialDelayMs, maxDelayMs), failures)
      } catch (error) {
        if (isAborted()) break
        safeCall(onError, error)
      }
    }
    closedFlag = true
    abort()
    signal?.removeEventListener?.("abort", onExternalAbort)
    finish(true)
  })()
  pump.catch((error) => safeCall(onError, error))

  return {
    close() {
      closedFlag = true
      abort()
      return closed
    },
    closed,
    whenClosed: closed,
    isClosed: () => closedFlag,
    pump,
  }
}

export default {
  STREAM_SOURCE,
  openEventStream,
  classifyEvent,
  applyStreamEvent,
  parseSSEChunk,
  parseSSEFrames,
  backoffDelay,
}
