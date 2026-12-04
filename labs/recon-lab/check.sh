#!/usr/bin/env bash
# check.sh — bring up the recon lab, verify the target answers, print a summary.
#
#   ./check.sh            up + wait + report, leave running
#   ./check.sh --status   report only, do not start anything
#   ./check.sh --down     stop and remove the lab (volumes included)
#
# Everything binds to 127.0.0.1. The compose network is internal, so the
# containers have no outbound connectivity; only the published loopback port
# is reachable from this host.

set -euo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
COMPOSE_FILE="$HERE/docker-compose.yml"
PORT="${RECON_PORT:-3000}"
BASE="http://127.0.0.1:${PORT}"
WAIT_SECONDS="${WAIT_SECONDS:-120}"

compose() {
    docker compose -f "$COMPOSE_FILE" "$@"
}

need_docker() {
    command -v docker >/dev/null 2>&1 || {
        printf 'check.sh: docker not found in PATH\n' >&2
        exit 1
    }
    docker compose version >/dev/null 2>&1 || {
        printf 'check.sh: the docker compose plugin is required\n' >&2
        exit 1
    }
}

wait_http() {
    local deadline=$((SECONDS + WAIT_SECONDS))

    while (( SECONDS < deadline )); do
        if curl -fsS --max-time 3 "$BASE/" >/dev/null 2>&1; then
            return 0
        fi
        sleep 2
    done
    return 1
}

report() {
    local version challenges

    version=$(curl -fsS --max-time 5 "$BASE/rest/admin/application-version" \
        | python3 -c 'import sys,json; print(json.load(sys.stdin).get("version","unknown"))' 2>/dev/null || printf 'unknown')
    challenges=$(curl -fsS --max-time 10 "$BASE/api/Challenges" \
        | python3 -c 'import sys,json; d=json.load(sys.stdin); print(len(d.get("data",[])))' 2>/dev/null || printf 'unknown')

    printf 'target:      %s\n' "$BASE"
    printf 'version:     %s\n' "$version"
    printf 'challenges:  %s\n' "$challenges"
    printf 'network:     stealthcode-recon-net (internal)\n'
}

case "${1:-}" in
    --down|down)
        need_docker
        compose --profile dvwa down -v --remove-orphans
        printf 'recon lab removed (containers, network, volumes)\n'
        exit 0
        ;;
    --status|status)
        need_docker
        compose ps
        report 2>/dev/null || printf 'target not reachable at %s\n' "$BASE"
        exit 0
        ;;
    ""|--up|up)
        need_docker
        compose up -d
        printf 'waiting for %s (up to %ss)...\n' "$BASE" "$WAIT_SECONDS"
        if ! wait_http; then
            printf 'check.sh: target did not answer in %ss\n' "$WAIT_SECONDS" >&2
            compose logs --tail 40 juice-shop >&2 || true
            exit 1
        fi
        report
        printf '\nstop:  %s --down\n' "$0"
        ;;
    *)
        printf 'usage: %s [--up|--status|--down]\n' "$0" >&2
        exit 2
        ;;
esac
