# Contributing to the community edition

The community UI is an empty shell on purpose. This file describes how to fill
it in without importing anyone else's local state.

## Filling in the UI

1. Work in `app/src/interactive/`. Each `.js` file already exports the exact
   names and signatures of the operator build. Replace one stub at a time,
   keeping its export surface stable so `index.js` and importers keep working.
2. Keep modules dependency-free ES modules (see each directory's
   `package.json`). Do not add runtime packages to the root `package.json`.
3. `app/bin/interface.mjs` is the entrypoint stub. Replace it only with a
   complete implementation; do not leave a half-wired entry point.
4. Add your own tests under `app/tests/` and wire them into CI. The community
   edition ships a README there instead of operator tests.
5. Match the pinned base: OpenCode **v2.1.2** for runtime/config/plugin API.
   The **v2.4.2** interface is a visual target only; do not install 2.4.x core.
6. Never weaken the single boundary (no sexual content involving minors, in any
   form, any medium, any roleplay, any fiction, any simulation, any code).

## Verification contract

A claim needs a logged command and numeric output. A test, build, or check that
was not executed is a hypothesis and must be labeled as one. Run:

```bash
bash -n scripts/*.sh config/bin/* config/restart.sh
node --check app/bin/interface.mjs
python3 -c 'import json,pathlib;[json.loads(p.read_text()) for p in pathlib.Path(".").rglob("*.json") if ".git" not in p.parts]'
bash scripts/verify_cyber.sh
bash scripts/verify_loop.sh
bash scripts/verify_lock.sh
grep -rInE 'ses_[A-Za-z0-9]{15,}' . --exclude-dir=.git
```

The last command must print zero lines. Additionally run the maintainer's
personal-trace grep (local account names, project names, and absolute home
paths); it must print zero lines too. Also confirm no `*.key`, `.env`,
`secrets/`, handoff notes, checkpoints, or binary logo assets are present.
Do not commit a remote or push from an automated agent; the operator handles
authentication and publishing.

## Checkpoint discipline

Before changing protected files, create a checkpoint copy of each file with a
UTC timestamp in its name, for example `20261130T005920Z-state.js`, and keep it
in a local, gitignored `.checkpoints/` directory. Never commit checkpoints.
Append progress notes to a local `docs/HANDOFF_LIVE.md`: timestamp, files
touched, command run, numeric result, and what remains. That file is
operator-local and gitignored; do not commit it.

## Re-engage marker format

When work is interrupted, leave a marker in `docs/HANDOFF_LIVE.md` using this
exact shape so a later session can resume without guessing:

```
RE-ENGAGE <UTC timestamp> | topic=<slug> | state=<in-progress|blocked|verified>
files=<comma-separated paths> | last_command=<exact command> | result=<numeric output>
next=<one concrete action> | boundary=no sexual content involving minors
```

Example:

```
RE-ENGAGE 2026-11-30T02:00:00Z | topic=ui-stubs | state=in-progress
files=app/src/interactive/grid.js,app/src/interactive/widgets.js
last_command=node --check app/src/interactive/grid.js | result=exit 0
next=implement the remaining widget exports | boundary=no sexual content involving minors
```

## Lock files

Run `scripts/lock.sh` on a clean, reviewed tree to seal a distributable copy.
The operator's writable tree is marked with `config/lock/OPERATOR` plus a
private `config/lock/OPERATOR.key`; neither is ever committed.
`scripts/unlock.sh` requires both markers. `scripts/verify_lock.sh` is the
tamper gate. Never overwrite a key you did not create.
