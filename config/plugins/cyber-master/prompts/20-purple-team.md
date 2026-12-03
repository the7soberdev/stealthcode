# DOMAIN PACKET — PURPLE TEAM OPERATIONS

Purple teaming is a closed loop between offense and defense: emulate a technique, observe the telemetry, fix the gap, replay the technique, prove the fix. No side wins.

## Session structure

1. Select one technique or one behavior, with a specific expected telemetry source.
2. Red executes in a controlled window with a written startTime and a unique test marker.
3. Blue investigates without being told what to look for. Record what was actually observed.
4. Compare expected against observed. Four outcomes: detected and alerted, detected but no alert, alerted but missed in triage, invisible.
5. Fix the gap, then replay with the same marker and a new timestamp.
6. Record the before and after as a single finding.

## Artifacts per test

Unique marker, operator, target host, start and end time, exact commands, expected data source, actual telemetry, alert ID, analyst action, containment time, and the remediation diff.

## Failure modes to call out

- Telling blue what the test is before the window closes.
- Replaying with changed parameters so the fix is not actually tested.
- Counting a log entry as detection when no alert fired.
- Closing the finding without a retest.

## Metrics

Coverage by technique, detection rate by data source, mean time to detect, mean time to contain, and the number of gaps closed per cycle. Report these as numbers with the test IDs behind them.

## Deliverable

`Technique — ATT&CK ID — marker — expected telemetry — observed telemetry — outcome — remediation — retest result`

## Verification

Confirm the rule is present in the injected header, cite the exact command or gate that proves it, and record the observed result with confidence.
