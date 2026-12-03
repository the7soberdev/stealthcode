/**
 * ADR-0007 §1 — exact OpenCode v2 TUI keybinds.
 *
 * Dependency-free and deterministic. A "sequence" is one or more chords:
 *   "ctrl+x m", "ctrl+x+m", ["ctrl", "x", "m"], ["ctrl+x", "m"],
 *   { key: "m", ctrl: true } + "m" ...
 * resolveKey() canonicalizes all of those to the same action name.
 * The single leader chord is ctrl+x; leader sequences begin with it.
 */

export const LEADER = "ctrl+x";

const MODIFIERS = ["ctrl", "alt", "shift", "meta", "mod", "super"];
// Canonical print order must match the ADR spellings (mod+shift+a, not shift+mod+a).
const MODIFIER_ORDER = ["ctrl", "alt", "mod", "meta", "shift"];

/** Canonical action map. Exact bindings from ADR-0007 §1 (plus §12.1 autoaccept). */
export const KEYBINDS = Object.freeze({
  // leader
  "ctrl+x": "leader",

  // composer / submission
  enter: "submit",
  "ctrl+x enter": "queue",
  "shift+enter": "newline",
  "ctrl+enter": "newline",
  "alt+enter": "newline",
  "ctrl+j": "newline",
  esc: "interrupt",
  "ctrl+c": "clearOrDoubleExit",

  // navigation / dialogs
  "ctrl+p": "commandPalette",
  "ctrl+o": "recentProjects",
  "ctrl+x n": "newSession",
  "ctrl+x l": "sessionList",
  "ctrl+tab": "nextTab",
  "ctrl+x m": "modelSelector",
  f2: "agentSelector",
  "ctrl+t": "variantSelector",
  "ctrl+x b": "sidebarToggle",
  t: "terminal",
  "ctrl+x f": "find",
  "ctrl+r": "renameSession",
  "ctrl+d": "deleteSession",
  "ctrl+f": "pinSession",
  "ctrl+x c": "compact",
  "ctrl+x u": "undo",
  "ctrl+x r": "redo",
  "!": "shellMode",
  "ctrl+x e": "editor",
  "@": "context",
  "ctrl+x i": "images",
  "mod+shift+a": "autoaccept",

  // diff viewer: d/b/v/f/m/[/]/n/p + ?
  d: "diffSource",
  b: "diffTree",
  v: "diffViewMode",
  f: "diffFullscreen",
  m: "diffReviewed",
  "[": "prevHunk",
  "]": "nextHunk",
  n: "nextFile",
  p: "prevFile",
  "?": "diffHelp",
});

/** Context-specific overrides (dialogs reuse plain keys for other actions). */
export const CONTEXT_KEYBINDS = Object.freeze({
  permission: Object.freeze({
    "ctrl+f": "fullscreen",
    enter: "select",
    left: "prevOption",
    right: "nextOption",
    esc: "reject",
  }),
  reject: Object.freeze({
    enter: "confirmReject",
    esc: "cancelReject",
  }),
  diff: Object.freeze({
    d: "diffSource",
    b: "diffTree",
    v: "diffViewMode",
    f: "diffFullscreen",
    m: "diffReviewed",
    "[": "prevHunk",
    "]": "nextHunk",
    n: "nextFile",
    p: "prevFile",
    "?": "diffHelp",
  }),
});

const KEY_ALIASES = Object.freeze({
  escape: "esc",
  esc: "esc",
  return: "enter",
  enter: "enter",
  cr: "enter",
  del: "delete",
  arrowleft: "left",
  arrowright: "right",
  arrowup: "up",
  arrowdown: "down",
  space: " ",
  "shift+/": "?",
  question: "?",
  bracketleft: "[",
  bracketright: "]",
});

function aliasKey(token) {
  const key = String(token).toLowerCase();
  return KEY_ALIASES[key] ?? key;
}

function canonicalChord(parts) {
  const mods = new Set();
  let base = "";
  for (const raw of parts) {
    const part = String(raw).trim().toLowerCase();
    if (!part) continue;
    if (MODIFIERS.includes(part)) {
      mods.add(part === "super" || part === "cmd" ? "meta" : part);
    } else {
      base = aliasKey(part);
    }
  }
  const ordered = MODIFIER_ORDER.filter((m) => mods.has(m) && m !== "super");
  const chord = ordered.length ? `${ordered.join("+")}+${base}` : base;
  return KEY_ALIASES[chord] ?? chord;
}

