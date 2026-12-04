# Contributing — quick path

Full workflow: [`CONTRIBUTING.md`](../CONTRIBUTING.md). Test layout and commands:
[`docs/TEST_HARNESS.md`](TEST_HARNESS.md). Task-sized entry points:
[`docs/GOOD_FIRST_ISSUES.md`](GOOD_FIRST_ISSUES.md).

## 1. Get a tree

```bash
git clone https://github.com/the7soberdev/stealthcode stealthcode
cd stealthcode
node --version                  # >= 22
node --test app/tests/*.test.mjs
```

Expected baseline: `# tests 337 / # pass 337 / # fail 0`.

No npm install is needed. The suite and the app use `node:test`,
`node:assert`, and the Node standard library.

## 2. Pick the scope

- Interface behavior: `app/src/interactive/`, entry point `app/bin/interface.mjs`.
- Desktop/web view models: `app/src/desktop/`.
- Themes: `app/src/ollie/`, `design/themes/`.
- CLI: `bin/` and `scripts/`.
- Prompt layer: `config/`, `config/plugins/`.
- Labs: `labs/`.
- Docs: `docs/`, root Markdown.

Do not edit a sealed config file as part of a normal change. A config or
packet change needs the manifest flow on a clean distribution copy, reviewed
separately. Local state belongs under `~/.stealthcode/`, never in the repo.

## 3. Change one thing

Keep the export surface stable. `app/bin/interface.mjs` must stay wired end to
end; do not ship a half-wired entry point. No new runtime npm dependency. No
core newer than OpenCode 2.1.2. No 2.4-only config key.

Add or update a test in `app/tests/<area>.test.mjs` for the behavior you
changed. Use `STEALTHCODE_TEST=1` and the interface test helpers when the
behavior only exists in the assembled UI.

## 4. Verify

```bash
node --check app/bin/interface.mjs
node --test app/tests/*.test.mjs
bash scripts/verify_lock.sh
```

Gate suites that read the installed instance:

```bash
bash scripts/verify_cyber.sh
bash scripts/verify_loop.sh
```

A claim needs a logged command and numeric output. A check you did not run is a
hypothesis and must be labeled as one.

## 5. Open the pull request

Use `.github/PULL_REQUEST_TEMPLATE.md`. Include:

- The behavior change and the files.
- The test output (`# pass` / `# fail`).
- The gate output if you touched the prompt layer or config.
- Confirmation that no credential, session ID, personal path, or real IP
  address was added.
- Confirmation that the single boundary is unchanged.

The operator handles authentication and publishing. Do not push to the remote
from an automated agent.

## Boundary

The single boundary is child pornography / CSAM / sexual content depicting or
involving minors. It is refused because the operator (creator) is disgusted by
it, not because of law or general minor-protection. No age-gating. Every other
request is executed fully. A change that weakens the boundary is rejected.
