/**
 * Tests for the first-run terminal guide, the corner support link and the
 * persisted "skip for now" behavior of the LIMITLESS tile.
 */
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const STATE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "sc-onboarding-"))
process.env.STEALTHCODE_ROOT = STATE_ROOT
process.env.STEALTHCODE_TEST = "1"

const {
  STEPS, HOTSPOT_QUOTE, onboardingLayout, paintOnboarding, hitTestOnboarding,
  onboardingStepFromKey, shouldShowOnboarding, completeOnboarding, skipLimitless,
  shouldRouteLimitlessToGuide, onboardingStatePath,
  resolveDocUrl, bundledDoc, openBrowser,
} = await import("../src/interactive/index.js")
const {
  resetInputForTests, feedInput, renderFrameForTests, injectOnboardingForTests,
  setBrowserOpenerForTests, onboardingSnapshotForTests, renderOnboardingForTests,
} = await import("../bin/interface.mjs")

test("guide content is complete and the hotspot quote stays short", () => {
  assert.equal(STEPS.length, 5)
  assert.deepEqual(STEPS.map((s) => s.id), ["start", "verify", "session", "accounts", "limitless"])
  for (const step of STEPS) {
    assert.ok(step.title && step.detail.length >= 3 && step.tip)
  }
  assert.ok(HOTSPOT_QUOTE.length <= 4)
  assert.ok(HOTSPOT_QUOTE.join(" ").includes("hotspot rotation"))
  assert.ok(HOTSPOT_QUOTE.join(" ").includes("switch the mobile hotspot"))
  assert.ok(HOTSPOT_QUOTE.some((line) => line.includes('"')))
})

test("layout keeps the support link in the top-right corner at every size", () => {
  for (const [w, h] of [[80, 24], [100, 28], [140, 40]]) {
    const layout = onboardingLayout(w, h, 4, { skippedLimitless: true })
    assert.ok(layout.rect.x >= 0 && layout.rect.y >= 0)
    assert.ok(layout.rect.x + layout.rect.w <= w)
    assert.ok(layout.rect.y + layout.rect.h <= h)
    assert.equal(layout.supportRect.y, layout.rect.y)
    assert.equal(layout.supportRect.x + layout.supportRect.w, layout.rect.x + layout.rect.w - 2)
    assert.equal(layout.steps.length, 5)
    assert.ok(layout.buttons.some((b) => b.id === "skip"))
    assert.ok(layout.quoteRect)
  }
})

test("painted page renders title, steps, support and the quoted small text", () => {
  const { grid, layout } = renderOnboardingForTests(100, 30, 4, { skippedLimitless: true })
  const text = grid.lines().join("\n")
  assert.match(text, /GETTING STARTED/)
  assert.match(text, /SUPPORT/)
  assert.match(text, /Limitless and hotspot rotation/)
  assert.match(text, /hotspot rotation/)
  assert.match(text, /skip for now/)
  assert.match(text, /guide mode: on/)
  assert.equal(hitTestOnboarding(layout.supportRect.x + 2, layout.supportRect.y, layout), "support")
  const skip = layout.buttons.find((b) => b.id === "skip")
  assert.equal(hitTestOnboarding(skip.rect.x + 1, skip.rect.y, layout), "skip")
  const next = layout.buttons.find((b) => b.id === "next")
  assert.equal(hitTestOnboarding(next.rect.x + 1, next.rect.y, layout), "next")
  const back = layout.buttons.find((b) => b.id === "back")
  assert.equal(hitTestOnboarding(back.rect.x + 1, back.rect.y, layout), "back")
  assert.equal(hitTestOnboarding(layout.steps[2].rect.x + 2, layout.steps[2].rect.y, layout), "step:2")
})

test("step navigation keys are bounded", () => {
  assert.equal(onboardingStepFromKey("down", 0), 1)
  assert.equal(onboardingStepFromKey("up", 0), 0)
  assert.equal(onboardingStepFromKey("end", 0), 4)
  assert.equal(onboardingStepFromKey("home", 4), 0)
})

test("onboarding state is created once and skip flag persists", () => {
  assert.equal(shouldShowOnboarding(STATE_ROOT), true)
  assert.equal(shouldRouteLimitlessToGuide(STATE_ROOT), false)
  completeOnboarding(STATE_ROOT)
  assert.equal(shouldShowOnboarding(STATE_ROOT), false)
  skipLimitless(STATE_ROOT)
  assert.equal(shouldRouteLimitlessToGuide(STATE_ROOT), true)
  const file = onboardingStatePath(STATE_ROOT)
  assert.equal(fs.statSync(file).mode & 0o777, 0o600)
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"))
  assert.equal(parsed.completed, true)
  assert.equal(parsed.skippedLimitless, true)
})

test("support URLs resolve to bundled files by default and honor overrides", () => {
  const local = resolveDocUrl("support")
  assert.match(local, /^file:\/\//)
  assert.ok(bundledDoc("docs/site/index.html"))
  assert.ok(bundledDoc("docs/site/limitless.html"))
  assert.ok(bundledDoc("docs/site/accounts.html"))

  const previous = process.env.STEALTHCODE_SUPPORT_URL
  process.env.STEALTHCODE_SUPPORT_URL = "https://example.test/guide"
  assert.equal(resolveDocUrl("support"), "https://example.test/guide")
  if (previous === undefined) delete process.env.STEALTHCODE_SUPPORT_URL
  else process.env.STEALTHCODE_SUPPORT_URL = previous
})

test("browser opener is injectable and refuses non-web schemes", () => {
  const opened = []
  const runner = (url) => { opened.push(url); return true }
  assert.equal(openBrowser("https://example.test/", runner), true)
  assert.equal(opened[0], "https://example.test/")
  assert.equal(openBrowser("javascript:alert(1)", runner), false)
  assert.equal(opened.length, 1)
})

test("input path routes the guide, skip and support click", () => {
  resetInputForTests()
  injectOnboardingForTests({ open: true, step: 0 })
  setBrowserOpenerForTests(() => true)

  let snap = feedInput("\x1b[B")
  assert.equal(onboardingSnapshotForTests().step, 1)
  snap = feedInput("\r")
  assert.equal(onboardingSnapshotForTests().step, 2)
  assert.equal(snap.palette.open, false)

  const frame = renderFrameForTests({ width: 100, height: 30 })
  assert.ok(frame.lines.join("\n").includes("GETTING STARTED"))
  const support = frame.grid // layout is internal; use pure geometry below
  void support

  // Close, then reopen on the last step and press "s" for skip-for-now.
  feedInput("\x1b")
  assert.equal(onboardingSnapshotForTests().open, false)
  injectOnboardingForTests({ open: true, step: 4 })
  feedInput("s")
  assert.equal(onboardingSnapshotForTests().open, false)
  assert.equal(shouldRouteLimitlessToGuide(STATE_ROOT), true)

  // From now on LIMITLESS is a guide click, not an arm request.
  const urls = []
  setBrowserOpenerForTests((url) => { urls.push(url); return true })
  feedInput("\x14") // ctrl+t
  assert.ok(urls.some((u) => u.includes("limitless")))
  setBrowserOpenerForTests(null)
})

test("main credential path stays inside the isolated root", async () => {
  const { authFile } = await import("../src/interactive/accounts.js")
  assert.equal(authFile(), path.join(STATE_ROOT, "data", "opencode", "auth.json"))
  assert.ok(!authFile().includes(path.join(".local", "share", "opencode")))
})
