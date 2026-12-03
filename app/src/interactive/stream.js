// Community edition stub. Implementation is operator-only.
// stream.js — exported names and signatures preserved, behavior omitted.

export const STREAM_SOURCE = "";

export function parseSSEChunk(buffer = "", chunk = "") {
  throw new Error("Not implemented in community edition")
}

export function parseSSEFrames(raw = "") {
  throw new Error("Not implemented in community edition")
}

export function classifyEvent(obj) {
  throw new Error("Not implemented in community edition")
}

export function applyStreamEvent(state, normalized) {
  throw new Error("Not implemented in community edition")
}

export function backoffDelay(attempt = 0, initial = undefined, max = undefined) {
  throw new Error("Not implemented in community edition")
}

export function openEventStream(options = {}) {
  throw new Error("Not implemented in community edition")
}

export default { STREAM_SOURCE: undefined, openEventStream: undefined, classifyEvent: undefined, applyStreamEvent: undefined, parseSSEChunk: undefined, parseSSEFrames: undefined, backoffDelay: undefined };
