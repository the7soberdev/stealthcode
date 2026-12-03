import { test } from "node:test"
import assert from "node:assert/strict"

import { atMentionQuery, filterAtMentions, applyAtMention } from "../src/interactive/composer-modes.js"

process.env.STEALTHCODE_TEST = "1"
const {
  resetInputForTests, feedInput, inputSnapshot, renderFrameForTests,
  injectFilesForTests, injectShellRunnerForTests,
} = await import("../bin/interface.mjs")

test("atMentionQuery and applyAtMention handle @file and @agent tokens", () => {
  assert.deepEqual(atMentionQuery("check @app/bin", 14), { start: 6, end: 14, query: "app/bin" })
  assert.equal(atMentionQuery("email@example.com", 17), null)
  const matches = filterAtMentions("int", {
    files: ["app/bin/interface.mjs", "README.md"],
    agents: [{ name: "Build", description: "primary" }],
  })
  assert.equal(matches[0].value, "app/bin/interface.mjs")
  const applied = applyAtMention("check @int", 10, matches[0])
  assert.equal(applied.composer, "check @app/bin/interface.mjs ")
})

test("@ autocomplete opens on @, filters, and inserts on Tab", () => {
  resetInputForTests()
  injectFilesForTests(["app/bin/interface.mjs", "app/src/interactive/theme.js"])
  feedInput("edit @theme")
  let snap = inputSnapshot()
  assert.equal(snap.mentionMenu.open, true)
  const frame = renderFrameForTests({ width: 100, height: 24 }).lines.join("\n")
  assert.match(frame, /@app\/src\/interactive\/theme\.js/)

  feedInput("\t")
  snap = inputSnapshot()
  assert.equal(snap.mentionMenu.open, false)
  assert.equal(snap.composer, "edit @app/src/interactive/theme.js ")
})

test("! enters shell mode, runs command into transcript, and esc exits", () => {
  resetInputForTests()
  let ran = ""
  injectShellRunnerForTests((cmd) => {
    ran = cmd
    return "hello from shell"
  })

  feedInput("!")
  assert.equal(inputSnapshot().shellMode, true)
  feedInput("\x1b")
  assert.equal(inputSnapshot().shellMode, false)

  feedInput("!echo hi\r")
  const snap = inputSnapshot()
  assert.equal(snap.shellMode, false)
  assert.equal(ran, "echo hi")
  assert.match(snap.notice, /shell: echo hi/)
})
