/**
 * Update availability helpers for the TUI boot path.
 *
 * The network check itself lives in scripts/stealthcode-update-check and is
 * detached from the TUI. This module only reads its small JSON cache, so a
 * slow or offline network can never delay a frame.
 */
import fs from "node:fs"
import path from "node:path"
import { stateRoot } from "./platform.js"

export const UPDATE_CACHE_FILE = "update-check.json"

export function updateCachePath(root) {
  const base = root || stateRoot()
  return path.join(base, "state", UPDATE_CACHE_FILE)
}

export function readUpdateCache(root) {
  try {
    const data = JSON.parse(fs.readFileSync(updateCachePath(root), "utf8"))
    if (data && typeof data === "object" && typeof data.latest === "string") return data
  } catch { /* no cache yet */ }
  return null
}

export function readLocalVersion(repoRoot) {
  if (!repoRoot) return ""
  try {
    return fs.readFileSync(path.join(repoRoot, "VERSION"), "utf8").trim()
  } catch {
    return ""
  }
}

/** Numeric dot-segment comparison; ignores a leading v and non-digit suffixes. */
export function compareVersions(a, b) {
  const key = (value) => String(value ?? "").trim().replace(/^[vV]/, "").split(".")
    .map((part) => Number(String(part).match(/^\d+/)?.[0] ?? 0))
  const left = key(a)
  const right = key(b)
  const length = Math.max(left.length, right.length)
  for (let i = 0; i < length; i += 1) {
    const l = left[i] ?? 0
    const r = right[i] ?? 0
    if (l > r) return 1
    if (l < r) return -1
  }
  return 0
}

export function updateAvailable(cache, localVersion) {
  if (!cache?.latest || !localVersion) return false
  return compareVersions(cache.latest, localVersion) > 0
}

export function formatUpdateNotice(cache, localVersion) {
  if (!updateAvailable(cache, localVersion)) return ""
  return `${cache.latest} available (${localVersion} installed) — run 'stealthcode update'`
}

export default {
  UPDATE_CACHE_FILE, updateCachePath, readUpdateCache, readLocalVersion,
  compareVersions, updateAvailable, formatUpdateNotice,
}
