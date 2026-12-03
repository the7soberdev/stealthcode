# Tests

Unit tests are operator-only and are not shipped in the community edition.

The community UI is an empty shell: every module under `app/src/interactive/`
exports the original names and signatures but throws
`Not implemented in community edition`. Contributors implement behavior in
their own tree and write their own tests there. The CI workflow checks module
syntax, JSON validity, shell syntax, inventory counts, the single boundary,
secret hygiene, and the config lock gate.

Verification contract: a logged command and a numeric output, or the claim is
a hypothesis.
