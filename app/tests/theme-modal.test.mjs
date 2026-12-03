import { test } from "node:test"
import assert from "node:assert/strict"

import {
  THEMES, THEME_LIST, resolveTheme, nextThemeId,
  initialState, setTheme, Grid, computeRegions, createWidgets, renderAll,
} from "../src/interactive/index.js"

process.env.STEALTHCODE_TEST = "1"
const {
  resetInputForTests, feedInput, inputSnapshot, renderFrameForTests,
} = await import("../bin/interface.mjs")

test("theme registry exposes stealthcode, opencode, ollie, light, and ollie variants", () => {
  const ids = THEME_LIST.map((theme) => theme.id)
  for (const required of ["stealthcode", "opencode", "ollie", "light", "dracula", "tokyo-night", "nord", "catppuccin"]) {
    assert.ok(ids.includes(required), `missing theme ${required}`)
  }
  assert.equal(resolveTheme("unknown").id, "stealthcode")
  assert.equal(resolveTheme({ theme: "ollie" }).id, "ollie")
  assert.equal(nextThemeId("stealthcode"), "opencode")
  assert.equal(THEMES.light.isDark, false)
})

test("renderAll applies active theme palette to the grid", () => {
  const widgets = createWidgets()
  const gridDark = new Grid(100, 28)
  const regions = computeRegions(100, 28)
  renderAll(widgets, gridDark, regions, initialState({ theme: "stealthcode" }))
  const darkBg = gridDark.get(0, 0).bg

  const gridLight = new Grid(100, 28)
  renderAll(widgets, gridLight, regions, initialState({ theme: "light" }))
  const lightBg = gridLight.get(0, 0).bg

  assert.equal(darkBg, THEMES.stealthcode.bg)
  assert.equal(lightBg, THEMES.light.bg)
  assert.notEqual(darkBg, lightBg)
})

test("/theme opens theme picker with live preview and esc restores previous theme", () => {
  resetInputForTests()
  feedInput("/theme\r")
  let snap = inputSnapshot()
  assert.equal(snap.themePicker.open, true)
  assert.equal(snap.themePicker.previous, "stealthcode")

  // Down arrow previews opencode immediately
  feedInput("\x1b[B")
  snap = inputSnapshot()
  assert.equal(snap.themePicker.selected, 1)
  assert.equal(snap.themePicker.active, "opencode")
  const frame = renderFrameForTests({ width: 100, height: 24 })
  assert.match(frame.lines.join("\n"), /theme picker/)

  // Escape restores previous theme
  feedInput("\x1b")
  snap = inputSnapshot()
  assert.equal(snap.themePicker.open, false)
  assert.equal(snap.themePicker.active, "stealthcode")
})

test("/theme enter applies the previewed theme", () => {
  resetInputForTests()
  feedInput("/theme\r")
  feedInput("light\r")
  const snap = inputSnapshot()
  assert.equal(snap.themePicker.open, false)
  assert.equal(snap.themePicker.applied, "light")
  assert.equal(snap.themePicker.active, "light")
  assert.equal(setTheme(initialState(), "ollie").theme, "ollie")
})
