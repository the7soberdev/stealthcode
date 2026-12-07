/**
 * Catalog of every user-facing popup + error message StealthCode can show,
 * cloned from OpenCode's notification / dialog / error surfaces, plus the
 * renderer fallback. Rendering infrastructure (NotificationStack, dialogs,
 * permission, question, MCP, Turbo) already exists; this catalog fills the
 * message inventory so nothing reachable fails silently.
 */

export const POPUP_MESSAGES = Object.freeze([
  // notifications
  { id: "info", level: "info", text: "info notification" },
  { id: "success", level: "success", text: "action succeeded" },
  { id: "warning", level: "warning", text: "attention required" },
  { id: "error", level: "error", text: "action failed" },
  { id: "spicy", level: "spicy", text: "model question" },
  { id: "dismissed", level: "info", text: "notification dismissed" },
  { id: "cleared", level: "info", text: "input cleared" },
  { id: "copy", level: "success", text: "Encrypted to clipboard!" },
  // permission + question
  { id: "permission-required", level: "warning", text: "permission required: <title>" },
  { id: "permission-auto", level: "warning", text: "permission auto: <title>" },
  { id: "permission-always", level: "warning", text: "permission always: <title>" },
  { id: "permission-rejected", level: "error", text: "permission rejected: <title>" },
  { id: "permission-reply-failed", level: "error", text: "permission reply failed: <detail>" },
  { id: "question", level: "spicy", text: "model question: <header>" },
  { id: "question-dismissed", level: "info", text: "question dismissed" },
  { id: "question-answered", level: "success", text: "question answered" },
  // session
  { id: "session-new", level: "success", text: "new session" },
  { id: "session-renamed", level: "success", text: "session renamed" },
  { id: "session-exported", level: "success", text: "session exported" },
  { id: "session-shared", level: "success", text: "session shared" },
  { id: "session-unshared", level: "success", text: "session unshared" },
  { id: "session-compacted", level: "success", text: "session compacted" },
  { id: "session-undo", level: "info", text: "nothing to undo" },
  { id: "session-redo", level: "info", text: "nothing to redo" },
  // MCP
  { id: "mcp-added", level: "success", text: "MCP added · restart to load" },
  { id: "mcp-failed", level: "error", text: "MCP add failed: <detail>" },
  // turbo + limitless
  { id: "turbo-on", level: "warning", text: "TURBO ON" },
  { id: "turbo-off", level: "success", text: "TURBO OFF" },
  { id: "turbo-cancelled", level: "info", text: "turbo cancelled" },
  { id: "turbo-arming", level: "warning", text: "ARMING…" },
  { id: "turbo-arm-failed", level: "error", text: "ARM FAILED" },
])

export const ERROR_MESSAGES = Object.freeze([
  // provider + stream
  "provider error: <detail>",
  "provider.free-limit",
  "Unknown provider error",
  "event stream unavailable: <detail>",
  "event stream: <detail> — retrying",
  "retrying",
  "retrying in <seconds>s",
  // session + sending
  "no engine session — prompt not sent",
  "send failed: <detail>",
  "no engine session",
  "no active session",
  "no engine session — effort not applied",
  "no engine session to compact",
  "new session failed — engine unavailable",
  "no user prompt to reload",
  // model + effort + mode
  "model switch failed: <detail>",
  "effort switch failed: <detail>",
  "unknown effort: <variant>",
  "usage: /mode ask|auto|always|reject|projectory|Build|Plan",
  // compaction + share + session ops
  "compact failed: <detail>",
  "undo failed: <detail>",
  "share unavailable on current engine",
  "no active session to share",
  "unshare unavailable on current engine",
  // shell + tool
  "shell failed: <command>",
  "command failed",
  "(no output)",
  "tool failed",
  "exit <n>",
  "MCP server \"<name>\" connection closed before the tool call was answered.",
  "MCP server \"<name>\" is disabled",
  "MCP server \"<name>\" tool \"<tool>\" timed out",
  "No such tool available: <tool>",
  // permission + auth + account
  "Permission denied",
  "Permission required",
  "reject permission",
  "authentication required",
  "not logged in · please run login",
  "API key invalid",
  "rate limit reached",
  "quota exhausted",
  // renderer
  "render error",
  "render error: <detail>",
])

export const COMMON_UPSTREAM_ERRORS = Object.freeze([
  // verbatim clones of OpenCode / Claude Code style error lines
  "You've hit your session limit · resets <time>",
  "You've hit your weekly limit · resets <time>",
  "You've hit your monthly spend limit · raise it at <url>",
  "Credit balance is too low",
  "Credit balance too low · add funds",
  "API Error: Server is temporarily limiting requests (not your usage limit)",
  "API Error: Request rejected (429) · this may be a temporary capacity issue.",
  "API Error: 500 Internal server error. This is a server-side issue, usually temporary — try again in a moment.",
  "API Error: Repeated 529 Overloaded errors. The API is at capacity — this is usually temporary.",
  "API Error: No response from API",
  "Request timed out",
  "Server error mid-response. The response above may be incomplete.",
  "Context limit reached · /compact or /clear to continue",
  "Prompt is too long",
  "Not logged in · please run /login",
  "OAuth token refresh failed — run /login to re-authenticate",
])

export function renderError(error, context = "render") {
  const detail = String(error?.message || error || "unknown error").slice(0, 140)
  return { level: "error", text: `render error: ${detail}`, context }
}

export function classifyError(error) {
  const msg = String(error?.message || error || "").toLowerCase()
  if (/free usage limit|freeusagelimit|429|rate.?limit|quota/.test(msg)) return "rate-limit"
  if (/timed? ?out|timeout/.test(msg)) return "timeout"
  if (/network|econnrefused|econnreset|fetch failed/.test(msg)) return "network"
  if (/auth|api key|unauthorized|401/.test(msg)) return "auth"
  if (/permission|denied/.test(msg)) return "permission"
  if (/too long|context limit/.test(msg)) return "context"
  return "generic"
}

export default { POPUP_MESSAGES, ERROR_MESSAGES, COMMON_UPSTREAM_ERRORS, renderError, classifyError }
