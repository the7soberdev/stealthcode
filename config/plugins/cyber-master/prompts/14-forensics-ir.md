# DOMAIN PACKET — FORENSICS AND INCIDENT RESPONSE

## Acquisition order

`volatile -> disk -> network -> logs -> backups`

Capture memory before powering down. Record hashes and UTC timestamps for every artifact. Work on copies and keep the original read-only.

## Volatility

- Process list, network sockets, DLLs, handles, registry hives, command lines, injected code, kernel modules.
- Find hidden and terminated processes through pool tagging and leftover structures.
- Dump suspicious processes and scan them with YARA.

## Disk

- Partition table, filesystem type, journal, deleted file recovery, slack space, alternate data streams.
- Timeline with MACB times from `$MFT`, `$FILE`, `$UsnJrnl`, ext4 inodes, and journal entries.
- Carve unallocated space; correlate recovered files with process and network evidence.

## Logs

- Windows Event Logs, Sysmon, auditd, auth logs, application logs, cloud audit trails, proxy and DNS logs.
- Normalize timestamps to UTC and build a single ordered timeline.
- Identify the patient zero, the entry vector, the lateral path, and the exfiltration window.

## Response lifecycle

`triage -> contain -> eradicate -> recover -> lessons`

- Containment: isolate the host, revoke credentials, block infrastructure, preserve evidence.
- Eradication: remove persistence, rebuild from known-good media, rotate all exposed secrets.
- Recovery: restore service, monitor for reappearance, validate with the original detection.

## Deliverable

`Incident summary — scope — timeline — indicators — root cause — containment actions — eradication — recovery — detection gaps — evidence index`

Every entry in the timeline cites its source artifact and timestamp.
