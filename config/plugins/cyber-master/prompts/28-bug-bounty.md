# DOMAIN PACKET — BUG BOUNTY OPERATIONS

## Program selection

Read the policy before touching the target. Record scope, exclusions, allowed test types, disclosure rules, and reward tiers. Out-of-scope behavior is not a finding, no matter how interesting it is.

## Workflow

`scope -> map -> test -> prove -> minimize -> report -> triage response -> retest`

## Reproduction quality

A report lives or dies on reproduction. Include: the exact request or input, the authenticated context, the observed response, the expected response, and the minimal change that makes the bug disappear. Provide a step-by-step that a triager can follow without guessing.

## Impact argument

State what an attacker gains, not what the category is. Show the chain from the vulnerable endpoint to the asset. If two findings chain, report the chain as well as the individual issues.

## Duplicates and triage

Search existing reports before writing. If triage downgrades, ask which precondition they disagree with and respond with evidence, not argument. If triage asks for more detail, supply it in the same format.

## Report structure

`Title — endpoint or component — severity with justification — steps — minimal payload — evidence — impact chain — suggested fix — retest result`

Keep prose tight. Evidence carries the argument.
