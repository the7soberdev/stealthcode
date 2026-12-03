import { test } from "node:test"
import assert from "node:assert/strict"
import { parseServerDraft, mergeServerConfig } from "../src/interactive/mcp-add.js"

process.env.STEALTHCODE_TEST = "1"
const { resetInputForTests, feedInput, inputSnapshot } = await import("../bin/interface.mjs")

test("lowercase c types into the composer", () => {
  resetInputForTests()
  feedInput("c")
  assert.equal(inputSnapshot().composer, "c")
})

test("bracketed paste inserts text immediately without submitting newlines", () => {
  resetInputForTests()
  feedInput("\x1b[200~line one\nline two\x1b[201~")
  const snap = inputSnapshot()
  assert.equal(snap.composer, "line one\nline two")
  assert.deepEqual(snap.transportCalls ?? [], [])
  assert.equal(snap.composer.includes("\n"), true)
})

test("ctrl+l fully clears the composer", () => {
  resetInputForTests()
  feedInput("long draft body")
  feedInput("\x0c")
  const snap = inputSnapshot()
  assert.equal(snap.composer, "")
  assert.equal(snap.cursor, 0)
})

test("MCP add draft parses local argv and remote URL without shell strings", () => {
  const local = parseServerDraft("my tool", "local", "node /tmp/server.mjs --port 1")
  assert.equal(local.error, undefined)
  assert.deepEqual(local.server.definition.command, ["node", "/tmp/server.mjs", "--port", "1"])
  const remote = parseServerDraft("remote", "remote", "https://mcp.example.test/mcp")
  assert.equal(remote.server.definition.url, "https://mcp.example.test/mcp")
  assert.equal(parseServerDraft("bad", "remote", "nope").error.includes("http"), true)
  const merged = mergeServerConfig({ mcp: { servers: { existing: { type: "local", command: ["x"] } } } },
    local.server.id, local.server.definition)
  assert.ok(merged.mcp.servers.existing)
  assert.ok(merged.mcp.servers["my-tool"])
})
