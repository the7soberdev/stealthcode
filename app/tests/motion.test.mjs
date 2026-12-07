import test from "node:test"
import assert from "node:assert/strict"
import { motionEnabled, caretGlyph, pulseFg, CARET_PERIOD_MS } from "../src/interactive/motion.js"

test("motion is on by default but stable in tests", () => {
  assert.equal(motionEnabled({}), true)
  assert.equal(motionEnabled({ STEALTHCODE_TEST: "1" }), false)
  const testEnv = { STEALTHCODE_TEST: "1" }
  assert.equal(caretGlyph(0, testEnv), "▮")
  assert.equal(caretGlyph(CARET_PERIOD_MS, testEnv), "▮", "test env keeps a stable glyph")
})

test("reduced-motion, low-power and dumb terminals disable animation", () => {
  for (const env of [
    { STEALTHCODE_ANIM: "0" },
    { STEALTHCODE_REDUCED_MOTION: "1" },
    { STEALTHCODE_LOW_POWER: "1" },
    { TERM: "dumb" },
  ]) {
    assert.equal(motionEnabled(env), false, JSON.stringify(env))
    assert.equal(caretGlyph(CARET_PERIOD_MS, env), "▮")
  }
})

test("caret alternates between two equal-width glyphs when enabled", () => {
  const env = { STEALTHCODE_TEST: undefined }
  const a = caretGlyph(0, env)
  const b = caretGlyph(CARET_PERIOD_MS, env)
  assert.equal(a.length, 1)
  assert.equal(b.length, 1)
  assert.notEqual(a, b)
  assert.equal(pulseFg(179, 0, env), 179)
})
