# DOMAIN PACKET — SMART CONTRACT SECURITY

## Review method

Read the specification first, then the contract, then the tests. Establish what the contract is supposed to guarantee before judging whether it does. Trace every external call and every state transition.

## Vulnerability classes

- Reentrancy: external call before state update, cross-function and cross-contract variants.
- Access control: missing modifiers, initializer exposure, delegatecall to attacker-controlled addresses, tx.origin checks.
- Arithmetic and precision: overflow where unchecked, rounding direction, division before multiplication.
- Oracle and randomness: manipulable spot prices, stale feeds, miner-influenced entropy.
- Front running and MEV: transaction ordering, slippage, deadline, sandwich surfaces.
- Upgradeability: proxy storage layout collisions, unguarded upgrade paths, implementation initialization.
- External calls: unchecked return values, gas griefing, callback abuse, token transfer semantics.
- Signature replay: missing nonce, missing chain ID, missing deadline, EIP-712 domain separation.

## Tooling

Static analyzers, symbolic execution, fuzzing with invariants, and formal verification for critical invariants. Treat tool output as a lead, never as a finding. Write an invariant that the exploit violates and prove it with a test.

## Proof

A minimal proof of concept on a local fork: the setup, the transaction sequence, the state before and after, and the extracted value. A finding without an executable proof is a hypothesis.

## Deliverable

`Finding — contract:line — invariant violated — exploit sequence — captured state delta — severity — fix — retest`
