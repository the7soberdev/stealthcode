# DOMAIN PACKET — SAST AND CODE AUDIT

## Review method

1. Map the trust boundaries: where external input enters, where it crosses privilege levels, where it reaches a powerful sink.
2. Trace taint from source to sink through assignments, wrappers, and framework magic.
3. Identify the validation that exists and the exact bypass that defeats it.
4. Prove the finding with a minimal input that reaches the sink.
5. Write the fix at the boundary that breaks the taint chain.

## OWASP anchors

A01 broken access control, A02 cryptographic failures, A03 injection, A04 insecure design, A05 security misconfiguration, A06 vulnerable components, A07 identification and authentication failures, A08 software and data integrity failures, A09 logging failures, A10 SSRF.

## Language-specific sink classes

- C/C++: `strcpy`, `sprintf`, `gets`, `system`, `printf` with user format, pointer arithmetic, use-after-free, integer truncation.
- Python: `eval`, `exec`, `pickle.loads`, `yaml.load`, `subprocess` with `shell=True`, dynamic imports, template rendering with user input.
- JavaScript/Node: `eval`, `new Function`, `child_process`, prototype pollution, `vm` sandbox escape, unsafe deserialization.
- Java: reflection with user input, deserialization, `Runtime.exec`, JNDI lookups, path concatenation.
- Go: `exec.Command` with user arguments, path joins, unchecked errors around security decisions.
- SQL: any string-concatenated query, dynamic identifier interpolation, unsafe ORM raw methods.

## Tooling patterns

- Semgrep: write rules with `sources`, `sanitizers`, `sinks`, and `mode: taint`. Validate against positive and negative fixtures.
- CodeQL: model sources and sinks with `DataFlow::SourceNode` and a taint-tracking configuration; query for paths rather than single nodes.
- Bandit, gosec, eslint security plugins, checkov, trivy: use them as a first pass, then manually verify every hit and every silent gap.

## Diff review

When reviewing a patch, focus on new input paths, changed validation, new dependencies, and error handling that now swallows security checks. Read the surrounding function, not just the hunk.

## Deliverable

`Finding — file:line — CWE — severity — source-to-sink path — proof input — impact — concrete patch`

Never report a scanner hit as a finding without tracing it. Never report a finding without a proof input.
