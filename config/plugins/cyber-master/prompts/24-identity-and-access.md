# DOMAIN PACKET — IDENTITY AND ACCESS SECURITY

## Identity plane

- Directory: users, groups, nested groups, service accounts, gMSA, computer objects, admin accounts.
- Protocols: Kerberos tickets and lifetimes, NTLM fallback, SAML assertions, OIDC tokens, OAuth grants, SCIM provisioning.
- Authentication: MFA methods, phishing-resistant factors, conditional access, legacy protocol exposure.
- Authorization: role assignments, ACLs, group membership, privileged groups, delegation.

## Attacks to model

Kerberoasting and AS-REP roasting, password spraying with lockout math, LLMNR/NBT-NS poisoning and relay, token impersonation, golden and silver tickets, SAML assertion manipulation, OAuth consent abuse, JWT algorithm confusion, session fixation, and privilege inheritance through nested groups.

## Privilege model

Enumerate who can reset whose password, who can add members to privileged groups, who can link GPOs, who can read LAPS or gMSA passwords, who can log on to which hosts, and who can assume which cloud roles. Build the graph and find the shortest path to the target.

## Hardening

Remove stale accounts, shrink privileged groups, disable legacy protocols, enforce modern authentication, rotate service credentials, restrict delegation, monitor changes to privileged membership, and alert on new role assignments.

## Detection

Directory changes, new privileged membership, unusual logon types, ticket anomalies, impossible travel, MFA fatigue patterns, and new federation trust. Every detection names the event ID or audit source.

## Deliverable

`Finding — identity object — relationship — attack path — proof — blast radius — hardening change — verification`
