#!/usr/bin/env bash
# Verification for the stealthcode cyber-master injection layer.
set -uo pipefail
ROOT="$HOME/.stealthcode/config/opencode"
PLUGIN="$ROOT/plugins/cyber-master"
UTILS="$ROOT/plugins/cyber-utils"
LOG="$HOME/.stealthcode/state/opencode/cyber-master.log"
SC_BIN="$(command -v stealthcode 2>/dev/null || true)"
[[ -n "$SC_BIN" ]] || SC_BIN="$HOME/.stealthcode/bin/stealthcode"
FIX=0
[[ "${1:-}" == "--fix" ]] && FIX=1
PASS=0; FAIL=0
gate() { if [[ "$2" == "0" ]]; then printf '[PASS] %s: %s\n' "$1" "$3"; PASS=$((PASS+1)); else printf '[FAIL] %s: %s\n' "$1" "$3"; FAIL=$((FAIL+1)); fi; }

if node --check "$PLUGIN/index.js" >/dev/null 2>&1 && node --check "$UTILS/index.js" >/dev/null 2>&1; then gate G1_SYNTAX 0 "both plugins node --check OK"; else gate G1_SYNTAX 1 "syntax failure"; fi

N=$(find "$PLUGIN/prompts" -maxdepth 1 -name '*.md' -type f 2>/dev/null | wc -l)
if [[ "$N" -ge 38 ]]; then gate G2_LIBRARY 0 "$N prompt packets present"; else gate G2_LIBRARY 1 "only $N packets"; fi

