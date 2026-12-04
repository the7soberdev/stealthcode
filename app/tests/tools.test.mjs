import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const PY = process.env.PYTHON || "python3"

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 30_000,
    ...options,
    env: { ...process.env, ...(options.env || {}) },
  })
  if (result.error) throw result.error
  return result
}

function tempRoot(label) {
  return mkdtempSync(path.join(tmpdir(), `sc-${label}-`))
}

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex")
}

test("profile CLI lists, activates, reports, and resets without touching config", () => {
  const state = tempRoot("profile")
  const config = path.join(ROOT, "config", "opencode.json")
  const before = sha256(config)
  const env = { STEALTHCODE_ROOT: state }

  const listed = run("bash", ["bin/stealthcode-profile", "list"], { env })
  assert.equal(listed.status, 0, listed.stderr)
  assert.match(listed.stdout, /\* default\s+Default\s+mode=auto/)
  assert.match(listed.stdout, /\bred\s+Red Team\s+mode=red/)
  assert.match(listed.stdout, /\bctf\s+CTF\s+mode=ctf/)

  const used = run("bash", ["bin/stealthcode-profile", "use", "red"], { env })
  assert.equal(used.status, 0, used.stderr)
  assert.match(used.stdout, /activated red \(mode=red, theme=stealthcode\)/)
  assert.equal(run("bash", ["bin/stealthcode-profile", "mode"], { env }).stdout.trim(), "red")

  const shown = run("bash", ["bin/stealthcode-profile", "show"], { env })
  assert.equal(shown.status, 0, shown.stderr)
  assert.match(shown.stdout, /profile:\s+red/)
  assert.match(shown.stdout, /mode:\s+red/)

  const reset = run("bash", ["bin/stealthcode-profile", "reset"], { env })
  assert.equal(reset.status, 0, reset.stderr)
  assert.equal(run("bash", ["bin/stealthcode-profile", "mode"], { env }).stdout.trim(), "auto")

  const unknown = run("bash", ["bin/stealthcode-profile", "use", "no-such-profile"], { env })
  assert.notEqual(unknown.status, 0)
  assert.match(unknown.stderr, /unknown profile/)

  assert.equal(sha256(config), before, "profile state must not modify the sealed config")

  rmSync(state, { recursive: true, force: true })
})

test("plugin manager writes only the local overlay and reset restores the base", () => {
  const state = tempRoot("plugin")
  const base = path.join(ROOT, "config", "opencode.json")
  const before = sha256(base)
  const local = path.join(state, "config", "opencode", "opencode.local.json")
  const env = { STEALTHCODE_ROOT: state, STEALTHCODE_OPENCODE_CONFIG: base }

  const listed = run(PY, ["bin/stealthcode-plugin", "list"], { env })
  assert.equal(listed.status, 0, listed.stderr)
  assert.match(listed.stdout, /cyber-master/)
  assert.match(listed.stdout, /overlay: inactive/)

  const disabled = run(PY, ["bin/stealthcode-plugin", "disable", "cyber-utils"], { env })
  assert.equal(disabled.status, 0, disabled.stderr)
  assert.ok(existsSync(local))
  const three = JSON.parse(readFileSync(local, "utf8"))
  assert.equal(three.plugins.length, 2)
  assert.equal(three.plugins.some((entry) => JSON.stringify(entry).includes("cyber-utils")), false)

  const enabled = run(PY, ["bin/stealthcode-plugin", "enable", "cyber-utils"], { env })
  assert.equal(enabled.status, 0, enabled.stderr)
  const four = JSON.parse(readFileSync(local, "utf8"))
  assert.equal(four.plugins.length, 3)
  assert.equal(four.plugins.some((entry) => JSON.stringify(entry).includes("cyber-utils")), true)

  const reset = run(PY, ["bin/stealthcode-plugin", "reset"], { env })
  assert.equal(reset.status, 0, reset.stderr)
  assert.equal(existsSync(local), false)
  assert.equal(sha256(base), before, "plugin manager must not modify the sealed base")

  rmSync(state, { recursive: true, force: true })
})

