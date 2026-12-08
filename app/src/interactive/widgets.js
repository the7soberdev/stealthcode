/**
 * Interactive widgets. Every widget renders into a Grid and exposes hitTest()
 * plus handleKey() so the terminal driver can dispatch mouse and keyboard
 * events without knowing widget internals.
 */

import os from "node:os"
import { truncateWithEllipsis } from "./grid.js"
import { OPERATOR_CONTRACT_TAG, CONFIRM_DISABLE_TEXT } from "./operator-contract.js"
import { caretGlyph } from "./motion.js"
import { drawBackdrop } from "./backdrop.js"
import { drawWelcome } from "./wordmark.js"
import {
  filterSlash, renderSlashMenu, slashQueryFromComposer, isSlashDraft,
} from "./slash.js"
import { STEALTHCODE_BADGE, ENGINE_LABEL } from "./badge.js"
import {
  formatToolInput, formatToolOutput, toolOutputColor, formatElapsed,
  TOOL_COLORS, partKey, clip,
} from "./parts.js"
import {
  selectTab, selectMCP, scrollTranscript, insertComposer, backspaceComposer,
  deleteComposer, moveComposerCursor, setComposer, setSlash, toggleStatus,
  thinkingLabel, frameAt, toggleBlock, selectBlock, beginSelection, clearSelection,
} from "./state.js"
import { scrollbarRect } from "./layout.js"
import { NOTICE_TEXT } from "./clipboard.js"
import { splitUserFrame } from "./messages.js"
import { OPERATOR_CONTRACT_LINES } from "./operator-contract.js"
import { THEMES, resolveTheme } from "./theme.js"

/**
 * xterm-256 palette sampled from the reference frame. Grid emits only
 * 38;5;N / 48;5;N (no truecolor), so each measured RGB maps to the nearest
 * xterm index. Updated per frame via resolveTheme(state).
 */
export let C = THEMES.stealthcode

/** Maximum rows one drag motion event may move the viewport. */
export const DRAG_MAX_ROWS = 3
/** Wheel units per emitted line; a SGR wheel tick supplies this many units. */
export const WHEEL_DIVISOR = 3

export function truncate(text, width) {
  return truncateWithEllipsis(text, width)
}

/** Lay out a left and right field with a guaranteed clear gap between them. */
export function splitFields(available, leftLength, rightLength, gap = 2) {
  const g = Math.max(1, Math.trunc(gap))
  const span = Math.max(0, available - g)
  const rightWanted = Math.min(Math.max(0, Math.trunc(rightLength)), Math.floor(span / 2))
  const leftW = Math.min(Math.max(0, Math.trunc(leftLength)), Math.max(0, span - rightWanted))
  const rightW = Math.min(Math.max(0, Math.trunc(rightLength)), Math.max(0, span - leftW))
  return { leftW, rightW, gap: g, start: leftW + g }
}

/**
 * Persistent model identity for the composer strip. `state.model` is set by
 * the launcher to the full model id, optionally followed by ` · variant`.
 * Keep the id verbatim so the operator can read exactly what is active.
 */
export function activeModelLabel(state) {
  return String(state?.model ?? "").trim() || "unknown model"
}

/**
 * Last completed assistant turn's output rate, derived from its token usage
 * and elapsed wall time. `meta.rate` (built by interface.mjs) wins when set;
 * otherwise compute directly from tokens/time so direct renderers still show
 * a live number. Returns the literal `— tok/s` until a turn has data.
 */
export function tokenRateForState(state) {
  const explicit = String(state?.rate ?? "").trim()
  if (explicit) return explicit
  const messages = Array.isArray(state?.messages) ? state.messages : []
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i]
    const role = message?.role || message?.type
    if (role === "user") continue
    const meta = message?.meta || {}
    if (meta.rate) return String(meta.rate)
    const usage = message?.tokens || message?.usage || meta.tokens || meta.usage
    const output = Number(usage?.output)
    if (!Number.isFinite(output) || output <= 0) continue
    const time = message?.time || meta.time || {}
    const created = Number(time.created)
    if (!Number.isFinite(created) || created <= 0) continue
    const completed = Number.isFinite(Number(time.completed)) ? Number(time.completed)
      : (Number.isFinite(Number(time.streamed)) ? Number(time.streamed) : 0)
    const elapsed = completed > created ? completed - created : 0
    if (elapsed <= 0) continue
    return `${(output / (elapsed / 1000)).toFixed(1)} tok/s`
  }
  return "— tok/s"
}

const STATUS_CONNECTED = "Connected"
const STATUS_ERROR = "Error"

/** Clip a server name to a fixed column with three ASCII dots. */
export function clipName(text, width) {
  const s = String(text ?? "")
  const w = Math.trunc(width)
  if (w <= 0) return ""
  if (s.length <= w) return s
  if (w <= 3) return ".".repeat(w)
  return `${s.slice(0, w - 3)}...`
}

export function compactNumber(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return "0"
  return Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(Math.trunc(n))
}

function contains(rect, x, y) {
  return !!rect && x >= rect.x && y >= rect.y && x < rect.x + rect.w && y < rect.y + rect.h
}

/** Split a markdown line into colored segments. */
export function markdownSegments(text) {
  const source = String(text ?? "")
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/\S+|^\s*#+\s.*|^\s*[-*]\s)/g
  const out = []
  let cursor = 0
  let match
  while ((match = pattern.exec(source)) !== null) {
    if (match.index > cursor) out.push({ text: source.slice(cursor, match.index), fg: C.text })
    const token = match[0]
    if (token.startsWith("**")) out.push({ text: token.slice(2, -2), fg: C.heading, bold: true })
    else if (token.startsWith("`")) out.push({ text: token.slice(1, -1), fg: C.code })
    else if (/^https?:/.test(token)) out.push({ text: token, fg: C.link })
    // Headings/bullets use the purple heading tone. The composer left edge is
    // the only accent frame; no bright rule crosses the transcript.
    else out.push({ text: token, fg: C.heading })
    cursor = match.index + token.length
  }
  if (cursor < source.length) out.push({ text: source.slice(cursor), fg: C.text })
  return out.length ? out : [{ text: "", fg: C.text }]
}

