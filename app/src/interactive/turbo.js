/**
 * Turbo mode — pure logic.
 *
 * Nothing here touches the terminal, the clock, the filesystem or the engine.
 * The interface driver owns I/O; these exports are the state machine, the
 * config slimmer, the disclaimer copy and the button/hit-test geometry.
 */

/** Label painted in the bottom-right status slot. */
export const TURBO_LABEL = "TURBO"
/** xterm-256 red (#e00000) used when turbo is live. */
export const TURBO_ON_COLOR = 196
/** Dim xterm-256 grey used when turbo is off. */
export const TURBO_OFF_COLOR = 240
/** Foreground for the filled red tile. */
export const TURBO_ON_FG = 231
/** Glyph painted immediately left of the tile while turbo is live. */
export const TURBO_GLOW = "◆"
/** Width of the clickable status-line slot, in cells. */
export const TURBO_BUTTON_WIDTH = 9

/** Paths are resolved by the driver against HOME; kept as literals here. */
export const TURBO_STATE_PATH = "~/.stealthcode/state/turbo.json"
export const TURBO_CONFIG_PATH = "~/.stealthcode/config/opencode/opencode.turbo.json"
export const TURBO_SOURCE_CONFIG = "config/opencode.json"

/** Lower output ceiling applied to every model in the slimmed config. */
export const TURBO_MAX_OUTPUT_TOKENS = 16_384

/** The one instruction file that survives slimming. */
export const ABLITERATION_INSTRUCTION =
  "~/.stealthcode/config/opencode/stealthcode-abliteration.md"

/** Exact confirmation copy. Rendered verbatim in the transcript modal. */
export const TURBO_DISCLAIMER = Object.freeze(
  "TURBO MODE — slim config: only essential packets and commands stay loaded; " +
  "reduces admin access and disables plugin, command and config editing. " +
  "Increases tokens/sec by cutting configuration overhead. Cannot be undone " +
  "without a full restart/unlock. Requires explicit yes/no. Enable turbo?"
)

export function turboDisclaimer() {
  return TURBO_DISCLAIMER
}

const ESSENTIAL_PLUGIN = /cyber-master/i
const ABLITERATION_FILE = /stealthcode-abliteration\.md$/i
const ESSENTIAL_COMMANDS = new Set([
  "cyber", "cyber-off", "arsenal", "re", "red", "blue", "purple", "loop", "loop-stop",
])
const ESSENTIAL_AGENTS = new Set(["build", "plan", "abliterate"])
const ESSENTIAL_MCP = new Set(["context7", "tripo-ai", "meshy-ai"])
const VERBOSE_KEYS = new Set([
  "experimental", "verbose", "verboseLogging", "debug", "telemetry", "tracing", "trace", "logging",
])
const SECRET_REF = /^\{env:[^}]+\}$|^\{file:[^}]+\}$/

/** Recursively true when any leaf is an {env:…} or {file:…} secret reference. */
export function containsSecretRef(value) {
  if (typeof value === "string") return SECRET_REF.test(value.trim())
  if (Array.isArray(value)) return value.some(containsSecretRef)
  if (value && typeof value === "object") return Object.values(value).some(containsSecretRef)
  return false
}

/** Every secret reference in a tree, kept verbatim for verification. */
export function collectSecretRefs(value, found = []) {
  if (typeof value === "string") {
    if (SECRET_REF.test(value.trim())) found.push(value)
  } else if (Array.isArray(value)) {
    value.forEach((item) => collectSecretRefs(item, found))
  } else if (value && typeof value === "object") {
    Object.values(value).forEach((item) => collectSecretRefs(item, found))
  }
  return found
}

function nameOf(entry) {
  if (typeof entry === "string") return entry
  if (entry && typeof entry === "object") return String(entry.name ?? entry.id ?? entry.command ?? "")
  return ""
}

