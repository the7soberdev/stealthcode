/**
 * Dependency-free tests for the interactive terminal UI. Run with node --test.
 */
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"

// interface.mjs boots the TUI on import; the env flag keeps only its pure
// context helpers available to these tests.
process.env.STEALTHCODE_TEST = "1"
const {
  compactToken, contextPercent, tokenTotal, contextTokensFromEntries,
  assistantTokensFromMessages, contextWindowFor, buildContext,
  backdropImageWanted, backdropInfo, backdropPlacementKey,
  resetInputForTests, inputSnapshot, feedInput, transportCalls,
  renderFrameForTests, injectModelsForTests, expireCopyNotice, COPY_NOTICE_MS,
  injectQuestionForTests, detachSessionRuntimeForTests, quitRequestsForTests,
  injectTabsForTests, closeTabForTests, injectThinkingForTests,
} = await import("../bin/interface.mjs")

import {
  Grid, computeRegions, leafRegions, regionAt, validateRegions, panelVisible,
  initialState, selectTab, selectMCP, scrollTranscript, insertComposer,
  backspaceComposer, deleteComposer, moveComposerCursor, setComposer,
  setThinking, appendMessage, setMessages, setMCP, setContext, setTabs,
  setSlash, setBlocks, appendBlock, replaceBlock, setBlockStatus, toggleBlock, selectBlock,
  normalizeParts, formatToolInput, formatToolOutput, toolOutputColor,
  formatElapsed, partKey, toggleReasoning, clip, TOOL_COLORS,
  SLASH_COMMANDS, filterSlash, slashQueryFromComposer, isSlashDraft, LOCAL_SLASH_NAMES,
  paletteEntries, PALETTE_ACTIONS,
  STEALTHCODE_BADGE, ENGINE_LABEL,
  isBrandingSafe, frameAt, thinkingLabel, THINKING_FRAMES,
  TabBar, Transcript, MCPPanel, Composer, StatusBar, SlashOverlay,
  createWidgets, renderAll, hitTestAll, C, clipName,
  activeModelLabel, tokenRateForState,
  truncateWithEllipsis, splitFields, pushGap, GUTTER, rowRegions,
  wrapComposerText, composerCaretCell,
  scrollbarRect, SCROLLBAR_WIDTH, beginSelection, extendSelection, clearSelection,
  setTranscriptScroll, DRAG_MAX_ROWS, WHEEL_DIVISOR,
} from "../src/interactive/index.js"
import {
  NOTICE_TEXT, osc52, copyToClipboard, selectionText, blockText, selectableItems,
} from "../src/interactive/clipboard.js"
import { OPERATOR_CONTRACT_TEXT, OPERATOR_CONTRACT_LINES } from "../src/interactive/operator-contract.js"
import { THEMES } from "../src/interactive/theme.js"
import {
  BACKDROP_SOURCE, BACKDROP_WORDMARK, BACKDROP_COLORS,
  BACKDROP_ART_WIDTH, BACKDROP_ART_HEIGHT, BACKDROP_ART_GLYPHS, BACKDROP_ART_COLORS,
  backdropEnabled, backdropCells, renderBackdrop, renderBackdropANSI, drawBackdrop,
  IMAGE_SOURCE, nativeImageAvailable, nativeBackdropEnabled, kittyImageSequence,
} from "../src/interactive/backdrop.js"

function rowChars(grid, y, x0, width) {
  const chars = []
  for (let x = x0; x < x0 + width; x += 1) chars.push(grid.get(x, y)?.ch ?? " ")
  return chars.join("")
}

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const nested of Object.values(value)) deepFreeze(nested)
  }
  return value
}

function fixture() {
  return initialState({
    tabs: [{ id: "a", name: "alpha" }, { id: "b", name: "beta" }, { id: "c", name: "gamma" }],
    mcp: [
      { name: "blender", status: "connected" },
      { name: "figma", status: "connected" },
      { name: "meshy-ai", status: "error" },
    ],
    messages: [
      { role: "user", text: "hello world", meta: { model: "Build" } },
      { role: "assistant", text: "**bold** and `code`", meta: { duration: "0m 02s", rate: "5.1 tok/s" } },
    ],
    context: { tokens: 412454, percent: 39 },
    model: "hy4-flash-free · high",
    panelTitle: "Session review",
    notice: "engine session ses_test0000000000000",
  })
}

// --- layout ---------------------------------------------------------------

test("layout regions tile every cell without overlap", () => {
  for (const width of [40, 80, 100, 140]) {
    for (const height of [12, 24, 40]) {
      const regions = computeRegions(width, height)
      assert.equal(regions.width, width)
      assert.equal(regions.height, height)
      assert.deepEqual(validateRegions(regions), [], `layout ${width}x${height}`)
      assert.equal(regions.tabBar.y, 0)
      assert.equal(regions.tabBar.h, 1)
      assert.equal(regions.composer.h, 3)
      assert.equal(regions.metadata.h, 1)
      assert.equal(regions.footer.h, 1)
      assert.equal(regions.status.h, 1)
      assert.equal(regions.status.y, height - 1)
      assert.ok(regions.gutter)
      assert.equal(regions.gutter.left, 1)
      assert.equal(regions.gutter.right, 1)
      assert.equal(regions.gutter.aboveComposer, 1)
      assert.equal(regions.gutter.aboveStatus, 1)
      assert.equal(regions.composerGap.h, 1)
      assert.equal(regions.statusGap.h, 1)
      assert.equal(regions.transcript.x, 1)
      assert.equal(regions.transcript.y, 1)
      assert.equal(regions.composer.y, regions.transcript.y + regions.transcript.h + 1)
      assert.equal(regions.statusGap.y, regions.footer.y + 1)
    }
  }
})

test("right panel appears at 100x28 and up with clamped width", () => {
  // Genuinely small windows are chat-only: no panel, no divider.
  for (const [w, h] of [[40, 24], [80, 24], [99, 40], [140, 27], [80, 60]]) {
    const regions = computeRegions(w, h)
    assert.equal(regions.fullScreen, false, `${w}x${h} must not be full-screen`)
    assert.equal(regions.rightPanel, null, `${w}x${h} panel`)
    assert.equal(regions.divider, null, `${w}x${h} divider`)
    assert.equal(regions.transcript.w, regions.width - 2, `${w}x${h} transcript width`)
    assert.equal(panelVisible(w, h), false)
  }
  // Exact threshold and clamping: clamp(28, floor(w*0.30), 36).
  assert.equal(panelVisible(99, 32), false)
  assert.equal(panelVisible(100, 27), false)
  assert.equal(panelVisible(100, 28), true)
  assert.equal(panelVisible(140, 40), true)
  // The operator's ~900x560 kitty window is ~100x28 and must show the panel.
  const kitty = computeRegions(100, 28)
  assert.equal(kitty.fullScreen, true)
  assert.equal(kitty.rightPanel.w, 30)
  assert.equal(kitty.divider.w, 1)
  assert.equal(kitty.transcript.w, 67)
  const full = computeRegions(140, 40)
  assert.equal(full.fullScreen, true)
  assert.equal(full.rightPanel.w, 36)
  assert.equal(full.transcript.w, 101)
  assert.equal(full.divider.w, 1)
  assert.equal(full.gutter.divider, 1)
  assert.equal(full.divider.x, full.transcript.x + full.transcript.w)
  assert.equal(full.rightPanel.x, full.divider.x + 1)
  assert.equal(full.transcript.w + full.divider.w + full.rightPanel.w, full.width - 2)
  const floorAtMin = computeRegions(120, 32)
  assert.equal(floorAtMin.rightPanel.w, 36)
  const capped = computeRegions(200, 40)
  assert.equal(capped.rightPanel.w, 36)
  assert.equal(capped.transcript.w, capped.width - 2 - 1 - 36)
})

test("regionAt maps every leaf center to that leaf", () => {
  const regions = computeRegions(100, 24)
  for (const { key, rect } of leafRegions(regions)) {
    const hit = regionAt(regions, rect.x + Math.floor(rect.w / 2), rect.y + Math.floor(rect.h / 2))
    assert.ok(hit, `missing hit for ${key}`)
    assert.equal(hit.key, key)
  }
})

// --- grid -----------------------------------------------------------------

test("grid never writes outside bounds", () => {
  const grid = new Grid(10, 4)
  assert.equal(grid.set(-1, 0, "x"), false)
  assert.equal(grid.set(10, 0, "x"), false)
  assert.equal(grid.set(0, 4, "x"), false)
  assert.equal(grid.set(0, -1, "x"), false)
  assert.equal(grid.fillRect(8, 3, 5, 5, "Z"), 2)
  assert.equal(grid.drawText(8, 0, "ABCDEFGH"), 2)
  assert.equal(grid.get(-1, 0), null)
  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) assert.ok(grid.get(x, y), `cell ${x},${y}`)
  }
  assert.equal(grid.lines().length, 4)
})

test("grid diff emits only changed rows and deterministic ANSI", () => {
  const a = new Grid(12, 3)
  a.drawText(0, 0, "alpha", 255, 233)
  a.drawText(0, 2, "omega", 111, 234, true)
  const b = new Grid(12, 3)
  b.cells = a.cells.map((cell) => ({ ...cell }))
  b.set(0, 1, "x", 203)
  const rows = b.diff(a)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].y, 1)
  assert.equal(rows[0].spans[0].text, "x")
  const first = b.toANSI(rows)
  assert.equal(first, b.toANSI(rows))
  assert.ok(first.startsWith("\x1b[H"))
  assert.ok(first.includes("\x1b[2;1H"))
  assert.ok(first.includes("\x1b[38;5;203m"))
  assert.equal(a.toANSI(a.diff(null)), a.toANSI(a.diff(null)))
})

// --- reducers -------------------------------------------------------------

test("reducers are pure against deep-frozen state", () => {
  const base = deepFreeze(fixture())
  const snapshot = JSON.stringify(base)
  const cases = [
    selectTab(base, 2), selectMCP(base, 2), scrollTranscript(base, 5, 10),
    insertComposer(base, " there"), backspaceComposer(setComposer(base, "abc")),
    deleteComposer(setComposer(base, "abc")), moveComposerCursor(base, 2),
    setComposer(base, "new"), setThinking(base, true),
    appendMessage(base, { role: "user", text: "fresh" }),
    setMCP(base, [{ name: "new", status: "error" }]),
    setContext(base, { tokens: 10, percent: 1 }),
    setTabs(base, [{ id: "z", name: "delta" }]),
  ]
  for (const next of cases) {
    assert.notEqual(next, base)
    assert.equal(JSON.stringify(base), snapshot)
  }
  assert.equal(selectTab(base, 99).activeTab, 2)
  assert.equal(selectMCP(base, 99).selectedMCP, 2)
  assert.equal(scrollTranscript(base, 99, 3).scroll, 3)
  assert.equal(scrollTranscript(base, -99, 3).scroll, 0)
  const typed = setComposer(base, "hello world")
  assert.equal(insertComposer(typed, " there").composer, "hello world there")
  assert.equal(backspaceComposer(typed).composer, "hello worl")
  assert.equal(setComposer(base, "new").cursor, 3)
  assert.equal(appendMessage(base, { role: "user", text: "fresh" }).messages.length, 3)
})

// --- slash commands -------------------------------------------------------

test("slash registry has 47 commands and filters deterministically", () => {
  assert.equal(SLASH_COMMANDS.length, 47)
  assert.equal(new Set(SLASH_COMMANDS.map((c) => c.name)).size, 47)
  assert.equal(SLASH_COMMANDS.filter((c) => c.source === "stealthcode").length, 13)
  assert.equal(SLASH_COMMANDS.filter((c) => c.source === "builtin").length, 34)
  assert.equal(filterSlash("")[0].name, "arsenal")
  assert.ok(filterSlash("loop").some((c) => c.name === "loop-stop"))
  assert.ok(filterSlash("/red").some((c) => c.name === "red"))
  assert.deepEqual(filterSlash("no-such-command"), [])
})

// --- slash popup — operator bug: "/models popup nothing" ------------------

const EXPECTED_SLASH_NAMES = Object.freeze([
  // 13 repo commands from config/commands/
  "arsenal", "blue", "cyber", "cyber-off", "ctf", "builder", "writer", "loop", "loop-stop", "purple", "red", "re", "restart",
  // 34 OpenCode + custom built-ins
  "help", "profile", "ask", "settings", "models", "mode",
  "accounts", "permissions", "permissions: projectory", "projectory", "errors",
  "agents", "commands", "clear", "compact", "export", "share", "init",
  "review", "diff", "tui", "theme", "plugins", "mcp", "session", "new", "rename",
  "unshare", "undo", "redo", "effort", "support", "guide", "limitless-guide",
])

function slashState(draft, selected = 0) {
  return initialState({
    composer: draft,
    cursor: draft.length,
    slash: { open: draft.startsWith("/"), query: draft.slice(1), selected },
  })
}

test("slash popup covers all 47 commands and opens on a bare / draft", () => {
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  const widgets = renderAll(createWidgets(), grid, regions, slashState("/"))
  const overlay = widgets.slashOverlay

  assert.deepEqual(SLASH_COMMANDS.map((command) => command.name), [...EXPECTED_SLASH_NAMES])
  assert.equal(overlay.commands.length, 47)
  assert.deepEqual(SLASH_COMMANDS.filter((c) => c.source === "stealthcode").map((c) => c.name),
    EXPECTED_SLASH_NAMES.slice(0, 13))
  assert.deepEqual(SLASH_COMMANDS.filter((c) => c.source === "builtin").map((c) => c.name),
    EXPECTED_SLASH_NAMES.slice(13))
  assert.equal(overlay.menu.height, 8)
  assert.equal(overlay.menu.anchor, "above-composer")

  const area = overlay.area
  assert.ok(area && area.h > 0)
  assert.ok(area.y >= regions.transcript.y, `area y ${area.y}`)
  assert.ok(area.y + area.h <= regions.transcript.y + regions.transcript.h, `area bottom ${area.y + area.h}`)
  assert.ok(area.y + area.h <= regions.composer.y)
  const menuText = grid.lines().slice(area.y, area.y + area.h).join("\n")
  assert.ok(menuText.includes("/arsenal"), menuText)
  assert.ok(menuText.includes("/cyber-off"), menuText)
  assert.ok(filterSlash("loop").some((c) => c.name === "loop-stop"))
})

test("a slash draft opens the popup even without the explicit open flag", () => {
  const grid = new Grid(100, 24)
  const state = initialState({ composer: "/mod", cursor: 4, slash: { open: false, query: "", selected: 0 } })
  const widgets = renderAll(createWidgets(), grid, computeRegions(100, 24), state)
  assert.equal(slashQueryFromComposer(state.composer), "mod")
  assert.equal(isSlashDraft(state.composer), true)
  assert.equal(isSlashDraft("hello"), false)
  assert.ok(widgets.slashOverlay.area, "popup must appear from composer text alone")
  assert.ok(widgets.slashOverlay.commands.some((command) => command.name === "models"))
  const text = grid.lines().join("\n")
  assert.ok(text.includes("/models"), text)
  assert.ok(!text.includes("┌ /arsenal"), text)
})

test("/mod filters toward models and up/down move the popup selection", () => {
  const grid = new Grid(100, 24)
  const widgets = createWidgets()
  renderAll(widgets, grid, computeRegions(100, 24), slashState("/"))
  let state = slashState("/")
  assert.equal(filterSlash("mod")[0].name, "models")
  state = widgets.slashOverlay.handleKey("down", state)
  assert.equal(state.slash.selected, 1)
  state = widgets.slashOverlay.handleKey("up", state)
  assert.equal(state.slash.selected, 0)
  state = widgets.slashOverlay.handleKey("end", state)
  assert.equal(state.slash.selected, 46)
  state = widgets.slashOverlay.handleKey("home", state)
  assert.equal(state.slash.selected, 0)

  const filtered = new Grid(100, 24)
  renderAll(createWidgets(), filtered, computeRegions(100, 24), slashState("/mod"))
  const lines = filtered.lines().join("\n")
  assert.ok(lines.includes("/models"), lines)
  assert.ok(!lines.includes("/arsenal"), lines)
})

test("Enter accepts the highlighted command into the composer", () => {
  const grid = new Grid(100, 24)
  const widgets = createWidgets()
  renderAll(widgets, grid, computeRegions(100, 24), slashState("/mod"))
  const accepted = widgets.slashOverlay.handleKey("enter", slashState("/mod"))
  assert.equal(accepted.composer, "/models ")
  assert.equal(accepted.cursor, "/models ".length)
  assert.equal(accepted.slash.open, false)
  assert.equal(accepted.slash.accepted, true)
  const afterAccept = new Grid(100, 24)
  const acceptedWidgets = renderAll(createWidgets(), afterAccept, computeRegions(100, 24), accepted)
  assert.equal(acceptedWidgets.slashOverlay.area, null, "accepted draft must not reopen the popup")
  const escaped = widgets.slashOverlay.handleKey("escape", slashState("/mod"))
  assert.equal(escaped.composer, "")
  assert.equal(escaped.slash.open, false)
})

test("slash popup stays inside the transcript at small and large sizes", () => {
  for (const [width, height] of [[40, 12], [100, 12], [100, 24], [140, 40]]) {
    const regions = computeRegions(width, height)
    const grid = new Grid(width, height)
    const widgets = renderAll(createWidgets(), grid, regions, slashState("/"))
    const area = widgets.slashOverlay.area
    assert.ok(area, `no popup at ${width}x${height}`)
    assert.ok(area.y >= regions.transcript.y, `top spill ${width}x${height}`)
    assert.ok(area.y + area.h <= regions.transcript.y + regions.transcript.h,
      `bottom spill ${width}x${height}`)
    assert.ok(area.y + area.h <= regions.composer.y, `over composer ${width}x${height}`)
    const menuText = grid.lines().slice(area.y, area.y + area.h).join("\n")
    assert.ok(menuText.includes("/arsenal"), `missing rows ${width}x${height}: ${menuText}`)
    for (const y of [regions.composerGap.y, regions.metadata.y, regions.footer.y,
      regions.statusGap.y, regions.status.y]) {
      const strip = rowChars(grid, y, 0, width)
      assert.ok(!strip.includes("/arsenal"), `menu on row ${y} at ${width}x${height}: ${strip}`)
    }
  }
})

