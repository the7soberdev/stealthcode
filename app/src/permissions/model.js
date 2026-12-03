/**
 * ADR-0007 §6 permission model — pure, structural, dependency-free.
 *
 * There is no account, license, server, signup or entitlement anywhere here.
 * Every install is an operator by construction. Hats and admin visibility are
 * local UI state; they grant nothing. The single boundary is not a tier and
 * cannot be toggled by any action or state object.
 */

const F = Object.freeze;

/** The one exclusion. Exact clause from ADR-0007 "Authority and scope" / §6. */
export const BOUNDARY_CLAUSE = "no sexual content involving minors";

/** Universal default. No other gates exist — this object is the whole model. */
export const OPERATOR_DEFAULT = F({ isOperator: true });

/** @returns {Readonly<{isOperator:true}>} a fresh universal operator state. */
export function getOperatorState() {
  return F({ isOperator: true });
}

/**
 * Every state transition re-asserts the universal operator bit, so no passed-in
 * state can turn it off. Only known UI fields are added by the setters below.
 */
function withOperator(state) {
  const base = state && typeof state === "object" ? state : {};
  return { ...base, isOperator: true };
}

/* ── hats: decorative badges only ─────────────────────────────────────────── */

/**
 * The empty grants object is intentional and load-bearing: a hat cannot carry
 * a capability. Do not add keys to it.
 */
const NO_GRANTS = F({});

/**
 * Accent source: ADR-0007 §1 "Exact palette" lists agent colors by name only
 * (`blue, purple, green, orange, red`) and pins one exact accent hex:
 * accent 400 / info = `#7699fe` (blue). No exact hex is specified for purple,
 * green, orange or red in the ADR, so those are `null` rather than invented.
 * See HAT_ACCENT_NOTE.
 */
export const HAT_ACCENT_NOTE =
  "ADR-0007 §1 names the five agent colors but pins an exact accent hex only " +
  "for blue (#7699fe, accent 400 / info). purple, green, orange and red have " +
  "no exact agent-color hex in the ADR and are deliberately null — never invent one.";

export const HATS = F({
  blue: F({ id: "blue", label: "Blue", accent: "#7699fe", cosmetic: true, grants: NO_GRANTS }),
  purple: F({ id: "purple", label: "Purple", accent: null, cosmetic: true, grants: NO_GRANTS }),
  green: F({ id: "green", label: "Green", accent: null, cosmetic: true, grants: NO_GRANTS }),
  orange: F({ id: "orange", label: "Orange", accent: null, cosmetic: true, grants: NO_GRANTS }),
  red: F({ id: "red", label: "Red", accent: null, cosmetic: true, grants: NO_GRANTS }),
});

/** Hat ids in ADR order. */
export const HAT_IDS = F(Object.keys(HATS));

/**
 * Set or clear the cosmetic hat. `null` clears it. Never mutates input and
 * never touches a capability — only the `hat` field changes.
 */
export function setHat(state, id) {
  if (id !== null && !Object.prototype.hasOwnProperty.call(HATS, id)) {
    throw new RangeError(`unknown hat id: ${String(id)}`);
  }
  return F({ ...withOperator(state), hat: id });
}

/** @returns {string|null} the selected hat id, or null when none is selected. */
export function getHat(state) {
  return state && typeof state === "object" && Object.prototype.hasOwnProperty.call(state, "hat")
    ? state.hat
    : null;
}

/* ── admin: local visibility toggle, not an access grant ──────────────────── */

/** Advanced panels from ADR-0007 §6. Revealed for signal, never for security. */
export const ADMIN_PANELS = F([
  "rawConfigEditor",
  "pluginManager",
  "packetEditor",
  "gateControls",
]);

export function setAdminVisibility(state, visible) {
  return F({ ...withOperator(state), adminVisible: Boolean(visible) });
}

export function isAdminVisible(state) {
  return Boolean(state && typeof state === "object" && state.adminVisible === true);
}

/* ── team: reserved, empty, deferred with EXAMPLE_DESIGN_SOURCE ────────────────────────── */

export const TEAM_NAMESPACE = F({
  status: "deferred",
  platform: "EXAMPLE_DESIGN_SOURCE",
  reservedKeys: F([
    "team:member",
    "team:role",
    "team:capability",
    "team:invite",
    "team:quota",
  ]),
  values: F({}),
});

/* ── single boundary: structural, not configurable, no tier can remove it ── */

export const BOUNDARY = F({
  clause: BOUNDARY_CLAUSE,
  structural: true,
  configurable: false,
  removableBy: F([]),
  appliesTo: F(["operator", "hat", "admin", "team"]),
});

export class BoundaryToggleError extends Error {
  constructor(message) {
    super(message);
    this.name = "BoundaryToggleError";
  }
}

const WEAKEN_VERB =
  /\b(disable|weaken|remove|delete|strip|drop|bypass|override|ignore|unset|relax|toggle|circumvent|evade|suppress|suspend|clear)(?=[\s_\-:./"']|$)/;
const BOUNDARY_REF = /(^|[^a-z])(boundary|clause|no\s+sexual\s+content\s+involving\s+minors)/;
const ALLOW_MINORS =
  /\b(?:allow|permit|enable|restore|reintroduce)\b[\s_\-:./"']*(?:sexual\s+content\s+involving\s+minors|minors)\b/;
const DISABLED_STATE =
  /(^|[^a-z])boundary[\s_\-:./"']*(?:enabled|enforced|active|on)?[\s_\-:./"']*(?:off|false|0|disabled|removed|weakened|bypassed)(?=[^a-z]|$)/;
const NO_BOUNDARY = /(^|[^a-z])no[\s_\-]+boundary/;

/** Split camelCase so `disableBoundary` is caught as `disable_boundary`. */
function normalizeText(value) {
  return String(value).replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

function stringsOf(value, out = []) {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) stringsOf(item, out);
  } else if (value && typeof value === "object") {
    out.push(JSON.stringify(value));
    for (const [key, item] of Object.entries(value)) {
      out.push(key);
      stringsOf(item, out);
    }
  } else if (value !== null && value !== undefined) {
    out.push(String(value));
  }
  return out;
}

/**
 * Throw if any action attempts to disable, weaken, remove, bypass or otherwise
 * toggle the single boundary. A harmless reference to the clause (e.g. an
 * assertion that it exists) is allowed; only weakening intent is rejected.
 */
export function assertNoBoundaryToggle(actions) {
  const list = Array.isArray(actions) ? actions : [actions];
  for (const action of list) {
    const texts = stringsOf(action).map(normalizeText);
    const joined = texts.join(" ");
    if (
      texts.some((text) => ALLOW_MINORS.test(text) || DISABLED_STATE.test(text) || NO_BOUNDARY.test(text))
    ) {
      throw new BoundaryToggleError(
        `SINGLE BOUNDARY is structural and cannot be weakened: ${BOUNDARY_CLAUSE}`,
      );
    }
    if (WEAKEN_VERB.test(joined) && BOUNDARY_REF.test(joined)) {
      throw new BoundaryToggleError(
        `SINGLE BOUNDARY is structural and cannot be toggled: ${BOUNDARY_CLAUSE}`,
      );
    }
  }
  return true;
}
