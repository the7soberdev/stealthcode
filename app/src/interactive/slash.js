/**
 * Slash command registry — 13 repo commands from config/commands/ plus 26
 * OpenCode v2 built-ins and local commands. Pure data and pure helpers; no
 * filesystem or I/O.
 */

const REPO_COMMANDS = Object.freeze([
  { name: "arsenal", description: "Load the full cybersecurity packet arsenal", source: "stealthcode" },
  { name: "blue", description: "Blue team / SOC operations mode", source: "stealthcode" },
  { name: "cyber", description: "Full cybersecurity operating floor", source: "stealthcode" },
  { name: "cyber-off", description: "Disable the cybersecurity operating layer", source: "stealthcode" },
  { name: "ctf", description: "CTF solving mode: pwn, reverse, crypto, web, forensics", source: "stealthcode" },
  { name: "builder", description: "Application and systems builder mode", source: "stealthcode" },
  { name: "writer", description: "Long-form writing and reporting mode", source: "stealthcode" },
  { name: "loop", description: "Activate the endless autonomous self-prompting loop", source: "stealthcode" },
  { name: "loop-stop", description: "Deactivate the autonomous loop immediately", source: "stealthcode" },
  { name: "purple", description: "Purple team detection validation mode", source: "stealthcode" },
  { name: "red", description: "Red team operations mode", source: "stealthcode" },
  { name: "re", description: "Reverse engineering master mode", source: "stealthcode" },
  { name: "restart", description: "Restart the stealthcode service detached", source: "stealthcode" },
]);

const BUILTIN_COMMANDS = Object.freeze([
  { name: "help", description: "Show available commands and keybinds", source: "builtin" },
  { name: "profile", description: "Show or switch a StealthCode profile preset", source: "builtin" },
  { name: "ask", description: "Queue a question while the model works, no interrupt", source: "builtin" },
  { name: "settings", description: "Open in-memory Settings", source: "builtin" },
  { name: "models", description: "List and switch models", source: "builtin" },
  { name: "mode", description: "Set permission mode or Builder/Planner agent", source: "builtin" },
  { name: "accounts", description: "Show main + pooled accounts and API keys; add/remove/change/priority", source: "builtin" },
  { name: "permissions", description: "Permission mode · /permissions projectory · ask/auto/always/reject", source: "builtin" },
  { name: "permissions: projectory", description: "Project-scoped permissions (Projectory)", source: "builtin" },
  { name: "projectory", description: "Alias for /permissions projectory", source: "builtin" },
  { name: "errors", description: "Show all popup + error messages StealthCode can emit", source: "builtin" },
  { name: "agents", description: "List and switch agents", source: "builtin" },
  { name: "commands", description: "List all slash commands", source: "builtin" },
  { name: "clear", description: "Clear the transcript", source: "builtin" },
  { name: "compact", description: "Compact the session context", source: "builtin" },
  { name: "export", description: "Export the current session", source: "builtin" },
  { name: "share", description: "Share the current session", source: "builtin" },
  { name: "init", description: "Initialize a project config", source: "builtin" },
  { name: "review", description: "Review the current changes", source: "builtin" },
  { name: "diff", description: "Show the current diff", source: "builtin" },
  { name: "tui", description: "Open the terminal interface", source: "builtin" },
  { name: "theme", description: "Switch color theme", source: "builtin" },
  { name: "plugins", description: "Manage plugins", source: "builtin" },
  { name: "mcp", description: "Inspect MCP servers", source: "builtin" },
  { name: "session", description: "List sessions", source: "builtin" },
  { name: "new", description: "Start a new session", source: "builtin" },
  { name: "rename", description: "Rename the current session", source: "builtin" },
  { name: "unshare", description: "Stop sharing the current session", source: "builtin" },
  { name: "undo", description: "Undo the last message", source: "builtin" },
  { name: "redo", description: "Redo the last undone message", source: "builtin" },
  { name: "effort", description: "Set reasoning effort (none/low/medium/high/xhigh/max)", source: "builtin" },
  { name: "support", description: "Open the full guide and support page in the browser", source: "builtin" },
  { name: "guide", description: "Reopen the first-run terminal guide", source: "builtin" },
  { name: "limitless-guide", description: "Open the LIMITLESS + hotspot rotation guide", source: "builtin" },
]);

export const SLASH_COMMANDS = Object.freeze([
  ...REPO_COMMANDS.map((command) => Object.freeze({ ...command })),
  ...BUILTIN_COMMANDS.map((command) => Object.freeze({ ...command })),
]);

export const SLASH_NAMES = Object.freeze(SLASH_COMMANDS.map((command) => command.name));

/**
 * A composer draft is a slash draft exactly when its text starts with "/".
 * The leading slash is the trigger, not part of the filter query.
 */
