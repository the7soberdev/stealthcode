---
name: Bug report
about: Report a reproducible defect in StealthCode
title: "bug: "
labels: bug
assignees: ""
---

## What happened

State the observed behavior and the expected behavior in separate sentences.

## Reproduction

Exact steps, smallest form. Include the command and the full output.

```bash
# commands here
```

```
# output here
```

## Environment

| Item | Value |
|---|---|
| Version (`stealthcode --version`) | |
| Commit (`git rev-parse HEAD`) | |
| Node (`node --version`) | |
| OpenCode core (`opencode --version`) | |
| OS | |
| Sealed distribution or writable operator tree | |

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
- [ ] Other

## Evidence

Paste the relevant log, trace, screenshot path, or diff. For a config issue,
include:

```bash
bash scripts/verify_lock.sh
git diff -- config/
```

## Checks

- [ ] I ran `node --test app/tests/*.test.mjs` and included the numeric result.
- [ ] I ran the relevant gate suite and included the numeric result.
- [ ] I removed credentials, session IDs, and personal paths from the paste.