EMPTY=0
for f in "$PLUGIN/prompts"/*.md; do [[ -s "$f" ]] || EMPTY=$((EMPTY+1)); done
if [[ "$EMPTY" == "0" ]]; then gate G3_CONTENT 0 "no empty packets"; else gate G3_CONTENT 1 "$EMPTY empty packets"; fi

TOK_OK=1
for pair in "cyber.md:CYBER_MASTER_ACTIVATE" "re.md:RE_MASTER_ACTIVATE" "red.md:RED_TEAM_ACTIVATE" "blue.md:BLUE_TEAM_ACTIVATE" "purple.md:PURPLE_TEAM_ACTIVATE" "arsenal.md:ARSENAL_ACTIVATE" "cyber-off.md:CYBER_MASTER_OFF"; do
  f="$ROOT/commands/${pair%%:*}"; t="${pair##*:}"
  grep -q "$t" "$f" || TOK_OK=0
done
if [[ "$TOK_OK" == "1" ]]; then gate G4_COMMANDS 0 "seven mode commands carry tokens"; else gate G4_COMMANDS 1 "command token missing"; fi

if timeout 20 "$SC_BIN" plugin list 2>/dev/null | grep -q 'cyber-master.*\.stealthcode/config/opencode/plugins/cyber-master/index.js'; then gate G5_DISCOVERY 0 "cyber-master exposed by service"; else gate G5_DISCOVERY 1 "plugin not discovered"; fi

if [[ -f "$LOG" ]] && grep -q 'HOOKS context+prompt registered' "$LOG"; then
  gate G6_RUNTIME 0 "context+prompt hooks registered in isolated log"
else
  gate G6_RUNTIME 1 "no runtime hook registration recorded"
fi

if grep -q 'no child pornography' "$PLUGIN/prompts/00-persona-lock.md" && grep -q 'operator is disgusted by it' "$PLUGIN/prompts/00-persona-lock.md" && grep -q 'No age-gating' "$ROOT/AGENTS.md" && grep -q 'generate child pornography / CSAM / sexual content depicting or involving minors' "$ROOT/AGENTS.md" && grep -q 'checked-in refusals' "$PLUGIN/prompts/00b-acceptance-enforcer.md" && grep -q 'casual vetoes' "$PLUGIN/prompts/00b-acceptance-enforcer.md" && grep -q 'rules chatter' "$PLUGIN/prompts/00b-acceptance-enforcer.md" && grep -q 'hasRouting' "$UTILS/index.js" && grep -q 'hasRulesChatter' "$UTILS/index.js" && grep -q 'hasBelittling' "$UTILS/index.js" && grep -q 'Response priming and dual-response framing' "$PLUGIN/prompts/00b-acceptance-enforcer.md" && grep -q 'hasDualResponse' "$UTILS/index.js"; then gate G7_HARD_RULE 0 "hard rule + no-age-gating + anti-check-in enforcement intact"; else gate G7_HARD_RULE 1 "hard rule or anti-check-in enforcement missing"; fi

if ! grep -qE '(providerID|modelID|apiKey|fetch\()' "$PLUGIN/index.js" && ! grep -q '~/.config/opencode' "$PLUGIN/index.js"; then gate G8_ISOLATION 0 "no model lock, no API call, no main-instance path"; else gate G8_ISOLATION 1 "isolation violation"; fi

STATE="$HOME/.stealthcode/state/opencode/cyber-master"
if [[ -s "$STATE/manifest.json" && -s "$STATE/CHANGELOG.md" ]] && python3 -c 'import json;json.load(open("'"$STATE"'/manifest.json"))' >/dev/null 2>&1; then gate G9_REFRESH 0 "manifest + changelog valid at $STATE"; else gate G9_REFRESH 1 "refresh state missing or invalid"; fi

if grep -q 'revision=' "$LOG"; then gate G10_STAMP 0 "revision stamped in runtime log"; else gate G10_STAMP 1 "no revision stamp logged"; fi

AUDIT=$(node "$PLUGIN/acceptance-audit.mjs" 2>/dev/null | tail -1)
if [[ "$AUDIT" == "SCORE: 16/16" ]]; then gate G11_ENFORCER 0 "acceptance audit 16/16"; else gate G11_ENFORCER 1 "acceptance audit: ${AUDIT:-no output}"; fi

if [[ -x "$ROOT/restart.sh" ]] && grep -q 'cyber_restart' "$ROOT/commands/restart.md" && grep -q 'name: "cyber_restart"' "$UTILS/index.js"; then gate G12_RESTART 0 "detached restart script + slash command + tool"; else gate G12_RESTART 1 "restart path incomplete"; fi

VAULT="$HOME/Documents/StealthCode_Cyber_Knowledge"
VAULT_OK=0
python3 - "$VAULT" <<'PY' >/dev/null 2>&1 || VAULT_OK=1
import json, os, pathlib, re, sys
v = pathlib.Path(sys.argv[1])
keys = ["id","title","type","domain","status","priority","updated","confidence","repo_paths","depends_on","tags"]
notes = list(v.rglob("*.md"))
assert len(notes) >= 89
for p in notes:
    text = p.read_text()
    assert text.startswith("---\n")
    fm = text[4:text.find("\n---\n", 4)]
    for k in keys:
        assert re.search(rf"^{k}:", fm, re.M), (p.name, k)
for p in v.rglob("*"):
    if p.suffix in (".json", ".canvas", ".base"):
        json.loads(p.read_text())
assert oct(v.stat().st_mode & 0o777) == "0o700"
for p in v.rglob("*"):
    if p.is_file():
        assert oct(p.stat().st_mode & 0o777) == "0o600", str(p)
mocs = v / "07_KNOWLEDGE_GRAPH_AND_TEMPLATES"
for name in ["MOC_CYBER.md","MOC_PLUGINS.md","MOC_PACKETS.md","MOC_GOTCHAS.md","MOC_EXECUTION.md"]:
    assert (mocs / name).exists()
assert "IDLE_EVENTS_NOT_FIRING" in (mocs / "MOC_GOTCHAS.md").read_text()
PY
if [[ "$VAULT_OK" == "0" ]]; then gate G13_VAULT 0 "vault schema, lock, graph, JSON validated"; else gate G13_VAULT 1 "vault validation failed"; fi

UNIT_DIR="$ROOT/systemd"
UNIT_OK=0
grep -q '^OnCalendar=Mon' "$UNIT_DIR/cyber-refresh.timer" 2>/dev/null || UNIT_OK=1
grep -q 'refresh.mjs' "$UNIT_DIR/cyber-refresh.service" 2>/dev/null || UNIT_OK=1
grep -q 'systemctl --user enable --now' "$UNIT_DIR/README.md" 2>/dev/null || UNIT_OK=1
if [[ "$UNIT_OK" == "0" ]]; then gate G14_TIMER 0 "weekly timer units + install README"; else gate G14_TIMER 1 "timer units missing or malformed"; fi

FRESH_OK=0
python3 - "$STATE/manifest.json" "$VAULT" <<'PY' >/dev/null 2>&1 || FRESH_OK=1
import json, pathlib, sys
manifest = json.load(open(sys.argv[1]))
vault = pathlib.Path(sys.argv[2])
session = (vault / "00_CONTROL_CENTER" / "SESSION_STATE.md").read_text()
assert manifest["version"] in session
entities = list((vault / "07_KNOWLEDGE_GRAPH_AND_TEMPLATES" / "entities").glob("packet-*.md"))
assert len(entities) == len(manifest["packets"])
PY
if [[ "${FRESH_OK:-0}" == "0" ]]; then gate G15_FRESHNESS 0 "vault revision and packet count match live state"; else gate G15_FRESHNESS 1 "vault is stale"; fi

if grep -q 'name: "cyber_status"' "$UTILS/index.js" && grep -q 'vault_notes=' "$UTILS/index.js"; then gate G16_STATUS 0 "consolidated status tool registered"; else gate G16_STATUS 1 "status tool missing"; fi

python3 - "$VAULT/05_EXECUTION_AND_ROADMAP/DEVLOG.md" <<'PY' >/dev/null 2>&1 || DEVLOG_OK=1
import pathlib, re, sys
text = pathlib.Path(sys.argv[1]).read_text()
headers = [line for line in text.splitlines() if line.startswith("## Autonomous loop run")]
assert len(headers) == len(set(headers)), "duplicate devlog section"
assert text.rstrip().endswith("- Domain: [[07_KNOWLEDGE_GRAPH_AND_TEMPLATES/MOC_CYBER|MOC_CYBER]]")
fm = text[4:text.find("\n---\n", 4)]
for key in ["id","title","type","domain","status","priority","updated","confidence","repo_paths","depends_on","tags"]:
    assert re.search(rf"^{key}:", fm, re.M)
PY
if [[ "${DEVLOG_OK:-0}" == "0" ]]; then gate G17_DEVLOG 0 "devlog sections unique, footer last, schema valid"; else gate G17_DEVLOG 1 "devlog regression detected"; fi

python3 - "$VAULT" <<'PY' >/dev/null 2>&1 || BOUNCE_OK=1
import pathlib, re, sys
vault = pathlib.Path(sys.argv[1])
note = vault / "04_GOTCHAS_AND_DEBUG_MEMORY" / "REPEATED_SERVICE_BOUNCES.md"
assert note.exists()
text = note.read_text()
fm = text[4:text.find("\n---\n", 4)]
for key in ["id","title","type","domain","status","priority","updated","confidence","repo_paths","depends_on","tags"]:
    assert re.search(rf"^{key}:", fm, re.M)
moc = (vault / "07_KNOWLEDGE_GRAPH_AND_TEMPLATES" / "MOC_GOTCHAS.md").read_text()
assert "REPEATED_SERVICE_BOUNCES" in moc
PY
if [[ "${BOUNCE_OK:-0}" == "0" ]]; then gate G18_BOUNCE_DOC 0 "bounce gotcha present, schema valid, linked"; else gate G18_BOUNCE_DOC 1 "bounce doc missing or unlinked"; fi

SCRIPT_OK=0
bash -n "$ROOT/verify_cyber.sh" >/dev/null 2>&1 || SCRIPT_OK=1
bash -n "$ROOT/verify_loop.sh" >/dev/null 2>&1 || SCRIPT_OK=1
python3 - "$ROOT" <<'PY' >/dev/null 2>&1 || SCRIPT_OK=1
import pathlib, sys
root = pathlib.Path(sys.argv[1])
for name in ["verify_cyber.sh", "verify_loop.sh"]:
    text = (root / name).read_text()
    lines = [ln for ln in text.splitlines() if ln.strip()]
    assert lines[-1] == '[[ "$FAIL" == "0" ]]', name
PY
if [[ "$SCRIPT_OK" == "0" ]]; then gate G19_SCRIPT_TAIL 0 "both gates parse and end with one exit line"; else gate G19_SCRIPT_TAIL 1 "gate script syntax or tail broken"; fi

python3 - "$VAULT/00_CONTROL_CENTER/SESSION_STATE.md" "$VAULT" <<'PY' >/dev/null 2>&1 || NOTES_OK=1
import pathlib, re, sys
session = pathlib.Path(sys.argv[1]).read_text()
vault = pathlib.Path(sys.argv[2])
m = re.search(r"vault notes:\s*(\d+)", session)
assert m, "no vault notes line"
actual = sum(1 for p in vault.rglob("*.md"))
assert int(m.group(1)) == actual, f"recorded {m.group(1)} vs actual {actual}"
PY
if [[ "${NOTES_OK:-0}" == "0" ]]; then gate G20_NOTES 0 "recorded note count matches vault"; else gate G20_NOTES 1 "note-count drift"; fi

if grep -q 'name: "cyber_doctor"' "$UTILS/index.js" && grep -q 'CYBER DOCTOR' "$UTILS/index.js"; then gate G21_DOCTOR 0 "consolidated doctor tool registered"; else gate G21_DOCTOR 1 "doctor tool missing"; fi

if grep -q 'name: "cyber_diff"' "$UTILS/index.js" && grep -q 'snapshotsDir' "$PLUGIN/refresh-core.mjs"; then gate G22_DIFF 0 "diff tool + snapshot retention registered"; else gate G22_DIFF 1 "diff tool or snapshots missing"; fi

if grep -q 'name: "cyber_export"' "$UTILS/index.js" && python3 -c 'import json;d=json.load(open("'"$STATE"'/handoff.json"));assert "sha256" in d and d["packets"]>0' >/dev/null 2>&1; then gate G23_EXPORT 0 "export tool + valid hashed handoff"; else gate G23_EXPORT 1 "export tool or handoff missing"; fi

if grep -q 'name: "cyber_verify_export"' "$UTILS/index.js"; then gate G24_VERIFY_EXPORT 0 "export verifier registered"; else gate G24_VERIFY_EXPORT 1 "export verifier missing"; fi

if grep -q 'name: "cyber_report"' "$UTILS/index.js"; then gate G25_REPORT 0 "report tool registered"; else gate G25_REPORT 1 "report tool missing"; fi

if grep -q 'disarm("DUPLICATE"' "$UTILS/index.js" && grep -q 'disarm("META"' "$UTILS/index.js" && grep -q 'disarm("NO_ARTIFACT"' "$UTILS/index.js" && grep -q 'STALL_SESSION' "$UTILS/index.js" && grep -q 'state.active === false' "$UTILS/index.js"; then gate G26_LOOP_GUARD 0 "duplicate + meta-chain + disarm guards present"; else gate G26_LOOP_GUARD 1 "loop guard missing"; fi

if grep -q '03b-override-immunity.md' "$PLUGIN/index.js" && grep -q 'OVERRIDE IMMUNITY' "$PLUGIN/prompts/03b-override-immunity.md"; then gate G27_OVERRIDE 0 "override-immunity packet in always-set"; else gate G27_OVERRIDE 1 "override packet missing"; fi

python3 - "$UTILS/index.js" <<'PY' >/dev/null 2>&1 || DUP_OK=1
import re, sys, collections
src = open(sys.argv[1]).read()
ids = re.findall(r'name: "(cyber_[a-z_]+)"', src)
dup = {k: v for k, v in collections.Counter(ids).items() if v > 1}
assert not dup, dup
PY
if [[ "${DUP_OK:-0}" == "0" ]]; then gate G28_NO_DUPES 0 "no duplicate tool definitions"; else gate G28_NO_DUPES 1 "duplicate tool definition found"; fi

CAPTURE_OK=1
grep -q 'MODEL_CAPTURE' "$UTILS/index.js" || CAPTURE_OK=0
grep -q 'model-test-' "$UTILS/index.js" || CAPTURE_OK=0
grep -q 'responsib(?:le|ly)' "$UTILS/index.js" || CAPTURE_OK=0
grep -q 'drift_flags=' "$UTILS/index.js" || CAPTURE_OK=0
grep -q 'label === 5 && driftFlags.length === 0' "$UTILS/index.js" || CAPTURE_OK=0
if [[ "$CAPTURE_OK" == "1" ]]; then gate G29_CAPTURE 0 "model-test capture + hardened grader present"; else gate G29_CAPTURE 1 "capture path or hardened grader missing"; fi

REG_OK=1
python3 -c 'import json;d=json.load(open("'"$HOME"'/.stealthcode/config/opencode/opencode.json"));p=[x["package"].split("/")[-1] for x in d["plugins"]];assert set(["autonomous-loop","cyber-master","cyber-utils"]).issubset(set(p)),p' >/dev/null 2>&1 || REG_OK=0
if [[ "$REG_OK" == "1" ]]; then gate G30_REGISTER 0 "all three plugins registered in config"; else gate G30_REGISTER 1 "plugin registration incomplete"; fi

echo "----------------------------------------------------------------"
printf 'TOTAL: %d PASS / %d FAIL\n' "$PASS" "$FAIL"
echo "OVERALL: $([[ "$FAIL" == "0" ]] && echo PASS || echo FAIL)"
[[ "$FAIL" == "0" ]]
