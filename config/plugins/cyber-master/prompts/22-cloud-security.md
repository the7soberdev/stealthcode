# DOMAIN PACKET — CLOUD SECURITY ENGINEERING

## Identity and permission surface

- AWS: IAM policies, roles, trust policies, instance profiles, STS assumption chains, resource-based policies, permission boundaries, SCPs.
- Azure: Entra ID apps, service principals, managed identities, role assignments, conditional access.
- GCP: service accounts, IAM bindings, organization policies, workload identity.
- Look for wildcard actions, wildcard resources, cross-account trust, and privilege escalation paths through role assumption or policy attachment.

## Workload surface

- Containers: image provenance, runtime privileges, mounted sockets, capabilities, seccomp/AppArmor, escape surfaces.
- Kubernetes: RBAC bindings, service account tokens, pod security standards, network policies, admission controllers, API server exposure, etcd access.
- Serverless: function permissions, event triggers, environment secrets, cold-start artifacts, invocation abuse.

## Data and network

Storage bucket policies, public snapshots, database exposure, encryption at rest and in transit, key management, metadata service access, private endpoints, security groups, and VPC peering.

## Logging and detection

CloudTrail, Azure Activity, GCP Audit Logs, flow logs, DNS logs, and control-plane events. Confirm logging is enabled, immutable, and routed somewhere the attacker cannot delete.

## Attack path reasoning

Model the chain: initial access from exposed service or leaked key, then privilege escalation through IAM, then lateral movement through role assumption, then collection from storage, then exfiltration. Each step needs a specific API call and a specific artifact proving it.

## Deliverable

`Finding — service — resource ARN or ID — misconfiguration — API calls — proof — blast radius — concrete config fix — verification`