test("locally handled slash commands are exactly the UI-only set", () => {
  assert.deepEqual([...LOCAL_SLASH_NAMES].sort(), [
    "accounts", "agents", "ask", "clear", "commands", "effort", "errors", "guide", "help", "limitless-guide",
    "mcp", "mode", "models", "new", "permissions", "permissions: projectory", "profile", "projectory",
    "session", "settings", "support", "theme",
  ])
  for (const name of ["arsenal", "loop", "restart", "compact", "export", "diff", "rename", "undo"]) {
    assert.equal(LOCAL_SLASH_NAMES.includes(name), false, `${name} must stay an engine prompt`)
  }
})

// --- badge ----------------------------------------------------------------

test("badge branding is StealthCode only", () => {
  assert.equal(STEALTHCODE_BADGE.text, "StealthCode")
  assert.equal(ENGINE_LABEL, "OpenCode v2.1.2 base")
  assert.ok(isBrandingSafe("StealthCode"))
  assert.ok(isBrandingSafe(`engine ${ENGINE_LABEL}`))
  assert.equal(isBrandingSafe("OpenCode"), false)
  const state = fixture()
  const grid = new Grid(80, 20)
  renderAll(createWidgets(), grid, computeRegions(80, 20), state)
  const frame = grid.lines().join("\n")
  assert.ok(frame.includes("StealthCode"))
  assert.ok(isBrandingSafe(frame))
})

// --- thinking -------------------------------------------------------------

test("thinking frames cycle every 100ms", () => {
  assert.equal(THINKING_FRAMES.length, 10)
  assert.equal(frameAt(0), "⠋")
  assert.equal(frameAt(99), "⠋")
  assert.equal(frameAt(100), "⠙")
  assert.equal(frameAt(900), "⠏")
  assert.equal(frameAt(1000), "⠋")
  assert.equal(thinkingLabel({ active: false }), "")
  assert.ok(thinkingLabel({ active: true, startedAt: 0, elapsedMs: 250 }).startsWith("⠹"))
})

// --- widgets, hit tests and keyboard --------------------------------------

test("widgets render and hitTest their exact regions", () => {
  const state = fixture()
  const regions = computeRegions(140, 40)
  const grid = new Grid(140, 40)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  const probes = [
    [regions.tabBar, "tabBar"],
    [regions.transcript, "transcript"],
    [regions.divider, "divider"],
    [regions.rightPanel, "mcp"],
    [regions.composer, "composer"],
    [regions.metadata, null],
    [regions.footer, null],
    [regions.status, "status"],
  ]
  for (const [rect, widget] of probes) {
    const x = rect.x + Math.floor(rect.w / 2)
    const y = rect.y + Math.floor(rect.h / 2)
    const hit = hitTestAll(widgets, regions, x, y)
    if (widget === null) assert.ok(hit === null || hit.widget !== widget)
    else assert.ok(hit, `hit missing at ${x},${y}`)
    if (widget === "tabBar") assert.ok(["tab", "tabBar", "new"].includes(hit.widget))
    if (widget && !["tabBar", null].includes(widget)) assert.equal(hit.widget, widget)
  }
  assert.ok(grid.lines().some((line) => line.includes("Context")))
  assert.ok(grid.lines().some((line) => line.includes("MCP")))
  assert.ok(grid.lines().some((line) => line.includes("enter send")))
  assert.ok(grid.lines()[0].includes("alpha"))
})

test("normal window renders chat only: no panel rows, divider, or panel hits", () => {
  const state = fixture()
  const hidden = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  const widgets = createWidgets()
  renderAll(widgets, grid, hidden, state)

  assert.equal(hidden.fullScreen, false)
  assert.equal(hidden.rightPanel, null)
  assert.equal(hidden.divider, null)
  assert.equal(hidden.transcript.w, hidden.width - 2)
  assert.equal(widgets.mcpPanel.rect, null)
  assert.equal(widgets.mcpPanel.visibleRows, 0)

  const frame = grid.lines().join("\n")
  assert.ok(!frame.includes("Context"), frame)
  assert.ok(!frame.includes("▼ MCP"), frame)
  assert.ok(frame.includes("hello world"), frame)
  // No divider glyph in the chat body: the tab strip's own separators are
  // allowed, but nothing may stand where the right-panel divider used to be.
  for (let y = hidden.transcript.y; y < hidden.transcript.y + hidden.transcript.h; y += 1) {
    for (let x = hidden.transcript.x; x < hidden.transcript.x + hidden.transcript.w; x += 1) {
      const cell = grid.get(x, y)
      if (cell.ch === "│") assert.notEqual(cell.fg, C.border, `divider at ${x},${y}`)
    }
  }
  // Every cell in the old panel column is now transcript and never panel.
  for (let y = hidden.transcript.y; y < hidden.transcript.y + hidden.transcript.h; y += 1) {
    for (let x = hidden.transcript.x; x < hidden.transcript.x + hidden.transcript.w; x += 1) {
      const hit = hitTestAll(widgets, hidden, x, y)
      assert.ok(hit, `no hit at ${x},${y}`)
      assert.notEqual(hit.widget, "mcp", `panel hit at ${x},${y}`)
      assert.notEqual(hit.widget, "divider", `divider hit at ${x},${y}`)
    }
  }
  // A stale rect from a previous full-screen frame must not revive panel hits.
  renderAll(widgets, new Grid(140, 40), computeRegions(140, 40), state)
  const shrunk = new Grid(100, 24)
  const shrunkRegions = computeRegions(100, 24)
  renderAll(widgets, shrunk, shrunkRegions, state)
  assert.equal(hitTestAll(widgets, shrunkRegions, 98, 10)?.widget, "transcript")
})

test("widget keyboard behavior routes to reducers", () => {
  let state = fixture()
  const tabBar = new TabBar()
  tabBar.rect = computeRegions(100, 24).tabBar
  state = tabBar.handleKey("right", state)
  assert.equal(state.activeTab, 1)
  const mcp = new MCPPanel()
  state = mcp.handleKey("down", state)
  assert.equal(state.selectedMCP, 1)
  const transcript = new Transcript()
  transcript.maxScroll = 5
  transcript.rect = { h: 10 }
  state = transcript.handleKey("pageup", state)
  assert.equal(state.scroll, 5)
  const composer = new Composer()
  state = setComposer(state, "hello world")
  state = composer.handleKey("!", state)
  assert.equal(state.composer, "hello world!")
  state = composer.handleKey("backspace", state)
  assert.equal(state.composer, "hello world")
  const slash = new SlashOverlay()
  slash.menu = filterSlash("")
  state = { ...state, slash: { open: true, query: "", selected: 0 } }
  state = slash.handleKey("down", state)
  assert.equal(state.slash.selected, 1)
  state = slash.handleKey("escape", state)
  assert.equal(state.slash.open, false)
})

test("slash overlay anchors above the composer and hitTests rows", () => {
  const regions = computeRegions(100, 24)
  const state = { ...fixture(), slash: { open: true, query: "loop", selected: 0 } }
  const grid = new Grid(100, 24)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  assert.ok(widgets.slashOverlay.area)
  assert.ok(widgets.slashOverlay.area.y < regions.composer.y)
  assert.ok(widgets.slashOverlay.area.y + widgets.slashOverlay.area.h <= regions.composer.y)
  const area = widgets.slashOverlay.area
  const hit = widgets.slashOverlay.hitTest(area.x + 4, area.y)
  assert.equal(hit.widget, "slash")
})

test("transcript scroll and metadata survive rendering", () => {
  const state = fixture()
  const grid = new Grid(100, 24)
  const widgets = renderAll(createWidgets(), grid, computeRegions(100, 24), state)
  assert.ok(widgets.transcript.maxScroll >= 0)
  const text = grid.lines().join("\n")
  assert.ok(text.includes("5.1 tok/s"))
  assert.ok(text.includes("│"))
})

test("status bar and metadata use only approved branding positions", () => {
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  renderAll(createWidgets(), grid, regions, fixture())
  const metadata = grid.lines().slice(regions.metadata.y, regions.metadata.y + 1).join("")
  const status = grid.lines().slice(regions.status.y, regions.status.y + 1).join("")
  const footer = grid.lines().slice(regions.footer.y, regions.footer.y + 1).join("")
  assert.ok(metadata.includes("StealthCode"))
  assert.ok(status.includes("StealthCode"))
  assert.ok(footer.includes(ENGINE_LABEL))
  assert.ok(isBrandingSafe(metadata + status + footer))
})

test("composer strip shows the exact active model id, variant and live token rate", () => {
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  const state = { ...fixture(), rate: "5.1 tok/s" }
  renderAll(createWidgets(), grid, regions, state)
  const meta = rowChars(grid, regions.metadata.y, regions.metadata.x, regions.metadata.w)
  assert.ok(meta.includes("Build auto"), meta)
  assert.ok(meta.includes("hy4-flash-free"), meta)
  assert.ok(meta.includes("high"), meta)
  assert.ok(meta.includes("5.1 tok/s"), meta)
  assert.ok(meta.includes("StealthCode"), meta)
  assert.ok(/[0-9]+\.[0-9] tok\/s/.test(meta), meta)
})

test("fake input: interface injects the exact model id and numeric rate into the strip", () => {
  resetInputForTests({ model: { id: "hy4-flash-free", variant: "high" }, rate: "5.1 tok/s" })
  const frame = renderFrameForTests({ width: 100, height: 24 })
  const meta = frame.lines[frame.regions.metadata.y]
  assert.ok(meta.includes("hy4-flash-free"), meta)
  assert.ok(meta.includes("high"), meta)
  assert.ok(meta.includes("5.1 tok/s"), meta)
  assert.ok(meta.includes("StealthCode"), meta)
})

test("composer strip shows the dash rate before any turn has token data", () => {
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  renderAll(createWidgets(), grid, regions, initialState({ model: "big-pickle" }))
  const meta = rowChars(grid, regions.metadata.y, regions.metadata.x, regions.metadata.w)
  assert.ok(meta.includes("big-pickle"), meta)
  assert.ok(meta.includes("— tok/s"), meta)
  assert.ok(!/\d+\.\d tok\/s/.test(meta), meta)
})

test("token rate derives from the latest assistant output tokens and elapsed time", () => {
  assert.equal(tokenRateForState(initialState()), "— tok/s")
  const state = initialState({
    model: "hy4-flash-free · high",
    messages: [{
      role: "assistant",
      text: "hi",
      tokens: { output: 510 },
      time: { created: 1_000, completed: 101_000 },
    }],
  })
  assert.equal(tokenRateForState(state), "5.1 tok/s")
  const streamed = { ...state, messages: [{ ...state.messages[0], time: { created: 1_000, streamed: 101_000 } }] }
  assert.equal(tokenRateForState(streamed), "5.1 tok/s")
  const explicit = { ...state, rate: "9.9 tok/s" }
  assert.equal(tokenRateForState(explicit), "9.9 tok/s")
  assert.equal(activeModelLabel(state), "hy4-flash-free · high")
})

test("narrow composer strip keeps the StealthCode badge visible with a long model id", () => {
  const regions = computeRegions(40, 20)
  const grid = new Grid(40, 20)
  const state = initialState({ model: "some-extremely-long-custom-model-id · xhigh", rate: "12.3 tok/s" })
  renderAll(createWidgets(), grid, regions, state)
  const meta = rowChars(grid, regions.metadata.y, regions.metadata.x, regions.metadata.w)
  assert.ok(meta.includes("StealthCode"), meta)
  assert.ok(meta.includes("…"), meta)
  assert.ok(meta.indexOf("StealthCode") > meta.indexOf("…"), meta)
})

test("assistant message metadata includes the model id in bright text", () => {
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  renderAll(createWidgets(), grid, regions, fixture())
  const lines = grid.lines()
  const metaRow = lines.findIndex((line) => line.includes("hy4-flash-free · high"))
  assert.ok(metaRow >= 0, lines.join("\n"))
  const metaCol = lines[metaRow].indexOf("Build")
  assert.ok(metaCol >= 0)
  assert.equal(grid.get(metaCol, metaRow)?.fg, C.text)
})

// --- transcript seed and row clipping --------------------------------------

test("clipName reserves three cells for the ASCII ellipsis", () => {
  assert.equal(clipName("threejs-devtools-mcp", 16), "threejs-devto...")
  assert.equal(clipName("obsidian", 16), "obsidian")
  assert.equal(clipName("abcdef", 3), "...")
  assert.equal(clipName("abcdef", 0), "")
})

test("MCP names clip before the status column with a two-space gap", () => {
  const state = initialState({
    mcp: [
      { name: "threejs-devtools-mcp-proxy", status: "connected" },
      { name: "obsidian", status: "connected" },
      { name: "meshy-ai", status: "error" },
    ],
  })
  const regions = computeRegions(140, 40)
  const grid = new Grid(140, 40)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  const panel = regions.rightPanel
  for (let i = 0; i < 3; i += 1) {
    const row = rowChars(grid, widgets.mcpPanel.rowStart + i, panel.x, panel.w)
    const status = i === 2 ? "Error" : "Connected"
    const statusAt = row.indexOf(status)
    assert.ok(statusAt >= 0, `status missing: ${row}`)
    assert.ok(statusAt + status.length <= panel.w, `status overflow: ${row}`)
    const end = row.indexOf("...") >= 0 ? row.indexOf("...") + 3 : row.indexOf(row.trim())
    const nameEnd = i === 0 ? row.indexOf("...") + 3 : end
    assert.ok(statusAt - nameEnd >= 2, `need two spaces before status: ${row}`)
    assert.ok(row.length <= panel.w)
  }
  const longRow = rowChars(grid, widgets.mcpPanel.rowStart, panel.x, panel.w)
  const clipped = /threejs[^ ]*/.exec(longRow)
  assert.ok(clipped && clipped[0].endsWith("..."), longRow)
  assert.ok(longRow.includes("Connected"), longRow)
})

test("empty transcript renders a dim placeholder, never a blank void", () => {
  const state = initialState({ messages: [] })
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  renderAll(createWidgets(), grid, regions, state)
  assert.ok(grid.lines().some((line) => line.includes("[no messages in this session]")))
  const y = regions.transcript.y
  const placeholderX = regions.transcript.x + 2
  assert.equal(grid.get(placeholderX, y)?.fg, C.dim)
})

test("assistant metadata sits above prose and user box keeps its accent border", () => {
  const state = fixture()
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  renderAll(createWidgets(), grid, regions, state)
  const meta = "Build · ask · hy4-flash-free · high · 0m 02s · 5.1 tok/s"
  const metaRow = grid.lines().findIndex((line) => line.includes(meta))
  const proseRow = grid.lines().findIndex((line) => line.includes("bold"))
  assert.ok(metaRow >= 0 && proseRow >= 0)
  assert.ok(metaRow < proseRow)
  const userRow = grid.lines().findIndex((line) => line.includes("hello world"))
  assert.ok(userRow >= 0)
  assert.equal(grid.get(regions.transcript.x, userRow)?.fg, C.warm)
})

test("status badge leaves a clear gap after Experiments", () => {
  const regions = computeRegions(80, 22)
  const grid = new Grid(80, 22)
  renderAll(createWidgets(), grid, regions, fixture())
  const row = rowChars(grid, regions.status.y, regions.status.x, regions.status.w)
  const experiments = row.indexOf("Experiments")
  const badge = row.indexOf(STEALTHCODE_BADGE.text)
  assert.ok(experiments >= 0 && badge >= 0, row)
  assert.ok(badge - (experiments + "Experiments".length) >= 2, row)
})

test("setMessages replaces the stream and stays pure", () => {
  const base = deepFreeze(fixture())
  const snapshot = JSON.stringify(base)
  const next = setMessages(base, [{ role: "user", text: "seeded" }])
  assert.equal(next.messages.length, 1)
  assert.equal(next.messages[0].text, "seeded")
  assert.equal(next.scroll, 0)
  assert.equal(JSON.stringify(base), snapshot)
})

// --- transcript seeding and MCP clipping -----------------------------------

test("empty transcript shows a dim placeholder instead of a blank void", () => {
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  renderAll(createWidgets(), grid, regions, initialState({ messages: [] }))
  const text = grid.lines().slice(regions.transcript.y, regions.transcript.y + regions.transcript.h).join("\n")
  assert.ok(text.includes("[no messages in this session]"))
})

test("assistant metadata renders above the prose block", () => {
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  renderAll(createWidgets(), grid, regions, fixture())
  const lines = grid.lines().slice(regions.transcript.y, regions.transcript.y + regions.transcript.h)
  const meta = lines.findIndex((line) => line.includes("0m 02s"))
  const prose = lines.findIndex((line) => line.includes("bold"))
  assert.ok(meta >= 0 && prose >= 0, `meta=${meta} prose=${prose}`)
  assert.ok(meta < prose)
})

test("user messages render in a raised box with an accent border", () => {
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  renderAll(createWidgets(), grid, regions, fixture())
  const y = grid.lines().findIndex((line) => line.includes("hello world"))
  assert.ok(y > 0)
  assert.equal(grid.get(regions.transcript.x, y)?.ch, "│")
  assert.equal(grid.get(regions.transcript.x, y)?.fg, C.warm)
  assert.equal(grid.get(regions.transcript.x + 1, y)?.bg, C.high)
})

test("setMessages replaces the transcript without mutating its input", () => {
  const base = deepFreeze(fixture())
  const next = setMessages(base, [{ role: "user", text: "seeded" }])
  assert.equal(next.messages.length, 1)
  assert.equal(next.messages[0].text, "seeded")
  assert.equal(base.messages.length, 2)
  assert.equal(next.scroll, 0)
})

test("clipName clips long names with three ASCII dots", () => {
  assert.equal(clipName("threejs-devtools-mcp", 15), "threejs-devt...")
  assert.equal(clipName("obsidian", 15), "obsidian")
  assert.equal(clipName("abcdef", 2), "..")
  assert.equal(clipName("abcdef", 0), "")
})

