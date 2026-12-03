# Quickstart

```bash
git clone <REPO_URL> stealthcode
cd stealthcode
python3 -c 'import json;json.load(open("config/opencode.json.example"))'
scripts/verify_lock.sh
```

1. Follow `INSTALL.md` to place the config under `~/.stealthcode/config/opencode/`.
2. Replace the placeholders listed in `docs/API_KEYS.md`.
3. Install only the MCP servers you need (`docs/MCP_GUIDE.md`).
4. Apply changes with `scripts/restart.sh 2` — never inline-restart.
5. Run both gate suites; expect `30 PASS / 0 FAIL` and `11 PASS / 0 FAIL`.

Full build prompt for the graphical interface: `docs/AI_BUILD_PROMPT.md`.
