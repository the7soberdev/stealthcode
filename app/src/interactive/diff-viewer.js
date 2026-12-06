/**
 * Interactive Diff Viewer for StealthCode (OpenCode 2.4.x parity).
 * Supports unified & split views, file tree (`b`), hunk jump (`]`/`[`),
 * file nav (`n`/`p`), reviewed toggle (`m`), and fullscreen (`f`).
 */

import { truncateWithEllipsis } from "./grid.js"
import { resolveTheme } from "./theme.js"

/** Parse unified git diff text into structured file/hunk/line objects. */
export function parseUnifiedDiff(raw = "") {
  const lines = String(raw ?? "").split("\n")
  const files = []
  let current = null
  let hunk = null
  let oldLn = 0
  let newLn = 0

  for (const line of lines) {
    if (line.startsWith("diff --git ")) {
      const m = /^diff --git a\/(.+?) b\/(.+)$/.exec(line)
      current = { file: m ? m[2] : line.slice(11), additions: 0, deletions: 0, hunks: [] }
      files.push(current)
      hunk = null
      continue
    }
    if (!current && line.startsWith("+++ b/")) {
      current = { file: line.slice(6), additions: 0, deletions: 0, hunks: [] }
      files.push(current)
      continue
    }
    if (!current) continue
    if (line.startsWith("@@ ")) {
      const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
      oldLn = m ? Number(m[1]) : 1
      newLn = m ? Number(m[2]) : 1
      hunk = { header: line, lines: [] }
      current.hunks.push(hunk)
      continue
    }
    if (!hunk) continue
    if (line.startsWith("+")) {
      current.additions += 1
      hunk.lines.push({ type: "add", oldLine: null, newLine: newLn++, text: line.slice(1) })
    } else if (line.startsWith("-")) {
      current.deletions += 1
      hunk.lines.push({ type: "del", oldLine: oldLn++, newLine: null, text: line.slice(1) })
    } else if (line.startsWith(" ") || line === "") {
      hunk.lines.push({ type: "ctx", oldLine: oldLn++, newLine: newLn++, text: line.startsWith(" ") ? line.slice(1) : "" })
    }
  }
  return files
}

export function createDiffState(files = []) {
  const list = Array.isArray(files) ? files : []
  return {
    open: true,
    files: list,
    selectedFile: 0,
    scroll: 0,
    mode: "unified",
    showTree: true,
    fullscreen: false,
    reviewed: new Set(),
  }
}

export function closedDiffState() {
  return {
    open: false,
    files: [],
    selectedFile: 0,
    scroll: 0,
    mode: "unified",
    showTree: true,
    fullscreen: false,
    reviewed: new Set(),
  }
}

function buildUnifiedRows(file) {
  const rows = []
  if (!file) return rows
  for (let hi = 0; hi < (file.hunks || []).length; hi += 1) {
    const h = file.hunks[hi]
    rows.push({ kind: "hunk", hunkIndex: hi, text: h.header })
    for (const l of h.lines) rows.push({ kind: l.type, oldLine: l.oldLine, newLine: l.newLine, text: l.text })
  }
  return rows
}

function buildSplitRows(file) {
  const rows = []
  if (!file) return rows
  for (let hi = 0; hi < (file.hunks || []).length; hi += 1) {
    const h = file.hunks[hi]
    rows.push({ kind: "hunk", hunkIndex: hi, text: h.header })
    const lines = h.lines
    let i = 0
    while (i < lines.length) {
      const l = lines[i]
      if (l.type === "ctx") {
        rows.push({ kind: "pair", left: l, right: l })
        i += 1
      } else {
        const dels = []
        const adds = []
        while (i < lines.length && lines[i].type === "del") { dels.push(lines[i]); i += 1 }
        while (i < lines.length && lines[i].type === "add") { adds.push(lines[i]); i += 1 }
        const count = Math.max(dels.length, adds.length)
        for (let k = 0; k < count; k += 1) {
          rows.push({ kind: "pair", left: dels[k] || null, right: adds[k] || null })
        }
      }
    }
  }
  return rows
}

/** Row offsets of hunk headers for the current view mode, in display order. */
export function hunkOffsets(file, mode = "unified") {
  const rows = mode === "split" ? buildSplitRows(file) : buildUnifiedRows(file)
  const offsets = []
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i].kind === "hunk") offsets.push(i)
  }
  return offsets
}

