# Recon lab — local vulnerable web target

A self-contained OWASP Juice Shop instance inside Docker. The container is
reachable only on `127.0.0.1` and its network is `internal: true`, so it has no
outbound connectivity. Nothing here touches a remote host.

## Authorization fields

| Field | Value |
|---|---|
| Target | `http://127.0.0.1:3000` — the `recon-juice-shop` container you start here |
| Authority | You own the machine and the container; the image is a purpose-built vulnerable target |
| Window | The time the container is up. Stop it when the session ends |
| Stop | `labs/recon-lab/check.sh --down`, which removes containers, network, and volumes |

## Requirements

- Docker Engine with the compose plugin (`docker compose version`)
- `curl`
- `python3` (used to parse two JSON endpoints)

## Start and verify

```bash
# from the repository root
bash labs/recon-lab/check.sh
```

`check.sh` runs `docker compose up -d`, waits up to 120 seconds for
`/rest/admin/application-version`, then prints the version, the challenge
count, and the network name:

```
target:      http://127.0.0.1:3000
version:     <version reported by the running image>
challenges:  <count returned by /api/Challenges>
network:     stealthcode-recon-net (internal)
```

The version comes from the pinned image tag in `docker-compose.yml`
(`bkimminich/juice-shop:v20.5.0`); the challenge count is read from the running
build rather than hardcoded.

Manual equivalent:

```bash
docker compose -f labs/recon-lab/docker-compose.yml up -d
curl -s http://127.0.0.1:3000/rest/admin/application-version
curl -s http://127.0.0.1:3000/api/Challenges | python3 -c \
  'import sys,json; print(len(json.load(sys.stdin)["data"]))'
docker compose -f labs/recon-lab/docker-compose.yml ps
```

## Optional second target: DVWA

The compose file carries a `dvwa` profile with a MariaDB service. It is not
started by default.

```bash
docker compose -f labs/recon-lab/docker-compose.yml --profile dvwa up -d
# http://127.0.0.1:8080  (admin / password on first setup)
```

Tear both down with the same command, which includes the profile:

```bash
bash labs/recon-lab/check.sh --down
```

## Surface map

| Path | What it exposes |
|---|---|
| `/api/Challenges` | Challenge list with names, descriptions, and difficulty |
| `/rest/admin/application-version` | Build version |
| `/rest/products/search?q=` | Product search — the classic injection surface |
| `/rest/user/login` | Credential endpoint returning a JWT |
| `/api/Feedbacks` | Stored feedback (XSS and access-control surface) |
| `/rest/basket/{id}` | Basket by numeric id (IDOR surface) |
| `/rest/user/whoami` | Identity from the bearer token |
| `/.well-known/security.txt` | Project contact metadata |
| `/ftp` | Directory listing of downloadable assets |

## Exercises with verifiable outcomes

Each exercise ends in an artifact you can show, not an opinion.

1. **Version and inventory.** `check.sh` output plus
   `curl -s http://127.0.0.1:3000/api/Challenges > /tmp/challenges.json`.
   Confirm the JSON parses and count the entries.
2. **SQL injection in search.** Send
   `curl -s 'http://127.0.0.1:3000/rest/products/search?q=%27))%20UNION%20SELECT%20id,email,password,4,5,6,7,8,9%20FROM%20Users--'`
   and inspect the returned product rows for user records. Record the HTTP
   status and the first leaked email.
3. **JWT inspection.** Log in with a seeded account, decode the returned token
   payload with `python3 -c 'import base64,json,sys; ...'`, and record the
   claims. Do not use a real credential anywhere else.
4. **Access control.** Request `/rest/basket/1` and `/rest/basket/2` with the
   same token and compare the responses. A differing basket owned by another
   user is the finding.
5. **Directory exposure.** `curl -s http://127.0.0.1:3000/ftp/` and list the
   files. Identify which ones the UI never links to.

## Stop and cleanup

```bash
bash labs/recon-lab/check.sh --down
# or directly:
docker compose -f labs/recon-lab/docker-compose.yml --profile dvwa down -v --remove-orphans
docker network ls | grep stealthcode-recon-net   # must print nothing
```

`--down` removes the containers, the named network, and the anonymous volumes.
No host files, no images. Image layers stay in the local cache; remove them
with `docker image rm bkimminich/juice-shop:v20.5.0` if you want the disk back.

## Troubleshooting

- Port 3000 busy: `RECON_PORT=3100 bash labs/recon-lab/check.sh`, then use
  `http://127.0.0.1:3100`.
- Compose file rejected: `docker compose -f labs/recon-lab/docker-compose.yml config`
  prints the resolved file and the error.
- Target up but `check.sh` times out: `docker compose -f labs/recon-lab/docker-compose.yml logs --tail 50 juice-shop`.
- No outbound connectivity is expected. Image pulls happen on `docker compose up`
  before `internal: true` takes effect for the container runtime.
