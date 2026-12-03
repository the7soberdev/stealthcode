import { test } from "node:test"
import assert from "node:assert/strict"

import {
  initialState, Grid, computeRegions, createWidgets, renderAll,
} from "../src/interactive/index.js"
import { classifyEvent, applyStreamEvent } from "../src/interactive/stream.js"

process.env.STEALTHCODE_TEST = "1"
const {
  resetInputForTests, feedInput, inputSnapshot, injectThinkingForTests, transportCalls,
} = await import("../bin/interface.mjs")

test("side jump-to-latest button renders when scrolled up and hitTests jumpLatest", () => {
  const widgets = createWidgets()
  const grid = new Grid(100, 24)
  const regions = computeRegions(100, 24)
  const messages = Array.from({ length: 20 }, (_, i) => ({ role: "user", text: `msg ${i}` }))
  const state = initialState({ messages, scroll: 5 })
  renderAll(widgets, grid, regions, state)
  const text = grid.lines().join("\n")
  assert.match(text, /↓ latest/)

  const rect = widgets.transcript.jumpLatestRect
  assert.ok(rect)
  const hit = widgets.transcript.hitTest(rect.x + 1, rect.y)
  assert.deepEqual(hit, { widget: "transcript", jumpLatest: true })
})

test("live thinking streams reasoning text and renders expanded", () => {
  let state = initialState({ thinking: { active: true, startedAt: 0, elapsedMs: 500 } })
  const ev1 = classifyEvent({
    type: "message.part.updated",
    properties: { part: { id: "p1", type: "thinking", text: "analyzing auth" } },
  })
  state = applyStreamEvent(state, ev1)
  const ev2 = classifyEvent({
    type: "message.part.updated",
    properties: { part: { id: "p1", type: "thinking" }, delta: " flow" },
  })
  state = applyStreamEvent(state, ev2)
  assert.equal(state.blocks[0].text, "analyzing auth flow")

  const grid = new Grid(100, 24)
  renderAll(createWidgets(), grid, computeRegions(100, 24), state)
  assert.match(grid.lines().join("\n"), /analyzing auth flow/)
})

test("double Esc fast interrupts active thinking turn", () => {
  resetInputForTests({ session: "ses_esc_1" })
  injectThinkingForTests(true)

  feedInput("\x1b")
  let snap = inputSnapshot()
  assert.equal(snap.thinkingActive, true)
  assert.match(snap.notice, /press esc again to interrupt/)

  feedInput("\x1b")
  snap = inputSnapshot()
  assert.equal(snap.thinkingActive, false)
  assert.match(snap.notice, /interrupted/)
  assert.ok(transportCalls.some((c) => c.route === "/api/session/ses_esc_1/abort"))
})

test("sending a message resets scroll to 0", () => {
  resetInputForTests({ session: "ses_scroll_1" })
  // Scroll up via pageup
  feedInput("\x1b[5~")
  feedInput("hello world\r")
  assert.equal(inputSnapshot().scroll, 0)
})

test("thinking stops on session.idle, session.status idle, and message.updated completed", () => {
  let s = initialState({ thinking: { active: true, startedAt: 1, elapsedMs: 100 } })
  s = applyStreamEvent(s, classifyEvent({ type: "session.idle", properties: {} }))
  assert.equal(s.thinking.active, false)

  s = initialState({ thinking: { active: true, startedAt: 1, elapsedMs: 100 } })
  s = applyStreamEvent(s, classifyEvent({ type: "session.status", properties: { status: { type: "idle" } } }))
  assert.equal(s.thinking.active, false)

  s = initialState({ thinking: { active: true, startedAt: 1, elapsedMs: 100 } })
  s = applyStreamEvent(s, classifyEvent({
    type: "message.updated",
    properties: { info: { role: "assistant", time: { completed: 123456 } } },
  }))
  assert.equal(s.thinking.active, false)
})

test("edit tool card renders inline +/- diff lines and fenced code blocks highlight", () => {
  const state = initialState({
    blocks: [
      {
        kind: "tool",
        id: "t_edit",
        name: "edit",
        status: "completed",
        input: { filePath: "app/a.js", oldString: "const x = 1", newString: "const x = 2" },
        output: "ok",
      },
      {
        kind: "text",
        text: "```js\nconst y = 42\n```",
      },
    ],
  })
  const grid = new Grid(100, 28)
  renderAll(createWidgets(), grid, computeRegions(100, 28), state)
  const out = grid.lines().join("\n")
  assert.match(out, /- const x = 1/)
  assert.match(out, /\+ const x = 2/)
  assert.match(out, /const y = 42/)
})