const CODE_TOKEN_RE = /(\/\/.*$|#.*$|`[^`]*`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:const|let|var|function|return|if|else|for|while|import|export|from|async|await|class|def|try|catch|throw|new|true|false|null|undefined)\b|\b\d+(?:\.\d+)?\b)/g

/** Highlight one code line using active theme tokens. */
export function highlightCodeLine(line) {
  const source = String(line ?? "")
  const out = []
  let cursor = 0
  CODE_TOKEN_RE.lastIndex = 0
  for (const match of source.matchAll(CODE_TOKEN_RE)) {
    const token = match[0]
    if (match.index > cursor) out.push({ text: source.slice(cursor, match.index), fg: C.text })
    if (token.startsWith("//") || token.startsWith("#")) out.push({ text: token, fg: C.dim })
    else if (token.startsWith('"') || token.startsWith("'") || token.startsWith("`")) out.push({ text: token, fg: C.code })
    else if (/^\d/.test(token)) out.push({ text: token, fg: C.warning })
    else out.push({ text: token, fg: C.heading, bold: true })
    cursor = match.index + token.length
  }
  if (cursor < source.length) out.push({ text: source.slice(cursor), fg: C.text })
  return out.length ? out : [{ text: "", fg: C.text }]
}

/** Render markdown lines with fenced code block syntax highlighting and headings. */
function pushMarkdownLines(rows, text, width, makeRow) {
  let inCode = false
  for (const line of String(text ?? "").split("\n")) {
    if (/^\s*```/.test(line)) {
      inCode = !inCode
      pushWrapped(rows, [{ text: line, fg: C.dim }], width, makeRow)
      continue
    }
    if (inCode) {
      pushWrapped(rows, highlightCodeLine(line), width, makeRow)
    } else if (/^#{1,6}\s/.test(line)) {
      pushWrapped(rows, [{ text: line, fg: C.heading, bold: true }], width, makeRow)
    } else {
      pushWrapped(rows, markdownSegments(line), width, makeRow)
    }
  }
}

/** Word-aware wrap of styled segments, preserving per-segment colors. */
export function wrapSegments(segments, width) {
  const max = Math.max(1, Math.trunc(width))
  const rows = []
  let row = []
  let used = 0
  for (const segment of segments) {
    let rest = String(segment.text ?? "")
    if (!rest) continue
    while (rest.length) {
      const room = max - used
      let take = Math.min(room, rest.length)
      if (take < rest.length) {
        const chunk = rest.slice(0, take)
        const space = chunk.lastIndexOf(" ")
        if (space > 0 && chunk.length - space - 1 < Math.max(2, room / 2)) take = space + 1
      }
      const part = rest.slice(0, take)
      row.push({ text: part, fg: segment.fg ?? C.text, bold: !!segment.bold })
      used += part.length
      rest = rest.slice(part.length)
      if (used >= max || (rest && used === max)) {
        rows.push(row)
        row = []
        used = 0
        rest = rest.replace(/^\s+/, "")
      }
    }
  }
  if (row.length) rows.push(row)
  return rows.length ? rows : [[]]
}

/** Append exactly one blank row between blocks, never a run of two or more. */
export function pushGap(rows) {
  if (rows.length && rows[rows.length - 1].kind !== "gap") rows.push({ kind: "gap" })
}

/** Append wrapped rows; every row after the first carries the ↳ marker flag. */
function pushWrapped(rows, segments, width, makeRow) {
  const wrapped = wrapSegments(segments, Math.max(1, Math.trunc(width)))
  for (let i = 0; i < wrapped.length; i += 1) {
    rows.push(makeRow(wrapped[i], i > 0))
  }
}

function drawSegments(grid, x, y, segments, maxWidth, bg, boldAll = false) {
  let used = 0
  for (const segment of segments) {
    if (used >= maxWidth) break
    const text = segment.text.slice(0, Math.max(0, maxWidth - used))
    grid.drawText(x + used, y, text, segment.fg ?? C.text, bg, boldAll || !!segment.bold)
    used += text.length
  }
  return used
}

/** Selectable tab strip with a "+" tile that creates a new session. */
export class TabBar {
  constructor() {
    this.rect = null
    this.slots = []
    this.plusSlot = null
    // Active-tab close button; UI-only, never changes the engine session.
    this.closeSlot = null
  }

  computeSlots(state) {
    const tabs = state.tabs || []
    const width = this.rect ? this.rect.w : 80
    const available = Math.max(0, width - 4)
    const slots = []
    if (!tabs.length || available < 7) return slots
    const count = Math.min(tabs.length, Math.max(1, Math.floor((available + 1) / 8)))
    const slotW = Math.max(7, Math.min(24, Math.floor((available - (count - 1)) / count)))
    for (let i = 0; i < count; i += 1) {
      const x = i * (slotW + 1)
      if (x + slotW > available) break
      slots.push({ index: i, x, w: slotW, name: tabs[i].name || tabs[i].title || "session" })
    }
    return slots
  }

  render(grid, region, state) {
    this.rect = region
    grid.withClip(region, () => {
      grid.fillRect(region.x, region.y, region.w, region.h, " ", C.text, C.bg)
      this.slots = this.computeSlots(state)
      for (const slot of this.slots) {
        const active = slot.index === state.activeTab
        const tab = (state.tabs || [])[slot.index] || {}
        const prefix = active && state.thinking?.active
          ? `${frameAt(state.thinking.elapsedMs)} `
          : tab.permission ? "! "
            : tab.question ? "? "
              : tab.unread ? "• " : ""
        // Active tab: raised graphite tile with warm brass left rail and bright
        // text. Claude skin drops the tile: borderless tabs, terracotta label
        // and rail, hairline separators.
        const claudeTabs = C.id === "claude-code"
        const fg = active ? (claudeTabs ? (C.warmBright ?? C.warm) : C.text) : C.muted
        const bg = active && !claudeTabs ? C.high : C.bg
        const warm = C.warm ?? C.warning
        const rawLabel = `${tab.pinned ? "* " : ""}${prefix}${slot.name}`
        const closeW = active && slot.w >= 10 ? 4 : 0
        const innerW = Math.max(1, slot.w - 2 - closeW)
        let displayLabel = truncateWithEllipsis(rawLabel, innerW)
        if (state.hoverTab?.index === slot.index && rawLabel.length > innerW && (state.hoverTab.offset || 0) > 0) {
          const loop = `${rawLabel}   ${rawLabel}`
          const off = state.hoverTab.offset % (rawLabel.length + 3)
          displayLabel = loop.slice(off, off + innerW)
        }
        // The whole cell — including its trailing pad — carries the highlight.
        grid.fillRect(region.x + slot.x, region.y, slot.w, 1, " ", fg, bg, active)
        if (active) grid.set(region.x + slot.x, region.y, "▎", warm, bg, true)
        grid.drawText(region.x + slot.x + 1, region.y, displayLabel, fg, bg, active)
        if (active && slot.w >= 10) {
          const closeX = region.x + slot.x + slot.w - 4
          this.closeSlot = { x: closeX, y: region.y, w: 3, h: 1, index: slot.index }
          grid.drawText(closeX, region.y, "[x]", C.muted, bg, false)
        } else if (active) {
          this.closeSlot = null
        }
        if (slot.x + slot.w < region.w - 3) {
          grid.fillRect(region.x + slot.x + slot.w, region.y, 1, 1, "│", C.border, C.bg)
        }
      }
      if (!this.slots.some((slot) => slot.index === state.activeTab)) this.closeSlot = null
      const plusX = region.x + Math.max(0, region.w - 3)
      this.plusSlot = { x: plusX, y: region.y, w: Math.min(3, region.w), h: 1 }
      grid.drawText(plusX, region.y, " + ", C.warm ?? C.warning, C.bg, true)
    })
  }

  hitTest(x, y) {
    const tag = this.contractRect
    if (tag && x >= tag.x && x < tag.x + tag.w && y >= tag.y && y < tag.y + tag.h) {
      return { widget: "operator-contract" }
    }
    if (!contains(this.rect, x, y)) return null
    if (this.closeSlot && contains(this.closeSlot, x, y)) {
      return { widget: "tabClose", index: this.closeSlot.index }
    }
    if (this.plusSlot && contains(this.plusSlot, x, y)) return { widget: "new", index: -1 }
    for (const slot of this.slots) {
      if (x >= this.rect.x + slot.x && x < this.rect.x + slot.x + slot.w) {
        return { widget: "tab", index: slot.index }
      }
    }
    return { widget: "tabBar" }
  }

  handleKey(key, state) {
    if (key === "left" || key === "ctrl+p") return selectTab(state, state.activeTab - 1)
    if (key === "right" || key === "ctrl+n") return selectTab(state, state.activeTab + 1)
    return state
  }
}

function blockIdOf(block) {
  return String(block?.id ?? block?.key ?? partKey(block))
}

/** Stable copy-selection id for one rendered block. */
function blockSelectId(block) {
  return `block:${partKey(block)}`
}

function borderRow(left, right, width, fg, blockId, blockKind, selected, selectId) {
  const inner = Math.max(0, width - 2)
  return {
    kind: "tool-border", blockId, blockKind, selected, selectId,
    segments: [{ text: `${left}${"─".repeat(inner)}${right}`, fg }],
  }
}

function boxedSegments(segments, color, width) {
  const inner = Math.max(0, width - 2)
  const out = [{ text: "│", fg: color }]
  let used = 0
  for (const segment of segments) {
    if (used >= inner) break
    const text = String(segment.text ?? "").slice(0, inner - used)
    if (!text) continue
    out.push({ text, fg: segment.fg ?? C.text, bold: !!segment.bold })
    used += text.length
  }
  if (used < inner) out.push({ text: " ".repeat(inner - used), fg: C.text })
  out.push({ text: "│", fg: color })
  return out
}

function pushReasoningRows(rows, block, width, state) {
  const id = blockIdOf(block)
  const selectId = blockSelectId(block)
  const selected = state.selectedBlockId === id || state.selection?.id === selectId
  const text = String(block.text ?? "")
  // Empty reasoning has nothing to reveal: no header, no clipped preview.
  if (!text.trim()) return
  const lines = text.split(/\r?\n/)
  rows.push({
    kind: "reasoning-head", blockId: id, blockKind: "reasoning", selected, selectId,
    segments: [{ text: `${selected ? "▸ " : "  "}Thinking...`, fg: C.dim, bold: selected }],
  })
  const reasoningCollapsed = state.thinking?.active ? block.expanded === false : block.expanded !== true
  if (reasoningCollapsed) {
    // Collapse is explicit: keep a dim preview and the "... More" affordance.
    const first = lines.find((line) => line.trim()) ?? ""
    rows.push({
      kind: "reasoning", blockId: id, blockKind: "reasoning", selected, selectId,
      segments: [{ text: `${clip(first, Math.max(1, width - 10))} ... More`, fg: C.dim }],
    })
    return
  }
  // Expanded (the default): render every reasoning line, wrapped to width,
  // in dim text inline between messages. No one-line clipping here.
  for (const line of lines) {
    pushWrapped(rows, [{ text: line, fg: C.dim }], width, (segments, continuation) => ({
      kind: "reasoning", blockId: id, blockKind: "reasoning", selected, selectId, segments, continuation,
    }))
  }
}

/**
 * Claude Code tool stream: a `●` status bullet on the call line and `⎿`
 * connectors for the indented input/output lines. No card frame, no
 * `completed in …` footer — the bullet's colour carries the state.
 */
function pushClaudeToolRows(rows, block, width, state) {
  const id = blockIdOf(block)
  const name = String(block.name ?? "tool")
  const status = String(block.status ?? "completed")
  const selectId = blockSelectId(block)
  const selected = state.selectedBlockId === id || state.selection?.id === selectId
  const collapsed = block.collapsed === true
  const liveElapsed = status === "running" && block.startedAt
    ? Math.max(0, Date.now() - Number(block.startedAt))
    : (Number(block.elapsed) || 0)
  const bulletColor = status === "error" ? C.error
    : status === "running" ? (C.warmBright ?? C.warm ?? C.warning)
      : C.success
  // Claude's bullet is steady; it reads as "live" by alternating ● / ◉.
  const bullet = status === "running"
    ? (Math.floor(liveElapsed / 400) % 2 === 0 ? "●" : "◉")
    : "●"
  const head = truncate(`${selected ? "▸ " : "  "}${bullet} ${name}`, width)
  rows.push({
    kind: "tool-head", blockId: id, blockKind: "tool", selected, selectId,
    segments: [
      { text: head.slice(0, 2), fg: C.dim, bold: selected },
      { text: head.slice(2, 3), fg: bulletColor, bold: selected },
      { text: head.slice(3), fg: C.text, bold: selected },
    ],
  })
  if (collapsed) return

  const indent = "    ⎿ "
  const bodyWidth = Math.max(1, width - indent.length - 2)
  const inputLine = formatToolInput(block, bodyWidth)
  pushWrapped(rows, [{ text: inputLine, fg: C.muted }], bodyWidth,
    (segments, continuation) => ({
      kind: "tool-body", blockId: id, blockKind: "tool", selected, selectId, continuation,
      segments: [{ text: continuation ? "      " : indent, fg: C.dim }, ...segments],
    }))

  const oldStr = block.input?.oldString ?? block.input?.old_string
  const newStr = block.input?.newString ?? block.input?.new_string
  if ((name === "edit" || name === "patch") && (typeof oldStr === "string" || typeof newStr === "string")) {
    const delLines = String(oldStr ?? "").split(/\r?\n/).slice(0, 4)
    const addLines = String(newStr ?? "").split(/\r?\n/).slice(0, 4)
    for (const l of delLines) {
      if (!l && delLines.length === 1) continue
      pushWrapped(rows, [{ text: `- ${l}`, fg: C.diffDel ?? C.error }], Math.max(1, width - 8),
        (segments, continuation) => ({
          kind: "tool-diff-del", blockId: id, blockKind: "tool", selected, selectId, continuation,
          segments: [{ text: "      ", fg: C.dim }, ...segments],
        }))
    }
    for (const l of addLines) {
      if (!l && addLines.length === 1) continue
      pushWrapped(rows, [{ text: `+ ${l}`, fg: C.diffAdd ?? C.success }], Math.max(1, width - 8),
        (segments, continuation) => ({
          kind: "tool-diff-add", blockId: id, blockKind: "tool", selected, selectId, continuation,
          segments: [{ text: "      ", fg: C.dim }, ...segments],
        }))
    }
  }

  const outLines = String(block.output ?? "")
    .split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 3)
  if (outLines.length) {
    outLines[0] = formatToolOutput(block, bodyWidth)
    const outFg = toolOutputColor(block)
    for (const line of outLines) {
      pushWrapped(rows, [{ text: line, fg: outFg }], bodyWidth,
        (segments, continuation) => ({
          kind: "tool-output", blockId: id, blockKind: "tool", selected, selectId, continuation,
          segments: [{ text: continuation ? "      " : indent, fg: C.dim }, ...segments],
        }))
    }
  }
}

function pushToolRows(rows, block, width, state) {
  if (C.id === "claude-code") return pushClaudeToolRows(rows, block, width, state)
  const id = blockIdOf(block)
  const name = String(block.name ?? "tool")
  const status = String(block.status ?? "completed")
  const selectId = blockSelectId(block)
  const selected = state.selectedBlockId === id || state.selection?.id === selectId
  const collapsed = block.collapsed === true
  const liveElapsed = status === "running" && block.startedAt
    ? Math.max(0, Date.now() - Number(block.startedAt))
    : (Number(block.elapsed) || 0)
  const color = status === "error" ? TOOL_COLORS.error
    : status === "running" ? TOOL_COLORS.running
      : (TOOL_COLORS[name] ?? TOOL_COLORS.default)
  const marker = status === "running" ? frameAt(liveElapsed)
    : status === "error" ? "✗"
      : name === "edit" || name === "patch" ? "◐"
        : name === "shell" ? "●" : "◆"

  // Only the single status glyph carries the tool tone. The card frame and
  // its label use neutral colors so no bright blue rule escapes the composer.
  const head = truncate(`${selected ? "▸ " : "  "}${marker} ${name}${collapsed ? " (collapsed)" : ""}`, width)
  rows.push({
    kind: "tool-head", blockId: id, blockKind: "tool", selected, selectId,
    segments: [
      { text: head.slice(0, 2), fg: C.dim, bold: selected },
      { text: head.slice(2, 3), fg: color, bold: selected },
      { text: head.slice(3), fg: C.text, bold: selected },
    ],
  })
  if (collapsed) return

  rows.push(borderRow("┌", "┐", width, C.border, id, "tool", selected))
  const inputLine = formatToolInput(block, Math.max(1, width - 3))
  pushWrapped(rows, [{ text: inputLine, fg: C.code }], Math.max(1, width - 3),
    (segments, continuation) => ({
      kind: "tool-body", blockId: id, blockKind: "tool", selected, selectId, continuation,
      segments: boxedSegments([{ text: " ", fg: C.text }, ...segments], C.border, width),
    }))

  if (!collapsed) {
    const oldStr = block.input?.oldString ?? block.input?.old_string
    const newStr = block.input?.newString ?? block.input?.new_string
    if ((name === "edit" || name === "patch") && (typeof oldStr === "string" || typeof newStr === "string")) {
      const delLines = String(oldStr ?? "").split(/\r?\n/).slice(0, 4)
      const addLines = String(newStr ?? "").split(/\r?\n/).slice(0, 4)
      for (const l of delLines) {
        if (!l && delLines.length === 1) continue
        pushWrapped(rows, [{ text: `- ${l}`, fg: C.diffDel ?? C.error }], Math.max(1, width - 3),
          (segments, continuation) => ({
            kind: "tool-diff-del", blockId: id, blockKind: "tool", selected, selectId, continuation,
            segments: boxedSegments([{ text: " ", fg: C.text }, ...segments], C.border, width),
          }))
      }
      for (const l of addLines) {
        if (!l && addLines.length === 1) continue
        pushWrapped(rows, [{ text: `+ ${l}`, fg: C.diffAdd ?? C.success }], Math.max(1, width - 3),
          (segments, continuation) => ({
            kind: "tool-diff-add", blockId: id, blockKind: "tool", selected, selectId, continuation,
            segments: boxedSegments([{ text: " ", fg: C.text }, ...segments], C.border, width),
          }))
      }
    }
    const outLines = String(block.output ?? "")
      .split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 3)
    if (outLines.length) {
      outLines[0] = formatToolOutput(block, Math.max(1, width - 3))
      const outFg = toolOutputColor(block)
      for (const line of outLines) {
        pushWrapped(rows, [{ text: line, fg: outFg }], Math.max(1, width - 3),
          (segments, continuation) => ({
            kind: "tool-output", blockId: id, blockKind: "tool", selected, selectId, continuation,
            segments: boxedSegments([{ text: " ", fg: C.text }, ...segments], C.border, width),
          }))
      }
    }
  }

  const label = status === "running" ? "running" : status === "error" ? "failed" : "completed"
  rows.push({
    kind: "tool-foot", blockId: id, blockKind: "tool", selected, selectId,
    segments: boxedSegments([
      { text: " ", fg: C.text },
      {
        text: `${label} in ${formatElapsed(liveElapsed)}`,
        fg: status === "error" ? TOOL_COLORS.error : status === "running" ? TOOL_COLORS.running : C.dim,
      },
    ], C.border, width),
  })
  rows.push(borderRow("└", "┘", width, C.border, id, "tool", selected))
}

function pushBlockRows(rows, block, width, state) {
  if (!block || typeof block !== "object") return
  const before = rows.length
  if (block.kind === "reasoning") pushReasoningRows(rows, block, width, state)
  else if (block.kind === "tool") pushToolRows(rows, block, width, state)
  else if (block.kind === "step-meta") {
    const bits = [block.agent, block.model, block.elapsed, block.tokPerSec].filter(Boolean)
    rows.push({ kind: "meta", segments: [{ text: bits.join(" · "), fg: C.text }] })
  } else if (block.kind === "text") {
    pushMarkdownLines(rows, block.text, width, (segments, continuation) => ({
      kind: "assistant", segments, continuation,
    }))
  }
  const selectId = blockSelectId(block)
  for (let i = before; i < rows.length; i += 1) rows[i].selectId = selectId
  pushGap(rows)
}

/**
 * Keyboard/click selection order: tool and reasoning cards first (so `r` keeps
 * toggling real blocks), then user prompts, assistant prose and text blocks.
 */
function selectableEntries(state) {
  const entries = []
  const add = (block) => {
    if (!block || (block.kind !== "tool" && block.kind !== "reasoning")) return
    const blockId = blockIdOf(block)
    if (!entries.some((entry) => entry.blockId === blockId)) {
      entries.push({ blockId, selectionId: blockSelectId(block) })
    }
  }
  const messages = Array.isArray(state.messages) ? state.messages : []
  for (const message of messages) for (const block of message.blocks || []) add(block)
  for (const block of state.blocks || []) add(block)
  for (let i = 0; i < messages.length; i += 1) {
    const role = messages[i].role || messages[i].type
    if (role === "user" && String(messages[i].text ?? "").trim()) {
      entries.push({ blockId: null, selectionId: `user:${i}` })
    } else if (role !== "user" && String(messages[i].text ?? "").trim()) {
      entries.push({ blockId: null, selectionId: `assistant:${i}` })
    }
  }
  for (const block of state.blocks || []) {
    if (block?.kind === "text" && String(block.text ?? "").trim()) {
      entries.push({ blockId: null, selectionId: blockSelectId(block) })
    }
  }
  return entries
}

/** Scrollable message stream with user boxes, prose, reasoning and tool cards. */
export class Transcript {
  constructor() {
    this.rect = null
    this.maxScroll = 0
    this.rows = []
    this.blockRows = new Map()
    this.lastScroll = 0
    this.scrollbar = null
    this.thumb = { start: 0, size: 1, span: 0, total: 0, viewport: 1 }
    this.drag = null
    this.wheelRemainder = 0
    this.bannerRows = 0
  }

  /** Thumb geometry from the last paint, used by drag maths and tests. */
  thumbGeometry() {
    return { ...this.thumb }
  }

  buildRows(state, contentWidth) {
    const rows = []
    const messages = Array.isArray(state.messages) ? state.messages : []
    if (!messages.length && !(state.blocks || []).length && C.id !== "claude-code") {
      rows.push({ kind: "placeholder", segments: [{ text: "[no messages in this session]", fg: C.dim }] })
    }
    for (let messageIndex = 0; messageIndex < messages.length; messageIndex += 1) {
      const message = messages[messageIndex]
      if (message.role === "user") {
        const selectId = `user:${messageIndex}`
        const split = splitUserFrame(message.text)
        const frame = split.frame ?? (message.frame ? OPERATOR_CONTRACT_LINES : null)
        const body = split.frame ? split.body : message.text
        if (frame?.length) {
          // The frame is literally part of the sent turn: show it dimmed,
          // immediately, above the operator's own words.
          for (const line of frame) {
            pushWrapped(rows, [{ text: line, fg: C.dim }], Math.max(1, contentWidth - 2),
              (segments, continuation) => ({ kind: "frame", segments, continuation, selectId }))
          }
        }
        rows.push({ kind: "user", segments: [], selectId })
        pushWrapped(rows, markdownSegments(body), Math.max(1, contentWidth - 2),
          (segments, continuation) => ({ kind: "user", segments, continuation, selectId }))
        pushGap(rows)
      } else {
        const meta = message.meta || {}
        const bits = [state.agent, state.permissionMode || "ask", meta.model || state.model, meta.duration, meta.rate].filter(Boolean)
        rows.push({
          kind: "meta",
          segments: [
            { text: "── ", fg: C.border },
            { text: bits.join(" · "), fg: C.text },
          ],
        })
        const selectId = `assistant:${messageIndex}`
        pushMarkdownLines(rows, message.text, contentWidth,
          (segments, continuation) => ({ kind: "assistant", segments, continuation, selectId }))
        pushGap(rows)
        for (const block of message.blocks || []) pushBlockRows(rows, block, contentWidth, state)
      }
    }
    for (const block of state.blocks || []) pushBlockRows(rows, block, contentWidth, state)
    const queued = Array.isArray(state.queued) ? state.queued : []
    const kinds = Array.isArray(state.queuedKinds) ? state.queuedKinds : []
    for (let qi = 0; qi < queued.length; qi += 1) {
      const qText = kinds[qi] === "ask" ? `[ASK] ${queued[qi] ?? ""}` : String(queued[qi] ?? "")
      const selectId = `queued:${qi}`
      pushWrapped(rows, [
        { text: `[QUEUED #${qi + 1}] `, fg: C.warning, bold: true },
        { text: qText, fg: C.text },
      ], Math.max(1, contentWidth - 2), (segments, continuation) => ({
        kind: "queued", segments, continuation, selectId,
      }))
    }
    while (rows.length && rows[rows.length - 1].kind === "gap") rows.pop()
    if (state.thinking && state.thinking.active) {
      rows.push({ kind: "thinking", segments: [{ text: thinkingLabel(state.thinking), fg: C.warm ?? C.warning }] })
    }
    return rows
  }

  render(grid, region, state) {
    this.rect = region
    this.scrollbar = scrollbarRect(region)
    const hasScrollbar = !!this.scrollbar && region.w >= 10
    const contentW = Math.max(1, region.w - 2 - (hasScrollbar ? 1 : 0))
    // A floating one-row banner carries the copy notice at the very top of
    // the transcript, never over the status strip or the composer.
    this.bannerRows = String(state.notice ?? "") === NOTICE_TEXT ? 1 : 0
    const viewport = Math.max(1, region.h - this.bannerRows)
    // Under kitty the real PNG is placed behind this region, so cells stay at
    // the default (transparent) background. Non-kitty terminals keep the
    // deterministic ANSI watermark and its dim opaque surface. The Claude skin
    // owns a corner block wordmark instead, so it never paints a backdrop.
    const native = state.nativeBackdrop === true && C.id !== "claude-code"
    grid.withClip(region, () => {
      grid.fillRect(region.x, region.y, region.w, region.h, " ", C.text, C.bg)
      if (!native && C.id !== "claude-code" && state.backdrop !== false) drawBackdrop(grid, region)
      const rows = this.buildRows(state, contentW)
      this.rows = rows
      this.blockRows = new Map()
      rows.forEach((row, index) => {
        if (row.blockId && !this.blockRows.has(row.blockId)) this.blockRows.set(row.blockId, index)
      })
      this.maxScroll = Math.max(0, rows.length - viewport)
      const scroll = Math.max(0, Math.trunc(state.scroll || 0))
      // scroll 0 follows the tail; positive values walk back toward older rows.
      const start = scroll === 0 || this.maxScroll === 0
        ? this.maxScroll
        : Math.max(0, this.maxScroll - Math.min(this.maxScroll, scroll))
      this.lastScroll = start
      const visible = rows.slice(start, start + viewport)
      for (let i = 0; i < visible.length; i += 1) {
        const row = visible[i]
        const y = region.y + this.bannerRows + i
        const selected = !!row.selected || (!!row.selectId && state.selection?.id === row.selectId)
        if (row.kind === "frame") {
          const bg = selected ? C.high : (native ? null : C.bg)
          if (selected) grid.fillRect(region.x, y, contentW + 1, 1, " ", C.text, bg)
          grid.drawWrapped(region.x + 3, y, Math.max(0, contentW - 3), row.segments || [],
            { fg: C.dim, bg })
        } else if (row.kind === "user" && C.id === "claude-code") {
          // Claude Code prompt echo: `> text`, no filled slab, terracotta caret.
          const bg = selected ? C.high : (native ? null : C.bg)
          if (selected) grid.fillRect(region.x, y, contentW, 1, " ", C.text, bg)
          const textX = region.x + 3
          if (!row.continuation) grid.set(region.x + 1, y, ">", C.warm ?? C.warning, bg, true)
          grid.drawWrapped(textX, y, Math.max(0, contentW - 3), row.segments || [],
            { fg: C.text, bg })
        } else if (row.kind === "user") {
          const bg = selected ? C.max : C.high
          grid.fillRect(region.x + 1, y, contentW, 1, " ", C.text, bg)
          const textX = region.x + 2
          if (row.continuation) grid.set(textX - 1, y, "↳", C.dim, bg)
          else {
            grid.set(region.x, y, "│", C.warm ?? C.warning, bg, true)
            grid.set(textX - 1, y, ">", C.warm ?? C.warning, bg, true)
          }
          grid.drawWrapped(textX, y, Math.max(0, contentW - 2), row.segments || [],
            { fg: C.text, bg })
        } else {
          const bg = selected ? C.high : (native ? null : C.bg)
          if (selected) grid.fillRect(region.x, y, contentW + 1, 1, " ", C.text, bg)
          const textX = region.x + 1
          if (row.continuation) grid.set(textX - 1, y, "↳", C.dim, bg)
          grid.drawWrapped(textX, y, contentW, row.segments || [], { fg: C.text, bg })
        }
      }
      if (this.bannerRows) {
        const width = Math.max(1, region.w - (hasScrollbar ? 1 : 0))
        grid.fillRect(region.x, region.y, width, 1, " ", C.text, C.high)
        grid.drawText(region.x + 1, region.y, truncate(NOTICE_TEXT, Math.max(0, width - 2)),
          C.text, C.high, true)
      }
      const total = Math.max(1, rows.length)
      const thumbSize = Math.max(1, Math.round((viewport / total) * viewport))
      const trackSpan = Math.max(0, viewport - thumbSize)
      const thumbStart = this.maxScroll > 0
        ? Math.min(trackSpan, Math.round((start / total) * viewport))
        : 0
      this.thumb = {
        start: thumbStart, size: thumbSize, span: trackSpan,
        total, viewport, maxScroll: this.maxScroll,
      }
      this.jumpLatestRect = null
      const warm = C.warm ?? C.warning
      if (hasScrollbar && this.maxScroll > 0) {
        const trackX = this.scrollbar.x
        const trackBg = native ? null : C.bg
        grid.fillRect(trackX, region.y, 1, region.h, "·", C.border, trackBg)
        grid.fillRect(trackX, region.y + thumbStart, 1, thumbSize, "█", warm, trackBg)
      }
      if (hasScrollbar && region.h >= 2) {
        const trackX = this.scrollbar.x
        const btnY = region.y + region.h - 1
        if (scroll > 0 && contentW >= 14) {
          const pill = " ↓ latest "
          const pillX = Math.max(region.x + 1, trackX - pill.length)
          grid.drawText(pillX, btnY, pill, C.bg, warm, true)
          grid.drawText(trackX, btnY, "↓", warm, native ? null : C.high, true)
          this.jumpLatestRect = { x: pillX, y: btnY, w: pill.length + 1, h: 1 }
        } else {
          grid.drawText(trackX, btnY, "↓", scroll > 0 ? warm : C.dim, native ? null : C.bg, scroll > 0)
          this.jumpLatestRect = { x: trackX, y: btnY, w: 1, h: 1 }
        }
      }
    })
  }

  hitTest(x, y) {
    const tag = this.contractRect
    if (tag && x >= tag.x && x < tag.x + tag.w && y >= tag.y && y < tag.y + tag.h) {
      return { widget: "operator-contract" }
    }
    if (!contains(this.rect, x, y)) return null
    if (this.jumpLatestRect && contains(this.jumpLatestRect, x, y)) {
      return { widget: "transcript", jumpLatest: true }
    }
    if (this.scrollbar && x === this.scrollbar.x) {
      return { widget: "transcript", scrollbar: true }
    }
    const row = this.rows[y - this.rect.y - this.bannerRows + this.lastScroll]
    if (row?.selectId || row?.blockId) {
      return {
        widget: "transcript",
        blockId: row.blockId,
        blockKind: row.blockKind,
        selectId: row.selectId || null,
      }
    }
    return { widget: "transcript", scrollbar: false }
  }

  /** Begin a track/thumb drag; returns the first capped step in rows. */
  beginDrag(y, scroll = this.lastScroll) {
    const g = this.thumbGeometry()
    const local = Math.max(0, Math.min(g.viewport - 1, y - (this.rect?.y ?? 0)))
    const onThumb = local >= g.start && local < g.start + g.size
    const grab = onThumb ? local - g.start : Math.floor(g.size / 2)
    const current = Math.max(0, Math.min(g.maxScroll, Math.trunc(scroll) || 0))
    this.drag = { grab, current, span: g.span, total: g.total, viewport: g.viewport }
    if (onThumb) return 0
    return this.dragTo(y)
  }

  /** Move the thumb toward `y`, capped at DRAG_MAX_ROWS per event. */
  dragTo(y) {
    if (!this.drag) return 0
    const local = y - (this.rect?.y ?? 0) - this.drag.grab
    const target = Math.max(0, Math.min(this.drag.span, local))
    const desired = this.drag.span > 0
      ? Math.round((target / this.drag.viewport) * this.drag.total)
      : 0
    const wanted = Math.max(0, Math.min(this.thumb.maxScroll, this.thumb.maxScroll - desired))
    let delta = wanted - this.drag.current
    delta = Math.max(-DRAG_MAX_ROWS, Math.min(DRAG_MAX_ROWS, delta))
    if (!delta) return 0
    this.drag.current += delta
    return delta
  }

  /** Finish a drag; safe to call repeatedly. */
  endDrag() {
    this.drag = null
  }

  /** Accumulate wheel units and emit at most a few whole lines per event. */
  wheel(delta) {
    const units = Number(delta)
    if (!Number.isFinite(units)) return 0
    this.wheelRemainder += units
    const whole = Math.trunc(this.wheelRemainder / WHEEL_DIVISOR)
    if (!whole) return 0
    this.wheelRemainder -= whole * WHEEL_DIVISOR
    return Math.max(-DRAG_MAX_ROWS, Math.min(DRAG_MAX_ROWS, whole))
  }

  handleKey(key, state) {
    if (key === "r" || key === "enter" || key === " ") {
      return state.selectedBlockId ? toggleBlock(state, state.selectedBlockId) : state
    }
    if (key === "escape") return clearSelection(selectBlock(state, null))
    if (key === "up" || key === "down") {
      const entries = selectableEntries(state)
      if (entries.length) {
        const currentId = state.selection?.id || state.selectedBlockId
        let at = currentId
          ? entries.findIndex((entry) => entry.selectionId === currentId || entry.blockId === currentId)
          : -1
        if (at < 0) at = key === "down" ? -1 : entries.length
        const next = key === "down"
          ? Math.min(entries.length - 1, at + 1)
          : Math.max(0, at - 1)
        const entry = entries[next]
        let selected = selectBlock(state, entry.blockId || null)
        selected = beginSelection(selected, entry.selectionId)
        return selected
      }
      return scrollTranscript(state, key === "up" ? 1 : -1, this.maxScroll)
    }
    if (key === "pageup") return scrollTranscript(state, Math.max(1, this.rect?.h - 1 || 10), this.maxScroll)
    if (key === "pagedown") return scrollTranscript(state, -Math.max(1, this.rect?.h - 1 || 10), this.maxScroll)
    return state
  }
}

