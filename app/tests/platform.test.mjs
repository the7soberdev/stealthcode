import test from "node:test"
import assert from "node:assert/strict"
import os from "node:os"
import path from "node:path"
import fs from "node:fs"
import { fileURLToPath } from "node:url"
import { homeDir, stateRoot, hostPath, PLATFORM } from "../src/interactive/platform.js"

test("homeDir uses env/os.homedir, never a hardcoded Linux fallback", () => {
  const home = homeDir()
  assert.ok(home && home.length > 0)
  assert.equal(home, process.env.HOME || process.env.USERPROFILE || os.homedir())
  const here = path.dirname(fileURLToPath(import.meta.url))
  const source = fs.readFileSync(path.join(here, "..", "src", "interactive", "platform.js"), "utf8")
  assert.ok(!source.includes('"~/project"'))
})

test("stateRoot and hostPath use host separators", () => {
  const root = stateRoot()
  assert.ok(root.length > 0)
  const joined = hostPath("a", "b", "c")
  assert.equal(joined, path.join("a", "b", "c"))
  assert.ok(["linux", "darwin", "win32"].includes(PLATFORM) || PLATFORM.length > 0)
})
