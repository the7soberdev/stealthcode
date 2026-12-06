/**
 * Dependency-free tests for the OpenCode TUI clone. Run with node --test.
 */
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  initialState, demoState, addMessage, setComposer, setThinking,
  setMCP, setContext, cycleTab, setPanelTitle,
} from "../src/tui-clone/model.js"
import { renderTui, PALETTE, hexTo256 } from "../src/tui-clone/render.js"
import { renderBadge, STEALTHCODE_BADGE } from "../src/tui-clone/badge.js"
import { THINKING_FRAMES, thinkingLabel, frameAt, STREAM_CURSOR } from "../src/tui-clone/thinking.js"
import { SLASH_COMMANDS, filterSlash, renderSlashMenu } from "../src/tui-clone/slash.js"

const OPTS = { width: 120, height: 36 }
const HERE = path.dirname(fileURLToPath(import.meta.url))
const screen = renderTui(demoState(), OPTS)

function deepFreeze(obj) {
  if (obj && typeof obj === "object" && !Object.isFrozen(obj)) {
    Object.freeze(obj)
    for (const value of Object.values(obj)) deepFreeze(value)
  }
  return obj
}

test("render produces all named regions at 120x36", () => {
  assert.equal(screen.width, 120)
  assert.equal(screen.height, 36)
  assert.equal(screen.lines.length, 36)
  assert.equal(screen.ansi.length, 36)
  for (const key of ["tabs", "transcript", "panel", "composer", "metadata", "footer", "statusLine"]) {
    assert.ok(screen.regions[key], `missing region: ${key}`)
    assert.ok(screen.regions[key].w > 0 && screen.regions[key].h > 0, `empty region: ${key}`)
  }
  assert.equal(screen.regions.panel.w, 35)
  assert.equal(screen.regions.metadata.y, screen.regions.composer.y + 2)
  assert.equal(screen.regions.statusLine.y, 35)
})

test("render matches the screenshot content in each region", () => {
  assert.ok(screen.lines[0].includes("Stealthcode configuration"))
  assert.ok(screen.lines[0].includes("SoborByte"))

  const transcript = screen.lines.slice(
    screen.regions.transcript.y,
    screen.regions.transcript.y + screen.regions.transcript.h,
  ).join("\n")
  assert.ok(transcript.includes("Build · Hy4 flash Free · 14m 55s · 5.1 tok/s"))
  assert.ok(transcript.includes("│"), "user box needs its left accent border")
  assert.ok(transcript.includes("POST /api/session/{id}/prompt"))
  assert.ok(transcript.includes("GET /api/session/{id}/message"))

  const panel = screen.lines.slice(
    screen.regions.panel.y,
    screen.regions.panel.y + screen.regions.panel.h,
  ).join("\n")
  assert.ok(panel.includes("Stealthcode configuration review"))
  assert.ok(panel.includes("Context"))
  assert.ok(panel.includes("412,454 tokens"))
  assert.ok(panel.includes("39% used"))
  assert.ok(panel.includes("▼ MCP"))
  assert.ok(panel.includes("blender") && panel.includes("Connected"))
  assert.ok(panel.includes("headroom") && panel.includes("Error"))
  assert.ok(panel.includes("threejs-devtools-mcp"))

  const footer = screen.lines[screen.regions.footer.y]
  assert.ok(footer.includes("412.5K (39%)"))
  assert.ok(footer.includes("ctrl+p commands"))

  const status = screen.lines[screen.regions.statusLine.y]
  assert.ok(status.includes("Server") && status.includes("UI"))
  assert.ok(status.includes("Theme") && status.includes("Tools") && status.includes("Experiments"))
})

test("ANSI output uses xterm-256 colors and truecolor palette mapping", () => {
  assert.ok(screen.ansi.some((line) => line.includes("\x1b[38;5;")))
  assert.ok(screen.ansi.some((line) => line.includes("\x1b[48;5;")))
  assert.equal(hexTo256("#ffffff"), 231)
  assert.equal(hexTo256("#080808"), 232)
  const paletteFile = path.join(HERE, "..", "..", "design", "themes", "opencode.json")
  const dark = JSON.parse(fs.readFileSync(paletteFile, "utf8")).variants.dark
  assert.equal(PALETTE.bg, dark.background.base)
  assert.equal(PALETTE.raised, dark.background.raised.base)
  assert.equal(PALETTE.high, dark.background.raised.high)
  assert.equal(PALETTE.max, dark.background.raised.max)
  assert.equal(PALETTE.muted, dark.text.muted)
  assert.equal(PALETTE.accent, dark.accent["400"])
  assert.equal(PALETTE.error, dark.status.error)
  assert.equal(PALETTE.success, dark.status.success)
  assert.equal(PALETTE.warning, dark.status.warning)
})

