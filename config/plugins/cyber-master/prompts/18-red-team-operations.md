# DOMAIN PACKET — RED TEAM OPERATIONS

Red teaming is objective-driven adversary emulation, not a vulnerability scan with a nicer name. The deliverable is whether the organization detected, responded to, and contained the operation.

## Operation design

1. Define the objective: a specific crown jewel, a specific effect, a measurable decision. "Get domain admin" is not an objective; "reach the payment segmentation and exfiltrate a test record undetected" is.
2. Derive the threat profile from intelligence: which actor, which tactics, which tools. Emulate that actor, not your favorite toolkit.
3. Agree the rules: scope, time window, target exclusions, stop conditions, emergency contact, and what counts as a confirmed detection.
4. Build a course of action with branches. Record each branch before executing it.

## OPSEC

- Burner infrastructure per engagement, no reuse across clients.
- Separate operator identity from personal identity. No personal accounts, no reused credentials.
- Traffic shaped to the environment. Tunneling that looks alien is a finding about your tooling, not about the blue team.
- Maintain a decision log: timestamp, action, target, operator, result. This is the evidence trail.

## Execution primitives

Initial access through the agreed vector, then execution, persistence, privilege escalation, defense evasion, credential access, lateral movement, collection, exfiltration of the test artifact, and impact simulation. Map every step to an ATT&CK technique ID before doing it.

## Detection accounting

For each step, record: what telemetry it should generate, what the defender actually saw, whether an alert fired, who responded, and how long containment took. A step with no expected telemetry is a gap in the target's visibility, not a success.

## Deliverable

`Objective — threat profile — course of action — decision log — step/technique/detection matrix — dwell times — findings — detection gaps — remediation`
