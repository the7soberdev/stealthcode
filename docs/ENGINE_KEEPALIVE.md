# Always-loaded v2.1.2 engine

One systemd user unit supervises three things from this repo directory:

1. `egress/egress.py serve` — the rotating local proxy.
2. `tor -f egress/torrc` — the dedicated Tor circuit with a controllable
   NEWNYM endpoint.
3. `bin/stealthcode-serve` — the detached OpenCode **v2.1.2** engine
   (`serve --service`), launched with the same isolation boundary as
   `~/.stealthcode/bin/stealthcode` plus the egress proxy environment.

`WorkingDirectory` is the repo, so the engine is loaded *inside the repo*. The
watchdog loop checks every 15 seconds and restarts any component that died;
systemd supplies `Restart=always` for the supervisor itself.

## Install

```bash
bin/install-engine
```

That writes `~/.config/systemd/user/stealthcode-engine.service` (paths rewritten
to this checkout), reloads systemd, enables and starts it. Re-running is safe.

## Operate

```bash
systemctl --user status stealthcode-engine.service
systemctl --user restart stealthcode-engine.service
journalctl --user -u stealthcode-engine.service -f
tail -f var/engine/engine.log
tail -f var/egress/rotations.jsonl
```

The supervisor never kills a healthy engine: it reads the pid from
`~/.stealthcode/state/opencode/service.json` and leaves it alone. After a
provider-limit rotation, the engine already running picks up the new upstream
on its next connection because the proxy address is unchanged.

## Interaction with `cyber_restart`

`cyber_restart` calls `stealthcode service restart`. The detached launcher now
exports the same proxy variables, so a restart preserves egress routing.

## Isolation contract (unchanged)

Private config/data/state/cache roots, private `stealthcode.db`, private
service password, project config disabled, no inherited `OPENCODE_*` variables,
MCP credentials resolved at runtime and never written to the repo. The main
OpenCode installation is untouched.
