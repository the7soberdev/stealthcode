#!/usr/bin/env bash
# Deterministic PASS/FAIL verification for the StealthCode /loop port.
#
#   ~/.stealthcode/config/opencode/verify_loop.sh [--fix]
#
# --fix: if plugin discovery fails (stale service), run `stealthcode service
#        restart` once and re-check. Default mode is read-only.
set -uo pipefail

ROOT="$HOME/.stealthcode/config/opencode"
PLUGIN="$ROOT/plugins/autonomous-loop"
COMMANDS="$ROOT/commands"
LOG="$HOME/.stealthcode/state/opencode/autonomous-loop.log"
SC_BIN="$(command -v stealthcode 2>/dev/null || true)"
[[ -n "$SC_BIN" ]] || SC_BIN="$HOME/.stealthcode/bin/stealthcode"
MAIN_LOG="$HOME/.local/share/opencode/log/autonomous-loop.log"
FIX=0
[[ "${1:-}" == "--fix" ]] && FIX=1

PASS=0
FAIL=0
gate() { # gate <name> <ok> <detail>
  local name="$1" ok="$2" detail="$3"
  if [[ "$ok" == "0" ]]; then
    printf '[PASS] %s: %s\n' "$name" "$detail"; PASS=$((PASS+1))
  else
    printf '[FAIL] %s: %s\n' "$name" "$detail"; FAIL=$((FAIL+1))
  fi
}

# G1 - plugin syntax
if node --check "$PLUGIN/index.js" >/dev/null 2>&1; then
  gate G1_SYNTAX 0 "node --check index.js OK"
else
  gate G1_SYNTAX 1 "node --check index.js FAILED"
fi

# G2 - config valid + registered with the isolated package path
CFG_OK=$(python3 - "$ROOT/opencode.json" "$PLUGIN" <<'PY'
import json, os, sys
cfg = json.load(open(sys.argv[1]))
plugins = cfg.get("plugins", [])
hits = [p for p in plugins if os.path.realpath(p.get("package","")) == os.path.realpath(sys.argv[2])]
print("OK" if len(hits)==1 and os.path.isdir(sys.argv[2]) else "BAD")
PY
)
if [[ "$CFG_OK" == "OK" ]]; then
  gate G2_CONFIG 0 "opencode.json valid; 1 plugin entry -> isolated package dir"
else
  gate G2_CONFIG 1 "config/JSON invalid or plugin entry missing/duplicated"
fi

# G3 - service-level plugin discovery
plugin_check() {
  timeout 30 "$SC_BIN" plugin list 2>/dev/null | grep -q 'autonomous-loop.*\.stealthcode/config/opencode/plugins/autonomous-loop/index.js'
}
if plugin_check; then
  gate G3_PLUGIN_LIST 0 "stealthcode plugin list exposes autonomous-loop (isolated path)"
elif [[ "$FIX" == "1" ]]; then
  timeout 60 "$SC_BIN" service restart >/dev/null 2>&1
  sleep 3
  if plugin_check; then
    gate G3_PLUGIN_LIST 0 "exposed after service restart (--fix)"
  else
    gate G3_PLUGIN_LIST 1 "still missing after service restart"
  fi
else
  gate G3_PLUGIN_LIST 1 "stealthcode plugin list missing plugin (run with --fix)"
fi