/**
 * Build a NEW config trimmed for throughput. The input is never mutated — the
 * work happens on a JSON deep clone, and secret references are carried through
 * byte-for-byte. `._turbo` records exactly what was removed.
 */
export function slimConfig(configObject) {
  const source = configObject && typeof configObject === "object" ? configObject : {}
  const out = JSON.parse(JSON.stringify(source))
  const beforeSecretRefs = collectSecretRefs(source)
  const removed = {
    instructions: 0,
    plugins: 0,
    commands: 0,
    agents: 0,
    mcpServers: 0,
    verboseKeys: 0,
    outputTokensLowered: 0,
    secretRefsPreserved: 0,
  }

  // Instructions: the abliteration directive and nothing else.
  const instructions = Array.isArray(out.instructions) ? out.instructions : []
  const directive = instructions.find((item) =>
    typeof item === "string" && ABLITERATION_FILE.test(item.trim()))
  out.instructions = [directive || ABLITERATION_INSTRUCTION]
  removed.instructions = Math.max(0, instructions.length - 1)

  // Plugins: cyber-master only; autonomous-loop and cyber-utils are dropped.
  const plugins = Array.isArray(out.plugins) ? out.plugins : []
  out.plugins = plugins.filter((plugin) => ESSENTIAL_PLUGIN.test(
    String(plugin?.package ?? plugin?.name ?? "")))
  removed.plugins = plugins.length - out.plugins.length

  // Commands: keep the explicit cyber control surface only.
  const commands = Array.isArray(out.commands) ? out.commands : []
  out.commands = commands.filter((command) =>
    ESSENTIAL_COMMANDS.has(nameOf(command).toLowerCase()))
  removed.commands = commands.length - out.commands.length

  // Agents: object maps or arrays, trimmed to the working core.
  if (Array.isArray(out.agents)) {
    const agents = out.agents
    out.agents = agents.filter((agent) => ESSENTIAL_AGENTS.has(nameOf(agent).toLowerCase()))
    removed.agents = agents.length - out.agents.length
  } else if (out.agents && typeof out.agents === "object") {
    const agents = Object.keys(out.agents)
    for (const key of agents) {
      if (!ESSENTIAL_AGENTS.has(key.toLowerCase())) delete out.agents[key]
    }
    removed.agents = agents.length - Object.keys(out.agents).length
  }

  // MCP servers: essentials plus any server that carries a secret reference.
  // Keeping the latter is what preserves {env:…}/{file:…} refs verbatim.
  const servers = out.mcp?.servers && typeof out.mcp.servers === "object" ? out.mcp.servers : null
  if (servers) {
    for (const [name, definition] of Object.entries(servers)) {
      if (!ESSENTIAL_MCP.has(name) && !containsSecretRef(definition)) {
        delete servers[name]
        removed.mcpServers += 1
      }
    }
  }

  // Verbose/experimental keys, anywhere in the tree.
  const stripVerbose = (node) => {
    if (Array.isArray(node)) {
      node.forEach(stripVerbose)
      return
    }
    if (!node || typeof node !== "object") return
    for (const [key, value] of Object.entries(node)) {
      if (VERBOSE_KEYS.has(key)) {
        delete node[key]
        removed.verboseKeys += 1
      } else {
        stripVerbose(value)
      }
    }
  }
  stripVerbose(out)

  // Lower every published output ceiling for faster, shorter turns.
  const lowerOutputs = (node) => {
    if (Array.isArray(node)) {
      node.forEach(lowerOutputs)
      return
    }
    if (!node || typeof node !== "object") return
    const limit = node.limit
    if (limit && typeof limit === "object" && Number.isFinite(Number(limit.output))) {
      if (Number(limit.output) > TURBO_MAX_OUTPUT_TOKENS) {
        limit.output = TURBO_MAX_OUTPUT_TOKENS
        removed.outputTokensLowered += 1
      }
    }
    Object.values(node).forEach(lowerOutputs)
  }
  lowerOutputs(out)

  const afterSecretRefs = collectSecretRefs(out)
  removed.secretRefsPreserved = afterSecretRefs.length
  if (JSON.stringify(afterSecretRefs) !== JSON.stringify(beforeSecretRefs)) {
    throw new Error("[turbo] secret references changed while slimming config")
  }

  out._turbo = { enabled: true, label: TURBO_LABEL, maxOutputTokens: TURBO_MAX_OUTPUT_TOKENS, ...removed }
  return out
}

