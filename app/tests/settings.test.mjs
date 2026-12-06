import test from "node:test"
import assert from "node:assert/strict"
import { SETTINGS_SECTIONS, settingsRows, STATUS_FLAGS } from "../src/interactive/settings.js"
import { LOCAL_SLASH_NAMES, SLASH_COMMANDS, PALETTE_ACTIONS } from "../src/interactive/slash.js"
import { initialState } from "../src/interactive/state.js"

test("settings sections and status flags are complete", () => {
  assert.deepEqual(SETTINGS_SECTIONS, ["General", "Appearance", "Keys", "MCP", "Advanced", "Spicy"])
  assert.deepEqual(STATUS_FLAGS, ["server", "ui", "theme", "tools", "experiments"])
})

test("settings rows are pure read-only data with in-memory status actions", () => {
  const state = initialState({ model: "opencode/nemotron-3-super-free", agent: "Build", sessionID: "ses_test", mcp: [] })
  const general = settingsRows(state, "General")
  assert.ok(general.some((r) => r.label.includes("OpenCode 2.1.2")))
  assert.ok(general.some((r) => r.label.includes("in-memory only")))
  const appearance = settingsRows(state, "Appearance", { sidebarHidden: false })
  assert.ok(appearance.some((r) => r.action === "status:server" && r.label.includes("on")))
  assert.ok(appearance.some((r) => r.action === "theme"))
  const spicy = settingsRows(state, "Spicy", { limitlessState: "ARMED", turboActive: false })
  assert.ok(spicy.some((r) => r.label.includes("LIMITLESS")))
  assert.ok(spicy.some((r) => r.label.includes("TURBO")))
})

test("settings General reports the live session id from extra", () => {
  const state = initialState()
  assert.ok(settingsRows(state, "General").some((r) => r.label.includes("session  none")))
  const live = settingsRows(state, "General", { sessionID: "ses_live_123" })
  assert.ok(live.some((r) => r.label.includes("ses_live_123")))
})

test("/settings is local and in palette; Turbo/Limitless keys unaffected", () => {
  assert.ok(LOCAL_SLASH_NAMES.includes("settings"))
  assert.ok(SLASH_COMMANDS.some((c) => c.name === "settings"))
  assert.ok(PALETTE_ACTIONS.some((a) => a.action === "settings"))
  assert.ok(LOCAL_SLASH_NAMES.includes("effort"))
  // Turbo/Limitless are not aliased inside settings.
  assert.ok(!LOCAL_SLASH_NAMES.includes("turbo"))
  assert.ok(!LOCAL_SLASH_NAMES.includes("limitless"))
})
