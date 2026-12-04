# Labs

Four local ranges for practicing the workflows the packets describe. Every lab
is offline or loopback-bound, states its authorization fields, and has an
explicit stop command. Nothing here points at a remote host.

| Lab | What it is | Runtime | Entry point |
|---|---|---|---|
| [recon-lab](recon-lab/README.md) | OWASP Juice Shop (optional DVWA) in Docker on `127.0.0.1` | Docker | `bash recon-lab/check.sh` |
| [reverse-lab](reverse-lab/README.md) | C crackme built locally, symboled and stripped | gcc, gdb | `bash reverse-lab/build.sh` |
| [blue-lab](blue-lab/README.md) | Synthetic SSH logs, Sigma rule, threshold test | python3, Docker optional | `bash blue-lab/seed.sh` |
| [ctf-lab](ctf-lab/README.md) | Six offline challenges with generated artifacts | python3, tshark | read `ctf-lab/challenges.md` |

## The contract every lab follows

Four fields are stated in each lab README before any command:

| Field | Meaning |
|---|---|
| Target | The exact file, container, or URL the lab acts on |
| Authority | Why you are allowed to act on it (owned local artifact or container) |
| Window | When the lab may run |
| Stop | The exact command that ends and removes it |

Binding rules:

- Web targets publish only on `127.0.0.1`; the compose network is `internal: true`.
- Log and analysis containers publish no ports and mount data read-only.
- No lab reaches the internet at runtime. Images are pulled before the internal
  network applies.
- Every lab has a cleanup path that removes what it created.

## Ports and paths

| Lab | Bind / path | Stop |
|---|---|---|
| recon (Juice Shop) | `127.0.0.1:3000` | `recon-lab/check.sh --down` |
| recon (DVWA profile) | `127.0.0.1:8080` | `recon-lab/check.sh --down` (removes the dvwa profile too) |
| reverse | `reverse-lab/bin/` | `rm -rf reverse-lab/bin` |
| blue | `blue-lab/logs/` | `blue-lab/seed.sh --clean` |
| ctf | `ctf-lab/work/` | `rm -rf ctf-lab/work` |

Environment overrides: `RECON_PORT` (default 3000), `DVWA_PORT` (default 8080),
`OUTDIR` for the reverse build, `LOGDIR` for the blue corpus.

## Profiles

The labs pair with the profile presets:

```bash
stealthcode profile use ctf     # ctf-lab, challenge solving posture
stealthcode profile use re      # reverse-lab, binary analysis posture
stealthcode profile use blue    # blue-lab, detection and triage posture
```

The recon lab fits the offensive presets; run it under whichever profile you
use for web assessment.

## Prerequisites

| Tool | Used by | Check |
|---|---|---|
| `docker` + compose plugin | recon, blue container | `docker compose version` |
| `gcc`, `gdb`, `objdump`, `nm`, `readelf` | reverse, ctf #2 | `gcc --version` |
| `python3` | recon checks, blue, ctf | `python3 --version` |
| `curl` | recon | `curl --version` |
| `tshark` | ctf #3 | `tshark --version` |
| `base64`, `xxd`, `rev` | ctf #5 | coreutils/vim-common |

Missing host tools are a hard stop for that lab only. Each README names the
dependency it needs.

## Suggested order

1. **reverse-lab** — no containers, no ports, immediate feedback. Build and
   solve the symboled and stripped binaries.
2. **blue-lab** — generate logs, run the threshold test, then tune the Sigma
   rule and add the success-after-failure case.
3. **ctf-lab** — six short challenges; #2 and #4 reuse the first two labs.
4. **recon-lab** — the only lab with a running HTTP target and a published
   port. Start it last so nothing is left running while you work the others.

## Cleanup everything

```bash
bash labs/recon-lab/check.sh --down
rm -rf labs/reverse-lab/bin
bash labs/blue-lab/seed.sh --clean
rm -rf labs/ctf-lab/work
docker compose -f labs/blue-lab/docker-compose.yml down --remove-orphans 2>/dev/null || true
```

Check for leftovers:

```bash
docker ps -a --filter name=recon- --filter name=blue-
docker network ls | grep stealthcode
```
