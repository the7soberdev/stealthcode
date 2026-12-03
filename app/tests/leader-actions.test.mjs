import { test } from "node:test"
import assert from "node:assert/strict"

process.env.STEALTHCODE_TEST = "1"
const {
  resetInputForTests, feedInput, inputSnapshot, renderFrameForTests, transportCalls,
} = await import("../bin/interface.mjs")

test("ctrl+x b toggles sidebar visibility and ctrl+x enter queues prompt", () => {
  resetInputForTests()
  let frame = renderFrameForTests({ width: 120, height: 32 })
  assert.ok(frame.regions.rightPanel, "rightPanel visible at 120x32")

  feedInput("\x18b")
  assert.equal(inputSnapshot().sidebarHidden, true)
  frame = renderFrameForTests({ width: 120, height: 32 })
  assert.equal(frame.regions.rightPanel, null)

  feedInput("queued task\x18\r")
  const snap = inputSnapshot()
  assert.equal(snap.composer, "")
  assert.deepEqual(snap.queuedPrompts, ["queued task"])
})

test("ctrl+x f opens find bar and matches transcript messages", () => {
  resetInputForTests()
  feedInput("alpha beta gamma\r")
  feedInput("\x18fbeta")
  const snap = inputSnapshot()
  assert.equal(snap.findBar.open, true)
  assert.equal(snap.findBar.matches.length, 1)
  const frame = renderFrameForTests({ width: 100, height: 24 }).lines.join("\n")
  assert.match(frame, /find > beta/)
  feedInput("\x1b")
  assert.equal(inputSnapshot().findBar.open, false)
})

test("/compact, /undo, /redo, /rename, /export, /share, /unshare execute cleanly", () => {
  resetInputForTests({ session: "ses_act_1" })
  feedInput("first msg\r")
  feedInput("/undo\r")
  assert.match(inputSnapshot().notice, /undid/)
  feedInput("/redo\r")
  assert.match(inputSnapshot().notice, /redid/)
  feedInput("/compact\r")
  assert.ok(transportCalls.some((c) => c.route === "/api/session/ses_act_1/compact"))
  feedInput("/rename My Session\r")
  assert.ok(transportCalls.some((c) => c.method === "PATCH" && c.route === "/api/session/ses_act_1" && c.body?.title === "My Session"))
  feedInput("/export\r")
  assert.match(inputSnapshot().notice, /exported/)
  feedInput("/share\r")
  assert.ok(transportCalls.some((c) => c.method === "POST" && c.route === "/api/session/ses_act_1/share"))
  feedInput("/unshare\r")
  assert.ok(transportCalls.some((c) => c.method === "DELETE" && c.route === "/api/session/ses_act_1/share"))
})
