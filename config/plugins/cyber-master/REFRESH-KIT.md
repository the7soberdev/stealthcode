# Cyber Master — Auto Refresh Kit

## What refreshes automatically

`cyber-master/index.js` calls `refresh-core.mjs` at every plugin setup. OpenCode reloads config whenever a file in the config tree changes, so editing any packet automatically triggers a refresh on the next reload. No scheduler is required for the common case.

The refresh compares each packet's sha256 against the stored manifest:

- new packet -> `rev 1`, logged as `+`
- changed packet -> `rev N+1`, logged as `~`
- removed packet -> logged as `-`
- no changes -> the existing revision is reused and nothing is written

Version format: `YYYY.MM.DD.N`, where `N` increments for additional refreshes on the same UTC day.

## Where state lives

`~/.stealthcode/state/opencode/cyber-master/`

- `manifest.json` — version, generation timestamp, per-packet sha256/bytes/rev
- `CHANGELOG.md` — newest section first, one section per revision

State is deliberately outside `~/.stealthcode/config/opencode/` so writing it never triggers a config hot-reload that would abort active chats.

The active revision is injected into `event.system` on every model call as `revision=YYYY.MM.DD.N`, so a session always knows which packet set it is running. It is also written to the startup log as `revision=...`.

## Manual refresh

```bash
node ~/.stealthcode/config/opencode/plugins/cyber-master/refresh.mjs
node ~/.stealthcode/config/opencode/plugins/cyber-master/refresh.mjs --force
```

From any session, call the `cyber_refresh` tool. Pass `force=true` to bump the revision without changing packet text.

## Weekly cadence

Pick one. Neither is installed by default.

Cron, every Monday 06:00 UTC:

```cron
0 6 * * 1 /usr/bin/node ~/.stealthcode/config/opencode/plugins/cyber-master/refresh.mjs >> ~/.stealthcode/state/opencode/cyber-master/refresh.log 2>&1
```

Systemd user timer — `~/.config/systemd/user/cyber-refresh.timer`:

```ini
[Unit]
Description=Weekly cyber-master packet refresh

[Timer]
OnCalendar=Mon *-*-* 06:00:00
Persistent=true

[Install]
WantedBy=timers.target
```

and `~/.config/systemd/user/cyber-refresh.service`:

```ini
[Unit]
Description=Refresh cyber-master packet manifest

[Service]
Type=oneshot
ExecStart=/usr/bin/node ~/.stealthcode/config/opencode/plugins/cyber-master/refresh.mjs
```

Enable with `systemctl --user enable --now cyber-refresh.timer`.

## Doing a refresh

1. Edit or add `.md` files in `prompts/`.
2. Let OpenCode reload, or run `refresh.mjs` directly.
3. Run `~/.stealthcode/config/opencode/verify_cyber.sh`.
4. Check `CHANGELOG.md` — every changed packet should appear with its new hash.

Keep the hard rule in `00-persona-lock.md` and `AGENTS.md` unchanged across refreshes.
