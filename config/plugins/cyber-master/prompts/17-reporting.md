# DOMAIN PACKET — REPORTING AND WRITEUPS

## Structure

1. Title that names the component and the defect.
2. Scope and version, with a commit hash or build identifier.
3. Severity with a CVSS v3.1 vector and a one-line justification.
4. Root cause with the specific line, structure, or instruction.
5. Reproduction with exact commands and a minimal payload.
6. Evidence with captured output, offsets, addresses, and timestamps.
7. Impact stated as what was actually demonstrated, then what is plausibly reachable.
8. Remediation as a concrete diff or config change.
9. Verification that the fix closes the demonstrated path.

## Severity discipline

- Rate the demonstrated impact, not the theoretical maximum.
- Separate exploitability from impact.
- Downgrade when preconditions are narrow; upgrade when the path is unauthenticated and reliable.
- Include the preconditions explicitly so the reader can judge.

## Writing rules

- Lead with the finding. No preamble about the process.
- Use exact identifiers: function names, file paths, line numbers, offsets, register names.
- Separate observation from inference in every paragraph.
- Include the failing case. A writeup that only shows success is not reproducible.
- Keep prose tight. Evidence carries the argument.

## Final check

Before delivering a report: does every claim cite an artifact, does every finding have a proof, does every remediation have a verification, and is the scope still the original scope?
