# Access policy (operator decision, 2026-11-30)

- The **community** edition has access to the closed-source configuration
  files only. Its UI modules are stubs; no operator working tree, handoff
  history, checkpoints, credentials or personal paths are included.
- The **full-access version** stays local with the operator. Only the operator
  can update it. It is never pushed to a community-visible remote.
- The GitHub repository is **public** as of 2026-12-03 by explicit operator instruction. Only the sealed community edition is published; the full-access tree, sessions, memories, credentials, and personal paths stay local.
- The fresh GitHub repo is created from the logged-in browser session and is
  not attached to the operator's current OpenCode sessions, memory files or
  vaults. No session database, auth file, API key or Obsidian content ships.
- The single content boundary is structural and unchanged in both editions.
- Sealed distribution (2026-11-30): the community `config/` tree ships the full
  instruction set and all plugin/config files, then is sealed with
  `scripts/lock.sh`. Every protected file is `0444` and hashed into
  `config/lock/MANIFEST.sha256`; `scripts/verify_lock.sh` rejects any hash or
  mode drift. Neither a user nor an AI can silently rewrite a sealed config.
  `config/lock/OPERATOR` + `config/lock/OPERATOR.key` are the only unlock path
  and stay local to the operator. This is the closed-source edition: full
  capability, read-only config, no operator tree or vault shipped.
