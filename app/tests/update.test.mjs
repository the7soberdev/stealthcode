import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "sc-update-"))
process.env.STEALTHCODE_ROOT = ROOT
process.env.STEALTHCODE_TEST = "1"

const {
  compareVersions, updateCachePath, readUpdateCache, readLocalVersion,
  updateAvailable, formatUpdateNotice,
} = await import("../src/interactive/index.js")

test("version comparison handles v prefixes and different segment counts", () => {
  assert.equal(compareVersions("1.1.11", "1.0.9"), 1)
  assert.equal(compareVersions("v1.1.11", "1.1.11"), 0)
  assert.equal(compareVersions("1.1", "1.1.0"), 0)
  assert.equal(compareVersions("1.10.0", "1.9.9"), 1)
  assert.equal(compareVersions("1.0.0", "2.0.0"), -1)
  assert.equal(compareVersions("", "1.0.0"), -1)
})

test("cache read fails soft and notices only fire for newer versions", () => {
  assert.equal(readUpdateCache(ROOT), null)
  assert.equal(updateAvailable(null, "1.0.0"), false)
  assert.equal(formatUpdateNotice(null, "1.0.0"), "")

  const file = updateCachePath(ROOT)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify({ latest: "1.1.11", checkedAt: 1 }))
  assert.deepEqual(readUpdateCache(ROOT), { latest: "1.1.11", checkedAt: 1 })
  assert.equal(formatUpdateNotice(readUpdateCache(ROOT), "1.0.0"),
    "1.1.11 available (1.0.0 installed) — run 'stealthcode update'")
  assert.equal(formatUpdateNotice(readUpdateCache(ROOT), "1.1.11"), "")
})

test("local version comes from the single VERSION file", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "sc-version-"))
  fs.writeFileSync(path.join(repo, "VERSION"), "1.1.11\n")
  assert.equal(readLocalVersion(repo), "1.1.11")
  assert.equal(readLocalVersion(path.join(repo, "missing")), "")
})

test("repo carries a single source-of-truth version", () => {
  const repo = path.resolve(process.cwd())
  assert.equal(fs.readFileSync(path.join(repo, "VERSION"), "utf8").trim(), "1.1.11")
  const pkg = JSON.parse(fs.readFileSync(path.join(repo, "package.json"), "utf8"))
  assert.equal(pkg.version, "1.1.11")
})
