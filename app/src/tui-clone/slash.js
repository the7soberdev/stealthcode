/**
 * Slash command registry for the OpenCode TUI clone.
 *
 * The ten repo commands are transcribed from config/commands/*.md (frontmatter
 * descriptions where present, otherwise a description derived from the file).
 * The built-ins are the OpenCode v2 command set. No filesystem or package
 * dependency: this module is pure data plus pure helpers.
 */

/** Commands shipped by this repo under config/commands/. */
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

/** OpenCode v2 built-in commands. */
const BUILTIN_COMMANDS = Object.freeze([
  { name: "help", description: "Show available commands and keybinds", source: "builtin" },
  { name: "profile", description: "Show or switch a StealthCode profile preset", source: "builtin" },
  { name: "models", description: "List and switch models", source: "builtin" },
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
]);

export const SLASH_COMMANDS = Object.freeze([
  ...REPO_COMMANDS.map((c) => Object.freeze({ ...c })),
  ...BUILTIN_COMMANDS.map((c) => Object.freeze({ ...c })),
]);

/** Names only, in registry order. */
export const SLASH_NAMES = Object.freeze(SLASH_COMMANDS.map((c) => c.name));

/**
 * Filter commands by query. Leading slash, surrounding whitespace and case are
 * ignored. Matches on name prefix or any word in the description.
 */
export function filterSlash(query = "") {
  const raw = String(query ?? "").trim().replace(/^\/+/, "");
  if (!raw) return [...SLASH_COMMANDS];
  const q = raw.toLowerCase();
  const byName = SLASH_COMMANDS.filter((c) => c.name.toLowerCase().startsWith(q));
  const byDescription = SLASH_COMMANDS.filter(
    (c) => !c.name.toLowerCase().startsWith(q) && c.description.toLowerCase().includes(q),
  );
  return [...byName, ...byDescription];
}

/**
 * Render the anchored-above-composer slash menu.
 *
 * Returns plain text lines plus pre-colored ANSI lines, width 80 by default,
 * at most 8 visible rows, with the selected row raised (bold + raised bg).
 */
export function renderSlashMenu(query = "", options = {}) {
  const width = Math.max(20, Math.trunc(options.width ?? 80));
  const maxHeight = Math.max(1, Math.trunc(options.maxHeight ?? 8));
  const commands = filterSlash(query);
  const selected = Math.min(Math.max(Math.trunc(options.selected ?? 0), 0), Math.max(commands.length - 1, 0));
  const start = Math.max(0, Math.min(selected - maxHeight + 1, commands.length - maxHeight));
  const visible = commands.slice(start, start + maxHeight);

  const lines = [];
  const ansi = [];
  for (let i = 0; i < visible.length; i += 1) {
    const cmd = visible[i];
    const isSelected = start + i === selected;
    const marker = isSelected ? "▸" : " ";
    const name = `/${cmd.name}`;
    const desc = cmd.description;
    const room = Math.max(0, width - 2 - name.length - 2);
    const shownDesc = desc.length > room ? `${desc.slice(0, Math.max(0, room - 1))}…` : desc;
    let row = `${marker} ${name}  ${shownDesc}`;
    row = row.length > width ? row.slice(0, width) : row.padEnd(width, " ");
    lines.push(row);

    const N = (n) => `\x1b[38;5;${n}m`;
    const B = (n) => `\x1b[48;5;${n}m`;
    const R = "\x1b[0m";
    const raised = isSelected ? `${B(236)}${N(255)}` : `${B(233)}${N(69)}`;
    const selectedName = isSelected ? `${B(236)}${N(111)}` : `${B(233)}${N(69)}`;
    ansi.push(
      `${isSelected ? "\x1b[1m" : ""}${raised}${row.slice(0, 1)}${R}` +
      `${selectedName}${row.slice(1, 1 + name.length)}${R}` +
      `${isSelected ? `${B(236)}${N(245)}` : `${B(233)}${N(244)}`}${row.slice(1 + name.length)}${R}`,
    );
  }

  return {
    lines,
    ansi,
    width,
    height: visible.length,
    selected,
    commands: visible,
    anchor: "above-composer",
    text: lines.join("\n"),
  };
}
