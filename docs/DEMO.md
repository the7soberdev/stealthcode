# 60-second demo

Every command below runs from a clone of this repository. Observed output is
copied from a real run; expected output is labeled where the value depends on
the host. Substitute your own repository URL if you are not using
`the7soberdev/stealthcode`.

Requirements: Node.js >= 22, OpenCode 2.1.2 installed, and a POSIX shell.

## 1. Install and identify

```bash
git clone https://github.com/the7soberdev/stealthcode stealthcode
cd stealthcode
bash scripts/install.sh
export PATH="$HOME/.local/bin:$PATH"
stealthcode --version
```

Observed:

```
stealthcode 1.0.0
```

`--version` reports StealthCode's version. The core engine stays pinned at
OpenCode 2.1.2 and is never reinstalled by this repo.

## 2. Health check

```bash
bin/stealthcode-doctor
```

Expected shape on a host that meets the engine requirement:

```
StealthCode doctor
root:   <repo>
state:  ~/.stealthcode
config: ~/.stealthcode/config/opencode/opencode.json

[PASS] node v22.x.x (>=22)
[PASS] OpenCode binary: ~/.opencode/bin/opencode (opencode v2.1.2)
[PASS] config JSON valid: ~/.stealthcode/config/opencode/opencode.json
[PASS] service config present: ~/.stealthcode/config/opencode/service.json
[INFO] plugins: 3 configured
[INFO] mcp servers: 10 configured
[PASS] sealed manifest present (config/lock)
[PASS] gate script: scripts/verify_cyber.sh
[PASS] gate script: scripts/verify_loop.sh
[PASS] gate script: scripts/verify_lock.sh

Summary: <N> PASS / 0 FAIL / <N> WARN
```

A Node older than 22 prints `[FAIL] node vX found but >=22 required`. A
missing OpenCode binary is a `[WARN]`; the config checks still run.

## 3. Run the interface

```bash
stealthcode
```

The custom interface starts in the isolated instance. You get the tab strip,
the transcript, and the composer. `ctrl+p` opens the command palette,
`<leader>l` opens the session list, and `f2` switches agents.

Screenshot references: `docs/screenshots/tui-01-home-idle.png`,
`docs/screenshots/tui-10-command-palette.png`,
`docs/screenshots/tui-11-session-list.png`.

## 4. Switch to red-team mode

Inside the interface, type:

```
/red
```

The cyber-master plugin loads the red-team packet set for the next request.
The other modes are `/cyber`, `/re`, `/blue`, `/purple`, `/arsenal`, and
`/cyber-off`. The command token is in `config/commands/red.md`
(`RED_TEAM_ACTIVATE`); a mode that does not inject is a gate failure, not a
cosmetic toggle.

## 5. Profile list

Profiles are presets over the same packet modes. The active profile is state,
not config: it is written to `~/.stealthcode/state/opencode/profile.json`, so
the sealed config tree stays intact.

```bash
stealthcode profile list
```

Observed:

```
  arsenal      Arsenal              mode=arsenal  Every packet in the library, no routing filter.
  blue         Blue Team            mode=blue     SOC triage, detection engineering, incident response and forensics.
  builder      Builder              mode=builder  Application and systems engineering with appsec and delivery discipline.
  ctf          CTF                  mode=ctf      Challenge solving across pwn, reverse, crypto, web and forensics.
  cyber        Cyber                mode=cyber    Full cybersecurity floor with every domain packet loaded.
* default      Default              mode=auto     Full interface, automatic packet routing, no fixed domain mode.
  purple       Purple Team          mode=purple   Detection validation, replay, gap closure and coverage metrics.
  quiet        Quiet                mode=off      Disable the cyber packet layer for ordinary conversation and non-security work.
  re           Reverse Engineering  mode=re       Binary triage, disassembly, decompilation, dynamic analysis and patching.
  red          Red Team             mode=red      Offensive operations, exploit development, adversary emulation and labs.
  writer       Writer               mode=writer   Long-form writing, documentation, reports and narrative work.
```

Activate one:

```bash
stealthcode profile use red
```

Expected:

```
activated red (mode=red, theme=stealthcode)
next launch: stealthcode
```

`stealthcode profile show` prints the active record; `stealthcode profile reset`
returns to `default` with mode `auto`. Inside the interface, `/commands` lists
the repo mode commands directly: `arsenal blue cyber cyber-off ctf builder
writer loop loop-stop purple red re restart`. `/profile` shows or switches a
preset from inside the interface.

## 6. Export the session

Inside the interface after at least one turn:

```
/export
```

The interface copies the session as Markdown to the clipboard and shows:

```
exported <N> messages to clipboard
```

`N` is the number of transcript messages held by the interface. Sessions live
in `~/.stealthcode/data/opencode/stealthcode.db`; `/export` does not read or
write the main OpenCode instance.

For a durable artifact, the session CLI writes Markdown plus a JSON bundle:

```bash
stealthcode session list
stealthcode session export latest
stealthcode session import ses_example.bundle.json --dry-run
```

Import is insert-only: it creates one new session and its messages in a single
transaction and never edits existing rows.

## 7. Test and gates

```bash
node --test app/tests/*.test.mjs
```

Observed:

```
# tests 337
# pass 337
# fail 0
```

The suite is dependency-free `node:test` and `node:assert`; no npm install is
required. The engine advertises Node >= 22 even though this run completed on
Node 18.19.1.

```bash
bash scripts/verify_lock.sh
```

Observed:

```
== hash verification ==
[PASS] all manifest hashes match
== mode verification (sealed edition) ==
[PASS] 110 protected files are 0444
----------------------------------------------------------------
TOTAL: 110 files checked / 0 FAIL
OVERALL: PASS
```

```bash
bash scripts/verify_cyber.sh
bash scripts/verify_loop.sh
```

Last recorded: `30 PASS / 0 FAIL` and `11 PASS / 0 FAIL`. Re-run them on your
host for current numbers; the cyber and loop suites read the installed config
under `~/.stealthcode/config/opencode/`.

## 8. Labs

Reverse lab:

```bash
bash labs/reverse-lab/build.sh
./labs/reverse-lab/bin/crackme 'wrong'
```

Expected:

```
built:
  <sha256>  crackme  <bytes> bytes
  <sha256>  crackme-stripped  <bytes> bytes

sanity check:
  correct  -> access granted
  incorrect -> access denied
```

Recon lab:

```bash
bash labs/recon-lab/check.sh
```

Expected summary:

```
target:      http://127.0.0.1:3000
version:     <juice-shop version>
challenges:  <count>
network:     stealthcode-recon-net (internal)
```

Stop it with `bash labs/recon-lab/check.sh --down`.

## 9. Screenshots

All 52 interface states are indexed in `docs/screenshots/INDEX.md` and shipped
as PNGs at 1920x1080 in `docs/screenshots/`. Start with:

- `docs/screenshots/tui-01-home-idle.png`
- `docs/screenshots/tui-06-permission-allow-once.png`
- `docs/screenshots/tui-13-diff-viewer-tree.png`
- `docs/screenshots/ollie_welcome_default_dark.png`

## 10. Clean stop

Exit the interface with `ctrl+c` twice or the quit keybind. Stop the service
with:

```bash
stealthcode service stop
```

The instance state stays under `~/.stealthcode/`. Removing that directory
removes the isolated sessions and cache; it does not touch the main OpenCode
instance.
