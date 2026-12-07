/**
 * Open the bundled (or hosted) support pages in the system browser.
 *
 * The browser launch is detached and never blocks the TUI. No credentials,
 * tokens or session data are ever placed in a URL. A runner can be injected
 * for tests, so nothing here has to touch a real browser in a unit test.
 */
import { spawn } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { IS_MAC, IS_WINDOWS } from "./platform.js"
import { SUPPORT_URL, LIMITLESS_GUIDE_URL, ACCOUNTS_GUIDE_URL } from "./onboarding.js"

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(HERE, "../../..")

export function bundledDoc(relative) {
  const file = path.resolve(REPO_ROOT, relative)
  return fs.existsSync(file) ? file : null
}

export function bundledDocUrl(relative) {
  const file = bundledDoc(relative)
  return file ? pathToFileURL(file).toString() : null
}

/**
 * Resolve a page URL. A published install can point at hosted docs with an
 * env var; the bundled HTML is the default so the link works offline.
 */
export function resolveDocUrl(kind = "support") {
  const envKey = {
    support: "STEALTHCODE_SUPPORT_URL",
    limitless: "STEALTHCODE_LIMITLESS_URL",
    accounts: "STEALTHCODE_ACCOUNTS_URL",
  }[kind] || "STEALTHCODE_SUPPORT_URL"
  if (process.env[envKey]) return process.env[envKey]
  if (process.env.STEALTHCODE_DOCS_HOSTED === "1") {
    if (kind === "limitless") return LIMITLESS_GUIDE_URL
    if (kind === "accounts") return ACCOUNTS_GUIDE_URL
    return SUPPORT_URL
  }
  const local = {
    support: bundledDocUrl("docs/site/index.html"),
    limitless: bundledDocUrl("docs/site/limitless.html"),
    accounts: bundledDocUrl("docs/site/accounts.html"),
  }[kind] || bundledDocUrl("docs/site/index.html")
  if (local) return local
  if (kind === "limitless") return LIMITLESS_GUIDE_URL
  if (kind === "accounts") return ACCOUNTS_GUIDE_URL
  return SUPPORT_URL
}

function commandFor(url) {
  if (IS_MAC) return { cmd: "open", args: [url] }
  if (IS_WINDOWS) return { cmd: "cmd", args: ["/c", "start", "", url] }
  return { cmd: "xdg-open", args: [url] }
}

/** Default runner. Returns true when the browser process was launched. */
export function defaultRunner(url) {
  const { cmd, args } = commandFor(url)
  try {
    const child = spawn(cmd, args, { detached: true, stdio: "ignore", windowsHide: true })
    child.on("error", () => {})
    child.unref()
    return true
  } catch {
    return false
  }
}

export function openBrowser(url, runner = defaultRunner) {
  const target = String(url || "")
  if (!/^(https?:\/\/|file:\/\/)/.test(target)) return false
  return runner(target) !== false
}

export function openSupport(kind = "support", runner = defaultRunner) {
  return openBrowser(resolveDocUrl(kind), runner)
}

export default {
  REPO_ROOT, bundledDoc, bundledDocUrl, resolveDocUrl,
  defaultRunner, openBrowser, openSupport,
}
