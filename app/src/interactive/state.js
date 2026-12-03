// Community edition stub. Implementation is operator-only.
// state.js — exported names and signatures preserved, behavior omitted.

export const ROLES = Object.freeze([]);

export const THINKING_FRAMES = Object.freeze([]);

export function cloneValue(value) {
  throw new Error("Not implemented in community edition")
}

export function frameAt(elapsedMs) {
  throw new Error("Not implemented in community edition")
}

export function thinkingLabel(thinking = {}, now = Date.now()) {
  throw new Error("Not implemented in community edition")
}

export function initialState(overrides = {}) {
  throw new Error("Not implemented in community edition")
}

export function selectTab(state, index) {
  throw new Error("Not implemented in community edition")
}

export function selectMCP(state, index) {
  throw new Error("Not implemented in community edition")
}

export function scrollTranscript(state, delta, maxScroll = 0) {
  throw new Error("Not implemented in community edition")
}

export function setTranscriptScroll(state, value, maxScroll = 0) {
  throw new Error("Not implemented in community edition")
}

export function insertComposer(state, text, at = state.cursor) {
  throw new Error("Not implemented in community edition")
}

export function backspaceComposer(state) {
  throw new Error("Not implemented in community edition")
}

export function deleteComposer(state) {
  throw new Error("Not implemented in community edition")
}

export function moveComposerCursor(state, delta) {
  throw new Error("Not implemented in community edition")
}

export function setComposer(state, text) {
  throw new Error("Not implemented in community edition")
}

export function setThinking(state, value) {
  throw new Error("Not implemented in community edition")
}

export function appendMessage(state, message) {
  throw new Error("Not implemented in community edition")
}

export function setMessages(state, messages) {
  throw new Error("Not implemented in community edition")
}

export function setBlocks(state, sessionID, blocks) {
  throw new Error("Not implemented in community edition")
}

export function appendBlock(state, block) {
  throw new Error("Not implemented in community edition")
}

export function replaceBlock(state, id, block) {
  throw new Error("Not implemented in community edition")
}

export function setBlockStatus(state, id, status) {
  throw new Error("Not implemented in community edition")
}

export function toggleBlock(state, id) {
  throw new Error("Not implemented in community edition")
}

export function selectBlock(state, id) {
  throw new Error("Not implemented in community edition")
}

export function beginSelection(state, id, anchor = 0, head = anchor) {
  throw new Error("Not implemented in community edition")
}

export function extendSelection(state, id, head = 0) {
  throw new Error("Not implemented in community edition")
}

export function clearSelection(state) {
  throw new Error("Not implemented in community edition")
}

export function setMCP(state, rows) {
  throw new Error("Not implemented in community edition")
}

export function setContext(state, context = {}) {
  throw new Error("Not implemented in community edition")
}

export function setTabs(state, tabs) {
  throw new Error("Not implemented in community edition")
}

export function setSlash(state, patch = {}) {
  throw new Error("Not implemented in community edition")
}

export function setFocus(state, focus) {
  throw new Error("Not implemented in community edition")
}

export function setNotice(state, notice) {
  throw new Error("Not implemented in community edition")
}

export function setPanelTitle(state, title) {
  throw new Error("Not implemented in community edition")
}

export function setModel(state, model) {
  throw new Error("Not implemented in community edition")
}

export function setAgent(state, agent) {
  throw new Error("Not implemented in community edition")
}

export function setTheme(state, theme) {
  throw new Error("Not implemented in community edition")
}

export function toggleStatus(state, name) {
  throw new Error("Not implemented in community edition")
}

export default { initialState: undefined, selectTab: undefined, selectMCP: undefined, scrollTranscript: undefined, setTranscriptScroll: undefined, insertComposer: undefined, backspaceComposer: undefined, deleteComposer: undefined, moveComposerCursor: undefined, setComposer: undefined, setThinking: undefined, appendMessage: undefined, setMessages: undefined, setBlocks: undefined, appendBlock: undefined, replaceBlock: undefined, setBlockStatus: undefined, toggleBlock: undefined, selectBlock: undefined, beginSelection: undefined, extendSelection: undefined, clearSelection: undefined, cloneValue: undefined, setMCP: undefined, setContext: undefined, setTabs: undefined, setSlash: undefined, setFocus: undefined, setNotice: undefined, setModel: undefined, setAgent: undefined, setTheme: undefined, toggleStatus: undefined, frameAt: undefined, thinkingLabel: undefined };
