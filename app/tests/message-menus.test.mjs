import { test } from "node:test"
import assert from "node:assert/strict"

process.env.STEALTHCODE_TEST = "1"
const {
  resetInputForTests, feedInput, inputSnapshot, renderFrameForTests,
  injectThinkingForTests, injectShellRunnerForTests, transportCalls,
  injectEngineMessagesForTests,
} = await import("../bin/interface.mjs")

test("submitting while busy queues prompt, renders [QUEUED #1], and clicking opens steer/edit/delete menu", () => {
  resetInputForTests({ session: "ses_q_menu" })
  injectThinkingForTests(true)

  feedInput("follow up task\r")
  let snap = inputSnapshot()
  assert.deepEqual(snap.queuedPrompts, ["follow up task"])
  let frame = renderFrameForTests({ width: 100, height: 24 })
  const qRow = frame.lines.findIndex((l) => l.includes("[QUEUED #1]"))
  assert.ok(qRow >= 0, "queued row rendered")

  // Click on [QUEUED #1]
  feedInput(`\x1b[<0;${frame.regions.transcript.x + 5};${qRow + 1}M`)
  snap = inputSnapshot()
  assert.equal(snap.messageMenu.open, true)
  assert.equal(snap.messageMenu.kind, "queued")
  assert.deepEqual(snap.messageMenu.options, ["Steer / Send now", "Edit in composer", "Delete from queue"])

  // Select "Edit in composer" (Down + Enter)
  feedInput("\x1b[B\r")
  snap = inputSnapshot()
  assert.equal(snap.messageMenu.open, false)
  assert.equal(snap.composer, "follow up task")
  assert.deepEqual(snap.queuedPrompts, [])

  // Re-queue and delete from queue
  feedInput("\r")
  frame = renderFrameForTests({ width: 100, height: 24 })
  const qRow2 = frame.lines.findIndex((l) => l.includes("[QUEUED #1]"))
  feedInput(`\x1b[<0;${frame.regions.transcript.x + 5};${qRow2 + 1}M`)
  feedInput("\x1b[B\x1b[B\r")
  assert.deepEqual(inputSnapshot().queuedPrompts, [])
})

test("clicking a user message opens menu with Revert, Edit & Steer, Queue, Delete, Copy", () => {
  resetInputForTests({ session: "ses_u_menu" })
  feedInput("my prompt\r")
  const frame = renderFrameForTests({ width: 100, height: 24 })
  const uRow = frame.lines.findIndex((l) => l.includes("my prompt"))
  assert.ok(uRow >= 0)

  feedInput(`\x1b[<0;${frame.regions.transcript.x + 5};${uRow + 1}M`)
  let snap = inputSnapshot()
  assert.equal(snap.messageMenu.open, true)
  assert.equal(snap.messageMenu.kind, "user")
  assert.deepEqual(snap.messageMenu.options, ["Revert to here", "Edit & Steer", "Queue", "Delete", "Copy"])

  // Delete (index 3: 3x Down + Enter)
  feedInput("\x1b[B\x1b[B\x1b[B\r")
  snap = inputSnapshot()
  assert.equal(snap.messages.length, 0)
  assert.match(snap.notice, /deleted message/)
})

test("clicking a user message Revert truncates and stages an engine revert", () => {
  resetInputForTests({ session: "ses_rev_menu" })
  injectEngineMessagesForTests([
    { id: "msg_engine_2", role: "user", content: [{ type: "text", text: "second" }] },
  ])
  feedInput("first\r")
  feedInput("second\r")
  const frame = renderFrameForTests({ width: 100, height: 24 })
  const uRow = frame.lines.findIndex((l) => l.includes("second"))
  feedInput(`\x1b[<0;${frame.regions.transcript.x + 5};${uRow + 1}M`)
  feedInput("\r") // Revert to here (index 0)
  const snap = inputSnapshot()
  assert.equal(snap.messages.length, 1)
  assert.equal(snap.messages[0].text, "first")
  assert.ok(transportCalls.some((c) => c.route === "/api/session/ses_rev_menu/revert/stage"
    && c.body?.messageID === "msg_engine_2"))
  assert.ok(transportCalls.some((c) => c.route === "/api/session/ses_rev_menu/revert/commit"))
})

test("clicking an AI/tool block opens Copy answer, Reload answer, Toggle menu", () => {
  resetInputForTests({ session: "ses_ai_menu" })
  injectShellRunnerForTests(() => "ai tool out")
  feedInput("ask something\r")
  feedInput("!echo hi\r")
  const frame = renderFrameForTests({ width: 100, height: 24 })
  const bRow = frame.lines.findIndex((l) => l.includes("bash"))
  assert.ok(bRow >= 0)

  feedInput(`\x1b[<0;${frame.regions.transcript.x + 5};${bRow + 1}M`)
  let snap = inputSnapshot()
  assert.equal(snap.messageMenu.open, true)
  assert.equal(snap.messageMenu.kind, "assistant")
  assert.deepEqual(snap.messageMenu.options, ["Copy answer", "Reload answer", "Toggle expand/collapse"])

  // Select "Reload answer" (Down + Enter)
  feedInput("\x1b[B\r")
  snap = inputSnapshot()
  assert.equal(snap.messageMenu.open, false)
  assert.ok(transportCalls.filter((c) => c.route === "/api/session/ses_ai_menu/prompt").length >= 2)
})