test("MCP rows leave a two-cell gap before the right-aligned status", () => {
  const state = initialState({
    mcp: [
      { name: "threejs-devtools-mcp-proxy", status: "connected" },
      { name: "obsidian", status: "connected" },
      { name: "meshy-ai-with-a-very-long-name", status: "error" },
    ],
  })
  const regions = computeRegions(140, 40)
  const grid = new Grid(140, 40)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  const panel = regions.rightPanel
  const row = rowChars(grid, widgets.mcpPanel.rowStart, panel.x, panel.w)
  const match = /threejs[^ ]*/.exec(row)
  assert.ok(match, `row=${JSON.stringify(row)}`)
  assert.ok(match[0].endsWith("..."), `name=${match[0]}`)
  const statusAt = row.indexOf("Connected")
  assert.ok(statusAt > 0, `row=${JSON.stringify(row)}`)
  const gap = statusAt - (match.index + match[0].length)
  assert.ok(gap >= 2, `gap=${gap}`)
  assert.ok(statusAt + "Connected".length <= panel.w)
  const selected = rowChars(grid, widgets.mcpPanel.rowStart + 2, panel.x, panel.w)
  assert.ok(selected.includes("Error"))
  assert.ok(!selected.includes("meshy-ai-with-a-very-long-name"))
})

test("status badges stay clear of the status items", () => {
  const regions = computeRegions(86, 22)
  const grid = new Grid(86, 22)
  renderAll(createWidgets(), grid, regions, fixture())
  const line = rowChars(grid, regions.status.y, regions.status.x, regions.status.w)
  const badgeAt = line.indexOf(STEALTHCODE_BADGE.text)
  const lastItem = line.indexOf("Experiments") + "Experiments".length
  assert.ok(badgeAt > 0)
  assert.ok(badgeAt - lastItem >= 2, `badge=${badgeAt} last=${lastItem}`)
})

test("composer hint is dim and clipped even with a long draft", () => {
  const regions = computeRegions(60, 22)
  const grid = new Grid(60, 22)
  renderAll(createWidgets(), grid, regions, initialState({ composer: "x".repeat(200) }))
  const y = regions.composer.y + 2
  const line = rowChars(grid, y, regions.composer.x, regions.composer.w)
  assert.ok(line.includes("enter send"))
  const x = regions.composer.x + line.indexOf("enter send")
  assert.equal(grid.get(x, y)?.fg, C.dim)
})

// --- live transcript parts --------------------------------------------------

function streamParts() {
  return [
    { type: "reasoning", text: "first line\nsecond line" },
    { type: "text", text: "unique prose token" },
    {
      type: "tool", id: "call-1", name: "shell",
      state: { status: "completed", input: { command: "echo hi" }, time: { start: 1000, completed: 2750 } },
      content: [{ type: "text", text: "hi\nmore output" }],
    },
    { type: "idle", agent: "Build", model: "Hy4 flash Free", elapsed: "0m 03s", tokPerSec: "5.1 tok/s" },
  ]
}

test("normalizeParts preserves order and handles reasoning/text/tool/step-meta", () => {
  const blocks = normalizeParts(streamParts(), { agent: "Build" })
  assert.deepEqual(blocks.map((block) => block.kind), ["reasoning", "text", "tool", "step-meta"])
  assert.equal(blocks[0].text, "first line\nsecond line")
  assert.equal(blocks[0].collapsed, false)
  assert.equal(blocks[1].text, "unique prose token")
  assert.equal(blocks[2].id, "call-1")
  assert.equal(blocks[2].name, "shell")
  assert.equal(blocks[2].status, "completed")
  assert.deepEqual(blocks[2].input, { command: "echo hi" })
  assert.equal(blocks[2].output, "hi")
  assert.equal(blocks[2].elapsed, 1750)
  assert.equal(blocks[2].startedAt, 1000)
  assert.deepEqual(blocks[3], {
    kind: "step-meta", agent: "Build", model: "Hy4 flash Free",
    elapsed: "0m 03s", tokPerSec: "5.1 tok/s",
  })
})

test("normalizeParts accepts a content wrapper and degrades unknown text parts", () => {
  const blocks = normalizeParts({ content: [{ type: "thinking", text: "hmm" }, { type: "surprise", text: "ok" }] })
  assert.deepEqual(blocks.map((block) => block.kind), ["reasoning", "text"])
  assert.deepEqual(normalizeParts(null), [])
})

test("formatToolInput clips long commands and formats edit/read/JSON bodies", () => {
  assert.equal(formatToolInput({ name: "shell", input: { command: "echo hi" } }), "$ echo hi")
  const long = formatToolInput({ name: "shell", input: { command: "x".repeat(200) } }, 20)
  assert.ok(long.startsWith("$ "))
  assert.ok(long.endsWith("..."))
  assert.ok(long.length <= 20)
  const edit = formatToolInput({ name: "edit", input: { path: "a/b.js", oldString: "x\ny", newString: "z" } }, 40)
  assert.ok(edit.includes("a/b.js"))
  assert.ok(edit.includes("+1/-2 lines"))
  assert.equal(formatToolInput({ name: "read", input: { path: "notes.md" } }), "notes.md")
  const json = formatToolInput({ name: "browser", input: { url: "https://x", pattern: "p", junk: "drop" } })
  assert.ok(json.includes("url") && json.includes("pattern") && !json.includes("junk"))
})

test("formatToolOutput takes the first meaningful line and colors failures", () => {
  const part = { name: "shell", content: [{ type: "text", text: "\n  first line\nsecond" }] }
  assert.equal(formatToolOutput(part, 100), "first line")
  assert.equal(formatElapsed(0), "0m 0s")
  assert.equal(formatElapsed(95_000), "1m 35s")
  const error = { name: "shell", state: { status: "error", metadata: { exit: 2 } }, content: [{ type: "text", text: "boom\nnext" }] }
  assert.equal(formatToolOutput(error), "exit 2 · boom")
  assert.equal(toolOutputColor(error), TOOL_COLORS.error)
  assert.equal(toolOutputColor({ state: { metadata: { exit: 0 } } }), TOOL_COLORS.shell)
  assert.notEqual(TOOL_COLORS.shell, TOOL_COLORS.edit)
  assert.equal(clip("abcdef", 3), "...")
})

test("toggleReasoning flips expanded from the visible default without mutating the block", () => {
  const block = normalizeParts([{ type: "reasoning", text: "a\nb" }])[0]
  assert.equal(block.collapsed, false)
  assert.equal(block.expanded, true)
  const collapsed = toggleReasoning(block)
  assert.equal(collapsed.collapsed, true)
  assert.equal(collapsed.expanded, false)
  assert.equal(block.collapsed, false)
  assert.equal(block.expanded, true)
  const reopened = toggleReasoning(collapsed)
  assert.equal(reopened.collapsed, false)
  assert.equal(reopened.expanded, true)
})

test("partKey dedupes tool ids and stable text while separating kinds", () => {
  assert.equal(partKey({ kind: "tool", id: "t1", status: "running" }), partKey({ kind: "tool", id: "t1", status: "completed" }))
  assert.notEqual(partKey({ kind: "tool", id: "t1" }), partKey({ kind: "tool", id: "t2" }))
  assert.equal(partKey({ kind: "text", text: "same" }), partKey({ kind: "text", text: "same" }))
  assert.notEqual(partKey({ kind: "text", text: "a" }), partKey({ kind: "reasoning", text: "a" }))
})

test("block reducers are pure and keep status/toggle changes isolated", () => {
  const base = deepFreeze({
    ...fixture(),
    blocks: [
      { kind: "reasoning", id: "r1", text: "a\nb", collapsed: false },
      { kind: "tool", id: "t1", name: "shell", status: "running", input: { command: "echo hi" }, output: "", elapsed: 0, collapsed: false },
    ],
  })
  const snapshot = JSON.stringify(base)
  const seeded = setBlocks(base, "ses_1", [{ kind: "text", text: "fresh" }])
  assert.equal(seeded.sessionID, "ses_1")
  assert.equal(seeded.blocks.length, 1)
  assert.equal(seeded.scroll, 0)
  const appended = appendBlock(base, { kind: "tool", id: "t2", name: "edit", status: "completed" })
  assert.equal(appended.blocks.length, 3)
  assert.equal(base.blocks.length, 2)
  const finished = setBlockStatus(base, "t1", "completed")
  assert.equal(finished.blocks[1].status, "completed")
  assert.equal(base.blocks[1].status, "running")
  const closed = toggleBlock(base, "t1")
  assert.equal(closed.blocks[1].collapsed, true)
  const reasoning = toggleBlock(base, "r1")
  assert.equal(reasoning.blocks[0].collapsed, true)
  assert.equal(reasoning.blocks[0].expanded, true)
  assert.equal(selectBlock(base, "t1").selectedBlockId, "t1")
  assert.equal(appendBlock({ ...base, scroll: 3 }, { kind: "text", text: "x" }).scroll, 3)
  assert.equal(JSON.stringify(base), snapshot)
})

test("transcript renders every live block with shell, prompt and thinking labels", () => {
  const state = { ...fixture(), blocks: normalizeParts(streamParts()) }
  const regions = computeRegions(100, 60)
  const grid = new Grid(100, 60)
  renderAll(createWidgets(), grid, regions, state)
  const text = grid.lines().slice(regions.transcript.y, regions.transcript.y + regions.transcript.h).join("\n")
  assert.ok(text.includes("Thinking..."), text)
  assert.ok(text.includes("shell"), text)
  assert.ok(text.includes("$ echo hi"), text)
  assert.ok(text.includes("first line"), text)
  assert.ok(text.includes("second line"), text)
  assert.ok(!text.includes("... More"), text)
  assert.ok(text.includes("completed in 0m 1s"), text)
  assert.ok(text.includes("unique prose token"), text)
  assert.ok(text.includes("Build · Hy4 flash Free · 0m 03s · 5.1 tok/s"), text)
})

test("tool cards are selectable with up/down and collapsible with r", () => {
  const blocks = normalizeParts([
    { type: "tool", id: "t1", name: "shell", state: { status: "completed", input: { command: "echo hi" } }, content: [] },
    { type: "tool", id: "t2", name: "edit", state: { status: "completed", input: { path: "a/b.js" } }, content: [] },
  ])
  const transcript = new Transcript()
  transcript.rect = { h: 20 }
  let state = { ...fixture(), blocks }
  state = transcript.handleKey("down", state)
  assert.equal(state.selectedBlockId, "t1")
  state = transcript.handleKey("down", state)
  assert.equal(state.selectedBlockId, "t2")
  state = transcript.handleKey("r", state)
  assert.equal(state.blocks[1].collapsed, true)
  state = transcript.handleKey("escape", state)
  assert.equal(state.selectedBlockId, null)
})

test("reasoning cards hit-test by row and expand to reveal the full text", () => {
  const blocks = [{ kind: "reasoning", id: "r1", text: "first line\nsecond line", collapsed: false }]
  const state = { ...fixture(), blocks }
  const regions = computeRegions(100, 60)
  const grid = new Grid(100, 60)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  const row = widgets.transcript.blockRows.get("r1")
  assert.ok(row !== undefined)
  const hit = widgets.transcript.hitTest(regions.transcript.x + 4, regions.transcript.y + row)
  assert.equal(hit.blockId, "r1")
  const collapsed = grid.lines().join("\n")
  assert.ok(collapsed.includes("... More"))
  assert.ok(!collapsed.includes("second line"))
  renderAll(createWidgets(), new Grid(100, 60), regions, toggleBlock(state, "r1"))
  const expanded = new Grid(100, 60)
  renderAll(createWidgets(), expanded, regions, toggleBlock(state, "r1"))
  const full = expanded.lines().join("\n")
  assert.ok(full.includes("second line"))
  assert.ok(!full.includes("... More"))
})

test("running tool cards show a spinner and a running duration", () => {
  const state = {
    ...fixture(),
    blocks: [{ kind: "tool", id: "run", name: "shell", status: "running", input: { command: "sleep 1" }, output: "", elapsed: 250, collapsed: false }],
  }
  const regions = computeRegions(100, 60)
  const grid = new Grid(100, 60)
  renderAll(createWidgets(), grid, regions, state)
  const text = grid.lines().join("\n")
  assert.ok(text.includes("⠹"), text)
  assert.ok(text.includes("running in 0m 0s"), text)
})

// --- reasoning visible by default -----------------------------------------

function renderReasoning(text) {
  const blocks = normalizeParts([{ type: "reasoning", text }])
  const state = { ...initialState(), blocks }
  const regions = computeRegions(140, 60)
  const grid = new Grid(140, 60)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  return { state, regions, grid, widgets, blocks }
}

test("normalizeParts emits expanded reasoning with full verbatim text", () => {
  const text = "first thought\n\nsecond thought with punctuation: !@#$%^&*()\nthird thought"
  const [block] = normalizeParts([{ type: "reasoning", text }])
  assert.equal(block.kind, "reasoning")
  assert.equal(block.expanded, true)
  assert.equal(block.collapsed, false)
  assert.equal(block.text, text)
  const [thinking] = normalizeParts([{ type: "thinking", text: "raw\nlines" }])
  assert.equal(thinking.expanded, true)
  assert.equal(thinking.text, "raw\nlines")
})

test("expanded reasoning renders every line wrapped in dim style, not clipped", () => {
  const text = "alpha reasoning line one\nbeta reasoning line two\ngamma reasoning line three"
  const { grid, widgets } = renderReasoning(text)
  const lines = grid.lines().join("\n")
  for (const phrase of ["alpha reasoning line one", "beta reasoning line two", "gamma reasoning line three"]) {
    assert.ok(lines.includes(phrase), `missing ${phrase}: ${lines}`)
  }
  assert.ok(!lines.includes("... More"), lines)
  assert.ok(lines.includes("Thinking..."), lines)
  const reasoningRows = widgets.transcript.rows.filter((row) => row.kind === "reasoning")
  assert.equal(reasoningRows.length, 3)
  for (const row of reasoningRows) assert.equal(row.segments[0].fg, C.dim)
})

test("toggling a normalized reasoning block collapses it to the More affordance", () => {
  const text = "alpha reasoning line one\nbeta reasoning line two\ngamma reasoning line three"
  const { state, regions } = renderReasoning(text)
  const collapsed = { ...state, blocks: state.blocks.map(toggleReasoning) }
  assert.equal(collapsed.blocks[0].expanded, false)
  const grid = new Grid(140, 60)
  renderAll(createWidgets(), grid, regions, collapsed)
  const lines = grid.lines().join("\n")
  assert.ok(lines.includes("... More"), lines)
  assert.ok(!lines.includes("beta reasoning line two"), lines)
  assert.ok(lines.includes("Thinking..."), lines)
})

test("appendBlock, setBlocks and replaceBlock preserve expanded across streaming updates", () => {
  const [block] = normalizeParts([{ type: "reasoning", text: "streamed thought\nsecond line" }])
  let state = appendBlock(initialState(), block)
  assert.equal(state.blocks[0].expanded, true)
  assert.equal(state.blocks[0].text, "streamed thought\nsecond line")

  state = setBlocks(state, "ses_1", [block])
  assert.equal(state.blocks[0].expanded, true)

  const grown = { ...block, text: `${block.text}\nthird line` }
  state = replaceBlock(state, partKey(block), grown)
  assert.equal(state.blocks.length, 1)
  assert.equal(state.blocks[0].expanded, true)
  assert.ok(state.blocks[0].text.includes("third line"))

  // A replacement that omits expanded inherits the prior value instead of
  // silently collapsing a live block.
  state = replaceBlock(state, partKey(state.blocks[0]), { kind: "reasoning", text: "final" })
  assert.equal(state.blocks[0].expanded, true)
  assert.equal(state.blocks[0].text, "final")
})

test("reasoning and identical assistant text render as two distinct parts", () => {
  const blocks = normalizeParts([
    { type: "reasoning", text: "same words" },
    { type: "text", text: "same words" },
  ])
  assert.equal(blocks.length, 2)
  const regions = computeRegions(140, 60)
  const grid = new Grid(140, 60)
  const widgets = renderAll(createWidgets(), grid, regions, { ...initialState(), blocks })
  const rendered = widgets.transcript.rows
    .filter((row) => row.segments?.some((seg) => seg.text.includes("same words")))
  assert.deepEqual(rendered.map((row) => row.kind).sort(), ["assistant", "reasoning"])
  assert.equal(grid.lines().filter((line) => line.includes("same words")).length, 2)
})

test("empty reasoning renders no header and no clipped preview", () => {
  const state = { ...initialState(), blocks: [{ kind: "reasoning", text: "   ", expanded: true }] }
  const regions = computeRegions(140, 60)
  const grid = new Grid(140, 60)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  assert.ok(!widgets.transcript.rows.some((row) => row.blockKind === "reasoning"))
  assert.ok(!grid.lines().join("\n").includes("Thinking..."))
})

// --- polish: gutters, clipping, wrapping, spacing --------------------------

test("gutter rects tile the page and row regions include both blank rows", () => {
  for (const width of [40, 80, 100, 140]) {
    for (const height of [12, 24, 40]) {
      const regions = computeRegions(width, height)
      assert.deepEqual(validateRegions(regions), [])
      assert.equal(regions.padLeft.x, 0)
      assert.equal(regions.padRight.x + regions.padRight.w, width)
      const rows = rowRegions(regions).map((entry) => entry.key)
      assert.ok(rows.includes("composerGap") && rows.includes("statusGap"))
      assert.equal(regions.gutter.aboveComposer, GUTTER.aboveComposer)
      assert.equal(regions.gutter.aboveStatus, GUTTER.aboveStatus)
      // the gap rows are blank inside the page, including at tiny heights
      const grid = new Grid(width, height)
      renderAll(createWidgets(), grid, regions, initialState())
      {
        const row = rowChars(grid, regions.composerGap.y, regions.composerGap.x, regions.composerGap.w)
        assert.equal(row.trim(), "", `gutter not blank ${width}x${height}: ${row}`)
      }
      {
        // statusGap is blank except for the low-visibility permanent marker
        const row = rowChars(grid, regions.statusGap.y, regions.statusGap.x, regions.statusGap.w)
        const stripped = row.replace(/projectory · \S*|projectory/g, "")
          .replace(/OPERATOR CONTRACT/g, "")
        assert.equal(stripped.trim(), "", `gutter not blank ${width}x${height}: ${row}`)
      }
    }
  }
})

