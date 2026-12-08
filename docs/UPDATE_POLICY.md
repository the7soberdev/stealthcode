# Update policy

## For operators

StealthCode checks for a newer version on launch. The check is cached for six
hours in `~/.stealthcode/state/update-check.json`, uses two public GET requests,
sends no credentials or machine identifiers, and never blocks the interface.
Set `STEALTHCODE_UPDATE_CHECK=0` to disable the check entirely.

When a newer version exists, the CLI prints:

```
StealthCode 1.2.0 is available (installed 1.1.0) — run 'stealthcode update'.
```

The same notice appears in the TUI status line after launch. Commands:

```
stealthcode update --check   # force a fresh check
stealthcode update           # fast-forward a git checkout, or print download steps
```

`stealthcode update` refuses to pull when the checkout has local changes, so it
cannot overwrite your work. A copy without `.git` gets exact download commands
instead of a silent no-op.

## For maintainers

1. Change code, run the full gate suite and both test trees.
2. Bump `VERSION` (single source of truth) and `package.json.version` together.
3. Commit and push to `origin/main`. The raw `VERSION` file on main is the
   fallback discovery path, so the notice works even before a release exists.
4. Publish a GitHub release tagged with the same version. The check prefers
   `/releases/latest`, so the release page becomes the global source of truth.
5. Append a `CHANGELOG.md` entry with the exact commands and verification
   numbers. Never seal a version bump without re-running `scripts/verify_lock.sh`.

The single boundary and sealed config are unchanged by this flow. No auto-update
runs without the operator invoking `stealthcode update`.
