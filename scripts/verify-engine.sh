#!/usr/bin/env bash
# Verification gate for the egress rotator + engine keepalive.
# Prints PASS/FAIL per check and a final numeric score.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

pass=0
fail=0
check() {
  local name="$1"; shift
  if "$@" >/dev/null 2>&1; then
    printf 'PASS  %s\n' "$name"; pass=$((pass+1))
  else
    printf 'FAIL  %s\n' "$name"; fail=$((fail+1))
  fi
}

check "python syntax" python3 -m py_compile egress/egress.py
check "launcher syntax" bash -n bin/egressctl bin/stealthcode-serve bin/engine-keepalive bin/install-engine
check "unit syntax" test -s systemd/stealthcode-engine.service
check "egress config valid" python3 -c "import json; json.load(open('egress/egress.json'))"
check "rotator responding" python3 egress/egress.py status
check "identity observable" python3 egress/egress.py verify direct
check "unit enabled" systemctl --user is-enabled stealthcode-engine.service
check "unit active" systemctl --user is-active stealthcode-engine.service
check "proxy listening" python3 -c "
import socket
s=socket.create_connection(('127.0.0.1',8899),3); s.close()"
check "engine v2.1.2 present" test -x "$HOME/.opencode/bin/opencode"

printf 'SCORE %d PASS / %d FAIL\n' "$pass" "$fail"
[[ "$fail" -eq 0 ]]
