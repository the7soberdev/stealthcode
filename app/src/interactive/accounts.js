/**
 * Account + key-pool inventory and mutation for the Accounts modal.
 *
 * Sources:
 *   main    ~/.stealthcode/data/opencode/auth.json  (OpenCode provider credentials)
 *   pool    ~/.config/egress-rotator/keys.txt       (egress-rotator key pool,
 *                                                    ordered; earlier = higher priority)
 *
 * Secrets are masked for rendering. Every mutation keeps a timestamped backup
 * and writes atomically with mode 0600. Nothing here prints secrets.
 */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

export function stateRoot() {
  return process.env.STEALTHCODE_ROOT || path.join(os.homedir(), ".stealthcode")
}

export function authFile() {
  if (process.env.STEALTHCODE_AUTH_FILE) return process.env.STEALTHCODE_AUTH_FILE
  return path.join(stateRoot(), "data", "opencode", "auth.json")
}

export function poolFile() {
  return process.env.EGRESS_POOL_FILE
    || path.join(os.homedir(), ".config", "egress-rotator", "keys.txt")
}

export function maskKey(value) {
  const s = String(value ?? "").trim()
  if (!s) return ""
  if (s.length <= 8) return "*".repeat(s.length)
  return `${s.slice(0, 5)}…${s.slice(-4)}`
}

function readJson(file, fallback = {}) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"))
    return parsed && typeof parsed === "object" ? parsed : fallback
  } catch {
    return fallback
  }
}

function checkpoint(file) {
  try {
    if (fs.existsSync(file)) {
      fs.copyFileSync(file, `${file}.bak_accounts_${Date.now()}`)
    }
  } catch { /* backup best effort */ }
}

function atomicWrite(file, contents) {
  const dir = path.dirname(file)
  fs.mkdirSync(dir, { recursive: true })
  const tmp = `${file}.tmp_${process.pid}_${Date.now()}`
  fs.writeFileSync(tmp, contents, { mode: 0o600 })
  fs.renameSync(tmp, file)
  try { fs.chmodSync(file, 0o600) } catch { /* keep written file */ }
}

// ------------------------------------------------------------ key pool file

/** Raw pool file split into preserved comment lines + active key lines. */
export function readPoolRaw() {
  let raw = ""
  try { raw = fs.readFileSync(poolFile(), "utf8") } catch { return { comments: [], keys: [] } }
  const comments = []
  const keys = []
  for (const line of raw.split("\n")) {
    const trimmed = line.trim()
    if (!trimmed) continue
    if (trimmed.startsWith("#")) { comments.push(line); continue }
    keys.push(trimmed)
  }
  return { comments, keys }
}

export function writePoolKeys(keys) {
  const file = poolFile()
  const { comments } = readPoolRaw()
  checkpoint(file)
  const body = [...comments, ...keys].join("\n")
  atomicWrite(file, `${body}\n`)
  reloadRotator()
}

export function reloadRotator() {
  try {
    execFileSync("systemctl", ["--user", "reload", "egress-rotator"], { timeout: 5000, stdio: "ignore" })
    return true
  } catch {
    try {
      execFileSync("systemctl", ["--user", "restart", "egress-rotator"], { timeout: 5000, stdio: "ignore" })
      return true
    } catch {
      return false
    }
  }
}

function findPoolIndex(ref, keys) {
  const s = String(ref ?? "").trim()
  if (!s) return -1
  // numeric id: pool-N, N, or raw line number
  const poolMatch = /^pool-(\d+)$/.exec(s)
  const numeric = poolMatch ? Number(poolMatch[1]) : Number(s)
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= keys.length) return numeric - 1
  // exact key value
  let idx = keys.indexOf(s)
  if (idx >= 0) return idx
  // masked value or substring match
  idx = keys.findIndex((k) => maskKey(k) === s || k.endsWith(s.slice(-4)) && s.includes("…"))
  return idx
}

// ------------------------------------------------------------ listing

export function listAccounts() {
  const auth = readJson(authFile(), {})
  const main = []
  const apis = []

  for (const [id, entry] of Object.entries(auth)) {
    if (!entry || typeof entry !== "object") continue
    const provider = id
    if (entry.type === "api" && entry.key) {
      const acc = {
        source: "main",
        id,
        provider,
        type: "api",
        keyMasked: maskKey(entry.key),
        email: entry.metadata?.email || "",
        accountID: entry.metadata?.accountID || "",
      }
      main.push(acc)
      apis.push(acc)
    } else {
      main.push({
        source: "main",
        id,
        provider,
        type: entry.type || "oauth",
        keyMasked: "",
        email: entry.metadata?.email || "",
        accountID: entry.metadata?.accountID || "",
      })
    }
  }

  const poolKeys = readPoolRaw().keys
  const pooled = poolKeys.map((k, i) => ({
    source: "pool",
    id: `pool-${i + 1}`,
    provider: "opencode",
    type: "api",
    keyMasked: maskKey(k),
    email: "",
    accountID: "",
    priority: i + 1,
    isPrimary: i === 0,
  }))
  apis.push(...pooled)

  return { main, pooled, apis }
}

