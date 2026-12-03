import { test } from "node:test"
import assert from "node:assert/strict"

import { parseUnifiedDiff } from "../src/interactive/diff-viewer.js"

process.env.STEALTHCODE_TEST = "1"
const {
  resetInputForTests, feedInput, inputSnapshot, renderFrameForTests, injectDiffForTests,
} = await import("../bin/interface.mjs")

const SAMPLE_DIFF = [
  "diff --git a/src/a.js b/src/a.js",
  "--- a/src/a.js",
  "+++ b/src/a.js",
  "@@ -1,3 +1,4 @@",
  " const a = 1",
  "-const b = 2",
  "+const b = 3",
  "+const c = 4",
  "diff --git a/src/b.js b/src/b.js",
  "--- a/src/b.js",
  "+++ b/src/b.js",
  "@@ -1,2 +1,2 @@",
  "-old()",
  "+new()",
].join("\n")

test("parseUnifiedDiff extracts files, stats, and hunks", () => {
  const files = parseUnifiedDiff(SAMPLE_DIFF)
  assert.equal(files.length, 2)
  assert.equal(files[0].file, "src/a.js")
  assert.equal(files[0].additions, 2)
  assert.equal(files[0].deletions, 1)
  assert.equal(files[1].file, "src/b.js")
})

test("/diff opens viewer with tree, split/unified, file nav, reviewed, fullscreen", () => {
  resetInputForTests()
  injectDiffForTests(SAMPLE_DIFF)
  feedInput("/diff\r\r")
  let snap = inputSnapshot()
  assert.equal(snap.diffViewer.open, true)
  assert.equal(snap.diffViewer.files, 2)
  assert.equal(snap.diffViewer.mode, "unified")

  let frame = renderFrameForTests({ width: 100, height: 24 }).lines.join("\n")
  assert.match(frame, /src\/a\.js/)

  feedInput("v")
  assert.equal(inputSnapshot().diffViewer.mode, "split")
  frame = renderFrameForTests({ width: 100, height: 24 }).lines.join("\n")
  assert.match(frame, /\[split\]/)

  feedInput("b")
  assert.equal(inputSnapshot().diffViewer.showTree, false)

  feedInput("nmf")
  snap = inputSnapshot()
  assert.equal(snap.diffViewer.selectedFile, 1)
  assert.deepEqual(snap.diffViewer.reviewed, ["src/b.js"])
  assert.equal(snap.diffViewer.fullscreen, true)

  feedInput("\x1b")
  assert.equal(inputSnapshot().diffViewer.open, false)
})
