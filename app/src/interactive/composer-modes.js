// Community edition stub. Implementation is operator-only.
// composer-modes.js — exported names and signatures preserved, behavior omitted.

export function atMentionQuery(text, cursor = String(text ?? "").length) {
  throw new Error("Not implemented in community edition")
}

export function collectWorkspaceFiles(rootDir, { maxFiles = 200, maxDepth = 4 } = {}) {
  throw new Error("Not implemented in community edition")
}

export function filterAtMentions(query = "", { files = [], agents = [] } = {}) {
  throw new Error("Not implemented in community edition")
}

export function applyAtMention(text, cursor, match) {
  throw new Error("Not implemented in community edition")
}