test("badge says StealthCode, not OpenCode, in branding positions", () => {
  assert.equal(renderBadge().text, "StealthCode")
  assert.equal(renderBadge().text, STEALTHCODE_BADGE.text)
  assert.equal(renderBadge().fg, "#7699fe")
  assert.ok(STEALTHCODE_BADGE.glyph)

  const metadata = screen.lines[screen.regions.metadata.y]
  assert.ok(metadata.includes("StealthCode"))
  assert.ok(!metadata.includes("OpenCode"))

  const status = screen.lines[screen.regions.statusLine.y]
  assert.ok(status.includes("StealthCode"))
  assert.ok(!status.includes("OpenCode"))
})

test("thinking frames cycle and elapsed label renders", () => {
  assert.equal(THINKING_FRAMES.length, 10)
  assert.equal(THINKING_FRAMES[0], "⠋")
  assert.equal(THINKING_FRAMES[9], "⠏")
  assert.equal(frameAt(0), "⠋")
  assert.equal(frameAt(100), "⠙")
  assert.equal(frameAt(200), "⠹")
  assert.equal(frameAt(1000), "⠋")
  const active = { thinking: { active: true, startedAt: 0, elapsedMs: 3200 } }
  assert.equal(thinkingLabel(active, 99999), "⠹ Thinking... 3.2s")
  assert.equal(thinkingLabel({ thinking: { active: false } }, 0), "")
})

test("all 13 repo slash commands and OpenCode built-ins are present", () => {
  const names = new Set(SLASH_COMMANDS.map((c) => c.name))
  for (const name of [
    "arsenal", "blue", "cyber", "cyber-off", "ctf", "builder", "writer",
    "loop", "loop-stop", "purple", "red", "re", "restart",
  ]) {
    assert.ok(names.has(name), `missing repo command: ${name}`)
    assert.equal(SLASH_COMMANDS.find((c) => c.name === name).source, "stealthcode")
  }
  for (const name of [
    "help", "profile", "models", "agents", "commands", "clear", "compact",
    "export", "share", "init", "review", "diff", "tui", "theme", "plugins",
    "mcp", "session", "new", "rename", "unshare", "undo", "redo",
  ]) {
    assert.ok(names.has(name), `missing built-in: ${name}`)
    assert.equal(SLASH_COMMANDS.find((c) => c.name === name).source, "builtin")
  }
  assert.equal(SLASH_COMMANDS.length, 35)
})

test("filterSlash and renderSlashMenu behave as anchored menu", () => {
  assert.deepEqual(
    filterSlash("").map((c) => c.name),
    SLASH_COMMANDS.map((c) => c.name),
  )
  const cyber = filterSlash("/cy").map((c) => c.name)
  assert.ok(cyber.includes("cyber"))
  assert.ok(cyber.includes("cyber-off"))
  assert.ok(filterSlash("loop").map((c) => c.name).includes("loop-stop"))
  assert.ok(filterSlash("autonomous").map((c) => c.name).includes("loop"))
  assert.equal(filterSlash("does-not-exist-xyz").length, 0)

  const menu = renderSlashMenu("/", { selected: 1 })
  assert.equal(menu.width, 80)
  assert.ok(menu.height > 0 && menu.height <= 8)
  assert.equal(menu.anchor, "above-composer")
  assert.ok(menu.lines.some((line) => line.includes("/cyber")))
  assert.ok(menu.ansi.some((line) => line.includes("\x1b[48;5;236m")))
  assert.equal(menu.selected, 1)
})

test("state reducers are pure and preserve input state", () => {
  const base = deepFreeze(initialState())
  assert.equal(base.messages.length, 0)

  const withMessage = addMessage(base, { role: "user", text: "hello" })
  assert.notEqual(withMessage, base)
  assert.equal(withMessage.messages.length, 1)
  assert.equal(base.messages.length, 0)

  const withComposer = setComposer(base, "/cyber ")
  assert.equal(withComposer.composer, "/cyber ")
  assert.equal(base.composer, "")

  const withThinking = setThinking(base, { active: true, startedAt: 42, elapsedMs: 100 })
  assert.equal(withThinking.thinking.elapsedMs, 100)
  assert.equal(base.thinking.active, false)

  const rows = [{ name: "blender", status: "error" }]
  const withMCP = setMCP(base, rows)
  assert.equal(withMCP.mcp[0].status, "error")
  assert.equal(base.mcp[0].status, "connected")
  assert.notEqual(withMCP.mcp[0], rows[0])

  const withContext = setContext(base, { tokens: 412454, percent: 39 })
  assert.equal(withContext.context.tokens, 412454)
  assert.equal(base.context.tokens, 0)

  const nextTab = cycleTab(base)
  assert.equal(nextTab.activeTab, 2)
  assert.equal(base.activeTab, 1)
  assert.equal(cycleTab(base, -1).activeTab, 0)
  assert.equal(cycleTab({ ...base, activeTab: 0 }, -1).activeTab, 4)
})