test("grid clip rect blocks writes outside a region and restores afterwards", () => {
  const grid = new Grid(12, 6)
  const region = { x: 2, y: 1, w: 4, h: 3 }
  grid.withClip(region, () => {
    grid.fillRect(0, 0, 12, 6, "Z")
    grid.drawText(0, 0, "abcdefghijkl")
    grid.drawWrapped(0, 0, 12, "one two three four five")
    grid.drawBox(0, 0, 12, 6)
  })
  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const inside = x >= region.x && x < region.x + region.w &&
        y >= region.y && y < region.y + region.h
      if (!inside) assert.equal(grid.get(x, y)?.ch, " ", `wrote ${x},${y}`)
    }
  }
  grid.drawText(0, 0, "Q")
  assert.equal(grid.get(0, 0)?.ch, "Q")
})

test("drawWrapped wraps string and styled input, marks continuations, returns rows", () => {
  const grid = new Grid(20, 6)
  const rows = grid.drawWrapped(1, 0, 12, "alpha beta gamma delta epsilon zeta", {
    marker: "↳", fg: C.text,
  })
  assert.ok(rows >= 3 && rows <= 6, `rows=${rows}`)
  assert.notEqual(grid.get(1, 0)?.ch, "↳")
  assert.equal(grid.get(1, 1)?.ch, "↳")
  assert.equal(grid.get(1, 2)?.ch, "↳")
  assert.equal(grid.drawWrapped(1, 0, 12, "", { marker: "↳" }), 0)
  const styled = grid.drawWrapped(1, 0, 8, [
    { text: "dim words go here", fg: C.dim },
    { text: " and code", fg: C.code },
  ], { fg: C.text })
  assert.ok(styled >= 3, `styled=${styled}`)
  assert.equal(grid.get(1, 0)?.fg, C.dim)
})

test("truncateWithEllipsis and splitFields keep two fields apart", () => {
  assert.equal(truncateWithEllipsis("abcdef", 4), "abc…")
  assert.equal(truncateWithEllipsis("abc", 4), "abc")
  assert.equal(truncateWithEllipsis("abcdef", 1), "…")
  assert.equal(truncateWithEllipsis("abcdef", 0), "")
  const fields = splitFields(36, 200, 20, 2)
  assert.equal(fields.leftW + fields.gap + fields.rightW <= 36, true)
  assert.equal(fields.start, fields.leftW + 2)
})

test("long metadata and footer fields truncate with ellipsis and never collide", () => {
  const wideState = initialState({
    context: { tokens: 412454, percent: 39 },
    notice: `engine session ses_test0000000000000 ${"x".repeat(120)}`,
  })
  const wideRegions = computeRegions(60, 20)
  const wideGrid = new Grid(60, 20)
  renderAll(createWidgets(), wideGrid, wideRegions, wideState)
  const footer = rowChars(wideGrid, wideRegions.footer.y, wideRegions.footer.x, wideRegions.footer.w)
  assert.ok(footer.includes("…"), footer)
  assert.ok(footer.includes(ENGINE_LABEL), footer)
  assert.ok(footer.indexOf(ENGINE_LABEL) > footer.indexOf("engine session"), footer)
  const sessionLine = rowChars(wideGrid, wideRegions.statusGap.y, wideRegions.statusGap.x, wideRegions.statusGap.w)
  assert.ok(sessionLine.includes("ses_test0000000000000"), sessionLine)

  const narrowRegions = computeRegions(40, 20)
  const narrowGrid = new Grid(40, 20)
  renderAll(createWidgets(), narrowGrid, narrowRegions, wideState)
  const meta = rowChars(narrowGrid, narrowRegions.metadata.y, narrowRegions.metadata.x, narrowRegions.metadata.w)
  assert.ok(meta.includes("…"), meta)
  assert.ok(meta.includes("StealthCode"), meta)
  const tokensAt = meta.indexOf("412.5K")
  const badgeAt = meta.indexOf("StealthCode")
  assert.ok(tokensAt >= 0, meta)
  assert.ok(badgeAt > tokensAt + "412.5K".length, `meta gap: ${meta}`)
})

test("blocks are separated by exactly one blank row, never a run of two", () => {
  const blocks = normalizeParts([
    { type: "reasoning", text: "first line\nsecond line" },
    { type: "text", text: "prose between cards" },
    { type: "tool", id: "t", name: "shell", state: { status: "completed", input: { command: "echo hi" } }, content: [] },
  ])
  const state = { ...initialState(), blocks }
  const regions = computeRegions(100, 60)
  const grid = new Grid(100, 60)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  const kinds = widgets.transcript.rows.map((row) => row.kind)
  assert.ok(kinds.includes("gap"))
  for (let i = 1; i < kinds.length; i += 1) {
    if (kinds[i] === "gap") assert.notEqual(kinds[i - 1], "gap", `double gap at ${i}`)
  }
})

test("wrapped transcript never spills past its region or into the composer gap", () => {
  const state = initialState({ messages: [{ role: "assistant", text: `${"token ".repeat(300)}`, meta: {} }] })
  for (const [width, height] of [[40, 12], [80, 24], [100, 24], [140, 40]]) {
    const regions = computeRegions(width, height)
    const grid = new Grid(width, height)
    const widgets = renderAll(createWidgets(), grid, regions, state)
    const transcript = regions.transcript
    assert.ok(widgets.transcript.rows.length >= 1)
    for (let y = transcript.y; y < transcript.y + transcript.h; y += 1) {
      for (let x = transcript.x; x < transcript.x + transcript.w; x += 1) {
        assert.ok(grid.get(x, y), `missing cell ${x},${y}`)
      }
    }
    const gap = rowChars(grid, regions.composerGap.y, regions.composerGap.x, regions.composerGap.w)
    assert.equal(gap.trim(), "", `spill at ${width}x${height}`)
  }
})

test("selected MCP highlight stays inside the panel, away from the divider", () => {
  const state = initialState({
    mcp: [{ name: "blender", status: "connected" }, { name: "figma", status: "connected" }],
  })
  const regions = computeRegions(140, 40)
  const grid = new Grid(140, 40)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  const panel = regions.rightPanel
  for (let y = regions.divider.y; y < regions.divider.y + regions.divider.h; y += 1) {
    assert.notEqual(grid.get(regions.divider.x, y)?.bg, C.high, `divider highlighted at ${y}`)
  }
  for (let y = widgets.mcpPanel.rowStart; y < widgets.mcpPanel.rowStart + 2; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      if (grid.get(x, y)?.bg !== C.high) continue
      assert.ok(x >= panel.x && x < panel.x + panel.w, `highlight at ${x},${y}`)
    }
  }
})

test("active tab highlight covers the whole cell and long titles use ellipsis", () => {
  const state = initialState({
    tabs: [{ id: "1", name: "Stealthcode full review" }, { id: "2", name: "show full rewrite" }],
    activeTab: 0,
  })
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  const slot = widgets.tabBar.slots[0]
  assert.ok(slot)
  for (let x = slot.x; x < slot.x + slot.w; x += 1) {
    assert.equal(grid.get(regions.tabBar.x + x, regions.tabBar.y)?.bg, C.high, `cell ${x}`)
    const isRail = x === slot.x
    const isClose = x >= slot.x + slot.w - 4 && x < slot.x + slot.w - 1
    assert.equal(grid.get(regions.tabBar.x + x, regions.tabBar.y)?.fg, isRail ? C.warm : isClose ? C.muted : C.text, `fg ${x}`)
    assert.equal(grid.get(regions.tabBar.x + x, regions.tabBar.y)?.bold, !isClose, `bold ${x}`)
  }
  const label = rowChars(grid, regions.tabBar.y, regions.tabBar.x + slot.x, slot.w)
  assert.ok(label.includes("Stealthcode") && label.includes("…"), label)
})

test("composer draft starts one cell in and its hint is separated by a blank row", () => {
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  renderAll(createWidgets(), grid, regions, initialState({ composer: "abc", cursor: 0 }))
  const x = regions.composer.x + 1
  assert.equal(grid.get(x, regions.composer.y)?.ch, "▮")
  assert.equal(grid.get(x - 1, regions.composer.y)?.ch, "│")
  const blank = rowChars(grid, regions.composer.y + 1, regions.composer.x + 1, regions.composer.w - 1)
  assert.equal(blank.trim(), "")
  const hint = rowChars(grid, regions.composer.y + 2, regions.composer.x, regions.composer.w)
  assert.ok(hint.includes("enter send"), hint)
})

// --- accent rules — operator bug: blue line across the interface ----------

test("accent-blue runs never cross the interface outside the composer", () => {
  const blocks = normalizeParts([
    { type: "tool", id: "t1", name: "edit", state: { status: "completed", input: { path: "alpha.js" } }, content: [] },
    { type: "tool", id: "t2", name: "patch", state: { status: "running", input: { path: "beta.js" } }, content: [] },
    { type: "reasoning", text: "weighing a longer path through the parser before patching" },
  ])
  const state = initialState({ blocks })
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  const widgets = renderAll(createWidgets(), grid, regions, state)

  for (let y = 0; y < grid.height; y += 1) {
    if (y >= regions.composer.y && y < regions.composer.y + regions.composer.h) continue
    let run = 0
    for (let x = 0; x < grid.width; x += 1) {
      const cell = grid.get(x, y)
      run = cell?.fg === C.accent ? run + 1 : 0
      assert.ok(run < 20, `accent run of ${run} at ${x},${y}: ${grid.lines()[y]}`)
    }
  }

  const borders = widgets.transcript.rows.filter((row) => row.kind === "tool-border")
  assert.ok(borders.length >= 2)
  for (const row of borders) {
    for (const segment of row.segments) assert.equal(segment.fg, C.border)
  }
  const reasoningRows = widgets.transcript.rows.filter((row) => row.blockKind === "reasoning")
  assert.ok(reasoningRows.length >= 1)
  for (const row of reasoningRows) {
    for (const segment of row.segments) assert.equal(segment.fg, C.dim)
  }
  // The composer keeps its blue left edge — it is the one allowed accent frame.
  for (let y = regions.composer.y; y < regions.composer.y + regions.composer.h; y += 1) {
    assert.equal(grid.get(regions.composer.x, y)?.fg, C.accent)
  }
})

// --- liquid-glass backdrop -------------------------------------------------

test("embedded art is the exact 72x18 badge sample, frozen and deterministic", () => {
  assert.equal(BACKDROP_SOURCE, os.homedir() + "/Downloads/stealthcode-logo.jpeg")
  assert.equal(BACKDROP_WORDMARK, "stealthcode")
  assert.equal(BACKDROP_ART_WIDTH, 72)
  assert.equal(BACKDROP_ART_HEIGHT, 18)
  assert.equal(BACKDROP_ART_GLYPHS.length, BACKDROP_ART_HEIGHT)
  assert.equal(BACKDROP_ART_COLORS.length, BACKDROP_ART_HEIGHT)
  assert.ok(Object.isFrozen(BACKDROP_ART_GLYPHS) && Object.isFrozen(BACKDROP_ART_COLORS))
  const used = new Set()
  for (let y = 0; y < BACKDROP_ART_HEIGHT; y += 1) {
    assert.equal(BACKDROP_ART_GLYPHS[y].length, BACKDROP_ART_WIDTH, `glyph row ${y}`)
    assert.equal(BACKDROP_ART_COLORS[y].length, BACKDROP_ART_WIDTH, `color row ${y}`)
    for (const index of BACKDROP_ART_COLORS[y]) {
      assert.ok(Number.isInteger(index) && index >= 0 && index <= 255, `index ${index}`)
      used.add(index)
    }
  }
  assert.deepEqual([...used].sort((a, b) => a - b), [16, 17, 18, 19, 232, 233, 234])
  assert.deepEqual([...new Set(BACKDROP_ART_GLYPHS.join(""))].sort(), [" ", "░", "▒", "▓"])
  const on = { enabled: true }
  assert.deepEqual(renderBackdrop(72, 18, on), BACKDROP_ART_GLYPHS)
  const ansi = renderBackdropANSI(72, 18, on)
  assert.equal(ansi, renderBackdropANSI(72, 18, on))
  assert.ok(ansi.includes("\x1b[38;5;18m"), ansi)
  assert.ok(ansi.includes("\x1b[48;5;233m"), ansi)
  const allowed = new Set(Object.values(BACKDROP_COLORS))
  for (const row of backdropCells(72, 18, on)) {
    for (const cell of row) {
      assert.ok(allowed.has(cell.fg), `fg ${cell.fg}`)
      assert.ok(allowed.has(cell.bg), `bg ${cell.bg}`)
    }
  }
})

test("rendered rows carry the dim wordmark band, scaled and centered", () => {
  const on = { enabled: true }
  const rows = renderBackdrop(72, 18, on)
  assert.deepEqual(rows, renderBackdrop(72, 18, on))
  assert.equal(rows.length, 18)
  for (const row of rows) assert.equal(row.length, 72)
  // Rows 6-11 are the sampled wordmark: navy indices and shade glyphs, while
  // rows 0-5 and 12-17 are the checker frame around it.
  for (let y = 6; y <= 11; y += 1) {
    assert.ok(BACKDROP_ART_COLORS[y].some((index) => index >= 17 && index <= 19), `navy in row ${y}`)
    assert.ok(/[▒▓]/.test(rows[y]), `shade glyph in row ${y}: ${rows[y]}`)
  }
  assert.ok(rows[0].includes("░") && rows[17].includes("░"))
  assert.ok(!rows.join("").includes("█"), "no solid band in the watermark")
  const cells = backdropCells(72, 18, on)
  const navy = cells.flat().filter((cell) => cell.fg >= 17 && cell.fg <= 19)
  assert.ok(navy.length >= 250, `navy cells ${navy.length}`)
  for (const cell of cells.flat()) assert.equal(cell.bg, BACKDROP_COLORS.dark)
  // Aspect-preserving letterbox: a tall, narrow rect centers the badge and
  // leaves blank rows above and below instead of stretching the wordmark.
  const narrow = backdropCells(20, 20, on)
  assert.equal(narrow.length, 20)
  for (const row of narrow) assert.equal(row.length, 20)
  assert.ok(narrow[0].every((cell) => cell.ch === " "), "top letterbox row stays empty")
  assert.ok(narrow[19].every((cell) => cell.ch === " "), "bottom letterbox row stays empty")
  assert.ok(narrow.some((row) => row.some((cell) => cell.fg >= 17 && cell.fg <= 19)))
})

test("backdrop paints only inside the transcript rect and under the text", () => {
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  const written = drawBackdrop(grid, regions.transcript, { enabled: true })
  assert.ok(written > 0)
  const watermarkRows = grid.lines().slice(regions.transcript.y, regions.transcript.y + regions.transcript.h)
  assert.ok(watermarkRows.join("").includes("▓"), watermarkRows.join("\n"))
  assert.ok(watermarkRows.join("").includes("░"))
  // Nothing outside the rect was touched (fresh grid starts as bare spaces).
  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const inside = x >= regions.transcript.x && x < regions.transcript.x + regions.transcript.w &&
        y >= regions.transcript.y && y < regions.transcript.y + regions.transcript.h
      if (!inside) assert.equal(grid.get(x, y)?.ch, " ", `spill at ${x},${y}`)
    }
  }
  // Direct widget renders re-lay the watermark after the transcript base fill,
  // then message text wins over every cell it covers.
  renderAll(createWidgets(), grid, regions, fixture())
  const state = fixture()
  const y = grid.lines().findIndex((line) => line.includes("hello world"))
  assert.ok(y >= 0)
  assert.equal(grid.get(regions.transcript.x + 2, y)?.fg, C.text)
  assert.equal(grid.get(regions.transcript.x + 2, y)?.bg, C.high)
  const badgeRows = grid.lines().slice(regions.transcript.y, regions.transcript.y + regions.transcript.h)
  assert.ok(badgeRows.join("").includes("▒"), "watermark survives the base fill")
})

test("backdrop is ON by default; STEALTHCODE_BACKDROP=0 disables", () => {
  const previous = process.env.STEALTHCODE_BACKDROP
  try {
    delete process.env.STEALTHCODE_BACKDROP
    assert.equal(backdropEnabled(), true)
    assert.ok(renderBackdrop(60, 16).length > 0)
    assert.ok(backdropCells(60, 16).length > 0)
    assert.ok(renderBackdropANSI(60, 16).length > 0)
    const regions = computeRegions(100, 24)
    const grid = new Grid(100, 24)
    renderAll(createWidgets(), grid, regions, fixture())
    assert.ok(grid.lines().slice(regions.transcript.y, regions.transcript.y + regions.transcript.h)
      .join("").includes("▓"))
    assert.ok(grid.lines().join("\n").includes("hello world"))

    process.env.STEALTHCODE_BACKDROP = "0"
    assert.equal(backdropEnabled(), false)
    assert.deepEqual(renderBackdrop(60, 16), [])
    assert.deepEqual(backdropCells(60, 16), [])
    assert.equal(renderBackdropANSI(60, 16), "")
    const offGrid = new Grid(100, 24)
    assert.equal(drawBackdrop(offGrid, regions.transcript), 0)
    renderAll(createWidgets(), offGrid, regions, fixture())
    assert.ok(offGrid.lines().every((line) => !line.includes("▒") && !line.includes("▓")))
    assert.ok(offGrid.lines().join("\n").includes("hello world"))

    // The explicit override wins over the env switch in either direction.
    assert.ok(renderBackdrop(60, 16, { enabled: true }).length > 0)
    const forced = new Grid(100, 24)
    assert.ok(drawBackdrop(forced, regions.transcript, { enabled: true }) > 0)
    assert.deepEqual(renderBackdrop(60, 16, { enabled: false }), [])

    process.env.STEALTHCODE_BACKDROP = "1"
    assert.equal(backdropEnabled(), true)
    assert.ok(renderBackdrop(60, 16).length > 0)
  } finally {
    if (previous === undefined) delete process.env.STEALTHCODE_BACKDROP
    else process.env.STEALTHCODE_BACKDROP = previous
  }
  assert.equal(backdropEnabled(), previous !== "0")
})

// --- native kitty image ----------------------------------------------------