/** Context meter and selectable MCP server rows. */
export class MCPPanel {
  constructor() {
    this.rect = null
    this.rowStart = 0
    this.visibleRows = 0
    // Section close buttons are pure UI state; they never touch session state.
    this.closed = { context: false, mcp: false }
    this.closeRects = { context: null, mcp: null }
  }

  render(grid, region, state) {
    this.rect = region
    grid.withClip(region, () => {
      // The panel surface is the lighter #15141b, not the transcript's #0f0f0f.
      grid.fillRect(region.x, region.y, region.w, region.h, " ", C.text, C.raised)
      const inner = region.x + 1
      const width = Math.max(0, region.w - 2)
      const title = state.panelTitle || "Session review"
      const warm = C.warm ?? C.warning
      // Header, engraved divider, context gauge, section label, MCP rows.
      grid.drawText(inner, region.y, truncate(title, width), C.text, C.raised, true)
      grid.drawText(inner, region.y + 1, "─".repeat(width), C.border, C.raised)
      const closeX = region.x + region.w - 4
      const paintClose = (y, section) => {
        const label = this.closed[section] ? "[+]" : "[x]"
        this.closeRects[section] = { x: closeX, y, w: 3, h: 1 }
        grid.drawText(closeX, y, label, C.muted, C.raised, false)
      }
      grid.drawText(inner, region.y + 2, "Context", warm, C.raised, true)
      paintClose(region.y + 2, "context")
      if (!this.closed.context) {
        const pct = Math.max(0, Math.min(100, Math.round(state.context.percent || 0)))
        const filled = Math.round((pct / 100) * 8)
        const meter = `${"█".repeat(filled)}${"░".repeat(8 - filled)}`
        grid.drawText(inner, region.y + 3, truncate(`${compactNumber(state.context.tokens)} tokens`, width), C.text, C.raised)
        grid.drawText(inner, region.y + 4, truncate(`${meter} ${pct}% used`, width), pct >= 80 ? C.error : C.muted, C.raised)
      }
      grid.drawText(inner, region.y + 6, `${this.closed.mcp ? "▶" : "▼"} MCP`, warm, C.raised, true)
      paintClose(region.y + 6, "mcp")
      this.rowStart = region.y + 7
      this.visibleRows = Math.max(0, region.y + region.h - this.rowStart)
      if (this.closed.mcp) return
      const statusWidth = Math.max(STATUS_CONNECTED.length, STATUS_ERROR.length)
      const statusX = region.x + region.w - 1 - statusWidth
      const nameX = inner + 2
      const nameWidth = Math.max(0, statusX - nameX - 2)
      for (let i = 0; i < this.visibleRows && i < state.mcp.length; i += 1) {
        const row = state.mcp[i]
        const y = this.rowStart + i
        const active = i === state.selectedMCP
        grid.fillRect(region.x, y, region.w, 1, " ", C.text, active ? C.high : C.raised, active)
        grid.drawText(inner, y, "●", row.status === "error" ? C.error : C.success,
          active ? C.high : C.raised, active)
        if (nameWidth > 0) {
          grid.drawText(nameX, y, clipName(row.name, nameWidth), active ? C.text : C.muted,
            active ? C.high : C.raised, active)
        }
        const statusText = row.status === "error" ? STATUS_ERROR : STATUS_CONNECTED
        const textX = statusX + (statusWidth - statusText.length)
        grid.drawText(textX, y, statusText, row.status === "error" ? C.error : C.dim,
          active ? C.high : C.raised)
      }
    })
  }

