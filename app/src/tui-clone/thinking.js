/**
 * Thinking animation for the OpenCode TUI clone. Runs between the prompt POST
 * and the first assistant message arriving from GET /api/session/{id}/message.
 */

export const THINKING_FRAMES = Object.freeze([
  "⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏",
]);

/** Streaming cursor shown after live input and while a reply is pending. */
export const STREAM_CURSOR = "▮";

/** Frame at a given elapsed millisecond value (100ms per frame). */
export function frameAt(elapsedMs) {
  const ms = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  return THINKING_FRAMES[Math.floor(ms / 100) % THINKING_FRAMES.length];
}

/** Format elapsed milliseconds as a one-decimal seconds string. */
export function elapsedSeconds(elapsedMs) {
  const ms = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  return `${(ms / 1000).toFixed(1)}s`;
}

/**
 * Human-readable thinking label, e.g. "⠹ Thinking... 3.2s".
 * `startedAt` and `now` are epoch millis; pass both for deterministic tests.
 */
export function thinkingLabel(state = {}, now = Date.now()) {
  const thinking = state.thinking || {};
  if (!thinking.active) return "";
  const startedAt = Number.isFinite(thinking.startedAt) ? thinking.startedAt : now;
  const elapsedMs = Number.isFinite(thinking.elapsedMs)
    ? thinking.elapsedMs
    : Math.max(0, now - startedAt);
  return `${frameAt(elapsedMs)} Thinking... ${elapsedSeconds(elapsedMs)}`;
}

/** True while the engine is working on a prompt. */
export function isThinking(state = {}) {
  return !!(state.thinking && state.thinking.active);
}
