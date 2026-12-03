import { test } from "node:test"
import assert from "node:assert/strict"

import { buildSessionRows, cycleAgentName } from "../src/interactive/modals.js"

process.env.STEALTHCODE_TEST = "1"
const {
  resetInputForTests, feedInput, inputSnapshot, renderFrameForTests,
  injectSessionsForTests, transportCalls,
} = await import("../bin/interface.mjs")

test("shift+tab cycles primary agents and /agents or F2 opens agent picker", () => {
  assert.equal(cycleAgentName("Build"), "Plan")
  assert.equal(cycleAgentName("Plan"), "Build")

  resetInputForTests()
  feedInput("\x1b[Z")
  assert.equal(inputSnapshot().agentPicker.agent, "Plan")

  feedInput("\x1bOQ")
  let snap = inputSnapshot()
  assert.equal(snap.agentPicker.open, true)
  const frame = renderFrameForTests({ width: 100, height: 24 }).lines.join("\n")
  assert.match(frame, /agent picker/)

  feedInput("abliterate\r")
  snap = inputSnapshot()
  assert.equal(snap.agentPicker.open, false)
  assert.equal(snap.agentPicker.agent, "abliterate")
})

test("session picker groups by date and supports pin, rename, delete, switch", () => {
  const now = new Date("2026-11-30T12:00:00Z").getTime()
  const rows = buildSessionRows([
    { id: "s1", title: "Today chat", time: { updated: now - 1000 } },
    { id: "s2", title: "Old chat", time: { updated: now - 20 * 86_400_000 } },
  ], { activeId: "s1", pinnedIds: new Set(["s2"]), now })
  assert.equal(rows[0].label, "── Pinned ──")
  assert.equal(rows[1].id, "s2")
  assert.equal(rows[2].label, "── Today ──")

  resetInputForTests({ session: "s1" })
  injectSessionsForTests([
    { id: "s1", title: "First", time: { updated: Date.now() } },
    { id: "s2", title: "Second", time: { updated: Date.now() - 3600_000 } },
  ])
  feedInput("/session\r")
  let snap = inputSnapshot()
  assert.equal(snap.sessionPicker.open, true)

  // Pin first session (ctrl+f)
  feedInput("\x06")
  assert.deepEqual(inputSnapshot().sessionPicker.pinned, ["s1"])

  // Rename first session (ctrl+r)
  feedInput("\x12\x7f\x7f\x7f\x7f\x7fRenamed\r")
  const patch = transportCalls.find((c) => c.method === "PATCH" && c.route === "/api/session/s1")
  assert.ok(patch)
  assert.deepEqual(patch.body, { title: "Renamed" })

  // Delete first session (ctrl+d)
  feedInput("\x04")
  const del = transportCalls.find((c) => c.method === "DELETE" && c.route === "/api/session/s1")
  assert.ok(del)

  // Enter switches to remaining session s2
  feedInput("\r")
  snap = inputSnapshot()
  assert.equal(snap.sessionPicker.open, false)
  assert.equal(snap.sessionPicker.sessionID, "s2")
})

test("/help opens help modal and Enter inserts selected command", () => {
  resetInputForTests()
  feedInput("/help\r")
  let snap = inputSnapshot()
  assert.equal(snap.helpModal.open, true)
  const frame = renderFrameForTests({ width: 100, height: 24 }).lines.join("\n")
  assert.match(frame, /help & keybinds/)

  feedInput("/compact\r")
  snap = inputSnapshot()
  assert.equal(snap.helpModal.open, false)
  assert.equal(snap.composer, "/compact ")
})

test("/mcp opens MCP modal", () => {
  resetInputForTests()
  feedInput("/mcp\r")
  const snap = inputSnapshot()
  assert.equal(snap.mcpModal.open, true)
  const frame = renderFrameForTests({ width: 100, height: 24 }).lines.join("\n")
  assert.match(frame, /MCP servers/)
  feedInput("\x1b")
  assert.equal(inputSnapshot().mcpModal.open, false)
})
