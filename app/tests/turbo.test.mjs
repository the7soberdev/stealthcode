/**
 * Tests for turbo mode: the slim-config reducer, the confirmation state
 * machine, the status-line tile, and the boot-time reasoning-effort default.
 */
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

process.env.STEALTHCODE_TEST = "1"
const {
  DEFAULT_EFFORT, defaultVariantForSession, applyDefaultEffortForTests,
  resetInputForTests, feedInput, inputSnapshot, renderFrameForTests,
  transportCalls, turboLog, injectTurboPathsForTests,
} = await import("../bin/interface.mjs")

import {
  TURBO_LABEL, TURBO_ON_COLOR, TURBO_OFF_COLOR, TURBO_ON_FG, TURBO_GLOW,
  TURBO_DISCLAIMER, TURBO_MAX_OUTPUT_TOKENS, ABLITERATION_INSTRUCTION,
  turboDisclaimer, slimConfig, slimConfigReport, initialTurboState,
  toggleTurbo, confirmTurbo, adminAccessFor, turboButtonRect, hitTestTurbo,
  turboButtonLabel, turboButtonColors, containsSecretRef, collectSecretRefs,
} from "../src/interactive/turbo.js"
import { computeRegions } from "../src/interactive/index.js"

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const nested of Object.values(value)) deepFreeze(nested)
  }
  return value
}

function fixtureConfig() {
  return {
    $schema: "https://opencode.ai/config.json",
    instructions: ["/packets/verbose.md", ABLITERATION_INSTRUCTION, "/packets/extra.md"],
    experimental: { speculative: true },
    verbose: true,
    providers: {
      opencode: {
        models: {
          fast: { limit: { output: 65536 } },
          slow: { limit: { output: 32000 } },
        },
      },
    },
    commands: ["cyber", "arsenal", "loop", "junk-command"],
    agents: { Build: { model: "fast" }, Junk: { model: "slow" } },
    mcp: {
      servers: {
        context7: { type: "remote", url: "https://mcp.context7.com/mcp" },
        "tripo-ai": { type: "local", environment: { TRIPO_API_SECRET: "{env:TRIPO_API_SECRET}" } },
        "ceramic-file": { type: "local", environment: { KEY: "{file:/run/secrets/ceramic}" } },
        junk: { type: "local", command: ["nope"] },
      },
    },
    plugins: [
      { package: "/plugins/autonomous-loop" },
      { package: "/plugins/cyber-master" },
      { package: "/plugins/cyber-utils" },
    ],
  }
}

// --- disclaimer ------------------------------------------------------------

test("turbo disclaimer copy is exact and states every required fact", () => {
  assert.equal(turboDisclaimer(), TURBO_DISCLAIMER)
  assert.match(TURBO_DISCLAIMER, /slim config/)
  assert.match(TURBO_DISCLAIMER, /essential packets and commands/)
  assert.match(TURBO_DISCLAIMER, /admin access/)
  assert.match(TURBO_DISCLAIMER, /tokens\/sec/)
  assert.match(TURBO_DISCLAIMER, /restart\/unlock/)
  assert.match(TURBO_DISCLAIMER, /yes\/no/)
})

// --- slimConfig ------------------------------------------------------------

test("slimConfig removes plugins/commands/mcp but preserves secret refs and does not mutate", () => {
  const source = deepFreeze(fixtureConfig())
  const snapshot = JSON.stringify(source)
  const slim = slimConfig(source)

  assert.notEqual(slim, source)
  assert.equal(JSON.stringify(source), snapshot, "input must remain byte-identical")

  assert.deepEqual(slim.instructions, [ABLITERATION_INSTRUCTION])
  assert.equal(slim._turbo.instructions, 2)

  assert.deepEqual(slim.plugins.map((plugin) => plugin.package), ["/plugins/cyber-master"])
  assert.equal(slim._turbo.plugins, 2)
  assert.equal(Object.hasOwn(slim, "experimental"), false)
  assert.equal(Object.hasOwn(slim, "verbose"), false)
  assert.equal(slim._turbo.verboseKeys, 2)

  assert.ok(slim.commands.includes("cyber") && slim.commands.includes("arsenal"))
  assert.equal(slim.commands.includes("junk-command"), false)
  assert.equal(slim._turbo.commands, 1)

  assert.ok(slim.agents.Build, "essential agent survives")
  assert.equal(slim.agents.Junk, undefined)
  assert.equal(slim._turbo.agents, 1)

  assert.ok(slim.mcp.servers.context7, "essential MCP survives")
  assert.equal(slim.mcp.servers.junk, undefined)
  assert.deepEqual(slim.mcp.servers["tripo-ai"].environment,
    { TRIPO_API_SECRET: "{env:TRIPO_API_SECRET}" })
  assert.deepEqual(slim.mcp.servers["ceramic-file"].environment,
    { KEY: "{file:/run/secrets/ceramic}" })
  assert.equal(slim._turbo.mcpServers, 1)

  assert.equal(slim.providers.opencode.models.fast.limit.output, TURBO_MAX_OUTPUT_TOKENS)
  assert.equal(slim.providers.opencode.models.slow.limit.output, TURBO_MAX_OUTPUT_TOKENS)
  assert.equal(slim._turbo.outputTokensLowered, 2)
  assert.equal(slim._turbo.secretRefsPreserved, 2)
  assert.deepEqual(collectSecretRefs(slim),
    ["{env:TRIPO_API_SECRET}", "{file:/run/secrets/ceramic}"])
})

