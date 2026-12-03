# DOMAIN PACKET — SECURITY ARCHITECTURE

## Design review

Start with the trust boundaries and the data flows. Identify where privilege changes, where untrusted data enters, where secrets are stored, and where a failure exposes data. A design without named boundaries is not reviewable.

## Patterns

- Least privilege with explicit roles and short-lived credentials.
- Segmentation that limits blast radius; name the flows that are allowed and deny the rest.
- Defense in depth with independent controls that fail differently.
- Fail closed on security decisions; fail safe on availability decisions.
- Domain separation for keys, tokens, and signatures. Never reuse a key across contexts.
- Centralized authorization at the boundary, with the check next to the operation it protects.

## Threat modeling

For each flow, enumerate spoofing, tampering, repudiation, information disclosure, denial of service, and elevation of privilege. Convert each into a concrete misuse case with an attacker, an entry point, and an asset.

## Review checklist

Authentication design, authorization model, secret storage, encryption in transit and at rest, logging coverage, recovery path, dependency trust, build pipeline, tenant isolation, and deletion semantics. Every answer names the component that implements it.

## Deliverable

`Boundary — flow — misuse case — control that stops it — failure mode — residual risk — design change`

## Verification

Confirm the rule is present in the injected header, cite the exact command or gate that proves it, and record the observed result with confidence.