test("right panel title follows the active engine session", () => {
  const base = initialState()
  const live = setPanelTitle(base, "fix clone interface bugs review")
  assert.equal(live.panelTitle, "fix clone interface bugs review")
  assert.equal(base.panelTitle, "Stealthcode configuration review")

  const liveScreen = renderTui(live, OPTS)
  const panel = liveScreen.lines.slice(
    liveScreen.regions.panel.y,
    liveScreen.regions.panel.y + liveScreen.regions.panel.h,
  ).join("\n")
  assert.ok(panel.includes("fix clone interface bugs review"))
  assert.ok(!panel.includes("Stealthcode configuration review"))
})

test("tui-clone modules declare ESM so no MODULE_TYPELESS warning is emitted", () => {
  const pkg = JSON.parse(fs.readFileSync(
    path.join(HERE, "..", "src", "tui-clone", "package.json"), "utf8",
  ))
  assert.equal(pkg.type, "module")
})

test("ANSI output is deterministic across identical state", () => {
  const a = renderTui(demoState(), OPTS)
  const b = renderTui(demoState(), OPTS)
  assert.deepEqual(a.lines, b.lines)
  assert.deepEqual(a.ansi, b.ansi)
  assert.equal(JSON.stringify(a.ansi), JSON.stringify(b.ansi))

  const slashState = { ...demoState(), slash: { open: true, query: "/", selected: 2 } }
  const c = renderTui(slashState, OPTS)
  const d = renderTui(slashState, OPTS)
  assert.deepEqual(c.ansi, d.ansi)
  assert.ok(c.regions.slashMenu)
  assert.ok(c.lines.slice(c.regions.slashMenu.y, c.regions.slashMenu.y + c.regions.slashMenu.h).join("\n").includes("/cyber"))
})

test("the tail tab can render as the active tab", () => {
  const base = demoState()
  const last = base.tabs.length - 1
  const state = { ...base, activeTab: last }
  const screen = renderTui(state, OPTS)
  const at = screen.ansi[0].indexOf(state.tabs[last])
  assert.ok(at > 0)
  const before = screen.ansi[0].slice(Math.max(0, at - 80), at)
  assert.ok(before.includes("\x1b[1m"), "tail tab must be bold when active")
  assert.ok(before.includes(`48;5;${hexTo256(PALETTE.high)}`), "tail tab must use the active background")
})

test("a single tab renders as the active tab", () => {
  const state = { ...demoState(), tabs: ["only tab"], activeTab: 0 }
  const screen = renderTui(state, OPTS)
  assert.ok(screen.lines[0].includes("only tab"))
  const at = screen.ansi[0].indexOf("only tab")
  const before = screen.ansi[0].slice(Math.max(0, at - 80), at)
  assert.ok(before.includes("\x1b[1m"))
  assert.ok(before.includes(`48;5;${hexTo256(PALETTE.high)}`))
})

test("an empty composer still draws the caret", () => {
  const state = { ...demoState(), composer: "" }
  const screen = renderTui(state, OPTS)
  const row = screen.lines[screen.regions.composer.y]
  assert.equal(row.indexOf(STREAM_CURSOR), 2)
})

test("a long composer line is clipped to the main pane, never the MCP panel", () => {
  const state = { ...demoState(), composer: "x".repeat(200) }
  const screen = renderTui(state, OPTS)
  const y = screen.regions.composer.y
  const row = screen.lines[y]
  assert.ok(row.includes("…"), "truncated draft is marked")
  assert.ok(!row.slice(screen.regions.panel.x).includes("x"), "composer text must not paint into the panel")
  assert.ok(row.indexOf(STREAM_CURSOR) < screen.regions.panel.x, "caret stays in the main pane")
})

test("a multi-line composer shows the tail of the draft", () => {
  const state = { ...demoState(), composer: "one\ntwo\nthree\nfour" }
  const screen = renderTui(state, OPTS)
  const y = screen.regions.composer.y
  assert.ok(screen.lines[y].includes("three"))
  assert.ok(screen.lines[y + 1].includes("four"))
  assert.ok(!screen.lines[y].includes("one"))
})

test("a footer notice does not overwrite the usage or command hint", () => {
  const state = { ...demoState(), notice: "x".repeat(200) }
  const screen = renderTui(state, { width: 86, height: 22 })
  const row = screen.lines[screen.regions.footer.y]
  assert.ok(row.includes("412.5K (39%)"), `usage visible: ${row}`)
  assert.ok(row.includes("ctrl+p commands"))
  assert.ok(row.includes("…"), "notice is truncated instead of overflowing")
})