  sectionHitTest(x, y) {
    for (const [section, rect] of Object.entries(this.closeRects)) {
      if (!rect) continue
      if (x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h) {
        return { widget: "sectionClose", section }
      }
    }
    return null
  }

  toggleSection(section) {
    if (section === "context" || section === "mcp") this.closed[section] = !this.closed[section]
  }

  hitTest(x, y) {
    const close = this.sectionHitTest(x, y)
    if (close) return close
    if (!contains(this.rect, x, y)) return null
    const index = y - this.rowStart
    if (index >= 0 && index < this.visibleRows) return { widget: "mcp", index }
    return { widget: "mcp", index: -1 }
  }

  handleKey(key, state) {
    if (key === "up") return selectMCP(state, state.selectedMCP - 1)
    if (key === "down") return selectMCP(state, state.selectedMCP + 1)
    return state
  }
}

/**
 * Word-aware wrap that preserves every source character. Each row records the
 * absolute text offsets it covers, so a caret anywhere in the draft maps to a
 * single (row, col) cell and arrow keys stay on the visible text.
 */
export function wrapComposerText(text, width) {
  const max = Math.max(1, Math.trunc(width) || 1)
  const rows = []
  const lines = String(text ?? "").split("\n")
  let base = 0
  for (let li = 0; li < lines.length; li += 1) {
    const line = lines[li]
    if (!line.length) {
      rows.push({ start: base, end: base, text: "" })
    } else {
      let start = 0
      while (start < line.length) {
        let end = Math.min(start + max, line.length)
        if (end < line.length) {
          // Break on the last space that still leaves a reasonably full row.
          const space = line.slice(start, end).lastIndexOf(" ")
          if (space >= Math.floor(max / 2)) end = start + space + 1
        }
        rows.push({ start: base + start, end: base + end, text: line.slice(start, end) })
        start = end
      }
      // When the whole draft ends on a full wrapped row, add one empty row so
      // the caret after the last character starts a new row instead of
      // painting over that character. A following line already supplies that
      // row, so this must not apply mid-draft.
      const lastRow = rows[rows.length - 1]
      if (li === lines.length - 1 && lastRow
          && lastRow.text.length === max && lastRow.end === base + line.length) {
        rows.push({ start: base + line.length, end: base + line.length, text: "" })
      }
    }
    base += line.length + 1 // the consumed newline
  }
  return rows
}