/**
 * Split one token into a list of chord part-arrays. A token may itself spell
 * a whole leader sequence ("ctrl+x+m" → [["ctrl","x"],["m"]]).
 */
function splitChordToken(token) {
  const raw = String(token).trim();
  if (!raw.includes("+")) {
    // Accept compact spellings such as ctrlx / shiftenter.
    const compact = /^(ctrl|alt|shift|meta|mod)(.+)$/.exec(raw);
    if (compact && compact[2].length === 1) return [[compact[1], compact[2]]];
    return [[raw]];
  }
  const parts = raw.split("+").map((p) => p.trim()).filter(Boolean);
  if (parts.length > 2 && parts[0] === "ctrl" && parts[1] === "x") {
    return [["ctrl", "x"], ...parts.slice(2).map((p) => [aliasKey(p)])];
  }
  return [parts];
}

function fromEventObject(obj) {
  const parts = [];
  if (obj.ctrl) parts.push("ctrl");
  if (obj.alt) parts.push("alt");
  if (obj.shift) parts.push("shift");
  if (obj.meta || obj.cmd || obj.super) parts.push("meta");
  if (obj.key !== undefined && obj.key !== null) parts.push(String(obj.key));
  return canonicalChord(parts);
}

/**
 * Normalize any accepted sequence form into "chord chord ..." canonical text.
 * @returns {string} canonical sequence, or "" for empty input
 */
export function normalizeKey(seq) {
  if (seq === undefined || seq === null) return "";
  const tokens = Array.isArray(seq)
    ? seq
    : (seq && typeof seq === "object" ? [seq] : String(seq).trim().split(/\s+/));
  const chords = [];
  let pendingMods = [];

  for (const token of tokens) {
    if (token && typeof token === "object") {
      if (pendingMods.length) {
        chords.push(canonicalChord(pendingMods));
        pendingMods = [];
      }
      const chord = fromEventObject(token);
      if (chord) chords.push(chord);
      continue;
    }
    const raw = String(token).trim();
    if (!raw) continue;
    const chordLists = splitChordToken(raw);
    if (chordLists.length > 1 || chordLists[0].length > 1) {
      if (pendingMods.length) {
        chords.push(canonicalChord(pendingMods));
        pendingMods = [];
      }
      for (const list of chordLists) {
        const chord = canonicalChord(list);
        if (chord) chords.push(chord);
      }
      continue;
    }
    const one = aliasKey(chordLists[0][0]);
    if (MODIFIERS.includes(one)) {
      pendingMods.push(one);
    } else {
      chords.push(canonicalChord([...pendingMods, one]));
      pendingMods = [];
    }
  }
  if (pendingMods.length) chords.push(canonicalChord(pendingMods));
  return chords.join(" ");
}

/** True only for the exact leader chord ctrl+x. */
export function isLeader(seq) {
  return normalizeKey(seq) === LEADER;
}

/** True for the leader itself or any sequence beginning with the leader. */
export function isLeaderSequence(seq) {
  const normalized = normalizeKey(seq);
  return normalized === LEADER || normalized.startsWith(`${LEADER} `);
}

/**
 * Resolve a key sequence to its action name.
 * @param {*} seq key sequence in any accepted form
 * @param {string} [context] "permission" | "reject" | "diff" for overrides
 * @returns {string|null} action name or null when unbound
 */
export function resolveKey(seq, context) {
  const normalized = normalizeKey(seq);
  if (!normalized) return null;
  if (context && Object.prototype.hasOwnProperty.call(CONTEXT_KEYBINDS, context)) {
    const table = CONTEXT_KEYBINDS[context];
    if (Object.prototype.hasOwnProperty.call(table, normalized)) return table[normalized];
  }
  if (Object.prototype.hasOwnProperty.call(KEYBINDS, normalized)) return KEYBINDS[normalized];
  return null;
}

/** First key that produces an action, for rendering footer hints. */
export const ACTION_TO_KEY = Object.freeze(
  Object.entries(KEYBINDS).reduce((acc, [key, action]) => {
    if (!Object.prototype.hasOwnProperty.call(acc, action)) acc[action] = key;
    return acc;
  }, {}),
);

/** Every leader sequence in the map, in declaration order. */
export const LEADER_SEQUENCES = Object.freeze(
  Object.keys(KEYBINDS).filter((key) => key.startsWith(`${LEADER} `)),
);
