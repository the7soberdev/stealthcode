/**
 * Dependency-free tests for the live SSE client. Run with node --test.
 *
 * Payload fixtures below are copied from a real capture of the pinned engine:
 *   opencode v2.1.2 (binary ~/.opencode/bin/opencode), service on 127.0.0.1:49375,
 *   GET /api/event?directory=~/project with Basic auth, while a
 *   throwaway session was prompted. Envelope shape confirmed against the
 *   compiled event schemas embedded in that binary; the 1.x {properties}
 *   shape is from the locally installed @opencode-ai/sdk@1.19.3
 *   dist/gen/types.gen.d.ts (EventMessagePartUpdated).
 */
import test from "node:test"
import assert from "node:assert/strict"

import {
  STREAM_SOURCE,
  openEventStream,
  classifyEvent,
  applyStreamEvent,
  parseSSEChunk,
  parseSSEFrames,
  backoffDelay,
} from "../src/interactive/stream.js"

function encoder() {
  return new TextEncoder()
}

function sseResponse(frames) {
  const chunks = frames.map((frame) => encoder().encode(frame))
  let index = 0
  return {
    ok: true,
    status: 200,
    body: {
      getReader() {
        return {
          async read() {
            if (index < chunks.length) return { done: false, value: chunks[index++] }
            return { done: true, value: undefined }
          },
          async cancel() {},
        }
      },
    },
  }
}

test("STREAM_SOURCE names the real endpoint and the 404 per-session route", () => {
  assert.match(STREAM_SOURCE, /\/api\/event/)
  assert.match(STREAM_SOURCE, /text\/event-stream/)
  assert.match(STREAM_SOURCE, /404/)
})

test("parseSSEFrames parses multiple events and ignores comments and keepalives", () => {
  const raw = [
    ": heartbeat\n\n",
    'data: {"id":"evt_1","type":"server.connected","data":{}}\n\n',
    "event: ping\ndata: not-json\n\n",
    'data: {"id":"evt_2","type":"session.text.delta","data":{"delta":"a"}}\n\n',
    'data: {"id":"evt_3","type":"session.text.delta","data":{"delta":"b"}}\n\n',
  ].join("")
  const events = parseSSEFrames(raw)
  // The non-JSON data frame is retained as a typed raw frame, not discarded.
  assert.equal(events.length, 4)
  assert.deepEqual(events.map((event) => event.id), ["evt_1", undefined, "evt_2", "evt_3"])
  assert.equal(events[1].type, "ping")
  assert.equal(events[1].data, "not-json")
})

test("parseSSEChunk joins multi-line data into one JSON object", () => {
  const raw = [
    "data: {",
    'data:   "id": "evt_multi",',
    'data:   "type": "session.reasoning.delta",',
    'data:   "data": {"delta": "line one\\nline two"}',
    "data: }",
    "",
  ].join("\n") + "\n"
  const { events, rest } = parseSSEChunk("", raw)
  assert.equal(rest, "")
  assert.equal(events.length, 1)
  assert.equal(events[0].type, "session.reasoning.delta")
  assert.equal(events[0].data.delta, "line one\nline two")
})

test("parseSSEChunk survives CRLF and chunks split inside a frame", () => {
  const raw = ': keepalive\r\ndata: {"type":"session.text.delta","data":{"delta":"x"}}\r\n\r\n'
  const cut = raw.indexOf('"data"') + 6
  const first = parseSSEChunk("", raw.slice(0, cut))
  assert.equal(first.events.length, 0)
  const second = parseSSEChunk(first.rest, raw.slice(cut))
  assert.equal(second.events.length, 1)
  assert.equal(second.events[0].data.delta, "x")
  assert.equal(second.rest, "")
})

