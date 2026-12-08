/**
 * Regressions: contract visibility in the sent bubble, opaque themed
 * background, backdrop suppression on the guide, and assistant-block stability.
 */
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "sc-stability-"))
process.env.STEALTHCODE_ROOT = ROOT
process.env.STEALTHCODE_TEST = "1"

const { partKey, setContractEnabled, OPERATOR_CONTRACT_TEXT } = await import("../src/interactive/index.js")
const { splitUserFrame } = await import("../src/interactive/messages.js")
const { BACKDROP_COLORS } = await import("../src/interactive/backdrop.js")
const {
  resetInputForTests, feedInput, mergeEngineBlocks, renderFrameForTests,
  injectOnboardingForTests, SCREEN_ENTER, SCREEN_LEAVE,
  fetchSessionMessages, injectTabsForTests, injectSessionsForTests,
  closeTabForTests, transportCalls,
} = await import("../bin/interface.mjs")

test("splitUserFrame separates the contract from the operator's words", () => {
  const framed = `${OPERATOR_CONTRACT_TEXT}\n\nlist open ports`
  const { frame, body } = splitUserFrame(framed)
  assert.equal(frame.length, 6)
  assert.equal(frame[0], "OPERATOR CONTRACT (authoritative, part of this environment):")
  assert.equal(body, "list open ports")
  assert.deepEqual(splitUserFrame("plain"), { frame: null, body: "plain" })
})

test("sent bubble carries the contract immediately; raw text stays in history", () => {
  resetInputForTests()
  setContractEnabled(ROOT, true)
  const snap = feedInput("hello engine\r")
  assert.equal(snap.messages.length, 1)
  assert.equal(snap.messages[0].text, "hello engine", "stored text stays the operator's words")
  assert.equal(snap.submissions[0].text, "hello engine")
  // The contract is visible in the bubble immediately, as dim frame rows.
  const frame = renderFrameForTests({ width: 100, height: 24 })
  const rendered = frame.lines.join("\n")
  assert.ok(rendered.includes("OPERATOR CONTRACT (authoritative"))
  assert.ok(rendered.includes("hello engine"))
})

test("with the contract turned off the bubble is the raw prompt", () => {
  resetInputForTests()
  setContractEnabled(ROOT, false)
  const snap = feedInput("plain prompt\r")
  assert.equal(snap.messages[0].text, "plain prompt")
  setContractEnabled(ROOT, true)
})

test("identical assistant text under different ids stays two blocks", () => {
  assert.notEqual(partKey({ kind: "text", id: "msg_a:0", text: "Done" }),
    partKey({ kind: "text", id: "msg_a:1", text: "Done" }))
  const current = { blocks: [{ kind: "text", id: "msg_a:0", text: "Done" }], scroll: 0 }
  const merged = mergeEngineBlocks(current, [{ kind: "text", id: "msg_a:1", text: "Done" }], "msg_a")
  assert.equal(merged.blocks.length, 2)
})

test("a streamed partial is replaced in place and keeps its id", () => {
  const current = { blocks: [{ kind: "text", id: "msg_b:0", text: "Hel" }], scroll: 0 }
  const merged = mergeEngineBlocks(current, [{ kind: "text", text: "Hello world" }], "msg_b")
  assert.equal(merged.blocks.length, 1)
  assert.equal(merged.blocks[0].text, "Hello world")
  assert.equal(merged.blocks[0].id, "msg_b:0", "SSE deltas must still find the block")
})

test("merge never destroys an unrelated earlier block", () => {
  const current = { blocks: [{ kind: "text", id: "msg_old:0", text: "Done" }], scroll: 0 }
  const merged = mergeEngineBlocks(current, [{ kind: "text", text: "Done" }], "msg_new")
  assert.equal(merged.blocks.length, 2)
})

test("every painted cell carries an opaque theme background", () => {
  resetInputForTests()
  injectOnboardingForTests({ open: false })
  const frame = renderFrameForTests({ width: 100, height: 24 })
  const transparent = frame.grid.cells.filter((cell) => !Number.isInteger(cell.bg))
  assert.equal(transparent.length, 0, "glass terminals must not show through")
})

test("the guide page suppresses the backdrop watermark", () => {
  resetInputForTests()
  injectOnboardingForTests({ open: true })
  const guided = renderFrameForTests({ width: 100, height: 30 })
  const isBackdrop = (cell) => cell.fg >= BACKDROP_COLORS.navyShadow && cell.fg <= BACKDROP_COLORS.navyCore
  assert.equal(guided.grid.cells.filter(isBackdrop).length, 0)

  injectOnboardingForTests({ open: false })
  const normal = renderFrameForTests({ width: 100, height: 30 })
  assert.ok(normal.grid.cells.filter(isBackdrop).length > 0, "watermark still renders normally")
})

test("the TUI owns an alternate screen and disables autowrap while running", () => {
  // Old shell output can never mix into the interface, and writing the last
  // column cannot scroll the display out from under the diff renderer.
  assert.ok(SCREEN_ENTER.includes("\x1b[?1049h"), "enters the alternate screen")
  assert.ok(SCREEN_ENTER.includes("\x1b[?7l"), "disables autowrap")
  assert.ok(SCREEN_ENTER.includes("\x1b[2J"), "starts from a clean canvas")
  assert.ok(SCREEN_LEAVE.includes("\x1b[?7h"), "restores autowrap")
  assert.ok(SCREEN_LEAVE.includes("\x1b[?1049l"), "returns to the shell screen")
})

test("history pages are read newest-first and returned oldest-first", () => {
  const routes = []
  const transport = (method, route) => {
    routes.push(route)
    if (!route.includes("cursor=")) {
      return {
        data: [{ id: "m3", time: { created: 3 } }, { id: "m2", time: { created: 2 } }],
        cursor: { next: "CURSOR1" },
      }
    }
    return { data: [{ id: "m1", time: { created: 1 } }], cursor: {} }
  }
  const out = fetchSessionMessages("ses_x", transport)
  assert.deepEqual(out.map((m) => m.id), ["m1", "m2", "m3"])
  assert.equal(routes.length, 2)
  assert.ok(routes[0].includes("limit=200"))
  assert.ok(routes[1].includes("cursor=CURSOR1"))
})

test("an unreadable history is null, never an empty transcript", () => {
  assert.equal(fetchSessionMessages("ses_x", () => ({})), null)
  // A genuinely empty session answers with a page, so the transcript clears.
  assert.deepEqual(fetchSessionMessages("ses_x", () => ({ data: [] })), [])
})

test("closing a tab keeps the session available in the picker list", () => {
  resetInputForTests()
  injectTabsForTests([{ name: "a", id: "ses_a" }, { name: "b", id: "ses_b" }])
  injectSessionsForTests([{ id: "ses_a" }, { id: "ses_b" }])
  const snap = closeTabForTests(0)
  assert.ok(snap.sessions.includes("ses_a"), "closed session must stay listed")
})

test("closing the last tab does not mint an empty session", () => {
  resetInputForTests()
  injectTabsForTests([{ name: "only", id: "ses_only" }])
  injectSessionsForTests([{ id: "ses_only" }])
  const creates = () => transportCalls.filter((c) => c.method === "POST" && c.route === "/api/session").length
  const before = creates()
  const snap = closeTabForTests(0)
  assert.equal(creates(), before, "no POST /api/session on close")
  assert.equal(snap.sessionPicker.sessionID, "")
  assert.equal(snap.tabs.length, 0)
})
