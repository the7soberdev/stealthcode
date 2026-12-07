/**
 * First-run terminal guide — the page a fresh StealthCode install opens.
 *
 * Pure geometry + content. No engine, auth or network I/O happens here. The
 * page is painted by the TUI through Grid; hit rects are returned so mouse and
 * keyboard paths can share one source of truth.
 */
import fs from "node:fs"
import path from "node:path"
import { homeDir } from "./platform.js"

/** Hosted docs are optional. The bundled page always works offline. */
export const DOCS_BASE = "https://the7soberdev.github.io/stealthcode"
export const SUPPORT_URL = process.env.STEALTHCODE_SUPPORT_URL || `${DOCS_BASE}/`
export const LIMITLESS_GUIDE_URL = process.env.STEALTHCODE_LIMITLESS_URL || `${DOCS_BASE}/limitless.html`
export const ACCOUNTS_GUIDE_URL = process.env.STEALTHCODE_ACCOUNTS_URL || `${DOCS_BASE}/accounts.html`

export const ONBOARDING_FILE = "onboarding.json"
export const ONBOARDING_STATE_DIR = "state"

const PALETTE = Object.freeze({
  pageBg: 233,
  panelBg: 235,
  railBg: 236,
  accent: 179,
  accentDim: 137,
  text: 255,
  dim: 245,
  faint: 243,
  border: 239,
  good: 114,
  warn: 214,
  quote: 244,
})

export const STEPS = Object.freeze([
  {
    id: "start",
    label: "Start here",
    title: "Welcome to StealthCode",
    detail: [
      "Pinned OpenCode 2.1.2 core with the 2.4.2-visual custom TUI.",
      "Config, sessions, memory and plugins live in a private XDG root.",
      "One copy, one operator. No telemetry, no hidden relay.",
      "Type a task at the prompt and press Enter to begin.",
    ],
    tip: "shift+enter inserts a newline · / opens the command palette · /help lists keybinds",
  },
  {
    id: "verify",
    label: "Verify install",
    title: "Check the install before you trust it",
    detail: [
      "stealthcode doctor  — Node, core pin, plugins, MCP and sealed lock.",
      "stealthcode verify  — cyber, loop and lock gate suites.",
      "Sealed configs are read-only (0444) and hash-checked on every run.",
      "A hash drift fails the lock gate instead of silently loading a tampered config.",
    ],
    tip: "Never edit files under config/ in a sealed install — use profiles or plugins.",
  },
  {
    id: "session",
    label: "Work in a session",
    title: "Drive a session like a professional",
    detail: [
      "ctrl+p palette · ctrl+x s settings · ctrl+n next tab · f2 agents.",
      "/model picks a provider/model · /theme switches all nine themes.",
      "Tool calls stream as cards; review every diff and shell command.",
      "/ask queues a question without interrupting the running turn.",
    ],
    tip: "esc closes a modal · esc esc interrupts a running turn · q quits on an empty composer",
  },
  {
    id: "accounts",
    label: "Accounts & keys",
    title: "Keys stay in your pool, not your account",
    detail: [
      "/accounts opens the inventory: main credential plus the ordered key pool.",
      "Secrets are masked; writes are atomic 0600 with timestamped backups.",
      "The launcher isolates XDG_CONFIG_HOME and never writes your original OpenCode auth.",
      "Pooled keys rotate on 429; the first line in keys.txt has highest priority.",
    ],
    tip: "Full walkthrough: the SUPPORT link in this page's top-right corner.",
  },
  {
    id: "limitless",
    label: "Limitless",
    title: "Limitless and hotspot rotation",
    detail: [
      "LIMITLESS arms automatic model and egress escalation on an expensive or rate-limited run.",
      "One fresh account yields one fresh key; add it to the pool before the next account.",
      "Rotate the hotspot between accounts so each key gets a clean network identity.",
      "skip for now disarms the tile: later LIMITLESS clicks open the guide instead of arming.",
    ],
    tip: "The quoted note below is the short version. The full guide is one click away.",
  },
])

/**
 * Short, quoted hotspot-rotation note. Rendered in the dim small-text lane of
 * the last step — deliberately compact, never expanded into a wall of text.
 */
export const HOTSPOT_QUOTE = Object.freeze([
  "hotspot rotation:",
  "\"create one account -> harvest one key -> add it to the pool ->",
  " switch the mobile hotspot / cellular IP before the next account.\"",
  "\"Keep the phone on cellular, confirm the new public IP, then continue.\"",
])

export function onboardingStatePath(root) {
  const base = root || process.env.STEALTHCODE_ROOT
    || path.join(homeDir(), ".stealthcode")
  return path.join(base, ONBOARDING_STATE_DIR, ONBOARDING_FILE)
}

export function readOnboardingState(root) {
  try {
    const parsed = JSON.parse(fs.readFileSync(onboardingStatePath(root), "utf8"))
    return parsed && typeof parsed === "object" ? parsed : {}
  } catch {
    return {}
  }
}

