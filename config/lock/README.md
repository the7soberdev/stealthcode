# Config lock — sealed editions

Every install is an operator for AI capabilities. That is a local posture, not a writable-config entitlement: in a **distributed edition** the scheme/config files are sealed so neither a user nor an AI can silently rewrite them.

## What is protected

`scripts/lock.sh` hashes every file under `config/` (excluding `config/lock/`) plus `mcp/mcp.example.json` into `config/lock/MANIFEST.sha256` (sha256, paths relative to the repo root), sets each file to mode `0444`, and writes `config/lock/LOCKED` containing `edition=locked`.

## The gate

`scripts/verify_lock.sh` verifies every hash in the manifest and, when `LOCKED` exists, asserts mode `0444` on every entry. Any hash or mode drift exits nonzero. An AI that rewrites a config file in a sealed edition is rejected by this gate — that is the point. The GUI settings writer must stage changes and refuse to write in a locked edition.

## Operator tree

Only the operator's working tree stays writable. It is marked by `config/lock/OPERATOR`; `scripts/lock.sh` refuses to run when that marker exists. `scripts/unlock.sh` requires both that marker and `config/lock/OPERATOR.key`.

The operator generates their own key locally and never commits it:

```bash
touch config/lock/OPERATOR
openssl rand -hex 32 > config/lock/OPERATOR.key
```

Unlocking restores `0644` on manifest entries and removes `LOCKED` and `MANIFEST.sha256`. Re-seal with `scripts/lock.sh` afterwards if the copy is to be distributed again.

## What is not protected

`config/lock/OPERATOR.key`, `*.key`, `.env`, and `secrets/` are excluded from manifests and git. `app/`, `design/`, and `docs/screenshots/` are not part of the protected config set.

## CI

`.github/workflows/verify.yml` runs `scripts/verify_lock.sh` on every push. A sealed checkout with drift fails the build.