test("classifyEvent reads the real reasoning delta envelope", () => {
  // Live capture: evt_228b3e0330019Akba5TKjPHhaC.
  const event = {
    id: "evt_228b3e0330019Akba5TKjPHhaC",
    created: 1795979206707,
    type: "session.reasoning.delta",
    location: { directory: "~/project" },
    data: {
      sessionID: "ses_test0000000000000",
      assistantMessageID: "msg_228b3c1d30016sRGLU2M5KwB8s",
      ordinal: 0,
      delta: "[C]\nsimple one",
    },
  }
  assert.deepEqual(classifyEvent(event), {
    kind: "reasoning-delta",
    type: "session.reasoning.delta",
    sessionID: "ses_test0000000000000",
    messageID: "msg_228b3c1d30016sRGLU2M5KwB8s",
    ordinal: 0,
    id: "msg_228b3c1d30016sRGLU2M5KwB8s:0",
    text: "[C]\nsimple one",
    phase: "delta",
  })
})

test("classifyEvent reads the real assistant text delta envelope", () => {
  // Live capture: evt_228b3e131001N0I2RDCbSg6nPg.
  const event = {
    id: "evt_228b3e131001N0I2RDCbSg6nPg",
    created: 1795979206961,
    type: "session.text.delta",
    data: {
      sessionID: "ses_test0000000000000",
      assistantMessageID: "msg_228b3c1d30016sRGLU2M5KwB8s",
      ordinal: 0,
      delta: "[C] 4.",
    },
  }
  const result = classifyEvent(event)
  assert.equal(result.kind, "text-delta")
  assert.equal(result.text, "[C] 4.")
  assert.equal(result.id, "msg_228b3c1d30016sRGLU2M5KwB8s:0")
})

test("classifyEvent maps the real tool lifecycle events", () => {
  // Live captures from the shell-tool probe session ses_test0000000000000.
  const started = classifyEvent({
    id: "evt_228b42602001tU1h9NQFi9ogDu",
    type: "session.tool.input.started",
    data: {
      sessionID: "ses_test0000000000000",
      assistantMessageID: "msg_228b413170016gY0Awr6ezLLMH",
      id: "chatcmpl-tool-ba1d7f7001b5d23a",
      name: "shell",
    },
  })
  assert.equal(started.kind, "tool")
  assert.equal(started.id, "chatcmpl-tool-ba1d7f7001b5d23a")
  assert.equal(started.name, "shell")
  assert.equal(started.status, "running")

  const called = classifyEvent({
    id: "evt_228b426ac001N2n82SaoMLn51J",
    type: "session.tool.called",
    data: {
      sessionID: "ses_test0000000000000",
      assistantMessageID: "msg_228b413170016gY0Awr6ezLLMH",
      id: "chatcmpl-tool-ba1d7f7001b5d23a",
      input: { command: "echo STREAM_PROBE_OK" },
      executed: false,
    },
  })
  assert.equal(called.kind, "tool")
  assert.equal(called.status, "running")
  assert.deepEqual(called.input, { command: "echo STREAM_PROBE_OK" })

  const success = classifyEvent({
    id: "evt_228b427ee001wDyBQnhjXV30RQ",
    type: "session.tool.success",
    data: {
      sessionID: "ses_test0000000000000",
      assistantMessageID: "msg_228b413170016gY0Awr6ezLLMH",
      id: "chatcmpl-tool-ba1d7f7001b5d23a",
      content: [{ type: "text", text: "STREAM_PROBE_OK\n" }],
      metadata: { status: "completed", truncated: false, exit: 0 },
      executed: false,
    },
  })
  assert.equal(success.kind, "tool")
  assert.equal(success.status, "completed")
  assert.equal(success.output, "STREAM_PROBE_OK\n")
  assert.equal(success.metadata.exit, 0)

  const failed = classifyEvent({
    type: "session.tool.failed",
    data: { id: "call_fail", error: { message: "boom" }, content: [{ type: "text", text: "boom" }] },
  })
  assert.equal(failed.kind, "tool")
  assert.equal(failed.status, "error")
  assert.equal(failed.output, "boom")
})

