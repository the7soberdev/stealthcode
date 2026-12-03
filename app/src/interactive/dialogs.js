/**
 * Pure modal dialog renderers & key handlers for OpenCode parity:
 * - Permission required (Allow once / Always allow / Reject + ctrl+f fullscreen)
 * - Reject permission (Rejection reason input + Confirm / Cancel)
 * - Question dock/dialog (single/multi-select options + custom answer)
 */

import { truncateWithEllipsis } from "./grid.js"
import { resolveTheme } from "./theme.js"

export const PERMISSION_OPTIONS = Object.freeze([
  { id: "once", label: "Allow once" },
  { id: "always", label: "Always allow" },
  { id: "reject", label: "Reject" },
])

export function createPermissionState(perm = null) {
  if (!perm) return { open: false, rejectMode: false, selected: 0, fullscreen: false, reason: "", permission: null }
  return {
    open: true,
    rejectMode: false,
    selected: 0,
    fullscreen: false,
    reason: "",
    permission: {
      id: String(perm.id || ""),
      sessionID: String(perm.sessionID || ""),
      title: String(perm.title || "Permission required"),
      tool: String(perm.tool || ""),
      command: String(perm.command || perm.pattern || ""),
    },
  }
}

export function createQuestionState(q = null) {
  if (!q) return { open: false, selected: 0, checked: [], customText: "", question: null }
  const options = Array.isArray(q.options) ? q.options : []
  return {
    open: true,
    selected: 0,
    checked: options.map(() => false),
    customText: "",
    question: {
      id: String(q.id || ""),
      sessionID: String(q.sessionID || ""),
      header: String(q.header || "Question"),
      question: String(q.question || ""),
      options: options.map((opt) => (typeof opt === "string" ? { label: opt, description: "" } : {
        label: String(opt?.label ?? opt?.value ?? ""),
        description: String(opt?.description ?? ""),
      })),
      multiple: Boolean(q.multiple),
      custom: q.custom !== false,
    },
  }
}

/** Draw centered or fullscreen modal box inside `region` and return inner rect. */
function drawModalFrame(grid, region, { title, footer, width, height, accentFg, theme, fullscreen }) {
  const w = fullscreen ? region.w : Math.max(24, Math.min(region.w, width))
  const h = fullscreen ? region.h : Math.max(8, Math.min(region.h, height))
  const x = region.x + Math.max(0, Math.floor((region.w - w) / 2))
  const y = region.y + Math.max(0, Math.floor((region.h - h) / 2))
  const rect = { x, y, w, h }
  grid.withClip(region, () => {
    grid.fillRect(x, y, w, h, " ", theme.text, theme.raised)
    grid.drawText(x, y, `┌${"─".repeat(Math.max(0, w - 2))}┐`, accentFg, theme.raised)
    if (title && w > 4) {
      grid.drawText(x + 2, y, truncateWithEllipsis(` ${title} `, w - 4), accentFg, theme.raised, true)
    }
    for (let row = 1; row < h - 1; row += 1) {
      grid.drawText(x, y + row, "│", accentFg, theme.raised)
      grid.drawText(x + w - 1, y + row, "│", accentFg, theme.raised)
    }
    grid.drawText(x, y + h - 1, `└${"─".repeat(Math.max(0, w - 2))}┘`, accentFg, theme.raised)
    if (footer && w > 4) {
      grid.drawText(x + 2, y + h - 1, truncateWithEllipsis(` ${footer} `, w - 4), theme.muted, theme.raised)
    }
  })
  return { rect, inner: { x: x + 2, y: y + 1, w: Math.max(1, w - 4), h: Math.max(1, h - 2) } }
}

