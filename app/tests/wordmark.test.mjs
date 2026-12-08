/**
 * Tests for the Claude-skin block wordmark: stacked "STEALTH" over "CODE",
 * 5x7 glyph grid packed into half blocks, corner placement.
 */
import test from "node:test"
import assert from "node:assert/strict"
import os from "node:os"

process.env.STEALTHCODE_TEST = "1"

import { Grid } from "../src/interactive/grid.js"
import {
  BLOCK_GLYPH_HEIGHT, BLOCK_GLYPH_WIDTH, BLOCK_OUTPUT_HEIGHT,
  WORDMARK_LINES, blockPixels, blockText, blockTextWidth, wordmark,
  drawWordmark, drawWelcome,
} from "../src/interactive/wordmark.js"

test("glyph grid is 5 wide by 7 tall for every letter", () => {
  assert.equal(BLOCK_GLYPH_WIDTH, 5)
  assert.equal(BLOCK_GLYPH_HEIGHT, 7)
  assert.equal(BLOCK_OUTPUT_HEIGHT, 4)
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ "
  for (const char of alphabet) {
    const pixels = blockPixels(char)
    assert.equal(pixels.length, BLOCK_GLYPH_HEIGHT, `${char} rows`)
    for (const row of pixels) assert.equal(row.length, BLOCK_GLYPH_WIDTH, `${char} width`)
  }
})

test("blockText packs pixel rows into half blocks and keeps width", () => {
  const rows = blockText("STEALTH")
  assert.equal(rows.length, BLOCK_OUTPUT_HEIGHT)
  assert.equal(blockTextWidth("STEALTH"), 41)
  for (const row of rows) assert.equal(row.length, 41)
  assert.ok(rows.every((row) => /^[▀▄█ ]+$/.test(row)), "only block glyphs and spaces")
  assert.ok(rows.join("").includes("█"))
})

test("lowercase and unknown characters never change the width", () => {
  assert.deepEqual(blockText("stealth"), blockText("STEALTH"))
  assert.equal(blockTextWidth("CODE"), 23)
  assert.deepEqual(blockText("!"), blockText(" "))
})

test("wordmark stacks STEALTH over CODE, left aligned", () => {
  assert.deepEqual([...WORDMARK_LINES], ["STEALTH", "CODE"])
  const art = wordmark()
  assert.equal(art.rows.length, 8)
  assert.equal(art.height, 8)
  assert.equal(art.split, 4)
  assert.equal(art.width, 41)
  assert.deepEqual(art.rows.slice(0, 4), blockText("STEALTH"))
  assert.deepEqual(art.rows.slice(4), blockText("CODE"))
  // CODE sits in the first 23 columns of the same left edge.
  for (const line of art.rows.slice(4)) assert.equal(line.length, 23)
})

test("drawWordmark paints both lines at the requested corner", () => {
  const grid = new Grid(60, 12)
  drawWordmark(grid, 2, 1, { fg: 179, fg2: 173 })
  const lines = grid.lines()
  const art = wordmark()
  assert.equal(lines[1].slice(2, 2 + art.width), art.rows[0])
  assert.equal(lines[5].slice(2, 2 + 23), art.rows[4])
  assert.equal(lines[5].slice(2 + 23, 2 + 41).trim(), "")
  assert.equal(grid.cells[1 * grid.width + 3].fg, 179)
  assert.equal(grid.cells[5 * grid.width + 3].fg, 173)
})

test("drawWelcome renders the lockup plus the rounded welcome box", () => {
  const grid = new Grid(70, 22)
  const region = { x: 1, y: 1, w: 68, h: 20 }
  const art = drawWelcome(grid, region, {
    fg: 179, fg2: 173, border: 237, text: 253, dim: 243, bg: 233,
    cwd: `${os.homedir()}/public-project`,
  })
  assert.ok(art)
  const frame = grid.lines().join("\n")
  assert.ok(frame.includes(art.rows[0]), "lockup row is present")
  assert.ok(frame.includes("✻ Welcome to StealthCode!"))
  assert.ok(frame.includes("1. StealthCode is running on OpenCode v2.1.2 base"))
  assert.ok(frame.includes("2. AI agents can make mistakes"))
  assert.ok(frame.includes("3. Only run StealthCode in trusted project workspaces."))
  assert.ok(frame.includes("/help for help"))
  assert.ok(frame.includes("cwd: ~"))
  assert.ok(frame.includes("╭") && frame.includes("╯"))
  assert.equal(frame.includes("Claude"), false)
  // The transcript's bottom border row stays free.
  assert.equal(grid.lines()[region.y + region.h - 1].trim(), "")
})

test("drawWelcome collapses instead of clipping a half wordmark", () => {
  const small = new Grid(20, 5)
  assert.equal(drawWelcome(small, { x: 0, y: 0, w: 20, h: 5 }, { fg: 179, dim: 243, text: 253, border: 237 }), null)
  const narrow = new Grid(8, 20)
  assert.equal(drawWelcome(narrow, { x: 0, y: 0, w: 8, h: 20 }, { fg: 179, dim: 243, text: 253, border: 237 }), null)
})