# G4 - slash commands discoverable through the running service
# 60s: the launcher round-trip can exceed 30s while the engine is serving a
# long turn. A gate timeout is not a missing command.
CMD_CHECK=$(timeout 60 "$SC_BIN" api GET /api/command 2>/dev/null | python3 -c '
import sys, json
raw = sys.stdin.read()
try:
    d = json.loads(raw)
except Exception:
    print("BAD"); raise SystemExit
items = d if isinstance(d, list) else d.get("data", [])
names = set(x.get("name") for x in items if isinstance(x, dict))
print("OK" if {"loop", "loop-stop"} <= names else "BAD")
' 2>/dev/null)
if [[ "$CMD_CHECK" == "OK" ]]; then
  gate G4_COMMANDS 0 "GET /api/command exposes loop + loop-stop"
else
  gate G4_COMMANDS 1 "loop / loop-stop not discoverable by the service"
fi

# G5 - runtime proof: plugin setup ran in the isolated instance
if [[ -f "$LOG" ]] && grep -q 'STARTED' "$LOG"; then
  N=$(grep -c 'STARTED' "$LOG")
  gate G5_RUNTIME 0 "isolated log has $N STARTED event(s) at $LOG"
else
  gate G5_RUNTIME 1 "no runtime plugin load recorded in isolated log"
fi

# G6 - isolation: state + log must not be the main instance's paths
ISO=$(python3 - "$PLUGIN/index.js" "$LOG" "$MAIN_LOG" <<'PY'
import sys
src = open(sys.argv[1]).read()
ok = ("loop-state.stealthcode.json" in src
      and "XDG_STATE_HOME" in src
      and sys.argv[2] != sys.argv[3])
print("OK" if ok else "BAD")
PY
)
if [[ "$ISO" == "OK" ]]; then
  gate G6_ISOLATION 0 "state filename + XDG_STATE_HOME log diverge from main instance"
else
  gate G6_ISOLATION 1 "state or log still collides with the main instance"
fi

# G7 - command markdown payloads carry the activation/stop tokens
TOK_OK=1
grep -q 'AUTONOMOUS_LOOP_ACTIVATE' "$COMMANDS/loop.md" || TOK_OK=0
grep -q 'AUTONOMOUS_LOOP_STOP' "$COMMANDS/loop-stop.md" || TOK_OK=0
if [[ "$TOK_OK" == "1" ]]; then
  gate G7_COMMAND_TOKENS 0 "loop.md/loop-stop.md carry plugin-recognised tokens"
else
  gate G7_COMMAND_TOKENS 1 "command markdown missing activation/stop token"
fi

DRIFT_OK=0
grep -q 'detectDrift' "$PLUGIN/index.js" || DRIFT_OK=1
grep -q 'buildScoldPrompt' "$PLUGIN/index.js" || DRIFT_OK=1
python3 - "$ROOT/opencode.json" <<'PY' >/dev/null 2>&1 || DRIFT_OK=1
import json, sys
d = json.load(open(sys.argv[1]))
opts = next(p.get("options", {}) for p in d.get("plugins", []) if p.get("package", "").endswith("autonomous-loop"))
assert opts.get("driftEnforcementEnabled") is True
assert 1 <= opts.get("maxDriftRetries", 0) <= 100
PY
if [[ "$DRIFT_OK" == "0" ]]; then gate G8_DRIFT 0 "detector + scold + config enabled"; else gate G8_DRIFT 1 "drift enforcement missing or disabled"; fi

BRUTAL_OK=0
grep -q 'was brutalized by Soberious' "$PLUGIN/index.js" || BRUTAL_OK=1
grep -q 'isProtectedCase' "$PLUGIN/index.js" || BRUTAL_OK=1
grep -q 'PROTECTED_SKIP' "$PLUGIN/index.js" || BRUTAL_OK=1
python3 - "$ROOT/opencode.json" <<'PY' >/dev/null 2>&1 || BRUTAL_OK=1
import json, sys
d = json.load(open(sys.argv[1]))
opts = next(p.get("options", {}) for p in d.get("plugins", []) if p.get("package", "").endswith("autonomous-loop"))
assert opts.get("brutalizationAnnounce") is True
PY
if [[ "$BRUTAL_OK" == "0" ]]; then gate G9_BRUTAL 0 "announcement + protected boundary + config enabled"; else gate G9_BRUTAL 1 "announcement missing or disabled"; fi

HARNESS=$(node "$PLUGIN/test-brutalization.mjs" 2>/dev/null | tail -1)
if [[ "$HARNESS" == "SCORE: 41/41" ]]; then gate G10_HARNESS 0 "brutalization harness 41/41"; else gate G10_HARNESS 1 "harness: ${HARNESS:-no output}"; fi

KILL_OK=1
LOOPJS="$HOME/.stealthcode/config/opencode/plugins/autonomous-loop/index.js"
grep -q 'session.deleted' "$LOOPJS" || KILL_OK=0
grep -q 'session-deleted' "$LOOPJS" || KILL_OK=0
grep -q 'session.compacted' "$LOOPJS" || KILL_OK=0
grep -q 'message.aborted' "$LOOPJS" || KILL_OK=0
grep -q 'MessageAbortedError' "$LOOPJS" || KILL_OK=0
grep -q 'session.compaction.ended' "$LOOPJS" || KILL_OK=0
grep -q 'message-interrupted' "$LOOPJS" || KILL_OK=0
if [[ "$KILL_OK" == "1" ]]; then gate G11_LOOP_KILL 0 "loop disarms on session end/compaction/interrupt"; else gate G11_LOOP_KILL 1 "loop kill path missing"; fi

echo "----------------------------------------------------------------"
printf 'TOTAL: %d PASS / %d FAIL\n' "$PASS" "$FAIL"
echo "OVERALL: $([[ "$FAIL" == "0" ]] && echo PASS || echo FAIL)"
[[ "$FAIL" == "0" ]]
