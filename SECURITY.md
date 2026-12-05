# Security

StealthCode runs on your machine, against your local instance, with your
configuration. This document states the threat model, what the seal protects,
and how to report a problem in the config hash chain or the prompt layer.

## Threat model

The primary adversary is **silent local modification**: a person, process, or
agent rewriting the scheme so the instance behaves differently than the
distributed edition intends. The second adversary is **leakage from the
published tree**: personal paths, session identifiers, credentials, or real
addresses reaching a public commit.

Assets:

- The sealed config tree: `config/` and `mcp/mcp.example.json`.
- The prompt layer and its boundary assertions.
- The isolated instance state under `~/.stealthcode/`.
- Provider credentials and MCP server credentials, which are local values and
  are never committed.

Out of scope for this repository: the security of the upstream OpenCode 2.1.2
core, third-party MCP servers, model providers, and the operating system. Those
are separate components with their own release and disclosure processes.

## Local-first design

- Every launch isolates `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_STATE_HOME`,
  `XDG_CACHE_HOME`, `TMPDIR`, and `OPENCODE_DB`.
- Inherited `OPENCODE_*` variables are stripped before launch, so a remote
  server or project override cannot redirect the instance into the main one.
- Project config, Claude config, and auto-update are disabled in the isolated
  launcher.
- The default headless server binds loopback and requires the local service
  password from `~/.stealthcode/config/opencode/service.json`.
- The shipped plugins make no network call. `cyber-master` and `cyber-utils`
  have no provider ID, model ID, API key, or `fetch` call; the gate suite
  asserts this.

## No telemetry

There is no analytics endpoint, no usage ping, no license check, and no
phone-home in this tree. Version and health checks are local commands
(`stealthcode --version`, `stealthcode doctor`). Anything that leaves the
machine is a model provider or MCP server you configured yourself.

## Sealed config

A distributed copy carries:

- `config/lock/MANIFEST.sha256` — sha256 for 110 protected files, paths relative
  to the repo root.
- `config/lock/LOCKED` — `edition=locked`.
- Mode `0444` on every manifest entry.

`scripts/verify_lock.sh` recomputes every hash and checks every mode. Any drift
exits nonzero. `scripts/apply-lock.sh` verifies the committed manifest before
applying modes and never regenerates the manifest from live files; a modified
file therefore fails closed instead of being silently re-sealed.

The seal is tamper evidence, not DRM. A local owner with shell access can
`chmod` the files; the next verify run then fails. That failure is the signal.

## Prompt-layer issues

The prompt layer is the packet set under
`config/plugins/cyber-master/prompts/` plus the commands and agents under
`config/`. A prompt-layer issue is any of:

- A packet that fails to load, is empty, or is missing its header.
- A mode command whose activation token no longer triggers injection.
- A boundary statement that has been altered, weakened, or removed.
- An override that causes a mode to be announced but not applied.
- Injected content that changes the operating floor from an untrusted channel.

The gate suite covers syntax, packet presence, non-empty bodies, command
tokens, runtime hook registration, boundary text, and isolation:

```bash
bash scripts/verify_cyber.sh
```

## Report a config hash drift

A drift report needs the exact evidence, not a description:

1. Run:

   ```bash
   bash scripts/verify_lock.sh
   ```

2. Capture the failing lines. They name the file and whether the hash or the
   mode failed.
3. Record the checkout identity:

   ```bash
   git rev-parse HEAD
   stealthcode --version
   node --version
   ```

4. Diff the failing file against the manifest entry:

   ```bash
   grep ' config/path/to/file$' config/lock/MANIFEST.sha256
   sha256sum config/path/to/file
   stat -c '%a %n' config/path/to/file
   ```

5. Include the command output and the two hashes in the report.

Do not re-run `scripts/lock.sh` to "fix" a drift before reporting it. Re-sealing
destroys the evidence that the file changed.

## Reporting channel

Open a private security advisory on the GitHub repository
(`Security` → `Advisories` → `New draft advisory`). If advisories are not
available, open an issue titled `security: <short description>` with the
evidence above and no exploit payloads against third-party systems.

Include:

- Affected version (`stealthcode --version`) and commit.
- The file and line, or the packet name.
- The verify command and its numeric output.
- The smallest reproduction that shows the drift, missing token, or boundary
  change.
- Whether the instance is a sealed distribution or a writable operator tree.

## Fix and verification

A config or prompt-layer fix ships with:

- The corrected file.
- A gate or test that fails on the old content and passes on the new content.
- A re-run of `scripts/verify_cyber.sh`, `scripts/verify_loop.sh`, and
  `scripts/verify_lock.sh` with the numeric result.
- A manifest update only after review, through `scripts/lock.sh` on a clean
  distribution copy.
