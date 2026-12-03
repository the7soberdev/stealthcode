/**
 * Clipboard bridge for the interactive transcript.
 *
 * The terminal has no browser clipboard API, so selection text travels over
 * OSC 52. This module is pure apart from the one explicit write callback:
 * callers decide whether bytes go to the tty, a test sink, or nowhere.
 */

import fs from "node:fs"
import { formatToolInput, partKey } from "./parts.js"

/** Notice shown at the top of the transcript after a successful copy. */
export const NOTICE_TEXT = "Encrypted to clipboard!"

/** OSC 52 control-word payload, base64-encoded UTF-8 for the clipboard. */
export function osc52(text) {
  const encoded = Buffer.from(String(text ?? ""), "utf8").toString("base64")
  return `\x1b]52;c;${encoded}\x1b\\`
}

/**
 * Write text to the terminal clipboard. A custom `write` sink makes the exact
 * byte sequence testable without a tty; by default fd 1 gets the escape.
 */
export function copyToClipboard(text, write) {
  const sequence = osc52(text)
  if (typeof write === "function") write(sequence)
  else {
    try { fs.writeSync(1, sequence) } catch { process.stdout.write(sequence) }
  }
  return sequence
}

/** Text of one engine message, matching the transcript's own extraction. */
function messageText(message) {
  if (typeof message?.text === "string" && message.text) return message.text
  const raw = message?.content ?? message?.parts ?? message?.text
  if (typeof raw === "string") return raw
  const parts = Array.isArray(raw) ? raw : []
  return parts
    .filter((part) => part && (part.type === "text" || part.type === "input_text" || typeof part.text === "string"))
    .map((part) => String(part.text ?? ""))
    .join("\n")
}

/** Exact copy text of one normalized block, including full tool command/output. */
export function blockText(block) {
  if (!block || typeof block !== "object") return ""
  const kind = String(block.kind ?? "")
  if (kind === "reasoning" || kind === "text") return String(block.text ?? "")
  if (kind === "step-meta") {
    return [block.agent, block.model, block.elapsed, block.tokPerSec].filter(Boolean).join(" · ")
  }
  if (kind === "tool") {
    const name = String(block.name ?? "tool")
    const status = String(block.status ?? "completed")
    const input = formatToolInput(block, 4096)
    const output = String(block.output ?? "")
    return [`${name} (${status})`, input, output].filter(Boolean).join("\n")
  }
  return String(block.text ?? block.output ?? "")
}

/** Units in transcript render order, with the ids widgets.js assigns to rows. */
export function selectableItems(state) {
  const items = []
  const seen = new Set()
  const messages = Array.isArray(state?.messages) ? state.messages : []
  for (let i = 0; i < messages.length; i += 1) {
    const message = messages[i]
    const role = message?.role || message?.type
    if (role === "user") {
      const text = messageText(message)
      if (text.trim()) {
        const id = `user:${i}`
        seen.add(id)
        items.push({ id, kind: "user", text })
      }
    } else if (role === "assistant") {
      const text = messageText(message)
      if (text.trim()) {
        const id = `assistant:${i}`
        seen.add(id)
        items.push({ id, kind: "assistant", text })
      }
    }
    for (const block of Array.isArray(message?.blocks) ? message.blocks : []) {
      const id = `block:${partKey(block)}`
      if (seen.has(id)) continue
      seen.add(id)
      items.push({ id, kind: String(block?.kind ?? "block"), text: blockText(block), block })
    }
  }
  for (const block of Array.isArray(state?.blocks) ? state.blocks : []) {
    const id = `block:${partKey(block)}`
    if (seen.has(id)) continue
    seen.add(id)
    items.push({ id, kind: String(block?.kind ?? "block"), text: blockText(block), block })
  }
  return items
}

/**
 * Exact text of the selected message or block. A selection id may be the
 * widget's qualified id (`user:0`, `block:tool:t1`) or a raw tool/reasoning
 * block id used by keyboard navigation.
 */
export function selectionText(state) {
  const selection = state?.selection
  if (!selection?.id) return ""
  const items = selectableItems(state)
  const wanted = String(selection.id)
  const direct = items.find((item) => item.id === wanted)
    || items.find((item) => item.block && String(item.block.id ?? item.block.key ?? partKey(item.block)) === wanted)
  if (direct) return direct.text
  // Raw block id fallback for blocks that carry no stable part key in rows.
  for (const block of Array.isArray(state?.blocks) ? state.blocks : []) {
    if (String(block?.id ?? block?.key ?? partKey(block)) === wanted) return blockText(block)
  }
  return ""
}

export default { NOTICE_TEXT, osc52, copyToClipboard, selectionText, blockText, selectableItems }
