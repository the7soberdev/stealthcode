import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

// import.meta.dirname is Node >=20; the repo also runs under /usr/bin/node (18).
const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)), "..")
const CLI = path.join(ROOT, "bin/stealthcode")

const run = (...args) =>
  execFileSync(CLI, args, { encoding: "utf8", timeout: 15000 })

test("CLI is executable", () => {
  assert.equal(fs.statSync(CLI).mode & 0o111, 0o111)
})

test("--version prints stealthcode 1.1.11, not the core version", () => {
  assert.match(run("--version"), /^stealthcode 1\.1\.11\n$/)
  assert.match(run("-v"), /^stealthcode 1\.1\.11\n$/)
})

test("--help lists all documented commands and the no-ui mode", () => {
  const out = run("--help")
  for (const token of ["--no-ui", "--serve", "--version", "verify", "service", "mcp", "plugin", "run", "--prompt"]) {
    assert.ok(out.includes(token), `help missing ${token}`)
  }
})

test("version in package.json matches the CLI", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"))
  assert.equal(pkg.version, "1.1.11")
  assert.equal(pkg.bin.stealthcode, "bin/stealthcode")
  assert.equal(pkg.stealthcode.opencode, "2.1.2")
  assert.equal(pkg.stealthcode.install, false)
})

test("launcher exists and isolates XDG roots", () => {
  const launch = path.join(ROOT, "scripts/stealthcode-launch")
  const src = fs.readFileSync(launch, "utf8")
  for (const key of ["XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME", "XDG_CACHE_HOME", "OPENCODE_DB"]) {
    assert.ok(src.includes(key), `launcher missing ${key}`)
  }
})

test("headless mode uses the serve subcommand, not --server", () => {
  const cli = fs.readFileSync(CLI, "utf8")
  assert.match(cli, /--no-ui\|--serve/)
  assert.match(cli, /exec "\$LAUNCHER" serve/)
  assert.doesNotMatch(cli, /exec "\$LAUNCHER" --server/)
})

test("installer is idempotent and preserves existing config", () => {
  const src = fs.readFileSync(path.join(ROOT, "scripts/install.sh"), "utf8")
  assert.match(src, /if \[\[ ! -f .*opencode\.json/)
  assert.match(src, /not overwritten/)
  assert.match(src, /STEALTHCODE_PREFIX/)
  assert.match(src, /STEALTHCODE_ROOT/)
})