test("session export and import round-trip through a temporary database", () => {
  const state = tempRoot("session")
  const db = path.join(state, "stealthcode.db")
  const out = path.join(state, "export")
  mkdirSync(out, { recursive: true })
  const setup = `
import json, sqlite3, sys
db = sys.argv[1]
con = sqlite3.connect(db)
con.executescript("""
CREATE TABLE session_v2 (
  id text PRIMARY KEY, project_id text NOT NULL, workspace_id text, parent_id text,
  fork_session_id text, fork_boundary text, slug text NOT NULL, directory text NOT NULL,
  path text, title text, version text NOT NULL, share_url text, summary_additions integer,
  summary_deletions integer, summary_files integer, summary_diffs text, metadata text,
  cost real DEFAULT 0 NOT NULL, tokens_input integer DEFAULT 0 NOT NULL,
  tokens_output integer DEFAULT 0 NOT NULL, tokens_reasoning integer DEFAULT 0 NOT NULL,
  tokens_cache_read integer DEFAULT 0 NOT NULL, tokens_cache_write integer DEFAULT 0 NOT NULL,
  revert text, permission text, agent text, model text, time_created integer NOT NULL,
  time_updated integer NOT NULL, time_idle integer, time_viewed integer, idle_outcome text,
  time_compacting integer, time_archived integer, time_suspended integer,
  resume_attempts integer DEFAULT 0 NOT NULL
);
CREATE TABLE session_message (
  id text PRIMARY KEY, session_id text NOT NULL, type text NOT NULL,
  seq integer NOT NULL, time_created integer NOT NULL, time_updated integer NOT NULL,
  data text NOT NULL
);
""")
con.execute("INSERT INTO session_v2 (id, project_id, slug, directory, title, version, time_created, time_updated) VALUES (?,?,?,?,?,?,?,?)",
            ("ses_fixture", "proj", "fixture", "/tmp/fixture", "Fixture Session", "2.1.2", 1700000000000, 1700000002000))
for seq, (kind, text) in enumerate([("user", "hello"), ("assistant", "hi"), ("user", "again")]):
    con.execute("INSERT INTO session_message (id, session_id, type, seq, time_created, time_updated, data) VALUES (?,?,?,?,?,?,?)",
                (f"msg_{seq}", "ses_fixture", kind, seq, 1700000000000 + seq * 1000,
                 1700000000000 + seq * 1000, json.dumps({"text": text})))
con.commit()
`
  const created = run(PY, ["-c", setup, db])
  assert.equal(created.status, 0, created.stderr)

  const exported = run(PY, ["bin/stealthcode-session", "export", "ses_fixture", "--db", db, "--format", "json", "--out", out])
  assert.equal(exported.status, 0, exported.stderr)
  assert.match(exported.stdout, /exported ses_fixture \(3 messages\)/)
  const bundlePath = path.join(out, "ses_fixture.bundle.json")
  assert.ok(existsSync(bundlePath))
  const bundle = JSON.parse(readFileSync(bundlePath, "utf8"))
  assert.equal(bundle.format, "stealthcode-session-bundle")
  assert.equal(bundle.messages.length, 3)
  assert.equal(bundle.messages[0].data.text, "hello")

  const dry = run(PY, ["bin/stealthcode-session", "import", bundlePath, "--db", db, "--dry-run"])
  assert.equal(dry.status, 0, dry.stderr)
  assert.match(dry.stdout, /"messages": 3/)
  assert.match(dry.stdout, /dry run: no rows written/)

  const imported = run(PY, ["bin/stealthcode-session", "import", bundlePath, "--db", db])
  assert.equal(imported.status, 0, imported.stderr)
  assert.match(imported.stdout, /imported 3 messages into ses_/)

  const inspect = `
import sqlite3, sys
con = sqlite3.connect(sys.argv[1])
rows = con.execute("SELECT id, title FROM session_v2 ORDER BY time_created").fetchall()
new = [r for r in rows if r[0] != "ses_fixture"]
assert len(rows) == 2, rows
assert len(new) == 1, rows
assert new[0][1].endswith("(imported)"), new[0]
count = con.execute("SELECT COUNT(*) FROM session_message WHERE session_id = ?", (new[0][0],)).fetchone()[0]
assert count == 3, count
print(f"{len(rows)} sessions / {count} imported messages / original intact")
`
  const verified = run(PY, ["-c", inspect, db])
  assert.equal(verified.status, 0, verified.stderr)
  assert.match(verified.stdout, /2 sessions \/ 3 imported messages \/ original intact/)

  rmSync(state, { recursive: true, force: true })
})
