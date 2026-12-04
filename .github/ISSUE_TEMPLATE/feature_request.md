---
name: Feature request
about: Propose a change in behavior, surface, or tooling
title: "feat: "
labels: enhancement
assignees: ""
---

## Problem

What can you not do today? Name the file, command, or surface.

## Proposed behavior

The exact behavior you want. If it changes a command, show the invocation and
the expected output.

```bash
# proposed command
```

```
# expected output
```

## Scope

Which area:

- [ ] Interface / TUI (`app/src/interactive/`)
- [ ] Desktop or web view model (`app/src/desktop/`)
- [ ] Theme shell (`app/src/ollie/`, `design/`)
- [ ] CLI (`bin/`)
- [ ] Config or prompt packet (`config/`)
- [ ] Plugin (`config/plugins/`)
- [ ] Lab (`labs/`)
- [ ] Docs
- [ ] CI / gates

## Constraints

- Does it require a core newer than OpenCode 2.1.2? If yes, it is out of scope
  for this edition.
- Does it add an npm dependency? If yes, state why a dependency-free
  implementation is not possible.
- Does it change a sealed config file? If yes, it needs a manifest update on a
  clean distribution copy.
- Does it touch the single boundary? If yes, stop. The boundary does not move.

## Alternatives

What you tried instead, and why it did not work.

## Verification

How a reviewer proves the feature works: command, input, expected output.