// ------------------------------------------------------------ pool mutations

export function addPoolKey(key) {
  const k = String(key ?? "").trim()
  if (!k) throw new Error("empty key")
  const { keys } = readPoolRaw()
  if (keys.includes(k)) throw new Error("key already pooled")
  keys.push(k)
  writePoolKeys(keys)
  return { added: maskKey(k), count: keys.length }
}

export function removePoolKey(ref) {
  const { keys } = readPoolRaw()
  const idx = findPoolIndex(ref, keys)
  if (idx < 0) throw new Error(`no pooled key matching ${String(ref).slice(0, 24)}`)
  const removed = keys[idx]
  keys.splice(idx, 1)
  writePoolKeys(keys)
  return { removed: maskKey(removed), count: keys.length }
}

export function changePoolKey(ref, newKey) {
  const replacement = String(newKey ?? "").trim()
  if (!replacement) throw new Error("empty replacement key")
  const { keys } = readPoolRaw()
  const idx = findPoolIndex(ref, keys)
  if (idx < 0) throw new Error(`no pooled key matching ${String(ref).slice(0, 24)}`)
  const old = keys[idx]
  keys[idx] = replacement
  if (keys.filter((k) => k === replacement).length > 1) throw new Error("replacement key already pooled")
  writePoolKeys(keys)
  return { changed: maskKey(old), to: maskKey(replacement) }
}

export function setPoolPriority(ref, priority) {
  const { keys } = readPoolRaw()
  const idx = findPoolIndex(ref, keys)
  if (idx < 0) throw new Error(`no pooled key matching ${String(ref).slice(0, 24)}`)
  const want = Number(priority)
  if (!Number.isInteger(want) || want < 1) throw new Error("priority must be a positive integer")
  const [item] = keys.splice(idx, 1)
  keys.splice(Math.min(want - 1, keys.length), 0, item)
  writePoolKeys(keys)
  return { id: `pool-${Math.min(want, keys.length)}`, priority: keys.indexOf(item) + 1 }
}

// ------------------------------------------------------------ main mutations

export function addMainAccount(provider, key) {
  const id = String(provider || "opencode").trim() || "opencode"
  const k = String(key ?? "").trim()
  if (!k) throw new Error("empty key")
  const file = authFile()
  const auth = readJson(file, {})
  checkpoint(file)
  auth[id] = { ...(auth[id] || {}), type: "api", key: k }
  atomicWrite(file, `${JSON.stringify(auth, null, 2)}\n`)
  return { provider: id, keyMasked: maskKey(k) }
}

export function removeMainAccount(provider) {
  const id = String(provider ?? "").trim()
  if (!id) throw new Error("empty provider")
  const file = authFile()
  const auth = readJson(file, {})
  if (!(id in auth)) throw new Error(`no account ${id}`)
  checkpoint(file)
  delete auth[id]
  atomicWrite(file, `${JSON.stringify(auth, null, 2)}\n`)
  return { removed: id }
}

export function changeMainAccount(provider, newKey) {
  const id = String(provider ?? "").trim()
  const k = String(newKey ?? "").trim()
  if (!k) throw new Error("empty replacement key")
  const file = authFile()
  const auth = readJson(file, {})
  if (!(id in auth)) throw new Error(`no account ${id}`)
  checkpoint(file)
  auth[id] = { ...(auth[id] || {}), type: "api", key: k }
  atomicWrite(file, `${JSON.stringify(auth, null, 2)}\n`)
  return { provider: id, keyMasked: maskKey(k) }
}

export default { listAccounts, addPoolKey, removePoolKey, changePoolKey, setPoolPriority }

/** Return the raw secret for rendering behind an explicit reveal toggle. */
export function revealKey(source, id) {
  if (source === "pool") {
    const keys = readPoolRaw().keys
    const idx = findPoolIndex(id, keys)
    return idx >= 0 ? keys[idx] : ""
  }
  if (source === "main") {
    const auth = readJson(authFile(), {})
    const entry = auth[id]
    return entry?.type === "api" ? String(entry.key || "") : "(oauth account — no api key)"
  }
  return ""
}
