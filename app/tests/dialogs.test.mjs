import { test } from "node:test"
import assert from "node:assert/strict"

import { classifyEvent } from "../src/interactive/stream.js"

process.env.STEALTHCODE_TEST = "1"
const {
  resetInputForTests, feedInput, inputSnapshot, renderFrameForTests,
  injectPermissionForTests, injectQuestionForTests, transportCalls,
} = await import("../bin/interface.mjs")

test("classifyEvent parses permission and question SSE events", () => {
  const perm = classifyEvent({
    type: "permission.asked",
    properties: {
      info: { id: "perm_1", sessionID: "ses_1", title: "Run bash", type: "bash", metadata: { command: "npm test" } },
    },
  })
  assert.equal(perm.kind, "permission-asked")
  assert.equal(perm.permission.id, "perm_1")
  assert.equal(perm.permission.command, "npm test")

  const q = classifyEvent({
    type: "question.asked",
    properties: {
      id: "q_1",
      sessionID: "ses_1",
      questions: [{ header: "Target", question: "Which env?", options: [{ label: "dev" }, { label: "prod" }] }],
    },
  })
  assert.equal(q.kind, "question-asked")
  assert.equal(q.question.id, "q_1")
  assert.equal(q.question.options.length, 2)
})

test("permission dialog supports arrow selection, ctrl+f fullscreen, and allow reply", () => {
  resetInputForTests({ session: "ses_perm_1" })
  injectPermissionForTests({ id: "perm_42", sessionID: "ses_perm_1", title: "Run command", tool: "bash", command: "ls -la" })

  let snap = inputSnapshot()
  assert.equal(snap.permissionPrompt.open, true)
  assert.equal(snap.permissionPrompt.selected, 0)

  const frame = renderFrameForTests({ width: 100, height: 24 }).lines.join("\n")
  assert.match(frame, /Permission required/)
  assert.match(frame, /Allow once/)
  assert.match(frame, /\$ ls -la/)

  // ctrl+f toggles fullscreen
  feedInput("\x06")
  assert.equal(inputSnapshot().permissionPrompt.fullscreen, true)

  // Right arrow -> Always allow, Enter -> POST
  feedInput("\x1b[C\r")
  snap = inputSnapshot()
  assert.equal(snap.permissionPrompt.open, false)
  const post = transportCalls.find((c) => c.route === "/api/session/ses_perm_1/permissions/perm_42")
  assert.ok(post)
  assert.deepEqual(post.body, { response: "always" })
})

test("permission dialog esc enters reject reason mode and confirms with message", () => {
  resetInputForTests({ session: "ses_perm_2" })
  injectPermissionForTests({ id: "perm_99", sessionID: "ses_perm_2", title: "Delete file", tool: "bash", command: "rm -rf /tmp/x" })

  feedInput("\x1b")
  let snap = inputSnapshot()
  assert.equal(snap.permissionPrompt.rejectMode, true)
  const frame = renderFrameForTests({ width: 100, height: 24 }).lines.join("\n")
  assert.match(frame, /Reject permission/)
  assert.match(frame, /Rejection reason/)

  feedInput("too risky\r")
  snap = inputSnapshot()
  assert.equal(snap.permissionPrompt.open, false)
  const post = transportCalls.find((c) => c.route === "/api/session/ses_perm_2/permissions/perm_99")
  assert.ok(post)
  assert.deepEqual(post.body, { response: "reject", message: "too risky" })
})

test("question dialog supports multi-select toggle and submit", () => {
  resetInputForTests({ session: "ses_q_1" })
  injectQuestionForTests({
    id: "q_7",
    sessionID: "ses_q_1",
    header: "Deploy",
    question: "Pick targets",
    multiple: true,
    options: [{ label: "staging" }, { label: "prod" }],
  })

  const frame = renderFrameForTests({ width: 100, height: 24 }).lines.join("\n")
  assert.match(frame, /Pick targets/)
  assert.match(frame, /\[ \] staging/)

  // Toggle staging, move down, toggle prod, submit
  feedInput(" \x1b[B \r")
  const snap = inputSnapshot()
  assert.equal(snap.questionPrompt.open, false)
  const post = transportCalls.find((c) => c.route === "/api/question/q_7/reply")
  assert.ok(post)
  assert.deepEqual(post.body, { answers: [["staging", "prod"]] })
})
