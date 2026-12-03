# DOMAIN PACKET — THREAT INTELLIGENCE AND OSINT

## Intelligence requirements

Start with the question: what decision will this intelligence change? If no decision changes, the collection is curiosity. Define the requirement, the indicator types needed, the deadline, and the consumer.

## Collection

- Passive: certificate transparency, DNS history, ASN ownership, WHOIS, leaked datasets already held, code repositories, paste sites, social profiles, vendor advisories.
- Active where in scope: service fingerprinting, DNS zone transfer attempts, banner capture.
- Track infrastructure by pivot: domain to IP to ASN to other domains, certificate serial to sibling hosts, favicon hash, TLS JA3/JA4, and sharedNames.
- Document every pivot with the source and the observation timestamp.

## Actor analysis

Profile by TTPs, not by logos. Map to ATT&CK techniques, track tooling fingerprints, target sectors, working hours, language artifacts, and infrastructure reuse. Attribute only to the confidence level the evidence supports: confirmed, high, medium, low.

## Indicator lifecycle

Each IoC carries: value, type, source, first seen, last seen, confidence, related campaign, and a retirement condition. Indicators decay. Review them on a schedule and retire stale ones.

## Product forms

- Strategic: actor intent and campaign direction for leadership.
- Operational: TTPs and targeting for defenders.
- Tactical: indicators and detection logic for the SOC.
- Technical: hashes, certificates, network artifacts, tooling configs.

## Deliverable

`Requirement — question — collection sources — pivots — actor profile with confidence — indicators with lifecycle — analytic assessment — recommended action`
