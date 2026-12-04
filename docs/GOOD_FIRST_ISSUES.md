# Good first issues

Ten scoped tasks, each with the files to touch and a definition of done. Pick
one, read the surrounding code, and keep the change inside the stated scope. If
a task turns out to need a sealed config edit, stop and open an issue instead;
sealed files go through the manifest flow on a clean distribution copy.

Run before and after:

```bash
node --test app/tests/*.test.mjs
bash scripts/verify_lock.sh
```

## 1. Add machine-readable doctor output

Files: `bin/stealthcode-doctor`

Add `--json` so CI and scripts can parse the health check. Emit one object with
`pass`, `fail`, `warn`, the check rows, and the resolved paths. Keep the current
human output as the default.

Done when: `bin/stealthcode-doctor --json | python3 -m json.tool` is valid and
the exit code still reflects hard failures.

## 2. Test the doctor exit contract

Files: `app/tests/doctor.test.mjs` (new), `bin/stealthcode-doctor`

Cover: Node below 22 fails, missing config fails, missing OpenCode binary warns
without failing, and a clean fixture exits 0. Use a temporary directory with a
minimal `opencode.json` and `service.json`; set `STEALTHCODE_ROOT`,
`STEALTHCODE_CONFIG`, and `STEALTHCODE_BIN` to the fixture.

Done when: the new file passes under the full glob and does not touch the real
`~/.stealthcode`.

## 3. Add ShellCheck to CI

Files: `.github/workflows/verify.yml`

Add a ShellCheck step over `scripts/*.sh`, `bin/stealthcode*`, `config/bin/*`,
and `config/restart.sh`. Start at `severity=error` so the job lands green, then
tighten in a follow-up.

Done when: the job runs on every push and reports the file list it checked.

## 4. Add a docs link checker

Files: `scripts/check-docs.mjs` (new), `.github/workflows/verify.yml`

Walk every tracked `.md`, extract relative links, and fail on a missing target.
Skip external URLs and anchors. Print the checked file count.

Done when: the checker passes on `main`, catches a deliberately broken relative
link, and the workflow runs it.

## 5. Add prerequisite checks to the CTF lab

Files: `labs/ctf-lab/check.sh` (new), `labs/ctf-lab/README.md`

Add a script that verifies `python3`, `gcc`, `gdb`, `tshark`, `base64`, `xxd`,
and `rev`, prints PASS/FAIL per tool, and exits nonzero if a challenge's stated
dependency is missing. Do not generate artifacts.

Done when: `bash labs/ctf-lab/check.sh` prints a numeric summary and the README
references it under Start.

## 6. Document the keybinds from source

Files: `docs/KEYBINDS.md` (new), `app/bin/interface.mjs`

Collect the real key handling from the interface source and document the
defaults: palette, session list, agent switch, sidebar, queued prompt, shell
mode, diff viewer, settings, quit. Name the handler location for each row so the
doc can be checked against code.

Done when: every row cites a source location and the doc does not list a
keybind the interface does not implement.

## 7. Add `--json` to the profile CLI

Files: `bin/stealthcode-profile`, `app/tests/tools.test.mjs`

Add `stealthcode profile list --json` and `stealthcode profile show --json`
that emit the same record the human output uses. Keep the human format
unchanged.

Done when: both outputs parse with `python3 -m json.tool` and the profile test
covers the JSON shape plus an inactive default.

## 8. Test plugin install and remove

Files: `app/tests/tools.test.mjs`

The current plugin test covers `list`, `enable`, `disable`, and `reset`. Add a
temporary fixture plugin directory, install it with `--name`, assert it is in
the overlay and copied under the state root, then remove it with `--purge` and
assert both the entry and the files are gone.

Done when: the test creates and deletes only paths under its temporary
`STEALTHCODE_ROOT`.

## 9. Add a session-list smoke test

Files: `app/tests/tools.test.mjs`

Build a temporary database with two sessions and assert `session list` prints
both ids, the message counts, and the `2 sessions` summary. Add a `--json`
assertion on the same fixture.

Done when: the test passes under the full glob and leaves the real
`~/.stealthcode/data/opencode/stealthcode.db` untouched.

## 10. Write a Linux install smoke test

Files: `scripts/smoke-install.sh` (new), `.github/workflows/verify.yml`

Install into a temporary `HOME` and `STEALTHCODE_ROOT`, assert the wrapper in
`$HOME/.local/bin/stealthcode` resolves to the checkout, run
`stealthcode --version`, and uninstall the wrapper afterwards. Do not start the
service or write outside the temporary roots.

Done when: `bash scripts/smoke-install.sh` prints a PASS/FAIL summary and exits
nonzero on a broken wrapper.