/** Paint the Permission or Reject-reason dialog. Returns hit-test rects. */
export function drawPermissionDialog(grid, region, permState, themeState) {
  if (!permState?.open || !permState.permission) return null
  const theme = resolveTheme(themeState)
  const p = permState.permission

  if (permState.rejectMode) {
    const { rect, inner } = drawModalFrame(grid, region, {
      title: "Reject permission",
      footer: "↵ confirm   esc back",
      width: 64,
      height: 12,
      accentFg: theme.error,
      theme,
      fullscreen: permState.fullscreen,
    })
    grid.withClip(inner, () => {
      grid.drawText(inner.x, inner.y, truncateWithEllipsis("△ Reject permission", inner.w), theme.error, theme.raised, true)
      if (inner.h > 2) {
        grid.drawText(inner.x, inner.y + 2, "Rejection reason", theme.muted, theme.raised)
      }
      if (inner.h > 4) {
        const boxW = Math.max(10, inner.w)
        grid.fillRect(inner.x, inner.y + 3, boxW, 3, " ", theme.text, theme.high)
        const text = permState.reason
          ? `${permState.reason}_`
          : "Describe why this permission is rejected…"
        const fg = permState.reason ? theme.text : theme.muted
        grid.drawText(inner.x + 1, inner.y + 4, truncateWithEllipsis(text, boxW - 2), fg, theme.high)
      }
      if (inner.h > 7) {
        grid.drawText(inner.x, inner.y + 7, "< Confirm >   Cancel", theme.error, theme.raised, true)
      }
    })
    return { rect, mode: "reject", optionRects: [] }
  }

  const { rect, inner } = drawModalFrame(grid, region, {
    title: "Permission required",
    footer: "ctrl+f fullscreen   ↵ select   ←/→   esc reject",
    width: 68,
    height: 13,
    accentFg: theme.error,
    theme,
    fullscreen: permState.fullscreen,
  })
  const optionRects = []
  grid.withClip(inner, () => {
    grid.drawText(inner.x, inner.y, truncateWithEllipsis("△ Permission required", inner.w), theme.error, theme.raised, true)
    if (inner.h > 2) {
      const desc = p.tool ? `${p.tool}: ${p.title}` : p.title
      grid.drawText(inner.x, inner.y + 2, truncateWithEllipsis(desc, inner.w), theme.text, theme.raised)
    }
    if (inner.h > 3 && p.command) {
      grid.drawText(inner.x, inner.y + 3, truncateWithEllipsis(`$ ${p.command}`, inner.w), theme.warning, theme.raised)
    }
    const optY = inner.y + Math.min(inner.h - 2, 6)
    const slotW = Math.max(12, Math.floor(inner.w / 3))
    PERMISSION_OPTIONS.forEach((opt, i) => {
      const selected = i === permState.selected
      const ox = inner.x + i * slotW
      const bg = selected ? theme.high : theme.raised
      const fg = selected ? (theme.warm ?? theme.warning) : theme.muted
      const label = truncateWithEllipsis(` ${selected ? "▸" : " "} ${opt.label} `, slotW - 1)
      grid.fillRect(ox, optY, Math.max(1, slotW - 1), 1, " ", fg, bg, selected)
      grid.drawText(ox, optY, label, fg, bg, selected)
      optionRects.push({ id: opt.id, index: i, x: ox, y: optY, w: Math.max(1, slotW - 1), h: 1 })
    })
  })
  return { rect, mode: "ask", optionRects }
}

/** Paint the Question dialog. Returns hit-test rects. */
export function drawQuestionDialog(grid, region, qState, themeState) {
  if (!qState?.open || !qState.question) return null
  const theme = resolveTheme(themeState)
  const q = qState.question
  const { rect, inner } = drawModalFrame(grid, region, {
    title: q.header || "Question",
    footer: q.multiple ? "↑↓ select   space toggle   ↵ submit   esc dismiss" : "↑↓ select   ↵ submit   esc dismiss",
    width: 68,
    height: Math.min(18, 8 + q.options.length + (q.custom ? 3 : 0)),
    accentFg: theme.warm ?? theme.warning,
    theme,
    fullscreen: false,
  })
  const optionRects = []
  grid.withClip(inner, () => {
    grid.drawText(inner.x, inner.y, truncateWithEllipsis(`? ${q.question}`, inner.w), theme.text, theme.raised, true)
    let rowY = inner.y + 2
    for (let i = 0; i < q.options.length && rowY < inner.y + inner.h - 1; i += 1) {
      const opt = q.options[i]
      const active = i === qState.selected
      const mark = q.multiple ? (qState.checked[i] ? "[x]" : "[ ]") : (active ? "▸" : " ")
      const bg = active ? theme.high : theme.raised
      const fg = active ? theme.text : theme.muted
      const line = `${mark} ${opt.label}${opt.description ? ` — ${opt.description}` : ""}`
      grid.fillRect(inner.x, rowY, inner.w, 1, " ", fg, bg, active)
      grid.drawText(inner.x, rowY, truncateWithEllipsis(line, inner.w), fg, bg, active)
      optionRects.push({ index: i, x: inner.x, y: rowY, w: inner.w, h: 1 })
      rowY += 1
    }
    if (q.custom && rowY + 1 < inner.y + inner.h) {
      rowY += 1
      const active = qState.selected >= q.options.length
      const bg = active ? theme.high : theme.bg
      grid.fillRect(inner.x, rowY, inner.w, 1, " ", theme.text, bg)
      const label = qState.customText
        ? `Custom: ${qState.customText}${active ? "_" : ""}`
        : `Custom: type an answer…${active ? "_" : ""}`
      grid.drawText(inner.x, rowY, truncateWithEllipsis(label, inner.w), qState.customText ? theme.text : theme.muted, bg)
      optionRects.push({ index: q.options.length, x: inner.x, y: rowY, w: inner.w, h: 1 })
    }
  })
  return { rect, optionRects }
}