test("classifyEvent reads execution status and SDK message.part.updated", () => {
  assert.equal(classifyEvent({ type: "session.execution.started", data: { sessionID: "ses_1" } }).status, "busy")
  assert.equal(classifyEvent({ type: "session.execution.succeeded", data: { sessionID: "ses_1" } }).status, "idle")
  assert.equal(classifyEvent({ type: "session.execution.failed", data: { sessionID: "ses_1" } }).status, "error")
  assert.equal(classifyEvent({ type: "session.status", properties: { sessionID: "ses_1", status: { type: "retry" } } }).status, "retry")

  // @opencode-ai/sdk@1.19.3 types.gen.d.ts: EventMessagePartUpdated.
  const part = classifyEvent({
    type: "message.part.updated",
    properties: {
      part: { id: "prt_1", type: "reasoning", text: "full text" },
      delta: "full text",
    },
  })
  assert.equal(part.kind, "reasoning-delta")
  assert.equal(part.text, "full text")
})

test("classifyEvent handles message updates and labels unknown events", () => {
  const updated = classifyEvent({
    id: "evt_1",
    type: "session.message.content.updated",
    data: { sessionID: "ses_1", messageID: "msg_1", content: [{ type: "text", text: "done" }] },
  })
  assert.equal(updated.kind, "message-updated")
  assert.equal(updated.messageID, "msg_1")
  assert.deepEqual(updated.content, [{ type: "text", text: "done" }])
  assert.equal(classifyEvent({ id: "evt_2", type: "server.connected", data: {} }).kind, "other")
  assert.equal(classifyEvent(null).kind, "other")
})

test("applyStreamEvent appends a reasoning delta to the matching block only", () => {
  const state = [
    { kind: "reasoning", id: "msg_1:0", text: "already ", expanded: true },
    { kind: "text", id: "msg_1:t0", text: "answer" },
  ]
  const next = applyStreamEvent(state, {
    kind: "reasoning-delta",
    id: "msg_1:0",
    text: "thinking",
  })
  assert.equal(next[0].text, "already thinking")
  assert.equal(next[1].text, "answer")
  assert.equal(state[0].text, "already ")
  assert.notEqual(next, state)
  assert.notEqual(next[0], state[0])
  assert.equal(next[0].expanded, true)
})

test("applyStreamEvent creates a reasoning block for a new message", () => {
  const next = applyStreamEvent([], { kind: "reasoning-delta", id: "msg_9:0", text: "[C]\nfresh" })
  assert.deepEqual(next, [
    { kind: "reasoning", text: "[C]\nfresh", expanded: true, collapsed: false, id: "msg_9:0" },
  ])
})

test("applyStreamEvent creates one tool block and moves running to completed", () => {
  let state = []
  state = applyStreamEvent(state, {
    kind: "tool", id: "call_1", name: "shell", status: "running", input: {}, output: "",
  })
  assert.equal(state.length, 1)
  assert.equal(state[0].kind, "tool")
  assert.equal(state[0].status, "running")
  assert.equal(state[0].name, "shell")

  state = applyStreamEvent(state, {
    kind: "tool", id: "call_1", name: "shell", status: "running",
    input: { command: "echo STREAM_PROBE_OK" }, output: "",
  })
  assert.equal(state.length, 1)
  assert.deepEqual(state[0].input, { command: "echo STREAM_PROBE_OK" })

  state = applyStreamEvent(state, {
    kind: "tool", id: "call_1", status: "completed",
    input: {}, output: "STREAM_PROBE_OK\n",
  })
  assert.equal(state.length, 1)
  assert.equal(state[0].status, "completed")
  assert.equal(state[0].output, "STREAM_PROBE_OK\n")

  // A late progress frame must not downgrade a completed tool.
  state = applyStreamEvent(state, { kind: "tool", id: "call_1", status: "running", input: {}, output: "" })
  assert.equal(state[0].status, "completed")
})

test("applyStreamEvent ignores unknown normalized events and supports wrappers", () => {
  const state = [{ kind: "text", text: "kept" }]
  assert.equal(applyStreamEvent(state, { kind: "other", type: "server.connected" }), state)
  assert.equal(applyStreamEvent(state, { kind: "status", status: "busy" }), state)
  assert.equal(applyStreamEvent(state, { kind: "message-updated", messageID: "msg_1" }), state)

  const wrapped = { blocks: [{ kind: "text", id: "t:0", text: "start " }], title: "kept" }
  const next = applyStreamEvent(wrapped, { kind: "text-delta", id: "t:0", text: "live" })
  assert.equal(next.title, "kept")
  assert.equal(next.blocks[0].text, "start live")
  assert.equal(wrapped.blocks[0].text, "start ")
})