/** Paint the Diff Viewer inside `region`. Returns `{ rect, totalRows }`. */
export function drawDiffViewer(grid, region, diffState, themeState) {
  if (!diffState?.open) return null
  const theme = resolveTheme(themeState)
  const rect = { x: region.x, y: region.y, w: region.w, h: region.h }
  const files = diffState.files || []
  const file = files[Math.min(diffState.selectedFile, Math.max(0, files.length - 1))] || null
  const reviewedMark = file && diffState.reviewed.has(file.file) ? " ✓" : ""
  const stats = file ? ` (+${file.additions} -${file.deletions})${reviewedMark}` : ""
  const title = ` diff · ${file ? file.file : "no changes"}${stats} · [${diffState.mode}] · b tree · v mode · n/p file · ]/[ hunk · m rev · esc`

  grid.withClip(rect, () => {
    grid.fillRect(rect.x, rect.y, rect.w, rect.h, " ", theme.text, theme.bg)
    grid.drawText(rect.x, rect.y, truncateWithEllipsis(title, rect.w), theme.warm ?? theme.warning, theme.high, true)

    const bodyY = rect.y + 1
    const bodyH = Math.max(0, rect.h - 1)
    if (bodyH <= 0) return

    const treeW = diffState.showTree && rect.w >= 72 ? 26 : 0
    if (treeW > 0) {
      grid.fillRect(rect.x, bodyY, treeW - 1, bodyH, " ", theme.muted, theme.raised)
      grid.fillRect(rect.x + treeW - 1, bodyY, 1, bodyH, "│", theme.border, theme.bg)
      for (let i = 0; i < files.length && i < bodyH; i += 1) {
        const f = files[i]
        const active = i === diffState.selectedFile
        const rev = diffState.reviewed.has(f.file) ? "✓" : " "
        const label = `${active ? "▸" : " "}${rev} ${f.file}`
        grid.drawText(rect.x, bodyY + i, truncateWithEllipsis(label, treeW - 1),
          active ? theme.text : theme.muted, active ? theme.high : theme.raised, active)
      }
    }

    const paneX = rect.x + treeW
    const paneW = Math.max(1, rect.w - treeW)
    if (!file) {
      grid.drawText(paneX + 1, bodyY + 1, "No uncommitted changes in workspace.", theme.muted, theme.bg)
      return
    }

    const rows = diffState.mode === "split" ? buildSplitRows(file) : buildUnifiedRows(file)
    const maxScroll = Math.max(0, rows.length - bodyH)
    const start = Math.max(0, Math.min(diffState.scroll, maxScroll))
    for (let i = 0; i < bodyH && start + i < rows.length; i += 1) {
      const row = rows[start + i]
      const y = bodyY + i
      if (row.kind === "hunk") {
        grid.fillRect(paneX, y, paneW, 1, " ", theme.info, theme.raised)
        grid.drawText(paneX, y, truncateWithEllipsis(` ${row.text}`, paneW), theme.info, theme.raised)
        continue
      }
      if (diffState.mode === "split") {
        const half = Math.max(4, Math.floor((paneW - 1) / 2))
        const leftText = row.left
          ? `${String(row.left.oldLine ?? "").padStart(4)} ${row.left.type === "del" ? "-" : " "}${row.left.text}`
          : ""
        const rightText = row.right
          ? `${String(row.right.newLine ?? "").padStart(4)} ${row.right.type === "add" ? "+" : " "}${row.right.text}`
          : ""
        const lFg = row.left?.type === "del" ? theme.diffDel : theme.text
        const lBg = row.left?.type === "del" ? theme.diffDelBg : theme.bg
        const rFg = row.right?.type === "add" ? theme.diffAdd : theme.text
        const rBg = row.right?.type === "add" ? theme.diffAddBg : theme.bg
        grid.fillRect(paneX, y, half, 1, " ", lFg, lBg)
        grid.drawText(paneX, y, truncateWithEllipsis(leftText, half), lFg, lBg)
        grid.drawText(paneX + half, y, "│", theme.border, theme.bg)
        grid.fillRect(paneX + half + 1, y, Math.max(1, paneW - half - 1), 1, " ", rFg, rBg)
        grid.drawText(paneX + half + 1, y, truncateWithEllipsis(rightText, Math.max(1, paneW - half - 1)), rFg, rBg)
      } else {
        const fg = row.kind === "add" ? theme.diffAdd : row.kind === "del" ? theme.diffDel : theme.text
        const bg = row.kind === "add" ? theme.diffAddBg : row.kind === "del" ? theme.diffDelBg : theme.bg
        const sign = row.kind === "add" ? "+" : row.kind === "del" ? "-" : " "
        const oldCol = String(row.oldLine ?? "").padStart(4)
        const newCol = String(row.newLine ?? "").padStart(4)
        grid.fillRect(paneX, y, paneW, 1, " ", fg, bg)
        grid.drawText(paneX, y, truncateWithEllipsis(`${oldCol} ${newCol} ${sign}${row.text}`, paneW), fg, bg)
      }
    }
  })

  return { rect }
}
