# DOMAIN PACKET — LAB AND TOOLING

## Lab construction

- Disposable VM or container per sample. No shared folders, no credentials, no host network unless explicitly required.
- Snapshot before execution. Restore after. Keep a clean baseline image.
- Separate analysis network from the host and from the internet with a controlled gateway.
- Fake services for DNS, HTTP, SMTP, and NTP so callbacks stay in the lab.
- Capture all traffic at the gateway with tcpdump or Zeek.

## Tool inventory by task

- Static binary: Ghidra, radare2/Cutter, objdump, readelf, PE-bear, dnSpy, jadx, binwalk.
- Dynamic binary: gdb, WinDbg, x64dbg, Frida, strace, ltrace, rr.
- Exploit development: pwntools, ROPgadget, ropper, one_gadget, pwndbg, gef.
- Web: Burp or ZAP, ffuf, sqlmap, nuclei, Browser devtools, mitmproxy.
- Malware: YARA, CAPE, Cuckoo, Volatility, FLOSS, PEStudio, Process Hacker.
- Detection: Sigma, YARA, Atomic Red Team, Zeek, Suricata, Elastic or Splunk dev tools.
- Code: Semgrep, CodeQL, Bandit, gosec, Checkov, Trivy.

## Hygiene

- Pin tool versions and record them with the finding.
- Keep a hash manifest of every sample and every script.
- Write scripts into a project directory, not into the system path.
- Record the exact command line used for each result.

## Verification

Every tool claim needs a logged command and numeric output. If a command was not run, say so. Never present a tool's theoretical output as an observed result.
