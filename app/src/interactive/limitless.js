/**
 * LIMITLESS status-line tile — pure geometry plus controller bridge.
 *
 * Additive module for Stealthcode. The TURBO tile keeps its exact rect, label,
 * colors and hit test. This file only reserves the cell immediately to the
 * left of TURBO and forwards button events to the detached controller.
 * No session, auth, PTY or Turbo state is written here.
 */
import path from "node:path"
import fs from "node:fs"
import { turboButtonRect } from "./turbo.js"
import { homeDir, stateRoot } from "./platform.js"

/** Painted label and reserved width (cells). */
export const LIMITLESS_LABEL = "LIMITLESS"
export const LIMITLESS_BUTTON_WIDTH = 13
export const LIMITLESS_STATE_PATH = "~/.stealthcode/state/limitless.json"

const COLORS = Object.freeze({
  DISARMED: { fg: 240, bg: null, bold: false },
  ARMING: { fg: 214, bg: null, bold: true },
  ARMED: { fg: 231, bg: 22, bold: true },
  DISARMING: { fg: 214, bg: null, bold: true },
  ARM_FAILED: { fg: 231, bg: 196, bold: true },
})

/** ASCII-only labels keep the painted width exact in every terminal. */
export function limitlessButtonLabel(state) {
  switch (state) {
    case "ARMING": return "[ ARMING.... ]"
    case "ARMED": return "[*LIMITLESS*]"
    case "DISARMING": return "[ DISARMING ]"
    case "ARM_FAILED": return "[ ARM FAIL! ]"
    default: return "[ LIMITLESS ]"
  }
}

export function limitlessButtonColors(state) {
  return COLORS[state] || COLORS.DISARMED
}

/** Tile sits left of TURBO with a one-cell gap; returns null when too narrow. */
export function limitlessButtonRect(statusRect, turboRect) {
  if (!statusRect || !turboRect || !Number.isFinite(statusRect.w)) return null
  const x = turboRect.x - 1 - LIMITLESS_BUTTON_WIDTH
  if (x <= statusRect.x) return null
  return { x, y: statusRect.y, w: LIMITLESS_BUTTON_WIDTH, h: 1 }
}

/**
 * Reserve the new tile's cells. Mutates the copy returned by turboRenderRegions
 * in place so frame(), test rendering and mouse hit-testing all see the same
 * geometry without changing any existing call site.
 */
export function applyLimitlessRegions(regions) {
  if (!regions || regions.limitlessRect) return regions
  const full = regions.statusFull || regions.status
  const turboRect = regions.turboRect || turboButtonRect(full)
  const rect = limitlessButtonRect(full, turboRect)
  if (!rect) return regions
  regions.limitlessRect = rect
  if (regions.status && Number.isFinite(regions.status.w)) {
    regions.status = { ...regions.status, w: Math.max(1, regions.status.w - rect.w - 1) }
  }
  return regions
}

export function hitTestLimitless(x, y, regions) {
  const full = regions?.statusFull || regions?.status
  const turboRect = regions?.turboRect || turboButtonRect(full)
  const rect = regions?.limitlessRect || limitlessButtonRect(full, turboRect)
  if (!rect) return null
  if (Number.isInteger(x) && Number.isInteger(y)
      && x >= rect.x && x < rect.x + rect.w && y === rect.y) {
    return { widget: "limitless" }
  }
  return null
}

/** Paint into the same status clip turbo uses; never writes outside the grid. */
export function paintLimitlessButton(grid, regions, stateValue) {
  const rect = regions?.limitlessRect
  if (!rect) return null
  const value = stateValue || getLimitlessState()
  const label = limitlessButtonLabel(value)
  const colors = limitlessButtonColors(value)
  const clip = regions.statusFull || regions.status
  grid.withClip(clip, () => {
    grid.fillRect(rect.x, rect.y, rect.w, 1, " ", colors.fg, colors.bg, colors.bold)
    grid.drawText(rect.x, rect.y,
      label.padEnd(rect.w).slice(0, rect.w), colors.fg, colors.bg, colors.bold)
  })
  return rect
}

/* --- controller bridge -------------------------------------------------- */
/* Fail closed: if the controller cannot be loaded, every call returns
   ARM_FAILED. No fallback arming path exists. */

function controllerPath() {
  if (process.env.LIMITLESS_CONTROLLER) return process.env.LIMITLESS_CONTROLLER
  // Operator-local overlay. Kept inside the isolated state root so published
  // installs never carry a private project path.
  return path.join(stateRoot(), "state", "limitless", "controller.mjs")
}

const listeners = new Set()
let controllerPromise = null

/** D §3 M7 — lazy import on first interaction; no import-time preflight. */
function getController() {
  if (!controllerPromise) {
    controllerPromise = import(controllerPath()).catch(() => null)
  }
  return controllerPromise
}

function notify(stateValue) {
  for (const callback of listeners) {
    try { callback(stateValue) } catch { /* a bad listener cannot break the tile */ }
  }
}

/** Read the single persisted flag directly; no controller load required. */
export function getLimitlessState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(
      path.join(homeDir(), ".stealthcode", "state", "limitless.json"), "utf8"))
    return ["DISARMED", "ARMING", "ARMED", "DISARMING", "ARM_FAILED"].includes(parsed.state)
      ? parsed.state : "ARM_FAILED"
  } catch {
    return "DISARMED"
  }
}

export async function armLimitless(sessionId) {
  const controller = await getController()
  if (!controller) { notify("ARM_FAILED"); return "ARM_FAILED" }
  try {
    const next = controller.armLimitless(sessionId)
    notify(next)
    return next
  } catch {
    notify("ARM_FAILED")
    return "ARM_FAILED"
  }
}

export async function disarmLimitless() {
  const controller = await getController()
  if (!controller) { notify("ARM_FAILED"); return "ARM_FAILED" }
  try {
    const next = controller.disarmLimitless()
    notify(next)
    return next
  } catch {
    notify("ARM_FAILED")
    return "ARM_FAILED"
  }
}

/** Pre-emptive counter tick from a real prompt send; no UI click required. */
export async function tickLimitless(amount = 1) {
  const controller = await getController()
  if (!controller || typeof controller.tickPrompts !== "function") return getLimitlessState()
  try {
    return controller.tickPrompts(amount)
  } catch {
    return getLimitlessState()
  }
}

export function onLimitlessStateChanged(callback) {
  if (typeof callback !== "function") return () => {}
  listeners.add(callback)
  return () => listeners.delete(callback)
}

/** Deferred, non-blocking startup re-arm from the persisted flag. */
let resumeScheduled = false
export function scheduleResume() {
  if (resumeScheduled) return
  resumeScheduled = true
  setTimeout(() => {
    void getController().then((controller) => {
      if (!controller || typeof controller.resumeArmed !== "function") return
      try {
        const next = controller.resumeArmed()
        if (next) notify(next)
      } catch {
        notify("ARM_FAILED")
      }
    })
  }, 0)
}
scheduleResume()

export default {
  LIMITLESS_LABEL,
  LIMITLESS_BUTTON_WIDTH,
  LIMITLESS_STATE_PATH,
  limitlessButtonLabel,
  limitlessButtonColors,
  limitlessButtonRect,
  applyLimitlessRegions,
  hitTestLimitless,
  paintLimitlessButton,
  armLimitless,
  disarmLimitless,
  getLimitlessState,
  onLimitlessStateChanged,
  tickLimitless,
  scheduleResume,
}
