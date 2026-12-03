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
  const recent = limit ? list.slice(-limit) : []
  const entries = []
  const blocks = []
  for (const message of recent) {
    const role = messageRole(message)
    if (role === "user") {
      const text = messageText(message)
      if (!text.trim()) continue
      entries.push({
        role: "user",
        text,
        sourceID: messageSourceID(message),
        meta: metaFor(message),
      })
      continue
    }
    if (role !== "assistant") continue
    const msgBlocks = []
    const seen = new Set()
    for (const part of messageContentParts(message)) {
      const block = normalizePart(part, message)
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
  messageRole, messageSourceID, messageContentParts, messageText, buildSeedEntries, hasUserMessage,
}
