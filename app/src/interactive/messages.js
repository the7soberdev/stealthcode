/** Pure engine-message helpers for the StealthCode TUI. No I/O, timers, or clock. */

import { partKey } from "./parts.js"

export function messageRole(message) {
  return String(message?.role ?? message?.type ?? "")
}

export function messageSourceID(message) {
  const id = message?.id ?? message?.messageID ?? message?.info?.id
  return id === undefined || id === null ? "" : String(id)
}

export function messageContentParts(message) {
  const content = message?.content ?? message?.parts
  if (Array.isArray(content)) return content
  if (Array.isArray(content?.content)) return content.content
  if (Array.isArray(content?.parts)) return content.parts
  return []
}

export function messageText(message) {
  if (typeof message?.text === "string" && message.text) return message.text
  const content = message?.content ?? message?.parts ?? message?.text
  if (typeof content === "string") return content
  return messageContentParts(message)
    .filter((part) => part && (part.type === "text" || part.type === "input_text" || typeof part.text === "string"))
    .map((part) => String(part?.text ?? ""))
    .join("\n")
}

/**
 * Build transcript entries from engine messages. Dedupe is scoped to one
 * message: identical text in two different turns must not erase either turn.
 * An assistant with no structured parts still renders its plain text.
 */
export function buildSeedEntries(messages, options = {}) {
  const list = Array.isArray(messages) ? messages : []
  const limit = Number.isFinite(options.limit) ? Math.max(0, options.limit) : list.length
  const normalizePart = typeof options.normalizePart === "function" ? options.normalizePart : (part) => part
  const metaFor = typeof options.metaFor === "function" ? options.metaFor : () => ({})
  // Explicit order: callers may pass a newest-first engine page. Sorting by
  // time.created (stable when equal or missing) makes `slice(-limit)` mean
  // "newest N, in order" instead of "oldest N of the page, reversed".
  const ordered = list
    .map((message, index) => ({ message, index, at: Number(message?.time?.created) }))
    .sort((a, b) => {
      const at = Number.isFinite(a.at)
      const bt = Number.isFinite(b.at)
      if (at && bt && a.at !== b.at) return a.at - b.at
      return a.index - b.index
    })
    .map((entry) => entry.message)
  const recent = limit ? ordered.slice(-limit) : ordered
  const entries = []
  const blocks = []
  for (const message of recent) {
    const role = messageRole(message)
    if (role === "user") {
      // Stored transcript text is always the operator's words. The contract
      // frame that the engine stores with the turn becomes a render flag.
      const { frame, body } = splitUserFrame(messageText(message))
      const text = frame ? body : messageText(message)
      if (!text.trim()) continue
      entries.push({
        role: "user",
        text,
        ...(frame ? { frame: true } : {}),
        sourceID: messageSourceID(message),
        meta: metaFor(message),
      })
      continue
    }
    if (role !== "assistant") continue
    const msgBlocks = []
    const seen = new Set()
    const parts = messageContentParts(message)
    for (let partIndex = 0; partIndex < parts.length; partIndex += 1) {
      const block = normalizePart(parts[partIndex], message, partIndex)
      if (!block) continue
      const key = partKey(block)
      if (seen.has(key)) continue
      seen.add(key)
      msgBlocks.push(block)
      blocks.push(block)
    }
    if (!msgBlocks.length) {
      const text = messageText(message)
      if (text.trim()) {
        const block = { kind: "text", text }
        msgBlocks.push(block)
        blocks.push(block)
      }
    }
    entries.push({
      role: "assistant",
      text: "",
      sourceID: messageSourceID(message),
      meta: metaFor(message),
      blocks: msgBlocks,
    })
  }
  return { entries, blocks }
}

/** True when an engine user message is already visible in local state. */
/**
 * Split a user turn into the operator-contract frame and the operator's words.
 * The frame is exactly what was sent to the engine, so the transcript can show
 * it dimmed above the prompt instead of hiding it.
 */
export function splitUserFrame(text) {
  const s = String(text ?? "")
  const marker = "OPERATOR CONTRACT (authoritative"
  if (!s.startsWith(marker)) return { frame: null, body: s }
  const at = s.indexOf("\n\n")
  if (at < 0) return { frame: s.split("\n"), body: "" }
  return { frame: s.slice(0, at).split("\n"), body: s.slice(at + 2) }
}

export function hasUserMessage(state, message, options = {}) {
  const sourceID = messageSourceID(message)
  const text = messageText(message).trim()
  const list = Array.isArray(state?.messages) ? state.messages : []
  if (typeof options.hasPending === "function" && options.hasPending(text)) return true
  return list.some((entry) => {
    if (entry?.role !== "user") return false
    if (sourceID && entry.sourceID) return entry.sourceID === sourceID
    return String(entry.text ?? "").trim() === text
  })
}

export default {
  messageRole, messageSourceID, messageContentParts, messageText, buildSeedEntries, hasUserMessage, splitUserFrame,
}
