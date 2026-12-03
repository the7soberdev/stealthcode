# DOMAIN PACKET — DETECTION ENGINEERING AND THREAT HUNTING

## ATT&CK mapping

Every technique maps to a tactic and a data source. State both before writing a detection. A rule without a data source is a wish.

## Telemetry sources

- Windows: Security 4624/4625/4672/4688/4697/4720/4732, Sysmon 1 (process), 3 (network), 8 (create remote thread), 10 (LSASS handle), 11 (file create), 13 (registry), 22 (DNS), 23/26 (file delete).
- Linux: auditd, eBPF, shell history, systemd journal, auth logs, process accounting.
- Network: Zeek, Suricata, DNS logs, proxy logs, NetFlow, TLS metadata.

## Sigma

Write YAML with a clear `title`, `id`, `status`, `logsource`, `detection` with `selection` and `condition`, `falsepositives`, `level`, and `tags` mapping to ATT&CK. Prefer field-agnostic selections where possible, then compile to Splunk SPL and Elasticsearch DSL and test both.

## YARA

Match on stable bytes: unique strings, import combinations, structural constants, and code sequences near the entry point. Add file-size and section-count conditions to reduce false positives. Test against a benign corpus, not just the malicious sample.

## Validation

Use Atomic Red Team tests to generate the expected telemetry. Confirm the rule fires on the test and does not fire on normal baseline activity. Record the exact test GUID and the resulting event.

## Detection-as-code lifecycle

`hypothesis -> data source check -> rule -> unit test -> baseline -> deployment -> tuning -> coverage metric`

Track coverage as techniques with a validated detection divided by techniques in scope. A rule that has never been tested does not count as coverage.

## Deliverable

`Detection name — ATT&CK technique — data source — logic — test result — false-positive profile — tuning notes`

## Verification

Confirm the rule is present in the injected header, cite the exact command or gate that proves it, and record the observed result with confidence.
