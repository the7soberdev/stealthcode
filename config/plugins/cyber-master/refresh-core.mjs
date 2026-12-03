import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"

function hashText(text) {
  return crypto.createHash("sha256").update(text).digest("hex").slice(0, 16)
}

function pad(n) {
  return String(n).padStart(2, "0")
}

function versionStamp(date, prevVersion) {
  const day = `${date.getUTCFullYear()}.${pad(date.getUTCMonth() + 1)}.${pad(date.getUTCDate())}`
  let seq = 1
  if (typeof prevVersion === "string" && prevVersion.startsWith(`${day}.`)) {
    seq = (parseInt(prevVersion.slice(day.length + 1), 10) || 0) + 1
  }
  return `${day}.${seq}`
}

function atomicWrite(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  fs.writeFileSync(tmp, text)
  fs.renameSync(tmp, file)
}

/**
 * Compare the prompt library against the stored manifest and advance the
 * revision when anything changed. State lives outside the config tree so
 * writes here never trigger OpenCode config hot-reload.
 */
export function syncState(promptDir, stateDir, force = false) {
  fs.mkdirSync(stateDir, { recursive: true })
  const manifestPath = path.join(stateDir, "manifest.json")
  const changelogPath = path.join(stateDir, "CHANGELOG.md")

  let prev = null
  try {
    prev = JSON.parse(fs.readFileSync(manifestPath, "utf8"))
  } catch {}

  const names = fs.readdirSync(promptDir).filter((n) => n.endsWith(".md")).sort()
  const packets = {}
  const changes = []

  for (const name of names) {
    const text = fs.readFileSync(path.join(promptDir, name), "utf8").trim()
    const sha256 = hashText(text)
    const bytes = Buffer.byteLength(text)
    const old = prev?.packets?.[name]

    if (!old) {
      changes.push(`+ ${name} — new, ${bytes}B, ${sha256}`)
      packets[name] = { sha256, bytes, rev: 1 }
    } else if (old.sha256 !== sha256) {
      const rev = (Number(old.rev) || 1) + 1
      changes.push(`~ ${name} — rev ${old.rev || 1} -> ${rev}, ${bytes}B, ${sha256}`)
      packets[name] = { sha256, bytes, rev }
    } else {
      packets[name] = old
    }
  }

  for (const name of Object.keys(prev?.packets ?? {})) {
    if (!(name in packets)) changes.push(`- ${name} — removed`)
  }

  const now = new Date()
  let manifest = prev
  let wrote = false

  if (!prev || changes.length || force) {
    const version = versionStamp(now, prev?.version)
    if (force && !changes.length) changes.push("= forced refresh, no packet changes")
    manifest = { version, generated: now.toISOString(), packets }
    atomicWrite(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

    const snapshotsDir = path.join(stateDir, "snapshots")
    fs.mkdirSync(snapshotsDir, { recursive: true })
    atomicWrite(path.join(snapshotsDir, `${manifest.version}.json`), `${JSON.stringify(manifest, null, 2)}\n`)

    const section = [
      `## ${version} — ${now.toISOString()}`,
      ...(changes.length ? changes : ["(initial state)"]),
      "",
    ].join("\n")
    let existing = ""
    try {
      existing = fs.readFileSync(changelogPath, "utf8")
    } catch {}
    atomicWrite(changelogPath, `${section}${existing ? `\n${existing}` : ""}`)
    wrote = true
  }

  return { manifest, changes, wrote, manifestPath, changelogPath }
}