/** Atomic, mode-0600 write. The caller decides which keys to patch. */
export function writeOnboardingState(root, patch = {}) {
  const file = onboardingStatePath(root)
  const current = readOnboardingState(root)
  const next = { ...current, ...patch, updatedAt: new Date().toISOString() }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp_${process.pid}_${Date.now()}`
  fs.writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 })
  fs.renameSync(tmp, file)
  try { fs.chmodSync(file, 0o600) } catch { /* best effort */ }
  return next
}

export function shouldShowOnboarding(root) {
  const state = readOnboardingState(root)
  return state.completed !== true
}

export function shouldRouteLimitlessToGuide(root) {
  return readOnboardingState(root).skippedLimitless === true
}

export function completeOnboarding(root, patch = {}) {
  return writeOnboardingState(root, { ...patch, completed: true })
}

export function skipLimitless(root) {
  return completeOnboarding(root, { skippedLimitless: true })
}

/** Wrap without splitting words; ASCII-safe so painted widths stay exact. */
function wrap(text, width) {
  const max = Math.max(1, Math.trunc(width))
  const out = []
  let line = ""
  for (const word of String(text ?? "").split(/\s+/).filter(Boolean)) {
    if (!line) { line = word.slice(0, max); continue }
    if (line.length + 1 + word.length <= max) line += ` ${word}`
    else { out.push(line); line = word.slice(0, max) }
  }
  if (line) out.push(line)
  return out.length ? out : [""]
}

/**
 * Pure layout. Returns the panel rect, a rail of clickable step rows, the
 * detail region, button rects and the corner support link rect.
 */
export function onboardingLayout(width, height, selected = 0, flags = {}) {
  const w = Math.max(24, Math.trunc(width) || 80)
  const h = Math.max(12, Math.trunc(height) || 24)
  const x = 1
  const y = 1
  const pw = Math.min(w - 2, 92)
  const ph = Math.min(h - 2, 30)
  const px = Math.max(0, Math.floor((w - pw) / 2))
  const py = Math.max(0, Math.floor((h - ph) / 2))
  const rect = { x: px, y: py, w: pw, h: ph }
  const index = Math.max(0, Math.min(STEPS.length - 1, Number(selected) || 0))
  const railW = pw >= 66 ? 24 : 0
  const bodyX = px + 1 + railW
  const bodyW = pw - 2 - railW
  const steps = STEPS.map((step, i) => ({
    id: step.id,
    index: i,
    rect: { x: px + 2, y: py + 3 + i * 2, w: Math.max(1, railW - 3), h: 1 },
  }))
  const detailRect = { x: bodyX + 1, y: py + 3, w: Math.max(1, bodyW - 2), h: Math.max(1, ph - 9) }
  const supportRect = { x: px + pw - 17, y: py, w: 15, h: 1 }
  const skipLabel = " skip for now "
  const nextLabel = index === STEPS.length - 1 ? " finish " : " next > "
  const backLabel = " < back "
  const gap = 2
  const nextW = nextLabel.length + 2
  const skipW = skipLabel.length + 2
  const backW = backLabel.length + 2
  const buttonY = py + ph - 2
  const nextX = px + pw - 2 - nextW
  const skipX = index === STEPS.length - 1 ? nextX - gap - skipW : nextX
  const backX = px + 2
  const buttons = [
    { id: "back", label: backLabel, rect: { x: backX, y: buttonY, w: backW, h: 1 }, disabled: index === 0 },
    { id: "next", label: nextLabel, rect: { x: nextX, y: buttonY, w: nextW, h: 1 } },
  ]
  if (index === STEPS.length - 1) {
    buttons.push({ id: "skip", label: skipLabel, rect: { x: skipX, y: buttonY, w: skipW, h: 1 }, active: !!flags.skippedLimitless })
  }
  return {
    rect, index, railW, steps, detailRect, supportRect, buttons,
    quoteRect: index === STEPS.length - 1
      ? { x: detailRect.x, y: py + ph - 6, w: detailRect.w, h: 4 }
      : null,
    title: ` STEALTHCODE · GETTING STARTED  ${String(index + 1).padStart(2, "0")}/${String(STEPS.length).padStart(2, "0")} `,
  }
}

function button(grid, item, palette) {
  const r = item.rect
  const fg = item.disabled ? palette.faint : item.active ? palette.warn : palette.accent
  grid.fillRect(r.x, r.y, r.w, r.h, " ", fg, palette.panelBg, !item.disabled)
  grid.drawText(r.x + 1, r.y, item.label, fg, palette.panelBg, !item.disabled)
}

/** Paint the page. Mutates only the grid; returns the layout for hit-testing. */
export function paintOnboarding(grid, layout, flags = {}) {
  const p = PALETTE
  const { rect, index, railW, steps, detailRect, supportRect, buttons } = layout
  const step = STEPS[index]

  grid.fillRect(rect.x, rect.y, rect.w, rect.h, " ", p.text, p.pageBg)
  grid.drawBox(rect.x, rect.y, rect.w, rect.h, {
    chars: { tl: "╭", tr: "╮", bl: "╰", br: "╯", h: "─", v: "│" },
    borderFg: p.border, bg: p.pageBg,
  })
  grid.drawText(rect.x + 2, rect.y, layout.title, p.accent, p.pageBg, true)

  // Corner support link — always visible, always clickable.
  grid.fillRect(supportRect.x, supportRect.y, supportRect.w, 1, " ", p.accentDim, p.pageBg)
  grid.drawText(supportRect.x + 1, supportRect.y, "? SUPPORT", p.accent, p.pageBg, true)

  const sepY = rect.y + 2
  grid.fillRect(rect.x + 1, sepY, rect.w - 2, 1, "─", p.border, p.pageBg)

  if (railW) {
    grid.fillRect(rect.x + 1, sepY + 1, railW - 1, rect.h - 4, " ", p.text, p.railBg)
    steps.forEach((item, i) => {
      const active = i === index
      if (active) grid.fillRect(item.rect.x - 1, item.rect.y, item.rect.w + 1, 1, " ", p.accent, p.railBg, true)
      grid.drawText(item.rect.x, item.rect.y,
        `${active ? "▸" : " "} ${String(i + 1).padStart(2, "0")} ${STEPS[i].label}`.padEnd(item.rect.w).slice(0, item.rect.w),
        active ? p.text : p.dim, p.railBg, active)
    })
    grid.drawText(rect.x + 2, rect.y + rect.h - 4,
      "↑↓ choose · ⏎ open".padEnd(railW - 2).slice(0, railW - 2), p.faint, p.railBg)
  }

  grid.withClip(detailRect, () => {
    grid.drawText(detailRect.x, detailRect.y, step.title, p.text, p.pageBg, true)
    let row = detailRect.y + 2
    for (const line of step.detail) {
      for (const piece of wrap(line, detailRect.w - 2)) {
        if (row > detailRect.y + detailRect.h - 1) break
        grid.drawText(detailRect.x, row, `• ${piece}`.padEnd(detailRect.w).slice(0, detailRect.w), p.dim, p.pageBg)
        row += 1
      }
    }
    const tipY = Math.min(detailRect.y + detailRect.h - 1, row + 1)
    for (const piece of wrap(`tip: ${step.tip}`, detailRect.w - 2)) {
      if (tipY > detailRect.y + detailRect.h - 1) break
      grid.drawText(detailRect.x, tipY, piece.padEnd(detailRect.w).slice(0, detailRect.w), p.good, p.pageBg)
    }
  })

  // Last step: the quoted hotspot note in the small-text lane.
  if (index === STEPS.length - 1 && layout.quoteRect) {
    const qr = layout.quoteRect
    grid.fillRect(qr.x, qr.y - 1, qr.w, 5, " ", p.panelBg, p.pageBg)
    grid.drawText(qr.x, qr.y - 1, "─ hotspot rotation (short form) ".padEnd(qr.w).slice(0, qr.w), p.accentDim, p.pageBg)
    HOTSPOT_QUOTE.slice(0, 4).forEach((line, i) => {
      grid.drawText(qr.x, qr.y + i, `  ${line}`.padEnd(qr.w).slice(0, qr.w), p.quote, p.pageBg)
    })
  }

  buttons.forEach((item) => button(grid, item, p))
  grid.drawText(rect.x + 2, rect.y + rect.h - 1,
    flags.skippedLimitless
      ? "limitless guide mode: on — click LIMITLESS to open the guide"
      : "sealed config · isolated account · esc to close",
    p.faint, p.pageBg)
  return layout
}

/** Click targets. Support wins over buttons so the corner link is never lost. */
export function hitTestOnboarding(mx, my, layout) {
  if (!layout) return null
  const boxes = [layout.supportRect, ...layout.buttons.map((b) => b.rect), ...layout.steps.map((s) => s.rect)]
  for (const box of boxes) {
    if (!box || mx < box.x || mx >= box.x + box.w || my < box.y || my >= box.y + box.h) continue
    if (box === layout.supportRect) return "support"
    const found = layout.buttons.find((b) => b.rect === box)
    if (found) return found.disabled ? null : found.id
    const step = layout.steps.find((s) => s.rect === box)
    if (step) return `step:${step.index}`
  }
  return null
}

export function onboardingStepFromKey(name, current, count = STEPS.length) {
  if (name === "up") return Math.max(0, current - 1)
  if (name === "down") return Math.min(count - 1, current + 1)
  if (name === "home") return 0
  if (name === "end") return count - 1
  return current
}

export default {
  STEPS, HOTSPOT_QUOTE, SUPPORT_URL, LIMITLESS_GUIDE_URL, ACCOUNTS_GUIDE_URL,
  onboardingStatePath, readOnboardingState, writeOnboardingState,
  shouldShowOnboarding, shouldRouteLimitlessToGuide, completeOnboarding, skipLimitless,
  onboardingLayout, paintOnboarding, hitTestOnboarding, onboardingStepFromKey,
}