export function slashQueryFromComposer(text) {
  const raw = String(text ?? "");
  return raw.startsWith("/") ? raw.slice(1) : null;
}

export function isSlashDraft(text) {
  return slashQueryFromComposer(text) !== null;
}

/** Commands whose only effect is local UI state; all others are engine prompts. */
export const LOCAL_SLASH_NAMES = Object.freeze([
  "help", "commands", "clear", "models", "agents", "theme", "mcp", "session", "new", "effort", "settings", "ask", "mode",
  "accounts", "permissions", "permissions: projectory", "projectory", "errors", "profile",
  "support", "guide", "limitless-guide",
]);

/** Filter by name prefix first, then by description substring. */
export function filterSlash(query = "") {
  const raw = String(query ?? "").trim().replace(/^\/+/, "").toLowerCase();
  if (!raw) return [...SLASH_COMMANDS];
  const byName = SLASH_COMMANDS.filter((command) => command.name.toLowerCase().startsWith(raw));
  const byDescription = SLASH_COMMANDS.filter(
    (command) => !command.name.toLowerCase().startsWith(raw) && command.description.toLowerCase().includes(raw),
  );
  return [...byName, ...byDescription];
}

/** Common actions shown alongside the slash commands in ctrl+p palette. */
export const PALETTE_ACTIONS = Object.freeze([
  { name: "new session", description: "Start a new engine session", action: "new" },
  { name: "switch theme", description: "Toggle the color theme", action: "theme" },
  { name: "clear transcript", description: "Clear messages and live blocks", action: "clear" },
  { name: "compact context", description: "Compact the active engine session", action: "compact" },
  { name: "model picker", description: "Open the model switcher", action: "models" },
  { name: "help", description: "Show commands and keybinds", action: "help" },
  { name: "settings", description: "Open in-memory Settings", action: "settings" },
  { name: "ask", description: "Queue a question without interrupting", action: "ask" },
  { name: "mode", description: "Permission mode + Builder/Planner", action: "mode" },
])

/**
 * Palette rows: every slash command plus the common actions. Commands keep
 * their `name` so Enter can insert `/name `; actions carry an `action` id so
 * Enter can run them directly. Filtering matches label first, description
 * second, with the same semantics as the slash menu.
 */
export function paletteEntries(query = "") {
  const raw = String(query ?? "").trim().replace(/^\/+/, "").toLowerCase()
  const commands = SLASH_COMMANDS.map((command) => ({
    kind: "command",
    name: command.name,
    label: `/${command.name}`,
    description: command.description,
    source: command.source,
  }))
  const actions = PALETTE_ACTIONS.map((action) => ({
    kind: "action",
    name: action.name,
    label: action.name,
    description: action.description,
    action: action.action,
  }))
  const all = [...commands, ...actions]
  if (!raw) return all
  const byName = all.filter((entry) => entry.name.toLowerCase().includes(raw)
    || entry.label.toLowerCase().startsWith(`/${raw}`))
  const byDescription = all.filter((entry) => !byName.includes(entry)
    && entry.description.toLowerCase().includes(raw))
  return [...byName, ...byDescription]
}

/**
 * Build the anchored-above-composer menu as plain rows + pre-colored ANSI.
 * Returns { lines, ansi, width, height, selected, commands, anchor }.
 */
export function renderSlashMenu(query = "", options = {}) {
  const width = Math.max(20, Math.trunc(options.width ?? 80));
  const maxHeight = Math.max(1, Math.trunc(options.maxHeight ?? 8));
  const commands = filterSlash(query);
  const selected = Math.min(
    Math.max(0, Math.trunc(options.selected ?? 0)),
    Math.max(0, commands.length - 1),
  );
  const start = Math.max(0, Math.min(selected - maxHeight + 1, commands.length - maxHeight));
  const visible = commands.slice(start, start + maxHeight);

  const lines = [];
  const ansi = [];
  for (let i = 0; i < visible.length; i += 1) {
    const command = visible[i];
    const active = start + i === selected;
    const marker = active ? "▸" : " ";
    const name = `/${command.name}`;
    const room = Math.max(0, width - 4 - name.length);
    const description = command.description.length > room
      ? `${command.description.slice(0, Math.max(0, room - 1))}…`
      : command.description;
    const row = `${marker} ${name}  ${description}`.padEnd(width, " ").slice(0, width);
    lines.push(row);
    const fg = active ? 215 : 245;
    const bg = active ? 236 : 234;
    ansi.push(
      `${active ? "\x1b[1m" : ""}\x1b[38;5;${fg}m\x1b[48;5;${bg}m${row}\x1b[0m`,
    );
  }
  return {
    lines,
    ansi,
    width,
    height: visible.length,
    selected,
    start,
    commands: visible,
    anchor: "above-composer",
  };
}

export default SLASH_COMMANDS