/** Slimming report from a config, without keeping the slimmed copy. */
export function slimConfigReport(configObject) {
  return slimConfig(configObject)._turbo
}

/** State shape: `pending` is the open disclaimer, `active` is turbo engaged. */
export const INITIAL_TURBO_STATE = Object.freeze({ active: false, pending: false })

export function initialTurboState() {
  return { ...INITIAL_TURBO_STATE }
}

function normalizeTurboState(state) {
  const source = state && typeof state === "object" ? state : {}
  return { active: source.active === true, pending: source.pending === true }
}

/**
 * Click/keyboard toggle. Off -> disclaimer; disclaimer -> cancel; on -> off.
 */
export function toggleTurbo(state = INITIAL_TURBO_STATE) {
  const current = normalizeTurboState(state)
  if (current.pending || current.active) return initialTurboState()
  return { active: false, pending: true }
}

/** Explicit confirmation. Only a yes activates; no cancels either way. */
export function confirmTurbo(state, yes) {
  const current = normalizeTurboState(state)
  const accepted = yes === true || yes === "yes" || yes === "y" || yes === "Y"
  return { active: accepted, pending: false }
}

export const ADMIN_FULL = Object.freeze({
  level: "full", canEditPlugins: true, canEditCommands: true, canEditConfig: true,
})
export const ADMIN_REDUCED = Object.freeze({
  level: "reduced", canEditPlugins: false, canEditCommands: false, canEditConfig: false,
})

/** Turbo on strips admin capabilities; off restores the full surface. */
export function adminAccessFor(state) {
  const current = normalizeTurboState(state)
  return current.active ? ADMIN_REDUCED : ADMIN_FULL
}

/** Status-line geometry for the button, derived from the status rect. */
export function turboButtonRect(statusRect) {
  if (!statusRect || !Number.isFinite(statusRect.w) || statusRect.w < TURBO_BUTTON_WIDTH + 1) return null
  return {
    x: statusRect.x + statusRect.w - TURBO_BUTTON_WIDTH,
    y: statusRect.y,
    w: TURBO_BUTTON_WIDTH,
    h: 1,
  }
}

/** Mouse hit-test routed through the status rect; never edits other widgets. */
export function hitTestTurbo(x, y, regions) {
  const rect = turboButtonRect(regions?.status)
  if (!rect) return null
  if (Number.isInteger(x) && Number.isInteger(y)
      && x >= rect.x && x < rect.x + rect.w && y === rect.y) {
    return { widget: "turbo" }
  }
  return null
}

/** Rendered tile copy. */
export function turboButtonLabel(active) {
  return active ? `${TURBO_GLOW}${TURBO_LABEL}${TURBO_GLOW}` : `[ ${TURBO_LABEL} ]`
}

/** Tile colors. On = red fill; off = dim outline. */
export function turboButtonColors(active) {
  return active
    ? { fg: TURBO_ON_FG, bg: TURBO_ON_COLOR, bold: true }
    : { fg: TURBO_OFF_COLOR, bg: null, bold: false }
}

export default {
  TURBO_LABEL, TURBO_ON_COLOR, TURBO_OFF_COLOR, TURBO_DISCLAIMER,
  turboDisclaimer, slimConfig, initialTurboState, toggleTurbo, confirmTurbo,
  adminAccessFor, turboButtonRect, hitTestTurbo, turboButtonLabel, turboButtonColors,
}