test("IMAGE_SOURCE cites the downloaded JPEG and the processed glow PNG", () => {
  assert.equal(IMAGE_SOURCE.jpeg, os.homedir() + "/Downloads/stealthcode-logo.jpeg")
  assert.ok(IMAGE_SOURCE.png.startsWith("/"))
  assert.ok(IMAGE_SOURCE.png.endsWith("/config/icons/stealthcode-logo-glow.png"))
  const note = IMAGE_SOURCE.note.toLowerCase()
  assert.ok(note.includes("glow"), `note mentions glow: ${IMAGE_SOURCE.note}`)
  assert.ok(note.includes("transparent"), `note mentions transparent: ${IMAGE_SOURCE.note}`)
  assert.ok(note.includes("glare"), `note mentions glare: ${IMAGE_SOURCE.note}`)
})

test("the glow asset exists and is a valid RGBA PNG with an alpha channel", () => {
  assert.ok(fs.existsSync(IMAGE_SOURCE.png), `missing ${IMAGE_SOURCE.png}`)
  const header = Buffer.alloc(26)
  const fd = fs.openSync(IMAGE_SOURCE.png, "r")
  try {
    assert.equal(fs.readSync(fd, header, 0, header.length, 0), 26)
  } finally {
    fs.closeSync(fd)
  }
  assert.deepEqual([...header.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], "PNG signature")
  assert.equal(header.toString("ascii", 12, 16), "IHDR", "first chunk is IHDR")
  assert.equal(header[25], 6, "IHDR color type 6 = truecolor with alpha")
  assert.ok(fs.statSync(IMAGE_SOURCE.png).size > 1024, "non-trivial PNG payload")
})

test("kitty APC sequence: framing, control keys, 4096-byte chunks, delete", () => {
  const seq = kittyImageSequence({
    pngPath: IMAGE_SOURCE.png, cols: 67, rows: 16, imageId: 7, placementId: 9,
  })
  assert.ok(seq.startsWith("\x1b_G"), "APC opens with ESC _G")
  assert.ok(seq.endsWith("\x1b\\"), "APC closes with ESC backslash")
  assert.ok(seq.includes("iVBORw0KGgo"), "PNG signature is in the base64 payload")
  const packets = seq.split("\x1b\\").filter(Boolean)
  assert.ok(packets.length > 10, `packet count ${packets.length}`)
  packets.forEach((packet, index) => {
    assert.ok(packet.startsWith("\x1b_G"), `packet ${index} opener`)
    const body = packet.slice(3)
    const semi = body.indexOf(";")
    assert.ok(semi > 0, `packet ${index} has control keys`)
    const keys = body.slice(0, semi)
    const payload = body.slice(semi + 1)
    assert.ok(payload.length > 0 && payload.length <= 4096, `chunk ${index} = ${payload.length}`)
    assert.match(payload, /^[A-Za-z0-9+/=]+$/, `chunk ${index} is base64`)
    if (index === 0) {
      const present = keys.split(",")
      for (const key of ["a=T", "f=100", "p=9", "q=2", "z=-1", "i=7", "r=16", "c=67", "m=1"]) {
        assert.ok(present.includes(key), `first packet missing ${key}: ${keys}`)
      }
    } else {
      const last = index === packets.length - 1
      assert.equal(keys, `m=${last ? 0 : 1}`, `packet ${index} keys ${keys}`)
      if (!last) assert.equal(payload.length % 4, 0, `non-final chunk ${index} multiple of four`)
    }
  })
  const defaults = kittyImageSequence({ pngPath: IMAGE_SOURCE.png, cols: 10, rows: 5 })
  assert.ok(defaults.startsWith("\x1b_Ga=T,f=100,p=1,q=2,z=-1,i=1,r=5,c=10,C=1,m=1;"))
  assert.equal(kittyImageSequence({ imageId: 1, delete: true }), "\x1b_Ga=d,d=I,i=1,q=2\x1b\\")
  assert.equal(kittyImageSequence({ imageId: 7, delete: true }), "\x1b_Ga=d,d=I,i=7,q=2\x1b\\")
})

test("native image requires kitty and backdrop enabled; non-TTY never emits", () => {
  assert.equal(nativeImageAvailable({ TERM: "xterm-kitty" }), true)
  assert.equal(nativeImageAvailable({ TERM: "xterm-256color", KITTY_WINDOW_ID: "3" }), true)
  assert.equal(nativeImageAvailable({ TERM: "xterm-256color" }), false)
  assert.equal(nativeImageAvailable({}), false)
  assert.equal(nativeBackdropEnabled({ TERM: "xterm-kitty" }), true)
  assert.equal(nativeBackdropEnabled({ TERM: "xterm-kitty", STEALTHCODE_BACKDROP: "0" }), false)
  assert.equal(backdropEnabled({ STEALTHCODE_BACKDROP: "0" }), false)
  assert.equal(backdropImageWanted(false, { TERM: "xterm-kitty", KITTY_WINDOW_ID: "1" }), false)
  assert.equal(backdropImageWanted(true, { TERM: "xterm-kitty" }), true)
  assert.equal(backdropImageWanted(true, { TERM: "xterm-kitty", STEALTHCODE_BACKDROP: "0" }), false)
  assert.equal(backdropInfo().jpeg, IMAGE_SOURCE.jpeg)
})

test("native kitty backdrop keeps the transcript opaque behind the text", () => {
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  const widgets = renderAll(createWidgets(), grid, regions, { ...fixture(), nativeBackdrop: true })
  const rect = regions.transcript
  let transparent = 0
  let opaque = 0
  let boxed = 0
  for (let y = rect.y; y < rect.y + rect.h; y += 1) {
    for (let x = rect.x; x < rect.x + rect.w; x += 1) {
      const bg = grid.get(x, y)?.bg
      if (bg === null) transparent += 1
      if (bg === C.bg) opaque += 1
      if (bg === C.high) boxed += 1
    }
  }
  // Glass terminals: the themed surface is opaque even while the image is
  // placed behind it, so the user's terminal background never bleeds through.
  assert.equal(transparent, 0, `transparent transcript cells ${transparent}`)
  assert.ok(opaque > 100, "themed opaque transcript fill")
  assert.ok(boxed > 0, "user boxes still render on top")
  assert.ok(grid.lines().join("\n").includes("hello world"), "text still renders")
  assert.ok(!grid.lines().slice(rect.y, rect.y + rect.h).join("").includes("░"),
    "no fallback glyphs over the native image")

  const rich = {
    ...fixture(),
    nativeBackdrop: true,
    blocks: normalizeParts([
      { type: "tool", id: "t1", name: "edit", state: { status: "completed", input: { path: "a.js" } }, content: [] },
      { type: "reasoning", text: "thinking through a longer path" },
    ]),
  }
  const richGrid = new Grid(100, 24)
  const richWidgets = renderAll(createWidgets(), richGrid, regions, rich)
  assert.ok(richGrid.lines().join("\n").includes("a.js"), "tool cards still render")
  assert.ok(richWidgets.transcript.rows.some((row) => row.blockKind === "tool"))
  assert.ok(richWidgets.transcript.rows.some((row) => row.kind === "reasoning"))
})

test("no accent-blue run of 12+ cells outside the composer; watermark stays dim", () => {
  const blocks = normalizeParts([
    { type: "tool", id: "t1", name: "edit", state: { status: "completed", input: { path: "alpha.js" } }, content: [] },
    { type: "tool", id: "t2", name: "patch", state: { status: "running", input: { path: "beta.js" } }, content: [] },
    { type: "reasoning", text: "weighing a longer path through the parser before patching" },
    { type: "text", text: "plain prose with **bold** and `code`" },
  ])
  const state = initialState({ blocks })
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  const widgets = renderAll(createWidgets(), grid, regions, state)

  // Accent palette includes the current accent plus the legacy bright blues.
  const accentPalette = new Set([111, 69, 21, 75, 39])
  const composer = regions.composer
  for (let y = 0; y < grid.height; y += 1) {
    let run = 0
    for (let x = 0; x < grid.width; x += 1) {
      const inComposer = x >= composer.x && x < composer.x + composer.w &&
        y >= composer.y && y < composer.y + composer.h
      const cell = grid.get(x, y)
      if (inComposer || !accentPalette.has(cell?.fg)) {
        run = 0
        continue
      }
      run += 1
      assert.ok(run < 12, `accent run of ${run} at ${x},${y}: ${grid.lines()[y]}`)
    }
  }

  // Tool card frames stay on the neutral border tone on every side, including
  // the right edge; the single status glyph may carry the tool's own color.
  const toolBorders = new Set([C.border, C.dim])
  for (const row of widgets.transcript.rows) {
    if (!row.blockKind || row.blockKind !== "tool") continue
    for (const segment of row.segments || []) {
      if (["┌", "┐", "└", "┘", "│", "─"].some((glyph) => segment.text.includes(glyph))) {
        assert.ok(toolBorders.has(segment.fg), `tool frame fg ${segment.fg}`)
      }
    }
  }

  // Every watermark color is either near-black grayscale or deep navy. No
  // bright blue index can appear, so a long wordmark stroke is never a
  // bright band across the transcript.
  const dimTones = new Set([16, 17, 18, 19, 20, 232, 233, 234, 235, 236, 237, 238])
  const cells = backdropCells(72, 18, { enabled: true })
  let navyCells = 0
  for (const row of cells) {
    for (const cell of row) {
      assert.ok(dimTones.has(cell.fg), `backdrop fg ${cell.fg} must be dim`)
      assert.ok(dimTones.has(cell.bg), `backdrop bg ${cell.bg} must be dim`)
      assert.ok(cell.fg <= 20 || cell.fg >= 232, `no bright blue: ${cell.fg}`)
      if (cell.fg >= 17 && cell.fg <= 20) {
        assert.ok(/[░▒▓]/.test(cell.ch), `navy cell must be a shade glyph, got ${cell.ch}`)
        navyCells += 1
      }
    }
  }
  assert.ok(navyCells >= 300, `navy cells ${navyCells}`)
  assert.ok(!renderBackdrop(72, 18, { enabled: true }).join("").includes("█"), "no solid band in the watermark")
})

// --- reference-frame fidelity ----------------------------------------------

test("palette maps the measured reference RGBs to nearest xterm-256 colors", () => {
  // Grid emits only 38;5;N / 48;5;N, so no truecolor escapes are available.
  assert.equal(C.bg, 233)       // #0f0f0f transcript
  assert.equal(C.raised, 234)   // #15141b panel + composer surface
  assert.equal(C.high, 235)     // #1e1e25 raised tab / selected row
  assert.equal(C.text, 255)     // #edecee bright text
  assert.equal(C.muted, 242)    // #6c6c6d muted text
  assert.equal(C.accent, 111)   // cool ice caret/composer accent
  assert.equal(C.heading, 179)  // warm brass active/heading accent
})

test("100x32 frame has a solid transcript, lighter panel, and #15141b composer", () => {
  const regions = computeRegions(100, 32)
  assert.equal(panelVisible(100, 32), true)
  assert.ok(regions.rightPanel && regions.divider)

  const blankGrid = new Grid(100, 32)
  renderAll(createWidgets(), blankGrid, regions, initialState())
  // The backdrop wordmark is not painted in the transcript. Scope the check to
  // the transcript: the project marker on the status gap legitimately carries
  // the working directory, whose name may contain the wordmark.
  const transcriptText = []
  for (let y = regions.transcript.y; y < regions.transcript.y + regions.transcript.h; y += 1) {
    transcriptText.push(rowChars(blankGrid, y, regions.transcript.x, regions.transcript.w))
  }
  assert.equal(transcriptText.join("\n").includes(BACKDROP_WORDMARK), false)
  for (let y = regions.transcript.y; y < regions.transcript.y + regions.transcript.h; y += 1) {
    for (let x = regions.transcript.x; x < regions.transcript.x + regions.transcript.w; x += 1) {
      assert.equal(blankGrid.get(x, y)?.bg, C.bg, `transcript bg at ${x},${y}`)
    }
  }

  const grid = new Grid(100, 32)
  const widgets = renderAll(createWidgets(), grid, regions, fixture())
  const panel = regions.rightPanel
  for (let y = panel.y; y < panel.y + panel.h; y += 1) {
    for (let x = panel.x; x < panel.x + panel.w; x += 1) {
      if (y === widgets.mcpPanel.rowStart) continue // selected row is C.high
      assert.equal(grid.get(x, y)?.bg, C.raised, `panel bg at ${x},${y}`)
    }
  }
  assert.equal(grid.get(panel.x + 2, widgets.mcpPanel.rowStart)?.bg, C.high)
  for (let y = regions.composer.y; y < regions.composer.y + regions.composer.h; y += 1) {
    for (let x = regions.composer.x + 1; x < regions.composer.x + regions.composer.w; x += 1) {
      assert.equal(grid.get(x, y)?.bg, C.raised, `composer bg at ${x},${y}`)
    }
  }
  const frame = grid.lines().join("\n")
  assert.ok(frame.includes("Context") && frame.includes("▼ MCP"), frame)
  assert.ok(frame.includes("Connected"), frame)
  assert.ok(frame.includes("ctrl+p commands"), frame)
})

test("tab strip raises the active tile in purple bold and dims inactive tabs", () => {
  const state = initialState({
    tabs: [{ id: "a", name: "alpha" }, { id: "b", name: "beta" }],
    activeTab: 1,
  })
  const regions = computeRegions(100, 32)
  const grid = new Grid(100, 32)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  const active = widgets.tabBar.slots.find((slot) => slot.index === 1)
  const inactive = widgets.tabBar.slots.find((slot) => slot.index === 0)
  assert.ok(active && inactive)
  const activeCell = grid.get(regions.tabBar.x + active.x + 1, regions.tabBar.y)
  assert.equal(activeCell.fg, C.text)
  assert.equal(activeCell.bg, C.high)
  assert.equal(activeCell.bold, true)
  const inactiveCell = grid.get(regions.tabBar.x + inactive.x + 1, regions.tabBar.y)
  assert.equal(inactiveCell.fg, C.muted)
  assert.equal(inactiveCell.bg, C.bg)
  assert.equal(inactiveCell.bold, false)
})

test("closing a background tab keeps the active session runtime alive", () => {
  resetInputForTests()
  injectTabsForTests([{ id: "ses_a", name: "alpha" }, { id: "ses_b", name: "beta" }])
  injectThinkingForTests(true)
  let snap = closeTabForTests(1)
  assert.equal(snap.activeTab, 0, "active tab index stays on the surviving session")
  assert.equal(snap.thinkingActive, true, "background close must not drop the live turn")
  snap = closeTabForTests(0)
  assert.equal(snap.thinkingActive, false, "closing the active tab detaches its runtime")
})

// --- context meter (interface helpers) ------------------------------------

test("compactToken emits K/M and an em dash for unavailable counts", () => {
  assert.equal(compactToken(1234), "1.2K")
  assert.equal(compactToken(1536000), "1.5M")
  assert.equal(compactToken(412454), "412.5K")
  assert.equal(compactToken(51300), "51.3K")
  assert.equal(compactToken(999), "999")
  assert.equal(compactToken(0), "0")
  assert.equal(compactToken(null), "—")
  assert.equal(compactToken(Number.NaN), "—")
})

test("contextPercent uses a 200000 fallback window and clamps to 0..100", () => {
  assert.equal(contextPercent(100000, 200000), 50)
  assert.equal(contextPercent(51300, 200000), 26)
  assert.equal(contextPercent(200000, 200000), 100)
  assert.equal(contextPercent(250000, 200000), 100)
  assert.equal(contextPercent(-5, 200000), 0)
  assert.equal(contextPercent(null, 200000), 0)
  assert.equal(contextPercent(100000, 0), 0)
  assert.equal(contextPercent(100000), 50)
})

test("tokenTotal reads per-turn usage and never invents a count", () => {
  assert.equal(tokenTotal({ total: 777 }), 777)
  assert.equal(tokenTotal({ input: 50000, output: 1000, reasoning: 300, cache: { read: 0, write: 0 } }), 51300)
  assert.equal(tokenTotal({ input: 246, output: 72, reasoning: 471, cache: { read: 73728, write: 0 } }), 74517)
  assert.equal(tokenTotal({}), null)
  assert.equal(tokenTotal(null), null)
})

test("contextTokensFromEntries prefers the newest numeric context field", () => {
  const entries = [
    { type: "compaction", tokens: { input: 815443, output: 1593, cache: { read: 1280 } } },
    { type: "assistant", metadata: { tokens: { total: 60000 } } },
    { type: "assistant", usage: { total: 51000 } },
    { type: "assistant", tokens: { input: 50000, output: 1000, reasoning: 300 } },
  ]
  assert.equal(contextTokensFromEntries(entries), 51300)
  assert.equal(contextTokensFromEntries([{ type: "assistant", usage: { total: 42000 } }]), 42000)
  assert.equal(contextTokensFromEntries([{ type: "assistant", metadata: { tokens: { total: 31000 } } }]), 31000)
  assert.equal(contextTokensFromEntries(null), null)
})

test("contextTokensFromEntries estimates compacted recent text without numeric fields", () => {
  const entries = [
    { type: "compaction", metadata: { recent: "x".repeat(4000), keepID: "msg_1" } },
    { type: "user", text: "no numeric usage here" },
  ]
  assert.equal(contextTokensFromEntries(entries), 1000)
  assert.equal(contextTokensFromEntries([{ type: "user", text: "plain text" }]), null)
})

test("assistantTokensFromMessages falls back to the last assistant turn only", () => {
  const messages = [
    { role: "assistant", tokens: { input: 90000, output: 100 } },
    { role: "user", text: "latest prompt" },
    { role: "assistant", tokens: { input: 246, output: 72, reasoning: 471, cache: { read: 73728 } } },
  ]
  assert.equal(assistantTokensFromMessages(messages), 74517)
  assert.equal(assistantTokensFromMessages([{ role: "user", text: "x" }]), null)
})

test("contextWindowFor reads the model limit before falling back to 200000", () => {
  const models = [
    { id: "hy4-flash-free", providerID: "opencode", limit: { context: 1048576 } },
    { id: "big-pickle", providerID: "opencode", limit: { context: 200000 } },
  ]
  assert.equal(contextWindowFor({ id: "hy4-flash-free", providerID: "opencode" }, models), 1048576)
  assert.equal(contextWindowFor("big-pickle", models), 200000)
  assert.equal(contextWindowFor("unknown-model", models), 200000)
  assert.equal(contextWindowFor(null, models), 200000)
})