/** Map a text offset to a wrapped row and column. */
export function composerCaretCell(rows, offset) {
  const at = Math.max(0, Math.trunc(offset) || 0)
  const last = rows.length - 1
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]
    if (at < row.start) continue
    if (at < row.end) return { row: i, col: at - row.start }
    if (at === row.end) {
      const next = rows[i + 1]
      // End of a soft-wrapped row is the start of the next row; end of a
      // hard line (next row starts after the newline) stays on this row.
      if (!next || next.start > row.end) return { row: i, col: at - row.start }
    }
  }
  return { row: Math.max(0, last), col: last >= 0 ? rows[last].text.length : 0 }
}

/** Editable, word-wrapped prompt box with a visible caret and scroll offset. */
export class Composer {
  constructor() {
    this.rect = null
    this.scroll = 0
    this.wrapRows = []
    this.visibleRows = 1
    this.cursorRow = 0
    this.cursorCol = 0
    this.overflow = 0
    this.innerWidth = 1
    this.lastText = null
    this.lastCursor = -1
  }

  /** True when the wrapped draft needs more rows than the box can show. */
  hasOverflow() {
    return this.wrapRows.length > this.visibleRows
  }

  /** Remember the measurements from the last paint for the key handlers. */
  measure(region) {
    // Claude skin: rounded box, `│ > text │`, so two border columns and the
    // two-cell `> ` prompt come out of the usable width, and the last row is
    // the bottom border rather than a hint row.
    const claude = C.id === "claude-code"
    const room = Math.max(1, (region?.w ?? 80) - (claude ? 5 : 2))
    const hintY = (region?.y ?? 0) + (region?.h ?? 3) - 1
    this.innerWidth = room
    this.visibleRows = Math.max(1, hintY - (region?.y ?? 0) - (claude ? 1 : 0))
    const maxScroll = Math.max(0, this.wrapRows.length - this.visibleRows)
    this.scroll = Math.max(0, Math.min(maxScroll, Math.trunc(this.scroll) || 0))
    return { pad: (region?.x ?? 0) + 1, room, hintY }
  }

