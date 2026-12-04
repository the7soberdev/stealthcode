## What changed

One paragraph. Name the behavior, the file, and the user-visible effect.

## Why

The defect or gap this closes. Link the issue if there is one.

## Scope

- [ ] Interface / TUI (`app/src/interactive/`)
- [ ] Desktop or web view model (`app/src/desktop/`)
- [ ] Theme shell (`app/src/ollie/`, `design/`)
- [ ] CLI (`bin/`)
- [ ] Config or prompt packet (`config/`)
- [ ] Plugin (`config/plugins/`)
- [ ] Lab (`labs/`)
- [ ] Docs
- [ ] CI / gates

## Verification

Paste the commands and the numeric output. A claim without a command and a
number is a hypothesis.

```bash
node --test app/tests/*.test.mjs
```

```
# tests ... / # pass ... / # fail ...
```

```bash
bash scripts/verify_cyber.sh
bash scripts/verify_loop.sh
bash scripts/verify_lock.sh
```

```
# observed output
```

## Checks

- [ ] Tests added or updated for the changed behavior.
- [ ] No new npm dependency.
- [ ] No core version above 2.1.2 required.
- [ ] No 2.4-only config key written.
- [ ] No credential, session ID, personal path, or real IP address added.
- [ ] Sealed config files changed only through the approved manifest flow.
- [ ] The single boundary is unchanged.
- [ ] Docs updated when behavior or commands changed.

## Notes for the reviewer

Known limitations, follow-up work, or a decision you want reviewed.