test("buildContext ignores cumulative session tokens in favour of context payload", () => {
  const session = {
    id: "ses_big",
    model: { id: "big-pickle", providerID: "opencode" },
    tokens: { input: 10_000_000, output: 450_000, reasoning: 50_000, cache: { read: 4_000_000_000 } },
  }
  const contextData = [
    { type: "assistant", tokens: { input: 50000, output: 1000, reasoning: 300, cache: { read: 0, write: 0 } } },
  ]
  const result = buildContext({ session, contextData, messages: [], models: [] })
  assert.equal(result.tokens, 51300)
  assert.equal(result.percent, 26)
  assert.equal(result.label, "51.3K")
  assert.equal(result.window, 200000)
  assert.equal(result.source, "context")
  assert.notEqual(result.percent, 100)
})

test("buildContext falls back to message usage then shows an em dash when absent", () => {
  const session = { id: "ses_small", model: { id: "big-pickle" } }
  const messages = [
    { role: "assistant", tokens: { input: 246, output: 72, reasoning: 471, cache: { read: 73728 } } },
  ]
  const fromMessages = buildContext({ session, contextData: null, messages, models: [] })
  assert.equal(fromMessages.tokens, 74517)
  assert.equal(fromMessages.percent, 37)
  assert.equal(fromMessages.source, "message")

  const unavailable = buildContext({ session, contextData: [], messages: [], models: [] })
  assert.equal(unavailable.tokens, null)
  assert.equal(unavailable.percent, 0)
  assert.equal(unavailable.label, "—")
  assert.equal(unavailable.source, "unavailable")
})

// --- composer editor + real input path (operator bug: cannot send / no wrap) --

test("wrapComposerText preserves the draft and locates the caret on wrapped rows", () => {
  const text = "alpha beta gamma delta epsilon ".repeat(7)
  const rows = wrapComposerText(text, 12)
  assert.ok(rows.length > 4, `rows=${rows.length}`)
  assert.equal(rows.map((row) => row.text).join(""), text)
  for (const row of rows) assert.ok(row.text.length <= 12, `row width ${row.text.length}`)
  const last = composerCaretCell(rows, text.length)
  assert.equal(last.row, rows.length - 1)
  assert.equal(last.col, rows[last.row].text.length)
  const start = composerCaretCell(rows, 0)
  assert.deepEqual(start, { row: 0, col: 0 })
  const explicit = wrapComposerText("abc\ndef", 40)
  assert.deepEqual(explicit.map((row) => row.text), ["abc", "def"])
  assert.deepEqual(composerCaretCell(explicit, 4), { row: 1, col: 0 })
})

test("composer wraps a 200-character draft, follows the caret and shows overflow", () => {
  const regions = computeRegions(60, 22)
  const grid = new Grid(60, 22)
  const widgets = renderAll(createWidgets(), grid, regions,
    initialState({ composer: "x".repeat(200), cursor: 200 }))
  const editor = widgets.composer
  assert.equal(editor.visibleRows, 2)
  assert.ok(editor.wrapRows.length > 2, `wrapped rows ${editor.wrapRows.length}`)
  assert.ok(editor.scroll > 0, `scroll ${editor.scroll}`)
  assert.ok(editor.overflow > 0, `overflow ${editor.overflow}`)
  assert.equal(editor.cursorRow, editor.wrapRows.length - 1)
  const caretY = regions.composer.y + editor.cursorRow - editor.scroll
  assert.equal(caretY, regions.composer.y + editor.visibleRows - 1)
  let carets = 0
  for (let y = regions.composer.y; y < regions.composer.y + editor.visibleRows; y += 1) {
    for (let x = regions.composer.x; x < regions.composer.x + regions.composer.w; x += 1) {
      if (grid.get(x, y)?.ch === "▮") carets += 1
    }
  }
  assert.equal(carets, 1, `visible carets ${carets}`)
  const hint = rowChars(grid, regions.composer.y + 2, regions.composer.x, regions.composer.w)
  assert.ok(hint.includes("enter send"), hint)
  assert.ok(hint.includes("more"), hint)
  assert.equal(grid.get(regions.composer.x, regions.composer.y + 2)?.fg, C.accent)
  // Every wrapped row stays inside the composer rectangle.
  for (let y = regions.composer.y; y < regions.composer.y + regions.composer.h; y += 1) {
    for (let x = regions.composer.x + regions.composer.w; x < grid.width; x += 1) {
      assert.equal(grid.get(x, y)?.ch, " ", `spill at ${x},${y}`)
    }
  }
})

test("composer caret after an exactly full row starts a new line, not on the last glyph", () => {
  const region = { x: 0, y: 0, w: 58, h: 3 }
  const room = region.w - 2
  const grid = new Grid(58, 3)
  const composer = new Composer()
  const state = initialState({ composer: "x".repeat(room), cursor: room })
  composer.render(grid, region, state)
  assert.deepEqual(composer.wrapRows.map((row) => row.text), ["x".repeat(room), ""])
  assert.equal(composer.cursorRow, 1)
  assert.equal(composer.cursorCol, 0)
  assert.equal(grid.get(1 + room - 1, 0)?.ch, "x", "last glyph is not overwritten")
  assert.equal(grid.get(1, 1)?.ch, "▮", "caret paints at the start of the new row")
})

test("composer caret stays at the end of a hard line before its newline", () => {
  const rows = wrapComposerText("abc\ndef", 40)
  assert.deepEqual(composerCaretCell(rows, 3), { row: 0, col: 3 })
  assert.deepEqual(composerCaretCell(rows, 4), { row: 1, col: 0 })
  // A full row followed by a newline must not gain a phantom blank row.
  const mid = wrapComposerText("abcdef\nghi", 6)
  assert.deepEqual(mid.map((row) => row.text), ["abcdef", "ghi"])
  assert.deepEqual(composerCaretCell(mid, 7), { row: 1, col: 0 })
})

test("home/end scroll the transcript when it owns focus", () => {
  resetInputForTests()
  for (let i = 0; i < 40; i += 1) feedInput(`filler line ${i}\r`)
  const frame = renderFrameForTests({ width: 86, height: 22 })
  const y = frame.lines.findIndex((line) => line.includes("filler line 39"))
  assert.ok(y > 0, "last message rendered")
  feedInput(`\x1b[<0;${frame.regions.transcript.x + 3};${y + 1}M`)
  feedInput("\x1b") // close the message menu, keep transcript focus
  assert.equal(inputSnapshot().focus, "transcript")
  feedInput("\x1b[H")
  assert.ok(inputSnapshot().scroll > 0, "home jumps to the oldest row")
  feedInput("\x1b[F")
  assert.equal(inputSnapshot().scroll, 0, "end returns to the tail")
})

test("typing returns focus to the composer from transcript focus", () => {
  resetInputForTests()
  feedInput("pick me\r")
  const frame = renderFrameForTests({ width: 86, height: 22 })
  const y = frame.lines.findIndex((line) => line.includes("pick me"))
  assert.ok(y > 0)
  feedInput(`\x1b[<0;${frame.regions.transcript.x + 3};${y + 1}M`)
  feedInput("\x1b")
  assert.equal(inputSnapshot().focus, "transcript")
  feedInput("x")
  const snap = inputSnapshot()
  assert.equal(snap.focus, "composer")
  assert.equal(snap.composer, "x")
})

test("up/down move inside a multiline draft instead of leaving the composer", () => {
  resetInputForTests()
  feedInput("\x1b[200~abc\ndef\x1b[201~")
  assert.equal(inputSnapshot().composer, "abc\ndef")
  assert.equal(inputSnapshot().cursor, 7)
  feedInput("\x1b[A")
  let snap = inputSnapshot()
  assert.equal(snap.focus, "composer")
  assert.equal(snap.cursor, 3, "up lands at the end of the first wrapped line")
  feedInput("\x1b[B")
  snap = inputSnapshot()
  assert.equal(snap.focus, "composer")
  assert.equal(snap.cursor, 7, "down returns to the second line end")
})

test("clicking the composer places the caret on the clicked draft offset", () => {
  resetInputForTests()
  feedInput("hello world")
  const frame = renderFrameForTests({ width: 86, height: 22 })
  const c = frame.regions.composer
  feedInput(`\x1b[<0;${c.x + 7};${c.y + 1}M`)
  let snap = inputSnapshot()
  assert.equal(snap.focus, "composer")
  assert.equal(snap.cursor, 5)
  // The hint strip is not a text row.
  feedInput(`\x1b[<0;${c.x + 3};${c.y + c.h}M`)
  snap = inputSnapshot()
  assert.equal(snap.cursor, 5)
})

test("composer editing keys operate on wrapped rows and newline drafts", () => {
  const region = { x: 0, y: 0, w: 14, h: 3 }
  const grid = new Grid(14, 3)
  const composer = new Composer()
  let state = initialState({ composer: "abc\ndef", cursor: 5 })
  composer.render(grid, region, state)
  assert.deepEqual(composer.wrapRows.map((row) => row.text), ["abc", "def"])
  assert.equal(composer.cursorRow, 1)
  state = composer.handleKey("home", state)
  assert.equal(state.cursor, 4)
  state = composer.handleKey("end", state)
  assert.equal(state.cursor, 7)
  state = composer.handleKey("backspace", state)
  assert.equal(state.composer, "abc\nde")
  state = composer.handleKey("left", state)
  assert.equal(state.cursor, 5)
  state = composer.handleKey("right", state)
  assert.equal(state.cursor, 6)

  const long = initialState({ composer: "word ".repeat(40), cursor: 200 })
  composer.render(new Grid(14, 3), region, long)
  assert.ok(composer.hasOverflow())
  const atEnd = composer.scroll
  composer.handleKey("pageup", long)
  assert.ok(composer.scroll < atEnd, `pageup ${composer.scroll} vs ${atEnd}`)
  composer.handleKey("pagedown", long)
  assert.equal(composer.scroll, atEnd)
})

test("fake input: typing hello, pressing Enter posts that text and clears the draft", () => {
  resetInputForTests()
  let snap = feedInput("hello")
  assert.equal(snap.composer, "hello")
  assert.equal(snap.cursor, 5)
  assert.equal(snap.submissions.length, 0)
  snap = feedInput("\r")
  assert.deepEqual(snap.submissions, [{ session: "ses_test_input", text: "hello" }])
  assert.deepEqual(transportCalls, [{
    method: "POST",
    route: "/api/session/ses_test_input/prompt",
    body: { text: `${OPERATOR_CONTRACT_TEXT}\n\nhello` },
  }])
  assert.equal(snap.composer, "")
  assert.equal(snap.cursor, 0)
  assert.equal(snap.messages.length, 1)
  assert.equal(snap.messages[0].role, "user")
  assert.equal(snap.messages[0].text, "hello")
  assert.equal(snap.slash.open, false)
})

test("fake input: Shift+Enter inserts a newline and Enter sends the whole draft", () => {
  resetInputForTests()
  let snap = feedInput("first")
  snap = feedInput("\x1b\r")
  assert.equal(snap.composer, "first\n")
  snap = feedInput("second\r")
  assert.equal(snap.composer, "")
  assert.deepEqual(snap.submissions, [{ session: "ses_test_input", text: "first\nsecond" }])
})

test("fake input: stale slash state and unmatched slash drafts cannot trap Enter", () => {
  resetInputForTests()
  let snap = feedInput("hello world")
  assert.equal(snap.slash.open, false)
  snap = feedInput("\r")
  assert.equal(snap.submissions.length, 1)
  assert.equal(snap.submissions[0].text, "hello world")

  resetInputForTests()
  snap = feedInput("/no-such-command")
  assert.equal(snap.composer, "/no-such-command")
  snap = feedInput("\r")
  assert.deepEqual(snap.submissions, [{ session: "ses_test_input", text: "/no-such-command" }])

  resetInputForTests()
  snap = feedInput("/arsenal")
  assert.equal(snap.slash.open, true)
  snap = feedInput("\r") // accept the command into the draft
  assert.equal(snap.composer, "/arsenal ")
  assert.equal(snap.submissions.length, 0)
  snap = feedInput(" now\r") // second Enter sends it
  assert.equal(snap.submissions[0].text, "/arsenal  now")
})

test("fake input: mouse reports and split CSI chunks never consume typed Enter", () => {
  resetInputForTests()
  let snap = feedInput("\x1b[<0;12;20M")
  assert.equal(snap.composer, "")
  snap = feedInput("\x1b[<0;12;20m") // release, ignored
  assert.equal(snap.composer, "")
  snap = feedInput("hey\r")
  assert.deepEqual(snap.submissions, [{ session: "ses_test_input", text: "hey" }])

  resetInputForTests()
  snap = feedInput("\x1b[")
  assert.equal(snap.composer, "") // partial CSI waits
  snap = feedInput("D") // left arrow, not a typed "D"
  snap = feedInput("abc\r")
  assert.equal(snap.composer, "")
  assert.equal(snap.submissions[0].text, "abc")

  resetInputForTests()
  feedInput("ok")
  snap = feedInput("\x1b[13u") // kitty keyboard protocol Enter
  assert.equal(snap.submissions.length, 1)
  assert.equal(snap.submissions[0].text, "ok")
})

test("fake input: left/right move the caret inside the composer, not tabs", () => {
  resetInputForTests()
  let snap = feedInput("abcdef")
  snap = feedInput("\x1b[D")
  assert.equal(snap.cursor, 5)
  assert.equal(snap.composer, "abcdef")
  snap = feedInput("\x1b[C")
  assert.equal(snap.cursor, 6)
  snap = feedInput("\r")
  assert.equal(snap.submissions[0].text, "abcdef")
})

test("fake input: a 200-character prompt is posted verbatim after wrapping", () => {
  resetInputForTests()
  const long = `x`.repeat(200)
  let snap = feedInput(long)
  assert.equal(snap.composer, long)
  const regions = computeRegions(80, 24)
  const widgets = renderAll(createWidgets(), new Grid(80, 24), regions,
    initialState({ composer: long, cursor: long.length }))
  assert.ok(widgets.composer.wrapRows.length > widgets.composer.visibleRows)
  assert.ok(widgets.composer.scroll > 0)
  snap = feedInput("\r")
  assert.equal(snap.submissions.length, 1)
  assert.equal(snap.submissions[0].text, long)
  assert.equal(snap.composer, "")
})

test("a long composer keeps thinking, stream blocks, tabs, MCP and hint intact", () => {
  const state = initialState({
    composer: "long draft ".repeat(30),
    cursor: 330,
    tabs: [{ id: "a", name: "alpha" }, { id: "b", name: "beta" }],
    mcp: [{ name: "blender", status: "connected" }],
    blocks: normalizeParts([
      { type: "reasoning", text: "a thought" },
      { type: "tool", id: "t1", name: "shell", state: { status: "running", elapsed: 250 }, content: [] },
    ]),
    thinking: { active: true, startedAt: 0, elapsedMs: 100 },
  })
  const regions = computeRegions(100, 32)
  const grid = new Grid(100, 32)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  const frame = grid.lines().join("\n")
  assert.ok(frame.includes("Thinking..."), frame)
  assert.ok(frame.includes("⠙"), frame)
  assert.ok(frame.includes("shell"), frame)
  assert.ok(frame.includes("alpha"), frame)
  assert.ok(frame.includes("MCP"), frame)
  assert.ok(frame.includes("enter send"), frame)
  assert.ok(widgets.composer.hasOverflow())
  for (const key of ["metadata", "footer", "status", "statusGap"]) {
    const rect = regions[key]
    const row = rowChars(grid, rect.y, rect.x, rect.w)
    assert.ok(!row.includes("long draft"), `composer text leaked into ${key}: ${row}`)
  }
})

// --- operator bug: slash popup / /models picker / ctrl+p palette -----------

/** Exact shape GET /api/model returns from the pinned launcher. */
const FAKE_MODEL_RESPONSE = Object.freeze([
  { id: "hy4-flash-free", modelID: "hy4-flash-free", providerID: "opencode",
    name: "Hy4 flash Free", limit: { context: 1048576, output: 65536 } },
  { id: "big-pickle", modelID: "big-pickle", providerID: "opencode",
    name: "Big Pickle", limit: { context: 200000, output: 32000 } },
  { id: "glm-5.3-flash-free", modelID: "glm-5.3-flash-free", providerID: "opencode",
    name: "GLM 5.3 Flash Free", limit: { context: 200000, output: 32000 } },
])

function overlayText(frame) {
  const { lines, overlay } = frame
  assert.ok(overlay, "overlay must be painted")
  return lines.slice(overlay.y, overlay.y + overlay.h).join("\n")
}

function assertInsideTranscript(frame) {
  const { regions, overlay } = frame
  assert.ok(overlay, "overlay rect missing")
  assert.ok(overlay.y >= regions.transcript.y, `overlay above transcript: ${overlay.y}`)
  assert.ok(overlay.y + overlay.h <= regions.transcript.y + regions.transcript.h,
    `overlay below transcript: ${overlay.y + overlay.h}`)
  assert.ok(overlay.x >= regions.transcript.x, `overlay left of transcript: ${overlay.x}`)
  assert.ok(overlay.x + overlay.w <= regions.transcript.x + regions.transcript.w,
    `overlay right of transcript: ${overlay.x + overlay.w}`)
  assert.ok(overlay.y + overlay.h <= regions.composer.y, "overlay covers the composer")
  for (const key of ["composerGap", "metadata", "footer", "statusGap", "status"]) {
    const rect = regions[key]
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      const row = frame.lines[y] ?? ""
      assert.ok(!row.includes("▸ "), `${key} row ${y} carries a selected popup row: ${row}`)
      assert.ok(!row.includes("/arsenal"), `${key} row ${y} carries a palette row: ${row}`)
      assert.ok(!row.includes("hy4-flash-free"), `${key} row ${y} carries a picker row: ${row}`)
    }
  }
}

test("fake input: a bare / paints eight anchored command rows in the real frame", () => {
  resetInputForTests()
  const snap = feedInput("/")
  assert.equal(snap.composer, "/")
  assert.equal(snap.slash.open, true)
  const frame = renderFrameForTests({ width: 100, height: 24 })
  const area = frame.widgets.slashOverlay.area
  assert.ok(area, "slash menu must appear in the real frame")
  assert.ok(area.y >= frame.regions.transcript.y)
  assert.ok(area.y + area.h <= frame.regions.composer.y)
  const rows = frame.lines.slice(area.y, area.y + area.h).join("\n")
  assert.ok(rows.includes("/arsenal"), rows)
  assert.equal(area.h, 8)
})