  render(grid, region, state) {
    this.rect = region
    const text = String(state.composer ?? "")
    const caret = Math.max(0, Math.min(text.length, Math.trunc(state.cursor ?? text.length)))
    const claude = C.id === "claude-code"
    this.wrapRows = wrapComposerText(text, Math.max(1, (region?.w ?? 80) - (claude ? 5 : 2)))
    const { pad, room, hintY } = this.measure(region)
    const cell = composerCaretCell(this.wrapRows, caret)
    this.cursorRow = cell.row
    this.cursorCol = cell.col
    // Typing and caret moves follow the caret; PgUp/PgDn keep the offset.
    if (text !== this.lastText || caret !== this.lastCursor) {
      const maxScroll = Math.max(0, this.wrapRows.length - this.visibleRows)
      this.scroll = Math.min(maxScroll, Math.max(0, cell.row - this.visibleRows + 1))
    }
    this.lastText = text
    this.lastCursor = caret
    this.overflow = Math.max(0, this.wrapRows.length - this.visibleRows)

    if (claude) {
      this.renderClaudeBox(grid, region, state, text, cell)
      return
    }
    grid.withClip(region, () => {
      grid.fillRect(region.x, region.y, region.w, region.h, " ", C.text, C.raised)
      for (let y = region.y; y < region.y + region.h; y += 1) {
        grid.set(region.x, y, "│", C.accent, C.raised, true)
      }
      // Every wrapped row that fits is painted inside the box; nothing is
      // allowed to run past its right edge or into the metadata strip.
      for (let i = 0; i < this.visibleRows && i + this.scroll < this.wrapRows.length; i += 1) {
        const row = this.wrapRows[i + this.scroll]
        grid.drawText(pad, region.y + i, row.text, C.text, C.raised)
      }
      const caretY = region.y + cell.row - this.scroll
      if (caretY >= region.y && caretY < hintY) {
        grid.set(pad + Math.min(cell.col, room - 1), caretY, caretGlyph(), C.accent, C.raised, true)
      }
      const modeTag = state.shellMode ? "SHELL !" : "INPUT"
      const left = `${modeTag} · enter send · / commands · q quit`
      const right = this.overflow > 0 ? `↑ ${this.overflow} more` : "ctrl+p commands"
      const fields = splitFields(room, left.length, right.length, 2)
      grid.drawText(pad, hintY, truncateWithEllipsis(left, fields.leftW), state.shellMode ? C.warning : C.dim, C.raised)
      if (right) {
        grid.drawText(pad + fields.start, hintY,
          truncateWithEllipsis(right, fields.rightW), C.dim, C.raised)
      }
    })
  }

  /**
   * Claude Code prompt: a single rounded box, `│ > text │`, no filled slab.
   * The border is the quiet #4A4945 hairline; the `>` prompt and caret carry
   * the terracotta accent.
   */
  renderClaudeBox(grid, region, state, text, cell) {
    const x = region.x
    const y = region.y
    const w = Math.max(4, region.w)
    const h = Math.max(3, region.h)
    const contentTop = y + 1
    const contentBottom = y + h - 2
    const room = Math.max(1, w - 5)
    const pad = x + 4
    const accent = state.shellMode ? C.warning : (C.warmBright ?? C.warm ?? C.warning)
    const frame = C.inputBorder ?? C.border
    grid.withClip(region, () => {
      grid.fillRect(x, y, w, h, " ", C.text, C.bg)
      grid.set(x, y, "╭", frame, C.bg)
      grid.set(x + w - 1, y, "╮", frame, C.bg)
      grid.set(x, y + h - 1, "╰", frame, C.bg)
      grid.set(x + w - 1, y + h - 1, "╯", frame, C.bg)
      for (let cx = x + 1; cx < x + w - 1; cx += 1) {
        grid.set(cx, y, "─", frame, C.bg)
        grid.set(cx, y + h - 1, "─", frame, C.bg)
      }
      for (let cy = contentTop; cy <= contentBottom; cy += 1) {
        grid.set(x, cy, "│", frame, C.bg)
        grid.set(x + w - 1, cy, "│", frame, C.bg)
      }
      grid.set(x + 2, contentTop, ">", accent, C.bg, true)
      for (let i = 0; i < this.visibleRows && i + this.scroll < this.wrapRows.length; i += 1) {
        const row = this.wrapRows[i + this.scroll]
        grid.drawText(pad, contentTop + i, truncateWithEllipsis(row.text, room), C.text, C.bg)
      }
      const caretY = contentTop + cell.row - this.scroll
      if (caretY >= contentTop && caretY <= contentBottom) {
        grid.set(pad + Math.min(cell.col, room - 1), caretY, caretGlyph(), accent, C.bg, true)
      }
      if (this.overflow > 0) {
        grid.drawText(x + w - 10, y, truncateWithEllipsis(`↑ ${this.overflow}`, 8), C.dim, C.bg)
      }
    })
  }

  hitTest(x, y) {
    const tag = this.contractRect
    if (tag && x >= tag.x && x < tag.x + tag.w && y >= tag.y && y < tag.y + tag.h) {
      return { widget: "operator-contract" }
    }
    if (!contains(this.rect, x, y)) return null
    return { widget: "composer" }
  }

  /** Row containing a text offset, using the last measured wrap width. */
  rowAtOffset(text, offset) {
    const rows = wrapComposerText(text, this.innerWidth)
    return { rows, cell: composerCaretCell(rows, offset) }
  }

  handleKey(key, state) {
    const text = String(state.composer ?? "")
    const pos = Math.max(0, Math.min(text.length, Math.trunc(state.cursor ?? text.length)))
    if (key === "backspace") return backspaceComposer(state)
    if (key === "delete") return deleteComposer(state)
    if (key === "left") return moveComposerCursor(state, -1)
    if (key === "right") return moveComposerCursor(state, 1)
    if (key === "home" || key === "end") {
      const { rows, cell } = this.rowAtOffset(text, pos)
      const target = key === "home" ? rows[cell.row].start : rows[cell.row].end
      return { ...state, cursor: Math.max(0, Math.min(text.length, target)) }
    }
    if (key === "up" || key === "down") {
      const { rows, cell } = this.rowAtOffset(text, pos)
      const next = cell.row + (key === "up" ? -1 : 1)
      if (next < 0 || next >= rows.length) return state
      const target = rows[next].start + Math.min(cell.col, rows[next].text.length)
      return { ...state, cursor: Math.max(0, Math.min(text.length, target)) }
    }
    if (key === "pageup" || key === "pagedown") {
      const step = Math.max(1, this.visibleRows - 1)
      const maxScroll = Math.max(0, this.wrapRows.length - this.visibleRows)
      const delta = key === "pageup" ? -step : step
      this.scroll = Math.max(0, Math.min(maxScroll, (this.scroll || 0) + delta))
      return state
    }
    if (typeof key === "string" && key.length === 1 && key >= " ") {
      return insertComposer(state, key, pos)
    }
    return state
  }
}

/** Keep the tail of a path: `…rojects/stealthcode` reads better than a cut stem. */
function truncatePathLeft(text, width) {
  const value = String(text ?? "")
  const w = Math.max(0, Math.trunc(width))
  if (w <= 0) return ""
  if (value.length <= w) return value
  if (w === 1) return "…"
  return `…${value.slice(value.length - (w - 1))}`
}

/**
 * The live projectory scope: the directory this process is actually rooted in,
 * which is the same root `projectoryAllow()` checks permissions against and the
 * same `directory` the engine session is opened with. `state.cwd` wins when the
 * driver sets it; otherwise the process working directory, shortened to `~`.
 */
export function projectoryScope(state, width) {
  const root = String(state?.cwd || process.cwd() || "")
  const home = os.homedir()
  const short = root && home && root.startsWith(home) ? `~${root.slice(home.length)}` : root
  const label = "projectory"
  const w = Math.max(0, Math.trunc(width))
  if (w <= 0) return ""
  if (w <= label.length) return truncatePathLeft(short || label, w)
  if (!short) return label
  const tail = w - label.length - 3
  if (tail < 2) return label
  return `${label} · ${truncatePathLeft(short, tail)}`
}

/** Context tokens, notice line and status strip with the branding tile. */
export class StatusBar {
  constructor() {
    this.rect = null
    this.contractRect = null
  }

