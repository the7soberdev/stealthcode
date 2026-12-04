# Tests

The full suite ships with the community edition. It is dependency-free: it
uses only `node:test`, `node:assert`, and the Node standard library. There is
no npm install step and no external test runner.

```bash
node --test app/tests/*.test.mjs
```

Baseline on this tree: **337 tests / 337 pass / 0 fail**. The declared engine
floor is Node >= 22; the suite also runs on Node 18 because it uses only stable
`node:test` and `node:assert` APIs.

## Two test shapes

**Module tests** import the pure module directly:

```js
import { test } from "node:test"
import assert from "node:assert/strict"
import { parseUnifiedDiff } from "../src/interactive/diff-viewer.js"
```

**Interface tests** set `STEALTHCODE_TEST=1` before importing the entry point
so the real TUI does not take over the terminal:

```js
process.env.STEALTHCODE_TEST = "1"
const { resetInputForTests, feedInput, inputSnapshot } = await import("../bin/interface.mjs")
```

`app/tests/tools.test.mjs` covers the profile, plugin, and session CLIs by
spawning them against temporary state roots, so it never touches
`~/.stealthcode`.

## Layout

```
app/tests/*.test.mjs     one file per area; flat, no fixtures directory
app/bin/interface.mjs    entry point under test for assembled interface behavior
app/src/interactive/     widget tree, state, layout, stream, modals
app/src/desktop/         desktop/web view models
app/src/ollie/           Ollie theme shell and palettes
app/src/permissions/     permission model and edition guard
app/src/compat/          OpenCode 2.1.2 compat shim and feature flags
```

## Verification contract

A result is the command plus its numeric output. If you did not run the
command, label the claim as a hypothesis. Full details and per-file coverage
counts are in [`docs/TEST_HARNESS.md`](../docs/TEST_HARNESS.md).
