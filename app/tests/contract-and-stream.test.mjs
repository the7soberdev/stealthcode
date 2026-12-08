/**
 * Regressions: operator-contract click confirmation, framed user-message
 * reconciliation, and dedupe of SSE + poll assistant blocks.
 */
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const STATE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "sc-contract-"))
process.env.STEALTHCODE_ROOT = STATE_ROOT
process.env.STEALTHCODE_TEST = "1"

const {
  Grid, drawContractConfirm, CONFIRM_DISABLE_TEXT, OPERATOR_CONTRACT_TEXT,
  contractStatePath, readContractEnabled, setContractEnabled, operatorContractText,
} = await import("../src/interactive/index.js")
const {
  resetInputForTests, feedInput, injectContractConfirmForTests, contractSnapshotForTests,
  setPendingUserForTests, reconcilePendingUser, mergeEngineBlocks, renderFrameForTests,
} = await import("../bin/interface.mjs")

test("operator contract is on by default and opt-out is explicit and reversible", () => {
  assert.equal(readContractEnabled(STATE_ROOT), true)
  assert.equal(operatorContractText(STATE_ROOT), OPERATOR_CONTRACT_TEXT)
  const file = contractStatePath(STATE_ROOT)
  assert.ok(!fs.existsSync(file), "default must not create a state file")
  setContractEnabled(STATE_ROOT, false)
  assert.equal(readContractEnabled(STATE_ROOT), false)
  assert.equal(operatorContractText(STATE_ROOT), "")
  assert.equal(fs.statSync(file).mode & 0o777, 0o600)
  setContractEnabled(STATE_ROOT, true)
  assert.equal(operatorContractText(STATE_ROOT), OPERATOR_CONTRACT_TEXT)
})

test("confirmation bar asks the exact question and exposes yes/cancel rects", () => {
  const grid = new Grid(100, 24)
  const rects = drawContractConfirm(grid, { x: 0, y: 0, w: 100, h: 20 }, { enabled: true, selected: 0 })
  assert.ok(rects)
  assert.ok(grid.lines().join("\n").includes(CONFIRM_DISABLE_TEXT))
  assert.equal(CONFIRM_DISABLE_TEXT, "Are you sure you want to turn off this feature?")
  assert.ok(rects.yesRect.w > 4 && rects.noRect.w > 4)
  assert.ok(rects.yesRect.x < rects.noRect.x)
  const disabled = new Grid(100, 24)
  drawContractConfirm(disabled, { x: 0, y: 0, w: 100, h: 20 }, { enabled: false, selected: 1 })
  assert.match(disabled.lines().join("\n"), /turn it back on/)
})

test("status-gap tag click opens the bar; yes disables, esc cancels", () => {
  resetInputForTests()
  setContractEnabled(STATE_ROOT, true)
  injectContractConfirmForTests({ open: true, selected: 0 })
  let frame = renderFrameForTests({ width: 100, height: 24 })
  assert.ok(frame.lines.join("\n").includes(CONFIRM_DISABLE_TEXT))
  feedInput("\r")
  assert.equal(contractSnapshotForTests().open, false)
  assert.equal(readContractEnabled(STATE_ROOT), false)

  injectContractConfirmForTests({ open: true, selected: 1 })
  feedInput("\x1b")
  assert.equal(readContractEnabled(STATE_ROOT), false, "cancel must not change the flag")
  assert.equal(contractSnapshotForTests().open, false)

  injectContractConfirmForTests({ open: true, selected: 0 })
  feedInput("y")
  assert.equal(readContractEnabled(STATE_ROOT), true, "confirm turns it back on")
})

test("framed engine user message reconciles with the optimistic bubble", () => {
  setContractEnabled(STATE_ROOT, true)
  const raw = "check this log"
  const framed = `${OPERATOR_CONTRACT_TEXT}\n\n${raw}`
  setPendingUserForTests("local:ses_x:1", raw, framed)
  const before = {
    messages: [{ id: "m1", role: "user", text: raw, sourceID: "local:ses_x:1" }],
    agent: "Build",
    model: "test/model",
  }
  const next = reconcilePendingUser(before, { id: "msg_engine_1", role: "user", content: [{ type: "text", text: framed }] })
  assert.equal(next.messages.length, 1, "no duplicate bubble")
  assert.equal(next.messages[0].sourceID, "msg_engine_1", "adopt engine id for later polls")
  assert.equal(next.messages[0].text, raw, "operator's words stay visible")

  const again = reconcilePendingUser(next, { id: "msg_engine_1", role: "user", content: [{ type: "text", text: framed }] })
  assert.equal(again, next, "repeat polls are a no-op")
})

test("out-of-band user messages still appear exactly once", () => {
  const before = { messages: [], agent: "Build", model: "test/model" }
  const message = { id: "msg_out", role: "user", content: [{ type: "text", text: "hello from phone" }] }
  const first = reconcilePendingUser(before, message)
  assert.equal(first.messages.length, 1)
  const second = reconcilePendingUser(first, message)
  assert.equal(second, first)
})

test("streamed partial text merges into the engine snapshot instead of duplicating", () => {
  const partial = { kind: "text", id: "msg_a:0", text: "Hel" }
  const current = { blocks: [partial], scroll: 0 }
  const full = { kind: "text", text: "Hello world" }
  const merged = mergeEngineBlocks(current, [full], "msg_a")
  assert.equal(merged.blocks.length, 1)
  assert.equal(merged.blocks[0].text, "Hello world")

  // Stability beats aggressive dedupe: two blocks that merely share words are
  // never destroyed. Only a strict prefix extension is replaced in place.
  const duplicates = mergeEngineBlocks({ blocks: [{ kind: "text", text: "Hello world" }, { kind: "text", text: "Hello world" }] }, [])
  assert.equal(duplicates.blocks.length, 2, "no block is destroyed by the merge")
})

test("plugin prompt hook reads the same opt-out flag", () => {
  const source = fs.readFileSync(path.join(process.cwd(), "config/plugins/cyber-master/index.js"), "utf8")
  assert.match(source, /operatorContractEnabled\(\)/)
  assert.match(source, /operator-contract\.json/)
  assert.match(source, /if \(operatorContractEnabled\(\) && !current\.includes/)
})
