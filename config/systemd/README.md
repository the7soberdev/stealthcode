# Weekly refresh units

These files are ready to install but are NOT installed or enabled.

```bash
mkdir -p ~/.config/systemd/user
cp cyber-refresh.service cyber-refresh.timer ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now cyber-refresh.timer
systemctl --user list-timers cyber-refresh.timer
```

The timer fires every Monday at 06:00 local time. `Persistent=true` catches a missed run after boot. The service runs `refresh.mjs`, which bumps the revision only when packet hashes changed and appends to the changelog.

To force a bump without content changes: `node ~/.stealthcode/config/opencode/plugins/cyber-master/refresh.mjs --force`