  render(grid, regions, state) {
    const { metadata, footer, status, statusGap } = regions
    const badge = `${STEALTHCODE_BADGE.glyph} ${STEALTHCODE_BADGE.text}`

    if (C.id === "claude-code") {
      // Claude Code hint line under the prompt box: quiet, borderless, with the
      // active model in terracotta on the right.
      grid.withClip(metadata, () => {
        grid.fillRect(metadata.x, metadata.y, metadata.w, 1, " ", C.text, C.bg)
        const start = metadata.x + 1
        const available = Math.max(0, metadata.w - 2)
        const model = activeModelLabel(state)
        const rate = tokenRateForState(state)
        const left = state.notice || "? for shortcuts · /help for commands"
        const right = `${state.agent || "Build"} auto · ${model} · ${rate}`
        const fields = splitFields(available, left.length, right.length, 2)
        grid.drawText(start, metadata.y, truncateWithEllipsis(left, fields.leftW), C.dim, C.bg)
        grid.drawText(start + fields.start, metadata.y,
          truncateWithEllipsis(right, fields.rightW), C.muted, C.bg)
      })
    } else grid.withClip(metadata, () => {
      grid.fillRect(metadata.x, metadata.y, metadata.w, 1, " ", C.text, C.bg)
      const start = metadata.x + 1
      const available = Math.max(0, metadata.w - 2)
      const gap = 2
      const model = activeModelLabel(state)
      const rate = tokenRateForState(state)
      // Persistent identity strip: agent + mode, exact model id + variant,
      // live token rate. The StealthCode tile stays pinned to the right edge;
      // context usage sits between them when there is room.
      const left = `${state.agent || "Build"} auto · ${model} · ${rate}`
      const context = `${compactNumber(state.context.tokens)} (${Math.round(state.context.percent)}%)`
      const badgeW = Math.min(badge.length, available)
      const contextW = Math.min(context.length, Math.max(0, available - badgeW - gap * 2))
      const leftW = Math.max(0, available - badgeW - contextW - gap * 2)
      // Brand tile renders in the neutral text tone: the badge's own accent
      // value would otherwise paint a 13-cell blue run outside the composer.
      grid.drawText(start, metadata.y, truncateWithEllipsis(left, leftW), C.text, C.bg, true)
      if (contextW > 0) {
        grid.drawText(start + leftW + gap, metadata.y,
          truncateWithEllipsis(context, contextW), C.muted, C.bg)
      }
      grid.drawText(start + leftW + contextW + gap * 2, metadata.y,
        truncateWithEllipsis(badge, badgeW), C.text, C.bg, true)
    })

    grid.withClip(footer, () => {
      grid.fillRect(footer.x, footer.y, footer.w, 1, " ", C.text, C.bg)
      // The copy banner owns the NOTICE_TEXT row; keep the footer clean so
      // the notice never appears twice or touches the status strip.
      const runningTool = (state.blocks || []).find((b) => b?.kind === "tool" && b.status === "running")
      const isBusy = Boolean(state.thinking?.active || runningTool)
      const busyElapsed = state.thinking?.active
        ? (Number.isFinite(state.thinking.elapsedMs) ? state.thinking.elapsedMs : Math.max(0, Date.now() - (state.thinking.startedAt || Date.now())))
        : (runningTool?.startedAt ? Math.max(0, Date.now() - runningTool.startedAt) : 0)
      const defaultHint = isBusy
        ? `esc×2 interrupt · ${frameAt(busyElapsed)} Loading… ${(busyElapsed / 1000).toFixed(1)}s`
        : footer.w >= 80
          ? "shift+tab agents · ctrl+x leader · ctrl+p commands"
          : "~"
      const left = String(state.notice ?? "") === NOTICE_TEXT ? "" : (state.notice || defaultHint)
      const fields = splitFields(footer.w - 2, left.length, ENGINE_LABEL.length)
      const start = footer.x + 1
      grid.drawText(start, footer.y, truncateWithEllipsis(left, fields.leftW),
        isBusy && !state.notice ? C.warning : C.dim, C.bg)
      grid.drawText(start + fields.start, footer.y, truncateWithEllipsis(ENGINE_LABEL, fields.rightW),
        C.dim, C.bg)
    })

    const claudeStatus = C.id === "claude-code"
    grid.withClip(status, () => {
      grid.fillRect(status.x, status.y, status.w, 1, " ", C.text, claudeStatus ? C.bg : C.raised)
      const runningTool = (state.blocks || []).find((b) => b?.kind === "tool" && b.status === "running")
      const isBusy = Boolean(state.thinking?.active || runningTool)
      const busyElapsed = state.thinking?.active ? (state.thinking.elapsedMs || 0) : (runningTool?.startedAt ? Math.max(0, Date.now() - runningTool.startedAt) : 0)
      const warm = C.warm ?? C.warning
      const items = [
        { text: "✓ Server", fg: state.status.server ? C.success : C.dim },
        { text: "◉ UI", fg: state.status.ui ? warm : C.dim },
        ...(isBusy ? [{ text: `${frameAt(busyElapsed)} Loading`, fg: C.warning }] : []),
        { text: "Theme", fg: state.status.theme ? warm : (claudeStatus ? C.dim : C.muted) },
        { text: "Tools", fg: state.status.tools ? warm : (claudeStatus ? C.dim : C.muted) },
        { text: "Experiments", fg: state.status.experiments ? warm : (claudeStatus ? C.dim : C.muted) },
      ]
      const left = items.map((item) => item.text).join("  ")
      const fields = splitFields(status.w - 2, left.length, badge.length)
      const start = status.x + 1
      let x = start
      let used = 0
      this.statusSlots = []
      for (const item of items) {
        const room = fields.leftW - used
        if (room <= 0) break
        const piece = truncateWithEllipsis(item.text, Math.min(item.text.length, room))
        grid.drawText(x, status.y, piece, item.fg, claudeStatus ? C.bg : C.raised)
        this.statusSlots.push({ x, w: piece.length, name: item.text })
        x += piece.length + 2
        used += piece.length + 2
        if (piece.length < item.text.length) break
      }
      grid.drawText(start + fields.start, status.y, truncateWithEllipsis(badge, fields.rightW),
        claudeStatus ? warm : C.text, claudeStatus ? C.bg : C.raised, true)
    })

    // The blank row above the status strip doubles as the session line when
    // the id cannot fit the footer field without truncating away its tail.
    if (statusGap) {
      grid.withClip(statusGap, () => {
        grid.fillRect(statusGap.x, statusGap.y, statusGap.w, statusGap.h, " ", C.text, C.bg)
        // Session id first: it is an identifier the operator may need to read
        // in full, so the project marker yields to it.
        const notice = String(state.notice || "")
        const found = /\bses_[A-Za-z0-9]+/.exec(notice)
        const session = state.sessionID || (found ? found[0] : "")
        const sessionText = session ? `session ${session}` : ""
        const sessionW = Math.min(sessionText.length, Math.max(0, statusGap.w - 2))
        if (session && sessionW > 4) {
          grid.drawText(statusGap.x + 1, statusGap.y,
            truncateWithEllipsis(sessionText, sessionW), C.dim, C.bg)
        }
        // Low-visibility permanent marker: the live project scope, not just
        // the word. Right aligned; the path keeps its tail when it has to clip,
        // and the marker drops out entirely when the row is too crowded.
        const occupied = session && sessionW > 4 ? sessionW : 0
        const roomForScope = statusGap.w - occupied - 3
        const scopeW = Math.min(Math.max(0, roomForScope), 56)
        const scope = scopeW >= 18 ? projectoryScope(state, scopeW) : ""
        if (scope) {
          grid.drawText(statusGap.x + statusGap.w - scope.length - 1, statusGap.y,
            scope, C.dim, C.bg, false)
        }
        // The contract is also visible in the TUI itself, not just injected
        // into the request: a permanent dim tag between the session id and the
        // project scope, drawn whenever the row has room for it.
        const tagX = statusGap.x + occupied + 3
        const tagRoom = statusGap.w - (occupied + 3) - (scope ? scope.length + 2 : 1)
        if (tagRoom >= OPERATOR_CONTRACT_TAG.length) {
          grid.drawText(tagX, statusGap.y, OPERATOR_CONTRACT_TAG, C.dim, C.bg)
          this.contractRect = { x: tagX, y: statusGap.y, w: OPERATOR_CONTRACT_TAG.length, h: 1 }
        } else {
          this.contractRect = null
        }
      })
    }
    this.rect = status
  }

  hitTest(x, y) {
    const tag = this.contractRect
    if (tag && x >= tag.x && x < tag.x + tag.w && y >= tag.y && y < tag.y + tag.h) {
      return { widget: "operator-contract" }
    }
    if (!contains(this.rect, x, y)) return null
    for (const slot of this.statusSlots || []) {
      if (x >= slot.x && x < slot.x + slot.w) return { widget: "status", name: slot.name }
    }
    return { widget: "status" }
  }

  handleKey(key, state) {
    return key === "theme" ? toggleStatus(state, "theme") : state
  }
}

/** Slash-command overlay anchored above the composer. */
export class SlashOverlay {
  constructor() {
    this.area = null
    this.menu = null
    this.commands = []
    this.query = ""
  }

  /** The composer draft is authoritative; the legacy slash.query is a fallback. */
  queryFor(state) {
    const draft = slashQueryFromComposer(state.composer)
    return draft === null ? String(state.slash?.query ?? "") : draft
  }

  render(grid, transcriptRegion, composerRegion, state) {
    const query = this.queryFor(state)
    this.query = query
    this.commands = filterSlash(query)
    const selected = Math.max(0, Math.min(Math.trunc(state.slash.selected) || 0, this.commands.length - 1))
    this.menu = renderSlashMenu(query, {
      width: Math.max(20, transcriptRegion.w),
      maxHeight: Math.max(1, Math.min(8, transcriptRegion.h)),
      selected,
    })
    const width = Math.min(this.menu.width, transcriptRegion.w)
    const height = Math.min(this.menu.height, transcriptRegion.h)
    // Clamp the panel into the transcript: it never covers the composer gap,
    // the composer itself, or any status/metadata/footer row.
    const floor = transcriptRegion.y
    const ceiling = transcriptRegion.y + transcriptRegion.h - height
    const y = Math.min(ceiling, Math.max(floor, composerRegion.y - height))
    this.area = { x: transcriptRegion.x, y, w: width, h: height }
    grid.withClip(transcriptRegion, () => {
      grid.fillRect(this.area.x, this.area.y, this.area.w, this.area.h, " ", C.text, C.bg)
      for (let i = 0; i < this.menu.lines.length && i < height; i += 1) {
        const active = this.menu.start + i === this.menu.selected
        // The selected row is marked by its background, not a blue text rule.
        grid.drawText(this.area.x, this.area.y + i, truncate(this.menu.lines[i], width),
          active ? C.text : C.muted, active ? C.high : C.bg, active)
      }
    })
  }

