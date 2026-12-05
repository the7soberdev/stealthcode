# Test harness

The test suite is dependency-free. It uses `node:test` and `node:assert` only;
there is no npm install step and no external test runner.

## Run

From the repository root:

```bash
node --test app/tests/*.test.mjs
```

Observed on 2026-12-04 (Node v18.19.1):

```
# tests 337
# pass 337
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

A single file:

```bash
node --test app/tests/stream.test.mjs
```

The declared engine floor is Node >= 22 (`package.json` `engines`). The suite
also runs on Node 18 because it uses only stable `node:test` and
`node:assert` APIs; `cli.test.mjs` notes the Node 18 fallback for
`import.meta.dirname`.

## Layout

```
app/tests/*.test.mjs     one file per area; flat, no fixtures directory
app/bin/interface.mjs    the entry point under test for interface behavior
app/src/interactive/     widget tree, state, layout, stream, modals
app/src/desktop/         desktop/web view models
app/src/ollie/           Ollie theme shell and palettes
app/src/permissions/     permission model and edition guard
app/src/compat/          OpenCode 2.1.2 compat shim and feature flags
app/tests/README.md      short note on the directory
```

Interface-level tests set `process.env.STEALTHCODE_TEST = "1"` before importing
`app/bin/interface.mjs`. That flag keeps the real TUI from taking over the
terminal and exposes the pure test helpers:

```js
process.env.STEALTHCODE_TEST = "1"
const {
  resetInputForTests, feedInput, inputSnapshot, renderFrameForTests,
  injectPermissionForTests, injectQuestionForTests,
} = await import("../bin/interface.mjs")
```

Module-level tests import the pure module directly and do not touch the
interface process.

## Coverage by file

Counts are `test(...)` declarations per file; the total is 337.

| File | Tests | Area |
|---|---:|---|
| `ask-mode.test.mjs` | 2 | Permission mode and agent mode registry, filtering, `applyMode` |
| `cli.test.mjs` | 7 | `bin/stealthcode` flags, version, help, exit behavior |
| `composer-modes.test.mjs` | 3 | `@file` mention parsing, filtering, insertion |
| `desktop.test.mjs` | 16 | Desktop/web view models, stubs, feature flags |
| `dialogs.test.mjs` | 4 | Permission and question dialogs, stream event classification |
| `diff-viewer.test.mjs` | 2 | Unified diff parsing |
| `input-fixes.test.mjs` | 4 | Typing, paste, MCP add-server parse and merge |
| `interactive.test.mjs` | 133 | Broad interactive UI behavior: layout, composer, transcript, keys |
| `leader-actions.test.mjs` | 3 | `ctrl+x` leader actions, sidebar, queue |
| `message-menus.test.mjs` | 4 | Queued prompts, steer/edit/delete menu |
| `messages.test.mjs` | 5 | Message text extraction and seed entries |
| `modals.test.mjs` | 4 | Session rows, agent cycling |
| `notifications.test.mjs` | 2 | Notification add, cap, dismiss, expire, render |
| `ollie.test.mjs` | 19 | Ollie theme shell, palettes, welcome and chat surfaces |
| `permissions.test.mjs` | 20 | Permission model and edition guard |
| `platform.test.mjs` | 2 | `homeDir`, `stateRoot`, `hostPath`, no hardcoded home |
| `settings.test.mjs` | 3 | Settings sections, slash command registry, palette actions |
| `shim.test.mjs` | 20 | OpenCode 2.1.2 compat shim, abort and compaction events |
| `stream.test.mjs` | 18 | SSE client, event envelope shapes, reconnect behavior |
| `theme-modal.test.mjs` | 4 | Theme registry, resolution, next-theme, render |
| `tools.test.mjs` | 3 | Profile CLI, plugin overlay isolation, session export/import round-trip |
| `tui-clone.test.mjs` | 11 | TUI clone model and rendering |
| `tui.test.mjs` | 24 | TUI screen model: tabs, transcript, composer, footer |
| `turbo.test.mjs` | 13 | Turbo/slim mode reducer, confirmation, status tile |
| `ux-fixes.test.mjs` | 11 | Layout, widget, and stream regression guards |

## Add a test

1. Pick the area. If the behavior lives in a pure module, test the module.
   If it only exists in the assembled interface, test through
   `app/bin/interface.mjs`.
2. Create `app/tests/<area>.test.mjs` with `node:test` and
   `node:assert/strict`.
3. Import the module or set `STEALTHCODE_TEST=1` and dynamically import the
   interface.
4. Reset shared state between tests (`resetInputForTests()` for the interface).
5. Assert observable output: returned value, `inputSnapshot()`, or
   `renderFrameForTests()`. Do not assert on internal object identity.
6. Add the file to the glob run. The command already covers
   `app/tests/*.test.mjs`; no registry edit is needed.

Minimal module test:

```js
import { test } from "node:test"
import assert from "node:assert/strict"
import { parseUnifiedDiff } from "../src/interactive/diff-viewer.js"

test("parses a single-file unified diff", () => {
  const files = parseUnifiedDiff("--- a/x\n+++ b/x\n@@ -1 +1 @@\n-old\n+new\n")
  assert.equal(files.length, 1)
  assert.equal(files[0].file, "x")
})
```

Minimal interface test:

```js
import { test } from "node:test"
import assert from "node:assert/strict"

process.env.STEALTHCODE_TEST = "1"
const { resetInputForTests, feedInput, inputSnapshot } = await import("../bin/interface.mjs")

test("typing reaches the composer", () => {
  resetInputForTests()
  feedInput("hello")
  assert.equal(inputSnapshot().composer, "hello")
})
```

## Gates

```bash
bash scripts/verify_cyber.sh     # target: 30 PASS / 0 FAIL
bash scripts/verify_loop.sh      # target: 11 PASS / 0 FAIL
bash scripts/verify_lock.sh      # target: 110 files / 0 FAIL
npm --prefix mcp/stealthcode-mcp ci
node --test mcp/stealthcode-mcp/test/*.test.mjs   # target: 6/6
npm run verify                   # all three in sequence
```

What each covers:

- `verify_cyber.sh` — plugin syntax, packet presence and non-empty bodies,
  command activation tokens, service discovery, runtime hook registration,
  boundary text, and plugin isolation. Reads the installed config under
  `~/.stealthcode/config/opencode/`.
- `verify_loop.sh` — autonomous-loop plugin syntax, command presence, hook
  registration, state isolation, and log behavior. Reads the installed config
  and the running service. `--fix` performs one service restart if discovery is
  stale; the default run is read-only.
- `verify_lock.sh` — recomputes every sha256 in `config/lock/MANIFEST.sha256`
  and checks mode `0444` when `config/lock/LOCKED` exists. Runs entirely on the
  repository tree.

## CI

`.github/workflows/verify.yml` runs on every push and pull request:

- Node >= 22 check.
- Base pin assertion: `_basePin == opencode@2.1.2`, no external dependencies.
- Shell syntax across `scripts/`.
- JSON validity across the tree.
- Plugin, command, agent, and MCP inventory counts plus boundary text.
- Secret scan over `config/` and `mcp/`.
- Config lock gate.
- UI stub syntax (`node --check` over `app/src` and `app/bin`).
- Screenshot fixture count (52 HTML pages; PNG count is non-blocking).

The application test command is not currently a CI step. Run it locally with
`node --test app/tests/*.test.mjs`; wiring it into the workflow is tracked in
`docs/GOOD_FIRST_ISSUES.md`.

The `live-gates` job runs the cyber and loop suites only when
`vars.STEALTHCODE_LIVE_RUNNER == 'true'`, because those suites need the
installed instance and a self-hosted runner.

## Reporting rule

A test result is the command plus its numeric output. If you did not run the
command, label the claim as a hypothesis. Do not write "all tests pass" from a
partial run.
