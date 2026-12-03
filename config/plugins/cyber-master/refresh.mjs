import path from "node:path"
import { fileURLToPath } from "node:url"
import { syncState } from "./refresh-core.mjs"

const pluginDir = path.dirname(fileURLToPath(import.meta.url))
const stateDir = process.env.XDG_STATE_HOME
  ? path.join(process.env.XDG_STATE_HOME, "opencode", "cyber-master")
  : path.join(process.env.HOME ?? "~", ".stealthcode/state/opencode/cyber-master")

const force = process.argv.includes("--force")
const result = syncState(path.join(pluginDir, "prompts"), stateDir, force)

console.log(`revision=${result.manifest.version}`)
console.log(`packets=${Object.keys(result.manifest.packets).length}`)
console.log(`changes=${result.changes.length}`)
console.log(`wrote=${result.wrote}`)
console.log(`manifest=${result.manifestPath}`)
console.log(`changelog=${result.changelogPath}`)
for (const line of result.changes) console.log(`  ${line}`)
