import { test } from "node:test"
import assert from "node:assert/strict"
import { PERMISSION_MODES, AGENT_MODES, MODE_ENTRIES, filteredModes, applyMode } from "../src/interactive/modes.js"
import { initialState, setPermissionMode } from "../src/interactive/state.js"

process.env.STEALTHCODE_TEST = "1"
const { resetInputForTests, feedInput, inputSnapshot } = await import("../bin/interface.mjs")

test("mode registry covers permission and agent modes", () => {
  assert.deepEqual(PERMISSION_MODES.map((m) => m.id), ["ask", "auto", "always", "reject", "projectory"])
  assert.deepEqual(AGENT_MODES.map((m) => m.id), ["Build", "Plan"])
  assert.equal(MODE_ENTRIES.length, 7)
  assert.ok(filteredModes("plan").some((m) => m.id === "Plan"))
  assert.ok(filteredModes("auto").some((m) => m.id === "auto"))
  const s = applyMode(initialState(), PERMISSION_MODES[1])
  assert.equal(s.permissionMode, "auto")
  assert.equal(setPermissionMode(s, "reject").permissionMode, "reject")
  const b = applyMode(initialState(), AGENT_MODES[1])
  assert.equal(b.agent, "Plan")
})

test("/ask queues a question into the non-interrupt queue", () => {
  resetInputForTests()
  feedInput("/ask what should I check next\r")
  const snap = inputSnapshot()
  assert.equal(snap.composer, "")
  assert.deepEqual(snap.queuedPrompts, ["what should I check next"])
  assert.deepEqual(snap.queuedKinds, ["ask"])
})
