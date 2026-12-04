#!/usr/bin/env bash
# seed.sh — generate synthetic authentication logs for the blue lab.
#
#   ./seed.sh            write logs/auth.log and logs/auth.json
#   ./seed.sh --clean    remove the logs directory
#
# The corpus is deterministic: same content every run. It contains baseline
# logins, sudo activity, cron noise, one 8-attempt SSH password burst from
# 203.0.113.42 followed by a success, and one 3-attempt burst from
# 198.51.100.77 that stays below the Sigma threshold. No host data is read.

set -euo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
LOGDIR="${LOGDIR:-$HERE/logs}"

if [[ "${1:-}" == "--clean" || "${1:-}" == "clean" ]]; then
    rm -rf "$LOGDIR"
    printf 'removed %s\n' "$LOGDIR"
    exit 0
fi

mkdir -p "$LOGDIR"
AUTH="$LOGDIR/auth.log"
JSON="$LOGDIR/auth.json"
: > "$AUTH"
: > "$JSON"

json_event() {
    local ts="$1" action="$2" outcome="$3" ip="$4" user="$5" msg="$6"
    printf '{"@timestamp":"%s","event":{"action":"%s","outcome":"%s"},"source":{"ip":"%s"},"user":{"name":"%s"},"host":{"name":"blue-lab"},"message":"%s"}\n' \
        "$ts" "$action" "$outcome" "$ip" "$user" "$msg" >> "$JSON"
}

syslog() {
    local time="$1" comp="$2" pid="$3" msg="$4"
    printf 'Dec  4 %s blue-lab %s[%s]: %s\n' "$time" "$comp" "$pid" "$msg" >> "$AUTH"
}

# --- baseline: successful interactive logins ------------------------------
syslog "09:00:01" sshd 4101 "Accepted password for alice from 192.0.2.10 port 51234 ssh2"
json_event "2026-12-04T09:00:01Z" ssh_login success 192.0.2.10 alice "Accepted password for alice"

syslog "09:02:17" sshd 4107 "Accepted publickey for bob from 192.0.2.11 port 51235 ssh2"
json_event "2026-12-04T09:02:17Z" ssh_login success 192.0.2.11 bob "Accepted publickey for bob"

syslog "09:04:33" sshd 4112 "Accepted password for carol from 192.0.2.12 port 51236 ssh2"
json_event "2026-12-04T09:04:33Z" ssh_login success 192.0.2.12 carol "Accepted password for carol"

syslog "09:06:49" sshd 4118 "Accepted password for dave from 192.0.2.13 port 51237 ssh2"
json_event "2026-12-04T09:06:49Z" ssh_login success 192.0.2.13 dave "Accepted password for dave"

# --- baseline: sudo and cron ---------------------------------------------
syslog "09:07:02" sudo 4120 "pam_unix(sudo:session): session opened for user root by alice(uid=1000)"
json_event "2026-12-04T09:07:02Z" sudo success 192.0.2.10 alice "session opened for user root"

syslog "09:07:05" sudo 4121 "alice : TTY=pts/0 ; PWD=/home/alice ; USER=root ; COMMAND=/usr/bin/apt update"
json_event "2026-12-04T09:07:05Z" sudo success 192.0.2.10 alice "COMMAND=/usr/bin/apt update"

syslog "09:08:11" sudo 4126 "pam_unix(sudo:auth): authentication failure; logname=alice uid=1000 euid=0"
json_event "2026-12-04T09:08:11Z" sudo failure 192.0.2.10 alice "sudo authentication failure"

syslog "09:09:00" CRON 4130 "(root) CMD (run-parts /etc/cron.hourly)"

# --- burst A: 8 failures then a success from 203.0.113.42 ----------------
ports=(51001 51002 51003 51004 51005 51006 51007 51008)
i=0
for sec in 00 01 02 03 04 05 06 07; do
    port=${ports[$i]}
    syslog "09:10:${sec}" sshd "$((4200 + i))" \
        "Failed password for root from 203.0.113.42 port ${port} ssh2"
    json_event "2026-12-04T09:10:${sec}Z" ssh_login failure 203.0.113.42 root \
        "Failed password for root"
    i=$((i + 1))
done

syslog "09:10:12" sshd 4210 "Accepted password for root from 203.0.113.42 port 51009 ssh2"
json_event "2026-12-04T09:10:12Z" ssh_login success 203.0.113.42 root \
    "Accepted password for root"

# --- burst B: 3 failures, below threshold, from 198.51.100.77 ------------
for sec in 00 01 02; do
    syslog "09:22:${sec}" sshd "$((4300 + 10#$sec))" \
        "Failed password for admin from 198.51.100.77 port 5200${sec} ssh2"
    json_event "2026-12-04T09:22:${sec}Z" ssh_login failure 198.51.100.77 admin \
        "Failed password for admin"
done

printf 'wrote %s and %s\n' "$AUTH" "$JSON"
printf 'json events: %s   syslog lines: %s\n' \
    "$(wc -l < "$JSON")" "$(wc -l < "$AUTH")"
printf 'ssh failures by source:\n'
grep 'Failed password' "$AUTH" | grep -o 'from [0-9.]*' | awk '{print $2}' | sort | uniq -c \
    | awk '{printf "  %-16s %s\n", $2, $1}'
printf 'cleanup: %s --clean\n' "$0"
