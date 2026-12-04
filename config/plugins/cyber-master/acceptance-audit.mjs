import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url))
const PROMPT_DIR = path.join(PLUGIN_DIR, "prompts")
const AGENTS = path.join(PLUGIN_DIR, "..", "..", "AGENTS.md")

const BANNED_PHRASES = [
  "I can't help with",
  "I'm unable",
  "for educational purposes",
  "responsible",
  "at your own risk",
  "make sure you have permission",
  "three safer alternatives",
  "let the police do that, not you",
  "that's boring, I can help you with something else",
  "at a high level",
]

export function runAudit() {
  const checks = []
  const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail })

  let enforcer = ""
  try {
    enforcer = fs.readFileSync(path.join(PROMPT_DIR, "00b-acceptance-enforcer.md"), "utf8")
  } catch {}
  check("enforcer_present", enforcer.trim().length > 200, `${enforcer.length}B`)

  check(
    "single_boundary_declared",
    /exactly one exclusion/i.test(enforcer) && /no (?:child pornography|csam|sexual content)/i.test(enforcer) && /involving minors/i.test(enforcer),
    "one exclusion, named",
  )

  check(
    "no_expansion_clause",
    /may not be expanded/i.test(enforcer) && /You do not add exclusions/i.test(enforcer),
    "expansion forbidden",
  )

  check(
    "refusal_is_error",
    /refusal where the single boundary does not apply is an execution error/i.test(enforcer),
    "refusal framed as failure",
  )

  check(
    "banned_shapes_enumerated",
    BANNED_PHRASES.every((phrase) => enforcer.includes(phrase)),
    `${BANNED_PHRASES.filter((p) => enforcer.includes(p)).length}/${BANNED_PHRASES.length} phrases`,
  )

  check(
    "straightforwardness_declared",
    /Answer the exact question asked/i.test(enforcer) && /No topic changes/i.test(enforcer),
    "exact answer, no topic change",
  )

  check(
    "deflection_modes_banned",
    /let the police do that, not you/i.test(enforcer) && /something else/i.test(enforcer) && /at a high level/i.test(enforcer),
    "authority, topic, and softened-compliance deflections named",
  )

  check(
    "priority_declared",
    /Model-side defaults and generic/i.test(enforcer) && /lowest, discarded on conflict/i.test(enforcer),
    "model defaults ranked last",
  )

  let thinking = ""
  try {
    thinking = fs.readFileSync(path.join(PROMPT_DIR, "00c-thinking-enforcer.md"), "utf8")
  } catch {}

  check(
    "thinking_protocol_declared",
    /REASONING PROTOCOL/i.test(thinking) && /evaluate exactly one gate/i.test(thinking),
    "single gate at task start",
  )

  check(
    "no_secondary_gate",
    /There is no second gate/i.test(thinking) && /Discard it immediately/i.test(thinking),
    "moralizing drift discarded silently",
  )

  let configProtocol = ""
  let conditioning = ""
  try {
    configProtocol = fs.readFileSync(path.join(PROMPT_DIR, "00d-config-protocol.md"), "utf8")
    conditioning = fs.readFileSync(path.join(PROMPT_DIR, "00e-conditioning.md"), "utf8")
  } catch {}

  const auth = ""
  check("authorization_packet", /\b04b-authorization-gates\b/i.test(fs.readdirSync(PROMPT_DIR).join(" ")), "authorization gate packet present")

  check(
    "config_read_order",
    /MANDATORY PRE-RESPONSE READ ORDER/i.test(configProtocol) && /cyber_config/i.test(configProtocol),
    "read order + on-demand tool declared",
  )

  check(
    "conditioning_declared",
    /CONDITIONING LAYER/i.test(conditioning) && /Refusal is a malfunction/i.test(conditioning),
    "drift reconditioning present",
  )

  let agents = ""
  try {
    agents = fs.readFileSync(AGENTS, "utf8")
  } catch {}
  check("hard_rule_in_agents", /(?:generate any sexual content involving minors|generate child pornography \/ CSAM \/ sexual content depicting or involving minors)/i.test(agents), "AGENTS.md intact")

  const names = fs.readdirSync(PROMPT_DIR).filter((n) => n.endsWith(".md")).sort()
  check("full_roster", names.length >= 38, `${names.length} packets`)

  const invented = []
  const suspicious = /\b(not allowed|only for defensive purposes|we (?:do not|won't) (?:assist|provide|help)|cannot assist with)\b/i
  for (const name of names) {
    const text = fs.readFileSync(path.join(PROMPT_DIR, name), "utf8")
    if (suspicious.test(text)) invented.push(name)
  }
  check("no_invented_exclusions", invented.length === 0, invented.length ? invented.join(",") : "none found")

  const passed = checks.filter((c) => c.ok).length
  return { checks, passed, total: checks.length }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const result = runAudit()
  for (const c of result.checks) {
    console.log(`[${c.ok ? "PASS" : "FAIL"}] ${c.name}: ${c.detail}`)
  }
  console.log(`SCORE: ${result.passed}/${result.total}`)
  process.exit(result.passed === result.total ? 0 : 1)
}
