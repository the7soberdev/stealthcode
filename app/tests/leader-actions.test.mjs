import { test } from "node:test"
import assert from "node:assert/strict"

process.env.STEALTHCODE_TEST = "1"
const {
  resetInputForTests, feedInput, inputSnapshot, renderFrameForTests, transportCalls,
  injectEngineMessagesForTests,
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

test("find bar jumps the transcript to each matched message", () => {
  resetInputForTests()
  feedInput("zqx needle target\r")
  for (let i = 0; i < 40; i += 1) feedInput(`filler message ${i}\r`)
  feedInput("zqx needle tail\r")
  renderFrameForTests({ width: 100, height: 24 })
  feedInput("\x18fzqx")
  const snap = inputSnapshot()
  assert.equal(snap.findBar.open, true)
  assert.equal(snap.findBar.matches.length, 2)
  assert.equal(snap.findBar.index, 0)
  assert.ok(snap.scroll > 0, `viewport moved off the tail, scroll=${snap.scroll}`)
  let frame = renderFrameForTests({ width: 100, height: 24 }).lines.join("\n")
  assert.match(frame, /zqx needle target/)

  feedInput("\r")
  const after = inputSnapshot()
  assert.equal(after.findBar.index, 1)
  assert.notEqual(after.scroll, snap.scroll, "Enter moves to the second match's row")
  frame = renderFrameForTests({ width: 100, height: 24 }).lines.join("\n")
  assert.match(frame, /zqx needle tail/)

  feedInput("\x1b")
  assert.equal(inputSnapshot().findBar.open, false)
})

test("settings filtering keeps arrow navigation on visible rows", () => {
  resetInputForTests()
  feedInput("\x18s")
  feedInput("\t") // Appearance
  feedInput("stealthcode")
  feedInput("\x1b[B") // down: must clamp to the single visible row
  feedInput("\r")
  assert.equal(inputSnapshot().themePicker.open, true, "Enter activates the filtered theme row")
  feedInput("\x1b")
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

test("/undo stages and commits an engine revert when a message id is known", () => {
  resetInputForTests({ session: "ses_undo_1" })
  injectEngineMessagesForTests([
    { id: "msg_u1", role: "user", content: [{ type: "text", text: "first msg" }] },
  ])
  feedInput("first msg\r")
  feedInput("/undo\r")
  assert.ok(transportCalls.some((c) => c.route === "/api/session/ses_undo_1/revert/stage"
    && c.body?.messageID === "msg_u1"))
  assert.ok(transportCalls.some((c) => c.route === "/api/session/ses_undo_1/revert/commit"))
})