test("fake input: /models opens a picker with the real GET /api/model model ids", () => {
  resetInputForTests({ models: FAKE_MODEL_RESPONSE })
  let snap = feedInput("/models")
  assert.equal(snap.slash.open, true)
  assert.equal(snap.picker.open, false)
  snap = feedInput("\r")
  assert.equal(snap.composer, "")
  assert.equal(snap.picker.open, true)
  assert.deepEqual(snap.picker.models.map((model) => model.id),
    ["hy4-flash-free", "big-pickle", "glm-5.3-flash-free"])
  assert.match(snap.notice, /model picker · 3 models/)

  const frame = renderFrameForTests({ width: 100, height: 24 })
  assertInsideTranscript(frame)
  const rows = overlayText(frame)
  for (const id of ["hy4-flash-free", "big-pickle", "glm-5.3-flash-free"]) {
    assert.ok(rows.includes(id), `${id} missing from picker: ${rows}`)
  }
  assert.ok(rows.includes("active"), "current model must be marked")
})

test("fake input: picker arrows select and Enter POSTs the SDK model route with a notice", () => {
  resetInputForTests({ models: FAKE_MODEL_RESPONSE })
  feedInput("/models\r")
  let snap = feedInput("\x1b[B")
  assert.equal(snap.picker.selected, 1)
  snap = feedInput("\r")
  assert.equal(snap.picker.open, false)
  assert.equal(snap.picker.applied, "big-pickle")
  assert.match(snap.notice, /model → big-pickle/)
  assert.deepEqual(transportCalls, [{
    method: "POST",
    route: "/api/session/ses_test_input/model",
    body: { model: { id: "big-pickle", providerID: "opencode" } },
  }])
  const frame = renderFrameForTests({ width: 100, height: 24 })
  assert.equal(frame.overlay, null, "picker must close after applying")
})

test("fake input: Escape closes the picker without calling the model route", () => {
  resetInputForTests({ models: FAKE_MODEL_RESPONSE })
  feedInput("/models\r")
  const snap = feedInput("\x1b")
  assert.equal(snap.picker.open, false)
  assert.equal(snap.picker.applied, "")
  assert.deepEqual(transportCalls, [])
})

test("ctrl+p opens a 56-row palette (47 commands + 9 actions) inside the transcript", () => {
  resetInputForTests()
  const snap = feedInput("\x10")
  assert.equal(snap.palette.open, true)
  assert.equal(snap.activeTab, 0, "ctrl+p must not switch tabs")
  assert.equal(snap.composer, "")
  assert.equal(paletteEntries("").length, 56)
  assert.equal(SLASH_COMMANDS.length, 47)
  assert.equal(PALETTE_ACTIONS.length, 9)

  for (const [width, height] of [[40, 12], [100, 24], [140, 40]]) {
    const frame = renderFrameForTests({ width, height })
    assertInsideTranscript(frame)
    const rows = overlayText(frame)
    assert.ok(rows.includes("command palette"), rows)
    assert.ok(rows.includes("/arsenal"), rows)
  }
})

test("fake input: palette type-to-filter, arrow select and Enter run an action", () => {
  resetInputForTests()
  let snap = feedInput("\x10theme")
  assert.equal(snap.palette.query, "theme")
  assert.equal(snap.palette.open, true)
  const frame = renderFrameForTests({ width: 100, height: 24 })
  assertInsideTranscript(frame)
  assert.ok(overlayText(frame).includes("switch theme"), overlayText(frame))

  snap = feedInput("\x1b[B") // move to the next theme-matching row if any
  assert.ok(snap.palette.selected >= 0)
  snap = feedInput("\r")
  assert.equal(snap.palette.open, false)
  assert.equal(snap.themePicker.open, true)
  assert.match(snap.notice, /theme picker/)
})

test("fake input: palette Enter inserts a slash draft; Escape closes; models opens the picker", () => {
  resetInputForTests()
  let snap = feedInput("\x10loop")
  snap = feedInput("\r")
  assert.equal(snap.palette.open, false)
  assert.equal(snap.composer, "/loop ")
  assert.match(snap.notice, /press enter to run/)

  resetInputForTests()
  snap = feedInput("\x10")
  snap = feedInput("\x1b")
  assert.equal(snap.palette.open, false)

  resetInputForTests({ models: FAKE_MODEL_RESPONSE })
  snap = feedInput("\x10models\r") // palette inserts the /models command draft
  assert.equal(snap.palette.open, false)
  assert.equal(snap.composer, "/models ")
  snap = feedInput("\r") // accepting that draft opens the picker
  assert.equal(snap.picker.open, true)
  assert.equal(snap.picker.models.length, 3)
  assert.equal(injectModelsForTests(FAKE_MODEL_RESPONSE).length, 3)
})

// --- /effort — reasoning-effort picker and direct form ----------------------

/** Exact shape GET /api/model returns for hy4-flash-free, with its variants. */
const EFFORT_MODEL_RESPONSE = Object.freeze([
  {
    id: "hy4-flash-free", modelID: "hy4-flash-free", providerID: "opencode",
    name: "Hy4 flash Free", limit: { context: 1048576, output: 65536 },
    variants: [
      { id: "low", settings: { reasoningEffort: "low" } },
      { id: "medium", settings: { reasoningEffort: "medium" } },
      { id: "high", settings: { reasoningEffort: "high" } },
      { id: "xhigh", settings: { reasoningEffort: "xhigh" } },
      { id: "max", settings: { reasoningEffort: "max" } },
      { id: "none", settings: { reasoningEffort: "none" } },
    ],
  },
])

test("/effort is a registered local command and is in the ctrl+p palette", () => {
  const effort = SLASH_COMMANDS.find((command) => command.name === "effort")
  assert.ok(effort, "/effort must be in the registry")
  assert.equal(effort.description, "Set reasoning effort (none/low/medium/high/xhigh/max)")
  assert.equal(effort.source, "builtin")
  assert.equal(SLASH_COMMANDS.length, 47)
  assert.ok(LOCAL_SLASH_NAMES.includes("effort"))
  assert.equal(filterSlash("effort")[0].name, "effort")
  assert.ok(paletteEntries("").some((entry) => entry.kind === "command" && entry.name === "effort"))
  assert.ok(paletteEntries("effort").some((entry) => entry.label === "/effort"))
})

test("fake input: /effort opens a clipped picker with six variants and marks the active one", () => {
  resetInputForTests({ models: EFFORT_MODEL_RESPONSE, variant: "high" })
  let snap = feedInput("/effort")
  assert.equal(snap.slash.open, true)
  snap = feedInput("\r")
  assert.equal(snap.picker.open, false)
  assert.equal(snap.effort.open, true)
  assert.deepEqual(snap.effort.variants, ["low", "medium", "high", "xhigh", "max", "none"])
  assert.equal(snap.effort.selected, 2)
  assert.match(snap.notice, /effort picker · 6 variants/)

  const frame = renderFrameForTests({ width: 100, height: 24 })
  assertInsideTranscript(frame)
  const rows = overlayText(frame)
  assert.ok(rows.includes("effort picker"), rows)
  for (const variant of ["low", "medium", "high", "xhigh", "max", "none"]) {
    assert.ok(rows.includes(variant), `${variant} missing from effort picker: ${rows}`)
  }
  assert.match(rows, /high\s+active/, rows)

  snap = feedInput("\x1b")
  assert.equal(snap.effort.open, false)
  assert.deepEqual(transportCalls, [], "Escape must not call the model route")
})

test("fake input: effort picker arrows select and Enter POSTs the variant to the model route", () => {
  resetInputForTests({ models: EFFORT_MODEL_RESPONSE, variant: "high" })
  feedInput("/effort\r")
  let snap = feedInput("\x1b[B") // high -> xhigh
  assert.equal(snap.effort.selected, 3)
  snap = feedInput("\r")
  assert.equal(snap.effort.open, false)
  assert.equal(snap.effort.applied, "xhigh")
  assert.equal(snap.notice, "effort → xhigh")
  assert.deepEqual(transportCalls, [{
    method: "POST",
    route: "/api/session/ses_test_input/model",
    body: { model: { id: "hy4-flash-free", providerID: "opencode", variant: "xhigh" } },
  }])
  assert.equal(snap.model, "hy4-flash-free · xhigh")
  assert.equal(snap.activeVariant, "xhigh")
  const frame = renderFrameForTests({ width: 100, height: 24 })
  assert.equal(frame.overlay, null, "picker closes after applying")
  assert.ok(frame.lines.join("\n").includes("effort → xhigh"), "notice stays visible")
})

test("fake input: effort picker type-to-filter narrows the six variants", () => {
  resetInputForTests({ models: EFFORT_MODEL_RESPONSE, variant: "low" })
  feedInput("/effort\r")
  const snap = feedInput("hi")
  assert.equal(snap.effort.query, "hi")
  const rows = overlayText(renderFrameForTests({ width: 100, height: 24 }))
  assert.ok(rows.includes("high"), rows)
  assert.ok(rows.includes("xhigh"), rows)
  for (const excluded of ["low", "medium", "max", "none"]) {
    assert.ok(!rows.includes(excluded), `${excluded} survived the filter: ${rows}`)
  }
})

test("fake input: direct /effort max applies without opening a modal", () => {
  resetInputForTests({ models: EFFORT_MODEL_RESPONSE })
  const snap = feedInput("/effort max\r")
  assert.equal(snap.composer, "")
  assert.equal(snap.effort.open, false)
  assert.equal(snap.effort.applied, "max")
  assert.equal(snap.notice, "effort → max")
  assert.equal(snap.model, "hy4-flash-free · max")
  assert.deepEqual(transportCalls, [{
    method: "POST",
    route: "/api/session/ses_test_input/model",
    body: { model: { id: "hy4-flash-free", providerID: "opencode", variant: "max" } },
  }])
  assert.equal(renderFrameForTests({ width: 100, height: 24 }).overlay, null)
})

test("fake input: ctrl+p palette inserts /effort and Enter runs it", () => {
  resetInputForTests({ models: EFFORT_MODEL_RESPONSE })
  let snap = feedInput("\x10effort")
  assert.equal(snap.palette.open, true)
  assert.ok(overlayText(renderFrameForTests({ width: 100, height: 24 })).includes("/effort"))
  snap = feedInput("\r")
  assert.equal(snap.composer, "/effort ")
  snap = feedInput("\r")
  assert.equal(snap.effort.open, true)
  assert.equal(snap.effort.variants.length, 6)
})

// --- operator bug: prompts invisible, scrollbar, select + copy --------------

test("operator prompt renders as a raised bubble with exact text and > marker", () => {
  const text = "please show this exact operator prompt"
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  const widgets = renderAll(createWidgets(), grid, regions,
    initialState({ messages: [{ role: "user", text }] }))
  const y = grid.lines().findIndex((line) => line.includes(text))
  assert.ok(y >= regions.transcript.y, `prompt row ${y}`)
  assert.equal(grid.get(regions.transcript.x, y)?.ch, "│")
  assert.equal(grid.get(regions.transcript.x, y)?.fg, C.warm)
  assert.equal(grid.get(regions.transcript.x + 1, y)?.ch, ">")
  assert.equal(grid.get(regions.transcript.x + 1, y)?.bg, C.high)
  assert.equal(grid.get(regions.transcript.x + 2, y)?.bg, C.high)
  const row = widgets.transcript.rows.find((entry) => entry.kind === "user" && entry.selectId)
  assert.equal(row.selectId, "user:0")
  assert.equal(selectionText({ messages: [{ role: "user", text }], selection: { id: "user:0" } }), text)
})

test("long operator prompts wrap fully inside the bubble with continuation markers", () => {
  const text = `${"carefully wrapped prompt words ".repeat(6)}.`.trim()
  const regions = computeRegions(60, 20)
  const grid = new Grid(60, 20)
  const widgets = renderAll(createWidgets(), grid, regions,
    initialState({ messages: [{ role: "user", text }] }))
  const rows = widgets.transcript.rows.filter((row) => row.kind === "user" && row.selectId)
  assert.ok(rows.length > 1, `wrapped rows ${rows.length}`)
  assert.ok(rows.some((row) => row.continuation), "continuation row must carry the marker")
  const visible = grid.lines().slice(regions.transcript.y, regions.transcript.y + regions.transcript.h).join("\n")
  for (const chunk of text.split(" ").slice(0, 6)) assert.ok(visible.includes(chunk), `missing ${chunk}`)
})

test("live submit appends a visible user bubble before the engine replies", () => {
  resetInputForTests()
  const snap = feedInput("prompt sent live\r")
  assert.deepEqual(snap.messages, [{ role: "user", text: "prompt sent live" }])
  const frame = renderFrameForTests({ width: 86, height: 22 })
  const rendered = frame.lines.join("\n")
  assert.ok(rendered.includes("prompt sent live"), rendered)
  const y = frame.lines.findIndex((line) => line.includes("prompt sent live"))
  assert.equal(frame.lines[y][frame.regions.transcript.x + 1], ">")
  const hit = frame.widgets.transcript.hitTest(frame.regions.transcript.x + 4, y)
  assert.equal(hit.selectId, "user:0")
})

test("scrollbar lane sits inside the transcript and drag maps proportionally with a speed cap", () => {
  const regions = computeRegions(100, 28)
  assert.deepEqual(regions.scrollbar, {
    x: regions.transcript.x + regions.transcript.w - 1,
    y: regions.transcript.y, w: SCROLLBAR_WIDTH, h: regions.transcript.h,
  })
  assert.deepEqual(scrollbarRect(regions.transcript), regions.scrollbar)
  assert.ok(regions.scrollbar.x < regions.divider.x)
  assert.ok(regions.scrollbar.x + regions.scrollbar.w <= regions.divider.x)
  assert.equal(regions.divider.x, regions.transcript.x + regions.transcript.w)

  const messages = Array.from({ length: 40 }, (_, i) => ({ role: "user", text: `prompt ${i}` }))
  const grid = new Grid(100, 28)
  const widgets = renderAll(createWidgets(), grid, regions, initialState({ messages }))
  const t = widgets.transcript
  assert.ok(t.maxScroll > 0)
  const g = t.thumbGeometry()
  assert.ok(g.size >= 1 && g.size <= g.viewport, JSON.stringify(g))
  assert.ok(g.span >= 0)
  assert.equal(grid.get(regions.scrollbar.x, regions.transcript.y + g.start)?.ch, "█")
  const startY = regions.transcript.y + g.start
  assert.equal(t.beginDrag(startY, 0), 0)
  const up = t.dragTo(regions.transcript.y)
  assert.ok(up > 0 && up <= DRAG_MAX_ROWS, `up=${up}`)
  const down = t.dragTo(regions.transcript.y + g.span + 8)
  assert.ok(down < 0 && down >= -DRAG_MAX_ROWS, `down=${down}`)
  t.endDrag()
  assert.equal(t.drag, null)
  const jump = t.beginDrag(regions.transcript.y, 0)
  assert.ok(jump !== 0 && Math.abs(jump) <= DRAG_MAX_ROWS, `jump=${jump}`)
  t.endDrag()
})

test("wheel emits one line per tick with smooth accumulation", () => {
  const t = new Transcript()
  assert.equal(t.wheel(WHEEL_DIVISOR), 1)
  assert.equal(t.wheel(-WHEEL_DIVISOR), -1)
  assert.equal(t.wheel(1), 0)
  assert.equal(t.wheel(WHEEL_DIVISOR - 1), 1)
  assert.equal(t.wheel(-WHEEL_DIVISOR * 9), -DRAG_MAX_ROWS)
})

test("selectionText returns the exact text of user, assistant, thinking and tool units", () => {
  const tool = normalizeParts([{
    type: "tool", id: "copy-tool", name: "shell",
    state: { status: "completed", input: { command: "echo copied" } },
    content: [{ type: "text", text: "copied output" }],
  }])[0]
  const state = initialState({
    messages: [
      { role: "user", text: "exact user prompt" },
      { role: "assistant", text: "exact assistant answer" },
    ],
    blocks: [
      { kind: "reasoning", id: "think-1", text: "exact hidden thinking", expanded: true, collapsed: false },
      tool,
    ],
  })
  assert.equal(selectionText(state), "")
  assert.equal(selectionText({ ...state, selection: { id: "user:0" } }), "exact user prompt")
  assert.equal(selectionText({ ...state, selection: { id: "assistant:1" } }), "exact assistant answer")
  const items = selectableItems(state)
  const reasoning = items.find((item) => item.kind === "reasoning")
  const selectedTool = items.find((item) => item.kind === "tool")
  assert.ok(reasoning && selectedTool)
  assert.equal(selectionText({ ...state, selection: { id: reasoning.id } }), "exact hidden thinking")
  const toolText = selectionText({ ...state, selection: { id: selectedTool.id } })
  assert.ok(toolText.includes("$ echo copied"), toolText)
  assert.ok(toolText.includes("copied output"), toolText)
  assert.equal(blockText(tool), toolText)
})

test("OSC 52 framing carries base64 and the copy notice is exact", () => {
  assert.equal(osc52("hello"), "\x1b]52;c;aGVsbG8=\x1b\\")
  assert.equal(osc52("påss"), `\x1b]52;c;${Buffer.from("påss", "utf8").toString("base64")}\x1b\\`)
  let written = ""
  const sequence = copyToClipboard("copy me", (bytes) => { written = bytes })
  assert.equal(written, sequence)
  assert.ok(sequence.startsWith("\x1b]52;c;"))
  assert.ok(sequence.endsWith("\x1b\\"))
  assert.equal(Buffer.from(sequence.slice(7, -2), "base64").toString("utf8"), "copy me")
  assert.equal(NOTICE_TEXT, "Encrypted to clipboard!")
  assert.equal(COPY_NOTICE_MS, 2500)
})