test("backoffDelay doubles and caps", () => {
  assert.deepEqual([0, 1, 2, 3].map((n) => backoffDelay(n)), [250, 500, 1000, 2000])
  assert.equal(backoffDelay(99), 8000)
  assert.equal(backoffDelay(1, 10, 30), 20)
})

test("openEventStream reconnects with backoff and delivers parsed events", async () => {
  const delays = []
  const seen = []
  let calls = 0
  let handle

  const fetchImpl = async () => {
    calls += 1
    if (calls <= 3) throw new Error(`network down ${calls}`)
    return sseResponse([
      'data: {"id":"evt_1","type":"session.text.delta","data":{"sessionID":"ses_1","assistantMessageID":"msg_1","ordinal":0,"delta":"live"}}\n\n',
      'data: {"id":"evt_2","type":"session.text.delta","data":{"sessionID":"other","delta":"ignored"}}\n\n',
    ])
  }

  handle = openEventStream({
    baseUrl: "http://127.0.0.1:49375",
    sessionID: "ses_1",
    auth: false,
    fetchImpl,
    sleepImpl: async (ms) => { delays.push(ms) },
    onEvent: (event) => {
      seen.push(event.id)
      handle.close()
    },
    onError: () => {},
  })

  await handle.closed
  assert.deepEqual(delays, [250, 500, 1000])
  assert.equal(calls, 4)
  assert.deepEqual(seen, ["evt_1"])
  assert.equal(handle.isClosed(), true)
})

test("openEventStream forwards status events that carry no session id", async () => {
  const seen = []
  const controller = new AbortController()
  let handle
  handle = openEventStream({
    baseUrl: "http://127.0.0.1:49375",
    sessionID: "ses_1",
    auth: false,
    signal: controller.signal,
    fetchImpl: async () => sseResponse([
      'data: {"id":"evt_s","type":"server.connected","data":{}}\n\n',
      'data: {"id":"evt_b","type":"session.execution.started","data":{"sessionID":"ses_1"}}\n\n',
    ]),
    sleepImpl: async () => {},
    onEvent: (event) => {
      seen.push(event.id)
      if (seen.length === 2) handle.close()
    },
  })
  await handle.closed
  assert.deepEqual(seen, ["evt_s", "evt_b"])
  assert.equal(controller.signal.aborted, false) // close() only aborts the internal controller
})

test("classifyEvent preserves the provider error payload", () => {
  const err = {
    name: "AI.Error",
    type: "provider.free-limit",
    message: "Free usage limit reached. Free models work in OpenCode",
    status: 429,
  }
  const sessionError = classifyEvent({
    type: "session.error",
    properties: { sessionID: "ses_1", error: err },
  })
  assert.equal(sessionError.kind, "error")
  assert.equal(sessionError.error.type, "provider.free-limit")
  assert.match(sessionError.error.message, /Free usage limit reached/)

  const failed = classifyEvent({
    type: "session.execution.failed",
    properties: { sessionID: "ses_1", error: err },
  })
  assert.equal(failed.kind, "status")
  assert.equal(failed.error.type, "provider.free-limit")

  const next = applyStreamEvent(
    { blocks: [], thinking: { active: true, startedAt: 1, elapsedMs: 0 } },
    sessionError,
  )
  assert.equal(next.thinking.active, false)
})

test("openEventStream honours an already-aborted signal", async () => {
  const controller = new AbortController()
  controller.abort()
  let fetched = 0
  const handle = openEventStream({
    auth: false,
    signal: controller.signal,
    fetchImpl: async () => { fetched += 1; return sseResponse([]) },
  })
  await handle.closed
  assert.equal(fetched, 0)
  assert.equal(handle.isClosed(), true)
})
