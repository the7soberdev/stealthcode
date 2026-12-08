import test from "node:test"
import assert from "node:assert/strict"
import {
  messageText, messageSourceID, buildSeedEntries, hasUserMessage,
} from "../src/interactive/messages.js"
import { initialState, appendMessage } from "../src/interactive/state.js"

const part = (text, id) => ({ type: "text", text, id })

test("messageText handles text, content arrays, and plain strings", () => {
  assert.equal(messageText({ text: "hello" }), "hello")
  assert.equal(messageText({ content: "plain" }), "plain")
  assert.equal(messageText({ content: [part("a"), part("b")] }), "a\nb")
  assert.equal(messageText({ parts: [part("x")] }), "x")
})

test("messageSourceID reads engine ids without inventing one", () => {
  assert.equal(messageSourceID({ id: "msg_1" }), "msg_1")
  assert.equal(messageSourceID({ messageID: "msg_2" }), "msg_2")
  assert.equal(messageSourceID({}), "")
})

test("seed dedupe is scoped to one message", () => {
  const messages = [
    { id: "m1", role: "user", content: [part("hi")] },
    { id: "a1", role: "assistant", content: [part("same")] },
    { id: "a2", role: "assistant", content: [part("same")] },
  ]
  const result = buildSeedEntries(messages, { normalizePart: (p) => ({ kind: "text", text: p.text }) })
  assert.equal(result.entries.length, 3)
  assert.equal(result.entries[1].blocks.length, 1)
  assert.equal(result.entries[2].blocks.length, 1, "identical text in a second turn must survive")
  assert.equal(result.blocks.length, 2)
  assert.equal(result.entries[0].sourceID, "m1")
})

test("assistant with only plain text still renders", () => {
  const result = buildSeedEntries([{ id: "a", role: "assistant", content: "plain answer" }], {
    normalizePart: () => null,
  })
  assert.equal(result.entries[0].blocks.length, 1)
  assert.equal(result.entries[0].blocks[0].text, "plain answer")
})

test("user dedupe uses source IDs and pending confirmation", () => {
  const state = appendMessage(initialState(), { role: "user", text: "hi", sourceID: "msg_9" })
  assert.equal(hasUserMessage(state, { id: "msg_9", role: "user", content: [part("different")] }), true)
  assert.equal(hasUserMessage(state, { id: "msg_10", role: "user", content: [part("hi")] }), false)
  assert.equal(hasUserMessage(state, { role: "user", content: [part("hi")] }, {
    hasPending: (text) => text === "hi",
  }), true)
})

test("a newest-first engine page yields the newest N entries in order", () => {
  const page = [
    { id: "m5", role: "assistant", time: { created: 5 }, content: [part("five")] },
    { id: "m4", role: "user", time: { created: 4 }, content: [part("four")] },
    { id: "m3", role: "assistant", time: { created: 3 }, content: [part("three")] },
    { id: "m2", role: "user", time: { created: 2 }, content: [part("two")] },
    { id: "m1", role: "assistant", time: { created: 1 }, content: [part("one")] },
  ]
  const result = buildSeedEntries(page, {
    limit: 2,
    normalizePart: (p) => ({ kind: "text", text: p.text }),
  })
  assert.deepEqual(result.entries.map((entry) => entry.sourceID), ["m4", "m5"])
  assert.equal(result.entries[0].text, "four")
  assert.deepEqual(result.entries[1].blocks.map((block) => block.text), ["five"])
})