test("tab status markers and dynamic footer hints render when active/idle", () => {
  const widgets = createWidgets()
  const gridBusy = new Grid(100, 24)
  renderAll(widgets, gridBusy, computeRegions(100, 24), initialState({
    tabs: [{ name: "main", id: "s1" }, { name: "bg", id: "s2", permission: true }],
    activeTab: 0,
    thinking: { active: true, startedAt: 0, elapsedMs: 200 },
  }))
  const busyText = gridBusy.lines().join("\n")
  assert.match(busyText, /esc×2 interrupt/)
  assert.match(busyText, /! bg/)

  const gridIdle = new Grid(100, 24)
  renderAll(widgets, gridIdle, computeRegions(100, 24), initialState({
    tabs: [{ name: "main", id: "s1" }],
    activeTab: 0,
  }))
  assert.match(gridIdle.lines().join("\n"), /shift\+tab agents · ctrl\+x leader · ctrl\+p commands/)
})

test("up/down arrows in empty composer recall submitted prompt history", () => {
  resetInputForTests({ session: "ses_hist_1" })
  feedInput("first prompt\r")
  feedInput("second prompt\r")
  assert.equal(inputSnapshot().composer, "")

  feedInput("\x1b[A")
  assert.equal(inputSnapshot().composer, "second prompt")
  feedInput("\x1b[A")
  assert.equal(inputSnapshot().composer, "first prompt")
  feedInput("\x1b[B")
  assert.equal(inputSnapshot().composer, "second prompt")
  feedInput("\x1b[B")
  assert.equal(inputSnapshot().composer, "")
})

test("pinned tab shows star and 1.5s hover marquee scrolls long session title", () => {
  const widgets = createWidgets()
  const grid1 = new Grid(60, 20)
  const regions = computeRegions(60, 20)
  const base = initialState({
    tabs: [{ name: "Stealthcode configuration review session", id: "s1", pinned: true }],
    activeTab: 0,
  })
  renderAll(widgets, grid1, regions, base)
  const initialBar = grid1.lines()[0]
  assert.match(initialBar, /\*/)
  assert.ok(!initialBar.includes("review session"))

  const grid2 = new Grid(60, 20)
  renderAll(widgets, grid2, regions, { ...base, hoverTab: { index: 0, offset: 14 } })
  const scrolledBar = grid2.lines()[0]
  assert.match(scrolledBar, /configuration/)
})

test("Priority 0: cool accent (C.accent) and caret (▮) appear ONLY inside composer clip", () => {
  const state = initialState({
    tabs: [{ name: "alpha", id: "s1", pinned: true }, { name: "beta", id: "s2" }],
    activeTab: 0,
    messages: [{ role: "user", text: "check cockpit isolation" }],
    blocks: [
      { kind: "reasoning", text: "checking region bounds", expanded: true },
      { kind: "tool", id: "t1", name: "edit", status: "completed", input: { oldString: "a", newString: "b" }, output: "ok" },
    ],
    mcp: [{ name: "context7", status: "connected" }],
    scroll: 1,
    composer: "draft",
    cursor: 5,
  })
  const regions = computeRegions(100, 32)
  const grid = new Grid(100, 32)
  renderAll(createWidgets(), grid, regions, state)

  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const inComposer = x >= regions.composer.x && x < regions.composer.x + regions.composer.w
        && y >= regions.composer.y && y < regions.composer.y + regions.composer.h
      if (inComposer) continue
      const cell = grid.get(x, y)
      assert.notEqual(cell.ch, "▮", `stray caret at ${x},${y}`)
      assert.notEqual(cell.fg, 111, `stray cool accent fg=111 outside composer at ${x},${y}`)
      assert.notEqual(cell.bg, 111, `stray cool accent bg=111 outside composer at ${x},${y}`)
    }
  }
})

test("running tool timer ticks live and bottom loading sign renders", () => {
  const startedAt = Date.now() - 2500
  let s = initialState({ thinking: { active: true, startedAt, elapsedMs: 2500 } })
  s = applyStreamEvent(s, { kind: "tool", id: "t_live", name: "bash", status: "running", input: { command: "ls" }, startedAt })
  assert.ok(s.blocks[0].startedAt > 0)

  const grid = new Grid(100, 24)
  renderAll(createWidgets(), grid, computeRegions(100, 24), s)
  const out = grid.lines().join("\n")
  assert.match(out, /running in 0m 2s/)
  assert.match(out, /Loading… 2\.5s/)
  assert.match(out, /Loading/)

  s = applyStreamEvent(s, { kind: "tool", id: "t_live", name: "bash", status: "completed", output: "ok" })
  assert.ok(s.blocks[0].elapsed >= 2400)
})
