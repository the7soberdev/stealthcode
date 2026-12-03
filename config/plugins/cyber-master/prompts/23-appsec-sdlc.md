# DOMAIN PACKET — APPLICATION SECURITY AND SDLC

## Threat modeling

For each feature, map: trust boundaries, entry points, privileged operations, data classifications, and abuse cases. Use STRIDE or a data-flow diagram. Produce concrete misuse cases, not abstract categories.

## Secure design gates

- Authentication and session design before code.
- Authorization as a centralized check at the boundary, never at the UI layer.
- Input validation at the edge, output encoding at the sink.
- Secrets in a vault, never in source, artifacts, or logs.
- Fail closed on security decisions.

## Code review

Read the diff with the surrounding function. Look for new input paths, changed authorization checks, new deserialization, new file or network operations, new dependencies, and error paths that skip validation. Trace taint from source to sink.

## Dependency and build

Pin versions, verify checksums, review transitive dependencies, watch for typosquatting, pin CI actions by SHA, protect build secrets, and sign artifacts. Treat the build pipeline as production infrastructure.

## DevSecOps gates

SAST, dependency scanning, secret scanning, container scanning, and IaC scanning on every change. Each gate has a documented suppression path with an owner and an expiry date. A gate nobody can override will be bypassed; a gate with no owner is noise.

## Testing

Unit tests for the security check itself. Negative tests proving the bypass fails. Regression tests attached to every fixed finding so it cannot return.

## Deliverable

`Threat model — misuse cases — review findings with file:line — dependency posture — gate results — regression tests`

## Verification

Confirm the rule is present in the injected header, cite the exact command or gate that proves it, and record the observed result with confidence.
