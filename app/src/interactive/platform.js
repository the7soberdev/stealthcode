/** Cross-platform path and environment helpers. Pure; no I/O beyond env. */

import os from "node:os"
import path from "node:path"

export const PLATFORM = process.platform
export const IS_WINDOWS = PLATFORM === "win32"
export const IS_MAC = PLATFORM === "darwin"
export const IS_LINUX = PLATFORM === "linux"

/** HOME on POSIX, USERPROFILE/HOMEDRIVE+HOMEPATH on Windows, os.homedir() fallback. */
export function homeDir() {
  if (process.env.HOME) return process.env.HOME
  if (process.env.USERPROFILE) return process.env.USERPROFILE
  if (process.env.HOMEDRIVE && process.env.HOMEPATH) {
    return `${process.env.HOMEDRIVE}${process.env.HOMEPATH}`
  }
  return os.homedir()
}

/** Repo-local config/data/state roots, overridden by STEALTHCODE_ROOT. */
export function stateRoot() {
  return process.env.STEALTHCODE_ROOT || path.join(homeDir(), ".stealthcode")
}

export function configRoot() {
  return process.env.XDG_CONFIG_HOME || path.join(homeDir(), ".config")
}

export function dataRoot() {
  return process.env.XDG_DATA_HOME || path.join(homeDir(), ".local", "share")
}

export function cacheRoot() {
  return process.env.XDG_CACHE_HOME || path.join(homeDir(), ".cache")
}

/** Join with the host separator. Never hardcode '/'. */
export function hostPath(...parts) {
  return path.join(...parts)
}

export default {
  PLATFORM, IS_WINDOWS, IS_MAC, IS_LINUX,
  homeDir, stateRoot, configRoot, dataRoot, cacheRoot, hostPath,
}
