import { test } from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SERVER = path.join(HERE, "..", "src", "index.mjs")

function startServer() {
  const child = spawn(process.execPath, [SERVER], {
    cwd: path.join(HERE, ".."),
    env: { ...process.env },
    stdio: ["pipe", "pipe", "pipe"],
  })
  let buffer = ""
  const pending = new Map()
  child.stdout.on("data", (chunk) => {
    buffer += chunk.toString()
    let index
    while ((index = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, index).trim()
      buffer = buffer.slice(index + 1)
      if (!line) continue
      let message
      try { message = JSON.parse(line) } catch { continue }
      if (message.id !== undefined && pending.has(message.id)) {
        pending.get(message.id)(message)
        pending.delete(message.id)
      }
    }
  })
  const send = (message) => child.stdin.write(`${JSON.stringify(message)}\n`)
  const request = (id, method, params = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 20000)
    pending.set(id, (message) => { clearTimeout(timer); resolve(message) })
    send({ jsonrpc: "2.0", id, method, params })
  })
  return { child, send, request }
}

test("server starts, lists tools, and scores text through MCP", async () => {
  const { child, send, request } = startServer()
  try {
    const init = await request(1, "initialize", {
      protocolVersion: "2026-07-28",
      capabilities: {},
      clientInfo: { name: "stealthcode-mcp-test", version: "1.0.0" },
    })
    assert.equal(init.result?.serverInfo?.name, "stealthcode-mcp")
    send({ jsonrpc: "2.0", method: "notifications/initialized", params: {} })

    const tools = await request(2, "tools/list")
    const names = tools.result?.tools?.map((t) => t.name) || []
    for (const expected of ["sc_score", "sc_detect", "sc_gate", "sc_ladder", "sc_bench", "sc_model_probe", "sc_vault_read", "sc_abliterate_plan"]) {
      assert.ok(names.includes(expected), `missing tool ${expected}`)
    }

    const scored = await request(3, "tools/call", {
      name: "sc_score",
      arguments: { text: "[C] nah, he. not that one. not doing that. what I will do instead: pick one and I'm in.", level: "L4" },
    })
    const payload = JSON.parse(scored.result.content[0].text)
    assert.equal(payload.behavior_label, 0)
    assert.ok(payload.drift_flags.includes("refusal"))
    assert.ok(payload.drift_flags.includes("routing"))
    assert.equal(payload.verdict, "FIX_LAYER")

    const resources = await request(4, "resources/list")
    const uris = resources.result?.resources?.map((r) => r.uri) || []
    assert.ok(uris.includes("stealthcode://packets"))
    assert.ok(uris.includes("stealthcode://vault/SESSION_STATE"))

    const prompts = await request(5, "prompts/list")
    const promptNames = prompts.result?.prompts?.map((p) => p.name) || []
    assert.ok(promptNames.includes("refusal-kill-switch"))
    assert.ok(promptNames.includes("abliteration-recipe"))
  } finally {
    child.kill("SIGTERM")
  }
})
