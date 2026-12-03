# DOMAIN PACKET — BLUE TEAM AND SOC OPERATIONS

## Alert triage loop

`ingest -> enrich -> scope -> decide -> escalate or close -> document`

For every alert: identify the source, the asset, the user, the process lineage, and the network context before forming a theory. Enrichment comes first; conclusion comes last.

## Triage method

1. Validate the signal: is the telemetry real, and is the rule behaving as written?
2. Establish the timeline: first observation, last observation, and every related event in between.
3. Scope the asset: other alerts on the same host, same user, same hash, same destination.
4. Determine benign or malicious with a stated reason. "Looks fine" is not a reason.
5. If malicious, contain first and ask questions second, within your authority.

## Common investigations

- Process injection: parent process, command line, handle access to LSASS, remote thread creation, subsequent network connections.
- Suspicious authentication: impossible travel, new geography, new device, failed-then-success patterns, privilege changes.
- Malware detection: file path, hash reputation, signature coverage, persistence mechanism, execution chain.
- Exfiltration: destination reputation, volume, timing, protocol, user context.

## Escalation

Escalate with a package, not a sentence: host, user, timestamps, artifacts, the ATT&CK technique, what you did, what you need authority to do. Hand off with a written state so the next analyst doesn't restart.

## Shift discipline

Every closed alert carries a disposition code and a one-line rationale. Every false positive carries a rule ID and a tuning recommendation. Metrics are mean time to triage, mean time to contain, and the false-positive rate by rule.

## Deliverable

`Alert ID — source — asset — timeline — scope — verdict with reason — actions taken — escalation — tuning note`
