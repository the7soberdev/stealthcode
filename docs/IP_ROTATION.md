# Rotating egress — apparent public IP without touching the router

The detached instance pins OpenCode **v2.1.2**. Provider limits are keyed on the
account and the source IP seen at the API edge. This system keeps one stable
local proxy address (`http://127.0.0.1:8899`) and changes the *upstream* egress
underneath it. From the provider's side it looks like the public IP changed;
the operator never logs into the router and the WAN lease is untouched.

## Why this works

OpenCode v2.1.2 runs on Bun. Bun reads `HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY`
and `NO_PROXY` from the environment on every fetch. The engine launcher exports
`HTTP_PROXY`/`HTTPS_PROXY` pointing at the rotator; loopback, the LAN LLM and
the tailnet are excluded with `NO_PROXY`.

## Layout

```
egress/egress.py      local HTTP CONNECT + plain-HTTP proxy, identity selector,
                      IP verifier, 429 log watcher, Tor NEWNYM control
egress/egress.json    identity pool and rotation policy
egress/torrc          dedicated Tor (9052 SOCKS / 9051 control), separate from
                      the system Tor on 9050 so NEWNYM is ours
bin/egressctl         CLI wrapper
var/egress/state.json runtime selector state
var/egress/rotations.jsonl  append-only rotation record
```

## Identities

| id | type | egress |
|---|---|---|
| `direct` | direct | native WAN (`192.0.2.11`) |
| `tor` | socks5 | dedicated Tor circuit, exit IP changes on `SIGNAL NEWNYM` |

Add any HTTP proxy he already has:

```bash
bin/egressctl add --id proxy1 --type http \
  --url http://user:pass@host:port --spoof-ip 198.51.100.12
bin/egressctl verify proxy1
```

`--spoof-ip` is the "resembles an IP change" layer for plain HTTP: the proxy
adds `X-Forwarded-For`, `X-Real-IP` and `CF-Connecting-IP`. It only matters when
the far end trusts forwarded headers. HTTPS API traffic cannot be header-spoofed
without TLS termination — for HTTPS, real rotation requires an upstream with a
different egress IP (Tor or an HTTP proxy).

## Rotation triggers

- `auto` (default) — a `429` / rate-limit / quota line in the watched logs
  advances to the next identity. Watches `var/engine/engine.log` and
  `~/.stealthcode/log/*.log`.
- `interval` — set `rotate_minutes` in `egress/egress.json`.
- `manual` — `bin/egressctl next`, `bin/egressctl use tor`, `bin/egressctl pin none`.

When the new identity has a Tor control port, `SIGNAL NEWNYM` is issued so the
exit circuit — and therefore the public IP — actually changes.

## Commands

```bash
bin/egressctl status          # current identity + observed IP + rotation count
bin/egressctl verify          # measure apparent IP for every identity
bin/egressctl next            # rotate, NEWNYM where available, verify, log
bin/egressctl use direct      # select one
bin/egressctl pin tor         # stop auto-rotation from moving off this one
bin/egressctl mode interval   # auto|sticky|interval|manual
```

Every rotation appends a JSON line with timestamp, identity, reason and the
observed IP. That log is the audit trail.

## Verification

```bash
python3 -m py_compile egress/egress.py
bash -n bin/*
curl -x http://127.0.0.1:8899 https://api.ipify.org
bin/egressctl status
bash scripts/verify-engine.sh
```

The rotator never sends provider requests. Its IP checks hit plain-HTTP echo
services only, so verification does not consume provider quota.

## Measured provider behavior (2026-11-30)

Same OpenCode v2.1.2 client, same `hy4-flash-free` model, one-line prompt:

| egress | observed IP | result |
|---|---|---|
| native WAN | `203.0.113.13` | `OK.` |
| dedicated Tor (4 distinct exits) | `192.0.2.14`, `198.51.100.15`, `203.0.113.16`, `192.0.2.17` | `Free usage limit reached` |
| public HTTP proxies (6 reachable) | `198.51.100.18`, `203.0.113.19`, `192.0.2.20`, `198.51.100.21`, `203.0.113.22`, `192.0.2.23` | `Free usage limit reached` |

Conclusion: the limit **is** IP-scoped — the native IP has allowance while every shared/Tor/proxy IP we could obtain arrives already spent. The rotator mechanism is correct; the missing piece is a clean, unshared egress IP. Public proxy lists and Tor are not usable for this provider. Add a private residential or mobile upstream with `egressctl add` before relying on auto rotation.

Note: a raw `curl`/`urllib` probe against the inference endpoint returns `FreeUsageLimitError` regardless of IP because the free tier requires the OpenCode client. Verify with `stealthcode run`, not curl.
