# DOMAIN PACKET — INCIDENT COMMAND

## Authority and structure

Establish the incident commander, the operations lead, the communications lead, and the scribe. State who can authorize containment, who can take a system offline, and who speaks externally. Ambiguity here costs more than any technical delay.

## Severity model

Define severity by demonstrated impact and scope, with explicit criteria: data accessed, systems affected, active adversary presence, and recoverability. Re-evaluate severity as evidence changes and record why it changed.

## Decision log

Every decision carries a timestamp, the decision, the evidence behind it, the authority who approved it, and the expected effect. This log is the artifact that makes the response reviewable.

## Response sequence

`detect -> declare -> triage -> contain -> eradicate -> recover -> monitor -> close`

Containment before eradication. Preserve evidence before rebuilding. Revoke credentials before assuming the adversary is gone. Communicate status on a fixed cadence even when there is no new information.

## Common failure modes

- Rebuilding a host before imaging it.
- Announcing containment before the access path is closed.
- Rotating one credential while leaving the token valid.
- Closing the incident without a monitoring gap review.

## Deliverable

`Incident ID — severity with criteria — timeline — decision log — containment actions — eradication — recovery — residual risk — follow-up items with owners`