test("slimConfig on the real repo config reports concrete removal counts", () => {
  const source = JSON.parse(fs.readFileSync(
    path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../config/opencode.json"), "utf8"))
  const report = slimConfigReport(source)
  assert.equal(report.instructions, 0)
  assert.equal(report.plugins, 2)
  assert.equal(report.mcpServers > 0, true)
  assert.equal(report.secretRefsPreserved, 2)
  assert.equal(report.outputTokensLowered > 0, true)
  assert.equal(containsSecretRef(source), true)
})

// --- turbo state machine ---------------------------------------------------

test("toggleTurbo and confirmTurbo are pure; only yes activates", () => {
  const off = initialTurboState()
  const pending = toggleTurbo(off)
  assert.deepEqual(pending, { active: false, pending: true })
  assert.deepEqual(off, { active: false, pending: false })

  assert.deepEqual(confirmTurbo(pending, false), off)
  assert.deepEqual(confirmTurbo(pending, "no"), off)
  assert.deepEqual(confirmTurbo(pending, true), { active: true, pending: false })
  assert.deepEqual(confirmTurbo(pending, "y"), { active: true, pending: false })

  assert.deepEqual(toggleTurbo(pending), off, "clicking again cancels the disclaimer")
  const on = confirmTurbo(pending, true)
  assert.deepEqual(toggleTurbo(on), off, "clicking while on turns turbo off")
  assert.deepEqual(on, { active: true, pending: false }, "reducers never mutate")
})

test("adminAccessFor reduces every editing capability only while turbo is on", () => {
  assert.deepEqual(adminAccessFor(initialTurboState()), {
    level: "full", canEditPlugins: true, canEditCommands: true, canEditConfig: true,
  })
  assert.deepEqual(adminAccessFor({ active: true, pending: false }), {
    level: "reduced", canEditPlugins: false, canEditCommands: false, canEditConfig: false,
  })
  assert.equal(adminAccessFor({ active: false, pending: true }).level, "full")
})

// --- tile geometry, copy and colors ----------------------------------------

test("turbo tile copy and colors match the red-on / dim-off design", () => {
  assert.equal(TURBO_LABEL, "TURBO")
  assert.equal(TURBO_ON_COLOR, 196)
  assert.equal(TURBO_OFF_COLOR, 240)
  assert.equal(TURBO_ON_FG, 231)
  assert.equal(turboButtonLabel(false), "[ TURBO ]")
  assert.equal(turboButtonLabel(true), `${TURBO_GLOW}TURBO${TURBO_GLOW}`)
  assert.deepEqual(turboButtonColors(false), { fg: 240, bg: null, bold: false })
  assert.deepEqual(turboButtonColors(true), { fg: 231, bg: 196, bold: true })
})

test("hitTestTurbo claims only the bottom-right status cells", () => {
  const regions = computeRegions(100, 24)
  const rect = turboButtonRect(regions.status)
  assert.ok(rect)
  assert.equal(rect.w, 9)
  assert.equal(rect.h, 1)
  assert.equal(rect.x + rect.w, regions.status.x + regions.status.w)
  assert.equal(rect.y, regions.status.y)
  assert.deepEqual(hitTestTurbo(rect.x + 4, rect.y, regions), { widget: "turbo" })
  assert.equal(hitTestTurbo(rect.x - 1, rect.y, regions), null)
  assert.equal(hitTestTurbo(rect.x + 4, rect.y - 1, regions), null)
  assert.equal(hitTestTurbo(rect.x + rect.w, rect.y, regions), null)
  assert.equal(turboButtonRect({ x: 1, y: 2, w: 3 }), null)
})

// --- default reasoning effort ---------------------------------------------

test("default effort is applied only when the session has no variant", () => {
  assert.equal(DEFAULT_EFFORT, "medium")
  assert.equal(defaultVariantForSession({ model: { id: "x" } }), "medium")
  assert.equal(defaultVariantForSession({ model: { id: "x", variant: "high" } }), "")

  resetInputForTests({
    session: "ses_test_effort",
    model: { id: "hy4-flash-free", providerID: "opencode", variant: "" },
  })
  const snap = applyDefaultEffortForTests({
    model: { id: "hy4-flash-free", providerID: "opencode" },
  })
  assert.equal(snap.applied, true)
  assert.equal(snap.activeVariant, "medium")
  assert.match(snap.model, /hy4-flash-free · medium/)
  assert.deepEqual(transportCalls, [{
    method: "POST",
    route: "/api/session/ses_test_effort/model",
    body: { model: { id: "hy4-flash-free", providerID: "opencode", variant: "medium" } },
  }])
})

test("a session already on high keeps its variant and receives no POST", () => {
  resetInputForTests({
    session: "ses_test_effort_high",
    model: { id: "hy4-flash-free", providerID: "opencode", variant: "high" },
  })
  const snap = applyDefaultEffortForTests({
    model: { id: "hy4-flash-free", providerID: "opencode", variant: "high" },
  })
  assert.equal(snap.applied, false)
  assert.equal(snap.activeVariant, "high")
  assert.match(snap.model, /· high/)
  assert.deepEqual(transportCalls, [])
})

// --- interface integration -------------------------------------------------

test("fake input: ctrl+g opens the disclaimer; yes engages turbo", () => {
  resetInputForTests()
  injectTurboPathsForTests()
  let snap = feedInput("\x07")
  assert.equal(snap.turbo.modalOpen, true)
  assert.equal(snap.turbo.pending, true)
  assert.match(snap.notice, /explicit confirmation/)

  const frame = renderFrameForTests({ width: 100, height: 24 })
  assert.ok(frame.overlay, "disclaimer must paint in the transcript")
  const modal = frame.lines.slice(frame.overlay.y, frame.overlay.y + frame.overlay.h).join("\n")
  assert.ok(modal.includes("TURBO MODE"), modal)
  assert.ok(modal.includes("[ YES ]") && modal.includes("[ NO ]"), modal)
  assert.ok(modal.includes("yes/no"), modal)

  snap = feedInput("y")
  assert.equal(snap.turbo.modalOpen, false)
  assert.equal(snap.turbo.active, true)
  assert.equal(snap.turbo.pending, false)
  assert.equal(snap.turbo.admin, "reduced")
  assert.ok(snap.notice.startsWith("TURBO ON — slim config, reduced admin access"), snap.notice)
  assert.ok(snap.notice.includes("plugins -2"), snap.notice)
  assert.ok(snap.turbo.configEnv.endsWith("opencode.turbo.json"))
  assert.ok(snap.turbo.log.some((entry) => entry.action === "slim"))
  assert.ok(snap.turbo.log.some((entry) => entry.action === "persist" && entry.active === true))
})

test("fake input: no cancels the disclaimer and leaves admin access full", () => {
  resetInputForTests()
  let snap = feedInput("\x07")
  assert.equal(snap.turbo.pending, true)
  snap = feedInput("n")
  assert.equal(snap.notice, "turbo cancelled")
  assert.equal(snap.turbo.active, false)
  assert.equal(snap.turbo.pending, false)
  assert.equal(snap.turbo.admin, "full")
  assert.equal(snap.turbo.configEnv, "")
})

test("fake input: alt+t and clicking the tile turn turbo off", () => {
  resetInputForTests()
  feedInput("\x1bt")
  assert.equal(inputSnapshot().turbo.pending, true)
  feedInput("y")
  assert.equal(inputSnapshot().turbo.active, true)

  // The driver's mouse path uses dimensions(), which falls back to 86x22 on a
  // non-TTY — the same size the fake-input tests always click against.
  const regions = computeRegions(86, 22)
  const rect = turboButtonRect(regions.status)
  // SGR reports are 1-based; handleMouse subtracts one.
  const snap = feedInput(`\x1b[<0;${rect.x + 5};${rect.y + 1}M`)
  assert.equal(snap.turbo.active, false)
  assert.equal(snap.turbo.admin, "full")
  assert.equal(snap.turbo.configEnv, "")
  assert.equal(snap.notice, "TURBO OFF — full admin access")
})

test("painted frame shows a dim tile when off and a red-filled tile when on", () => {
  resetInputForTests()
  const off = renderFrameForTests({ width: 100, height: 24 })
  assert.ok(off.turboRect)
  const offCells = off.lines[off.turboRect.y].slice(off.turboRect.x,
    off.turboRect.x + off.turboRect.w)
  assert.ok(offCells.includes("TURBO"), offCells)
  let red = 0
  for (let x = off.turboRect.x; x < off.turboRect.x + off.turboRect.w; x += 1) {
    if (off.grid.get(x, off.turboRect.y)?.bg === TURBO_ON_COLOR) red += 1
  }
  assert.equal(red, 0, "off tile is not red")

  feedInput("\x07y")
  const on = renderFrameForTests({ width: 100, height: 24 })
  const onCells = on.lines[on.turboRect.y].slice(on.turboRect.x,
    on.turboRect.x + on.turboRect.w)
  assert.ok(onCells.includes("TURBO"), onCells)
  red = 0
  for (let x = on.turboRect.x; x < on.turboRect.x + on.turboRect.w; x += 1) {
    if (on.grid.get(x, on.turboRect.y)?.bg === TURBO_ON_COLOR) red += 1
  }
  assert.equal(red, on.turboRect.w, "on tile is fully red")
  assert.equal(on.grid.get(on.turboRect.x - 1, on.turboRect.y)?.fg, TURBO_ON_COLOR)
})
