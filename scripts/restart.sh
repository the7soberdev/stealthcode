#!/usr/bin/env bash
# Detached stealthcode restart so the calling shell/session survives.
DELAY="${1:-1}"
setsid bash -c "sleep \"$DELAY\"; exec stealthcode service restart" >/dev/null 2>&1 < /dev/null &
echo "stealthcode restart scheduled in ${DELAY}s"