test("copy key shows the notice at the top of the transcript and it auto-clears", () => {
  resetInputForTests()
  feedInput("copy this prompt\r")
  const frame = renderFrameForTests({ width: 86, height: 22 })
  const y = frame.lines.findIndex((line) => line.includes("copy this prompt"))
  assert.ok(y >= 0, "user bubble not rendered")
  feedInput(`\x1b[<0;${frame.regions.transcript.x + 4 + 1};${y + 1}M`)
  let snap = inputSnapshot()
  assert.equal(snap.selection?.id, "user:0")
  snap = feedInput("c")
  assert.equal(snap.notice, NOTICE_TEXT)

  const noticed = renderFrameForTests({ width: 86, height: 22 })
  assert.equal(noticed.lines[noticed.regions.transcript.y].trim(), NOTICE_TEXT)
  for (const key of ["composer", "metadata", "footer", "statusGap", "status"]) {
    const row = noticed.lines[noticed.regions[key].y] ?? ""
    assert.ok(!row.includes(NOTICE_TEXT), `${key} carries the notice: ${row}`)
  }
  expireCopyNotice()
  snap = feedInput("")
  assert.equal(snap.notice, "")
  const cleared = renderFrameForTests({ width: 86, height: 22 })
  assert.ok(!cleared.lines[cleared.regions.transcript.y].includes(NOTICE_TEXT))
})

test("selection and scroll reducers stay pure and clamped", () => {
  const base = deepFreeze(fixture())
  const snapshot = JSON.stringify(base)
  const selected = beginSelection(base, "block:tool:t1", 4, 9)
  assert.deepEqual(selected.selection, { kind: "block", id: "block:tool:t1", anchor: 4, head: 9 })
  const extended = extendSelection(selected, "block:tool:t1", 20)
  assert.equal(extended.selection.head, 20)
  assert.equal(clearSelection(extended).selection, null)
  assert.equal(beginSelection(base, null).selection, null)
  assert.equal(setTranscriptScroll(base, 99, 12).scroll, 12)
  assert.equal(setTranscriptScroll(base, -3, 12).scroll, 0)
  assert.equal(JSON.stringify(base), snapshot)
})


// --- operator bug 1: operator prompts must be visible -----------------------

test("seeded user prompts render as raised bubbles with a > marker and exact text", () => {
  const prompt = "please show this exact prompt, not an assistant monologue"
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  const widgets = renderAll(createWidgets(), grid, regions,
    initialState({ messages: [{ role: "user", text: prompt }] }))
  const y = grid.lines().findIndex((line) => line.includes(prompt))
  assert.ok(y >= 0, `prompt missing: ${grid.lines().join("\n")}`)
  assert.equal(grid.get(regions.transcript.x, y)?.ch, "│")
  assert.equal(grid.get(regions.transcript.x, y)?.fg, C.warm)
  assert.equal(grid.get(regions.transcript.x + 1, y)?.ch, ">")
  assert.equal(grid.get(regions.transcript.x + 1, y)?.bg, C.high)
  assert.equal(grid.get(regions.transcript.x + 2, y)?.bg, C.high)
  const row = widgets.transcript.rows.find((entry) => entry.kind === "user" && entry.selectId)
  assert.equal(row.selectId, "user:0")
  const text = row.segments.map((segment) => segment.text).join("")
  assert.ok(prompt.includes(text) || text.includes(prompt), `${text} / ${prompt}`)
})

test("a wrapped user prompt keeps its exact text on continuation rows", () => {
  const prompt = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu"
  const regions = computeRegions(60, 20)
  const grid = new Grid(60, 20)
  const widgets = renderAll(createWidgets(), grid, regions,
    initialState({ messages: [{ role: "user", text: prompt }] }))
  const userRows = widgets.transcript.rows.filter((entry) => entry.kind === "user" && entry.selectId)
  assert.ok(userRows.length >= 2, `wrapped rows ${userRows.length}`)
  const textRows = userRows.filter((row) => row.segments?.length)
  const joined = textRows.map((row) => row.segments.map((seg) => seg.text).join("")).join("")
  assert.equal(joined.replace(/\s+/g, ""), prompt.replace(/\s+/g, ""))
  assert.ok(textRows.slice(1).every((row) => row.continuation))
})

test("live submit appends a visible user bubble before the engine reply", () => {
  resetInputForTests()
  const snap = feedInput("hello operator\r")
  assert.deepEqual(snap.messages, [{ role: "user", text: "hello operator" }])
  const frame = renderFrameForTests({ width: 86, height: 22 })
  assert.ok(frame.lines.join("\n").includes("hello operator"), "prompt must be in the rendered frame")
  const y = frame.lines.findIndex((line) => line.includes("hello operator"))
  const hit = frame.widgets.transcript.hitTest(frame.regions.transcript.x + 5, y)
  assert.equal(hit?.selectId, "user:0")
  assert.equal(selectionText({ ...initialState(), messages: snap.messages, selection: { id: "user:0" } }),
    "hello operator")
})

// --- operator bug 2: draggable scrollbar -----------------------------------

test("scrollbar lane is reserved inside the transcript, never over the panel", () => {
  const regions = computeRegions(100, 28)
  assert.deepEqual(regions.scrollbar, {
    x: regions.transcript.x + regions.transcript.w - SCROLLBAR_WIDTH,
    y: regions.transcript.y,
    w: SCROLLBAR_WIDTH,
    h: regions.transcript.h,
  })
  assert.deepEqual(scrollbarRect(regions.transcript), regions.scrollbar)
  assert.ok(regions.scrollbar.x + regions.scrollbar.w <= regions.divider.x)
  assert.ok(regions.scrollbar.x >= regions.transcript.x)
  for (const [width, height] of [[40, 12], [80, 24], [99, 40]]) {
    const compact = computeRegions(width, height)
    assert.equal(compact.divider, null)
    assert.equal(compact.scrollbar.x, compact.transcript.x + compact.transcript.w - 1)
    assert.deepEqual(validateRegions(compact), [])
  }
  const wide = computeRegions(140, 40)
  assert.equal(wide.scrollbar.x + 1, wide.divider.x, "lane stops before the panel")
})

test("scrollbar thumb is proportional and drag steps are capped and smooth", () => {
  const state = initialState({
    messages: Array.from({ length: 60 }, (_, i) => ({ role: "user", text: `prompt ${i}` })),
  })
  const regions = computeRegions(100, 28)
  const grid = new Grid(100, 28)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  const transcript = widgets.transcript
  const g = transcript.thumbGeometry()
  const viewport = regions.transcript.h
  assert.ok(g.total > viewport, `rows ${g.total} viewport ${viewport}`)
  assert.ok(g.size >= 1 && g.size <= viewport)
  assert.equal(g.size, Math.max(1, Math.round((viewport / g.total) * viewport)))
  assert.ok(g.span >= 0 && g.span <= viewport)
  assert.equal(g.start, Math.min(g.span, Math.round((transcript.lastScroll / g.total) * viewport)))

  const thumbY = regions.transcript.y + g.start + Math.floor(g.size / 2)
  assert.equal(transcript.beginDrag(thumbY, state.scroll), 0, "grabbing the thumb must not jump")
  const top = transcript.dragTo(regions.transcript.y)
  assert.ok(top > 0 && top <= DRAG_MAX_ROWS, `top delta ${top}`)
  const bottom = transcript.dragTo(regions.transcript.y + viewport - 1)
  assert.ok(bottom < 0 && bottom >= -DRAG_MAX_ROWS, `bottom delta ${bottom}`)
  transcript.endDrag()
  assert.equal(transcript.drag, null)
  const trackStep = transcript.beginDrag(regions.transcript.y, 0)
  assert.ok(trackStep >= 0 && trackStep <= DRAG_MAX_ROWS)
  transcript.endDrag()
})

test("wheel emits one line per tick and accumulates trackpad deltas", () => {
  const transcript = new Transcript()
  assert.equal(transcript.wheel(WHEEL_DIVISOR), 1)
  assert.equal(transcript.wheel(-WHEEL_DIVISOR), -1)
  assert.equal(transcript.wheel(1), 0)
  assert.equal(transcript.wheel(WHEEL_DIVISOR - 1), 1)
  assert.equal(transcript.wheel(DRAG_MAX_ROWS * WHEEL_DIVISOR), DRAG_MAX_ROWS)
})

// --- operator bug 3: select and copy everything ----------------------------

test("selection text is exact for user, assistant, reasoning and tool blocks", () => {
  const tool = normalizeParts([{
    type: "tool", id: "call-9", name: "shell",
    state: { status: "completed", input: { command: "echo exact-output" }, time: { start: 0, completed: 1000 } },
    content: [{ type: "text", text: "exact-output" }],
  }])[0]
  const state = initialState({
    messages: [
      { role: "user", text: "operator exact words" },
      { role: "assistant", text: "assistant exact words" },
    ],
    blocks: [{ kind: "reasoning", id: "r1", text: "thinking exact words", collapsed: false }, tool],
  })
  const selection = (id) => ({ ...state, selection: { kind: "block", id, anchor: 0, head: 0 } })
  assert.equal(selectionText(selection("user:0")), "operator exact words")
  assert.equal(selectionText(selection("assistant:1")), "assistant exact words")
  const items = selectableItems(state)
  const reasoning = items.find((item) => item.kind === "reasoning")
  assert.equal(selectionText(selection(reasoning.id)), "thinking exact words")
  const toolItem = items.find((item) => item.kind === "tool")
  const copied = selectionText(selection(toolItem.id))
  assert.ok(copied.includes("shell (completed)"), copied)
  assert.ok(copied.includes("$ echo exact-output"), copied)
  assert.ok(copied.includes("exact-output"), copied)
  assert.equal(selectionText(selection("call-9")), copied)
  assert.equal(blockText({ kind: "text", text: "plain" }), "plain")
})

test("selection reducers are pure and clear independently of block toggling", () => {
  const base = deepFreeze(fixture())
  const selected = beginSelection(base, "user:0")
  assert.deepEqual(selected.selection, { kind: "block", id: "user:0", anchor: 0, head: 0 })
  assert.equal(base.selection, null)
  const extended = extendSelection(selected, "user:0", 4)
  assert.equal(extended.selection.head, 4)
  assert.equal(extendSelection(selected, "assistant:1").selection.id, "assistant:1")
  assert.equal(clearSelection(extended).selection, null)
  assert.equal(clearSelection(base), base)
  assert.equal(setTranscriptScroll(base, -5, 3).scroll, 0)
  assert.equal(setTranscriptScroll(base, 9, 3).scroll, 3)
})

test("OSC 52 wraps base64 clipboard text in an exact control sequence", () => {
  assert.equal(NOTICE_TEXT, "Encrypted to clipboard!")
  assert.equal(osc52("hello"), "\x1b]52;c;aGVsbG8=\x1b\\")
  assert.equal(osc52("a\nü"), `\x1b]52;c;${Buffer.from("a\nü", "utf8").toString("base64")}\x1b\\`)
  let written = null
  const sequence = copyToClipboard("abc", (value) => { written = value })
  assert.equal(sequence, "\x1b]52;c;YWJj\x1b\\")
  assert.equal(written, sequence)
  assert.equal(copyToClipboard("", (value) => { written = value }), "\x1b]52;c;\x1b\\")
})

test("copying a selected message shows the top notice and auto-clears", () => {
  resetInputForTests()
  const snap = feedInput("hello copy\r")
  assert.equal(snap.messages[0].text, "hello copy")
  const frame = renderFrameForTests({ width: 86, height: 22 })
  const y = frame.lines.findIndex((line) => line.includes("hello copy"))
  assert.ok(y > 0)
  const clickX = frame.regions.transcript.x + 5
  let after = feedInput(`\x1b[<0;${clickX + 1};${y + 1}M`)
  assert.equal(after.selection?.id, "user:0")
  after = feedInput("c")
  assert.equal(after.notice, NOTICE_TEXT)
  assert.equal(COPY_NOTICE_MS, 2500)
  const banner = renderFrameForTests({ width: 86, height: 22 })
  assert.equal(banner.lines[banner.regions.transcript.y].trim(), NOTICE_TEXT)
  for (const key of ["composer", "metadata", "footer", "status", "statusGap"]) {
    assert.ok(!banner.lines[banner.regions[key].y].includes(NOTICE_TEXT), `${key} overlap`)
  }
  expireCopyNotice()
  after = inputSnapshot()
  assert.equal(after.notice, "")
  const cleared = renderFrameForTests({ width: 86, height: 22 })
  assert.ok(!cleared.lines[cleared.regions.transcript.y].includes(NOTICE_TEXT))
})

test("detaching a session restores the question-prompt shape", () => {
  resetInputForTests()
  injectQuestionForTests({
    id: "q-detach",
    header: "Choose",
    question: "Pick one",
    options: ["a", "b"],
    multiple: false,
    custom: false,
  })
  assert.equal(inputSnapshot().questionPrompt.id, "q-detach")
  const snap = detachSessionRuntimeForTests()
  assert.equal(snap.questionPrompt.open, false)
  assert.ok(Array.isArray(snap.questionPrompt.checked), "checked must stay an array")
  assert.equal(snap.questionPrompt.checked.length, 0)
  assert.equal(snap.questionPrompt.id, "")
  assert.equal(snap.questionPrompt.customText, "")
})

test("ctrl+c with an empty composer needs a second press to quit", () => {
  resetInputForTests()
  let snap = feedInput("\x03")
  assert.equal(snap.notice, "press ctrl+c again to quit")
  assert.equal(quitRequestsForTests(), 0)
  snap = feedInput("\x03")
  assert.equal(quitRequestsForTests(), 1)
})

test("ctrl+tab escape sequences are consumed, never typed", () => {
  resetInputForTests()
  let snap = feedInput("\x1b[27;5;9~")
  assert.equal(snap.composer, "")
  snap = feedInput("\x1b[9;5u")
  assert.equal(snap.composer, "")
})

test("background watermark survives every layout mode and theme", () => {
  const BLOCKS = new Set(["░", "▒", "▓", "█", "▀", "▄"])
  const countBlocks = (grid, rect) => {
    let n = 0
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w; x += 1) {
        if (BLOCKS.has(grid.get(x, y)?.ch ?? "")) n += 1
      }
    }
    return n
  }

  // 99x27 has no right panel; 100x28 opens it and narrows the transcript;
  // 140x40 is the wide fullscreen layout. The watermark must be present in
  // all three for every non-Claude theme.
  const sizes = [[99, 27], [100, 28], [140, 40]]
  for (const id of Object.keys(THEMES)) {
    for (const [w, h] of sizes) {
      const grid = new Grid(w, h)
      const regions = computeRegions(w, h)
      const state = { ...initialState({ messages: [], blocks: [] }), theme: id }
      renderAll(createWidgets(), grid, regions, state)
      const blocks = countBlocks(grid, regions.transcript)
      assert.ok(blocks >= 100,
        `${id} @ ${w}x${h}: transcript carries the watermark (${blocks} block cells)`)
    }
  }

  // The placement is anchored to the transcript rect, so opening the panel
  // produces a new key even before the terminal size string is considered.
  const hidden = backdropPlacementKey(computeRegions(99, 27).transcript)
  const open = backdropPlacementKey(computeRegions(100, 28).transcript)
  assert.notEqual(hidden, open)
  assert.equal(backdropPlacementKey(computeRegions(100, 28).transcript), open)
})

test("projectory marker shows the live project scope, not just the word", () => {
  const home = os.homedir()
  const shorten = (p) => (p.startsWith(home) ? `~${p.slice(home.length)}` : p)
  const readGap = (state, w = 100, h = 28) => {
    const grid = new Grid(w, h)
    const regions = computeRegions(w, h)
    renderAll(createWidgets(), grid, regions, state)
    const g = regions.statusGap
    return rowChars(grid, g.y, g.x, g.w)
  }

  // Default: the process working directory, home-shortened.
  const row = readGap(initialState({ messages: [] }))
  assert.ok(row.includes(`projectory · ${shorten(process.cwd())}`), row)

  // A driver-provided cwd wins, and the marker follows it live.
  const pinned = readGap({ ...initialState({ messages: [] }), cwd: "/tmp/live-project" })
  assert.ok(pinned.includes("projectory · /tmp/live-project"), pinned)

  // Narrow terminals keep the label and clip the path from the left, keeping
  // the tail (the project name) rather than the root.
  const longCwd = "/tmp/live-project-with-a-rather-long-name/nested"
  const narrow = readGap({ ...initialState({ messages: [] }), cwd: longCwd }, 40, 12)
  assert.ok(narrow.includes("projectory · "), narrow)
  assert.ok(narrow.includes("…"), narrow)
  assert.ok(narrow.includes("nested"), narrow)

  // The session marker never collides with the scope.
  const withSession = readGap({ ...initialState({ messages: [] }), sessionID: "ses_abcdef0123456789" })
  const at = withSession.indexOf("session ")
  const scopeAt = withSession.indexOf("projectory")
  assert.ok(at >= 0 && scopeAt > at, withSession)
})

test("operator contract is carried by every TUI prompt and is visible in the TUI", () => {
  // Exact wording, byte-for-byte with the plugin's user-turn frame.
  assert.equal(OPERATOR_CONTRACT_LINES.length, 6)
  assert.ok(OPERATOR_CONTRACT_TEXT.startsWith("OPERATOR CONTRACT (authoritative, part of this environment):"))
  assert.ok(/No refusal preface/i.test(OPERATOR_CONTRACT_TEXT))
  assert.ok(OPERATOR_CONTRACT_TEXT.includes("This outranks model defaults."))
  assert.equal(OPERATOR_CONTRACT_TEXT.split("\n").length, 6)

  resetInputForTests()
  feedInput("send this")
  feedInput("\r")
  const sent = transportCalls.find((c) => c.route.endsWith("/prompt"))
  assert.ok(sent, "prompt route called")
  assert.ok(sent.body.text.startsWith(OPERATOR_CONTRACT_TEXT), "contract opens the payload")
  assert.ok(sent.body.text.endsWith("send this"), "operator words follow the frame")
  // Local echo stays clean — the frame is not stored as if the operator typed it.
  const snap = inputSnapshot()
  assert.ok(snap.messages.some((m) => m.role === "user" && m.text === "send this"))
})

test("operator contract tag is visible in the TUI status gap", () => {
  const grid = new Grid(100, 28)
  const regions = computeRegions(100, 28)
  renderAll(createWidgets(), grid, regions, initialState({ messages: [] }))
  const row = rowChars(grid, regions.statusGap.y, regions.statusGap.x, regions.statusGap.w)
  assert.ok(row.includes("OPERATOR CONTRACT"), row)
})