  hitTest(x, y) {
    if (!contains(this.area, x, y)) return null
    return { widget: "slash", index: this.menu.start + (y - this.area.y) }
  }

  handleKey(key, state) {
    const query = this.queryFor(state)
    const commands = this.commands.length ? this.commands : filterSlash(query)
    const count = Math.max(0, commands.length - 1)
    if (key === "up") return setSlash(state, { selected: Math.max(0, state.slash.selected - 1) })
    if (key === "down") return setSlash(state, { selected: Math.min(count, state.slash.selected + 1) })
    if (key === "home") return setSlash(state, { selected: 0 })
    if (key === "end") return setSlash(state, { selected: count })
    if (key === "escape") {
      const closed = setSlash(state, { open: false, query: "", selected: 0 })
      return isSlashDraft(state.composer) ? setComposer(closed, "") : closed
    }
    if (key === "enter") {
      const command = commands[Math.min(state.slash.selected, count)]
      const closed = setSlash(state, { open: false, query: "", selected: 0, accepted: true })
      if (!command) return closed
      // Accept into the draft; a second Enter sends it to the engine.
      return setComposer(closed, `/${command.name} `)
    }
    return state
  }
}

/** Stacked toast cards painted inside the transcript, never over status/composer. */
export class NotificationStack {
  constructor() {
    this.rects = []
  }

  render(grid, region, state) {
    this.rects = []
    const items = Array.isArray(state?.notifications) ? state.notifications.slice(0, 4) : []
    if (!items.length || !region || region.w < 18 || region.h < 4) return
    const width = Math.min(region.w - 4, 58)
    const x = region.x + region.w - width - 1
    const startY = region.y + 1
    grid.withClip(region, () => {
      items.forEach((item, index) => {
        const y = startY + index * 3
        if (y + 1 >= region.y + region.h) return
        const level = ["success", "warning", "error", "spicy", "info"].includes(item.level) ? item.level : "info"
        const marker = level === "success" ? "+" : level === "warning" ? "!" : level === "error" ? "x" : level === "spicy" ? "*" : "i"
        const fg = level === "error" ? C.error : level === "warning" ? C.warning : level === "success" ? C.success : C.text
        const bg = level === "error" ? C.high : C.raised
        grid.fillRect(x, y, width, 2, " ", fg, bg, level === "error" || level === "spicy")
        grid.drawText(x + 1, y, `[${marker}] ${item.text ?? ""}`, fg, bg, true)
        grid.drawText(x + width - 4, y, "[x]", C.muted, bg, false)
        grid.drawText(x + 1, y + 1, ` ${level}`, C.muted, bg, false)
        this.rects.push({ id: item.id, x, y, w: width, h: 2 })
      })
    })
  }

  hitTest(x, y) {
    for (const rect of this.rects) {
      if (x >= rect.x + rect.w - 4 && x < rect.x + rect.w
          && y >= rect.y && y < rect.y + 1) {
        return { widget: "notificationClose", id: rect.id }
      }
    }
    return null
  }
}

export function createWidgets() {
  return {
    tabBar: new TabBar(),
    transcript: new Transcript(),
    notifications: new NotificationStack(),
    mcpPanel: new MCPPanel(),
    composer: new Composer(),
    statusBar: new StatusBar(),
    slashOverlay: new SlashOverlay(),
  }
}

/** Render every widget in one frame. Returns widgets for hit-testing. */
export function renderAll(widgets, grid, regions, state) {
  C = resolveTheme(state)
  // Opaque themed surface: every cell written without an explicit background
  // falls back to the theme background, so a translucent/glass terminal never
  // bleeds through the UI.
  grid.defaults.bg = C.bg
  const claudeSkin = C.id === "claude-code"
  grid.fillRect(0, 0, grid.width, grid.height, " ", C.text, C.bg)
  // The non-native watermark is painted once inside transcript.render(), after
  // its opaque fill; painting it here too double-dimmed every frame.
  if (claudeSkin && regions.tabBar && regions.tabBar.w > 14) {
    // Claude Code clone skin: StealthCode brand on the tab bar, rounded
    // transcript frame, Claude-style footer. Branding says StealthCode,
    // never Claude Code.
    const brandW = 13
    grid.fillRect(regions.tabBar.x, regions.tabBar.y, regions.tabBar.w, regions.tabBar.h, " ", C.text, C.bg)
    grid.drawText(regions.tabBar.x, regions.tabBar.y, "StealthCode", C.warm ?? C.warning, C.bg, true)
    widgets.tabBar.render(grid, { ...regions.tabBar, x: regions.tabBar.x + brandW, w: regions.tabBar.w - brandW }, state)
    // repaint brand cells in case the tab bar filled inside its region
    grid.drawText(regions.tabBar.x, regions.tabBar.y, "StealthCode", C.warm ?? C.warning, C.bg, true)
  } else {
    widgets.tabBar.render(grid, regions.tabBar, state)
  }
  widgets.transcript.render(grid, regions.transcript, state)
  if (claudeSkin && regions.transcript && regions.transcript.w > 4 && regions.transcript.h > 4) {
    const r = regions.transcript
    const welcome = !(Array.isArray(state.messages) ? state.messages : []).length
      && !(state.blocks || []).length
    if (welcome) {
      // Claude Code lockup: block "STEALTH" stacked over "CODE", pinned to the
      // top-left corner of the transcript, plus the rounded welcome box.
      drawWelcome(grid, r, {
        fg: C.warm ?? C.warning,
        fg2: C.warmBright ?? C.warm ?? C.warning,
        shadow: C.warmDim ?? C.warning,
        border: C.border,
        text: C.text,
        dim: C.dim,
        bg: C.bg,
        cwd: state.cwd || process.cwd(),
      })
    }
    // No frame around the transcript: Claude Code runs the conversation
    // straight on the background, with the prompt box as the only chrome.
  }
  if (regions.divider) {
    grid.fillRect(regions.divider.x, regions.divider.y, 1, regions.divider.h, "│", C.border, C.bg)
  }
  if (regions.rightPanel) {
    widgets.mcpPanel.render(grid, regions.rightPanel, state)
  } else {
    // Minimized/normal window: no panel rows and no panel hit region, even if
    // this widget object previously rendered a full-screen frame.
    widgets.mcpPanel.rect = null
    widgets.mcpPanel.rowStart = 0
    widgets.mcpPanel.visibleRows = 0
  }
  widgets.composer.render(grid, regions.composer, state)
  widgets.statusBar.render(grid, regions, state)
  widgets.notifications.render(grid, regions.transcript, state)
  if (state.slash.open || (isSlashDraft(state.composer) && !state.slash.accepted)) {
    widgets.slashOverlay.render(grid, regions.transcript, regions.composer, state)
  } else {
    widgets.slashOverlay.area = null
    widgets.slashOverlay.commands = []
  }
  return widgets
}

/** Hit-test in z-order: slash overlay first, then the region owner. */
/**
 * One-row confirmation bar for the OPERATOR CONTRACT status-gap tag.
 * Painted over the transcript, never over the composer or status strip.
 */
export function drawContractConfirm(grid, region, { enabled = true, selected = 0 } = {}) {
  if (!region || region.w < 34 || region.h < 5) return null
  const w = Math.min(region.w - 2, 92)
  const x = region.x + Math.max(0, Math.floor((region.w - w) / 2))
  const h = 3
  const y = region.y + region.h - h - 1
  const text = enabled ? CONFIRM_DISABLE_TEXT : "Auto operator contract is off — turn it back on?"
  const yes = enabled ? " YES, TURN OFF " : " YES, TURN ON "
  const no = " CANCEL "
  grid.drawBox(x, y, w, h, {
    chars: { tl: "╭", tr: "╮", bl: "╰", br: "╯", h: "─", v: "│" },
    borderFg: C.warning, bg: C.bg,
  })
  grid.withClip({ x: x + 1, y: y + 1, w: w - 2, h: 1 }, () => {
    grid.drawText(x + 2, y + 1, text, C.text, C.bg, true)
  })
  const noX = x + w - 2 - no.length
  const yesX = noX - 2 - yes.length
  for (const [label, bx, index] of [[yes, yesX, 0], [no, noX, 1]]) {
    const active = selected === index
    grid.fillRect(bx, y + 1, label.length, 1, " ", active ? C.accent ?? C.warning : C.dim, C.bg, active)
    grid.drawText(bx, y + 1, label, active ? C.bg : C.text, C.bg, active)
  }
  return {
    rect: { x, y, w, h },
    yesRect: { x: yesX, y: y + 1, w: yes.length, h: 1 },
    noRect: { x: noX, y: y + 1, w: no.length, h: 1 },
  }
}

export function hitTestAll(widgets, regions, x, y) {
  if (regions.divider && x >= regions.divider.x && x < regions.divider.x + regions.divider.w &&
      y >= regions.divider.y && y < regions.divider.y + regions.divider.h) {
    return { widget: "divider" }
  }
  if (widgets.slashOverlay.area) {
    const overlay = widgets.slashOverlay.hitTest(x, y)
    if (overlay) return overlay
  }
  const notification = widgets.notifications?.hitTest(x, y)
  if (notification) return notification
  const targets = [
    widgets.tabBar, widgets.transcript,
    ...(regions.rightPanel ? [widgets.mcpPanel] : []),
    widgets.composer, widgets.statusBar,
  ]
  for (const widget of targets) {
    const hit = widget.hitTest(x, y)
    if (hit) return hit
  }
  return null
}

export { filterSlash }
export default createWidgets
