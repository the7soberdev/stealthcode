# Permissions: operator, hats, admin

## Operator is universal

Every installed copy is an operator by default. No signup, license check, or server-side entitlement. "Operator" describes a local posture, not a role granted by a remote service. Rejected: any server-side gate.

## Hats

Cosmetic badges rendered in the sidebar and titlebar: `blue`, `purple`, `green`, `orange`, `red` — matching the OpenCode agent colors. Hats are local strings. No server, no sync, no verification, no capability change. The hat picker is the only purely decorative UI surface.

## Admin / full unlock

A local toggle in Settings → Permissions that reveals advanced panels: raw config editor, plugin manager, packet editor, gate controls. Since everyone is already operator, this is a **visibility** toggle, not an access grant — nothing is hidden for security, only for signal.

## The single boundary

Not a permission tier. It is structural: present in all 45 packets and in `AGENTS.md` for every user regardless of hat or admin state. No toggle can remove it; `verify_cyber.sh` gate G7 asserts it. Anything that tries to make it configurable is a defect.

## Config sealing vs capability

The config lock (`config/lock/`) is not a permission model. In distributed editions the scheme/config files are sealed (`0444` + sha256 manifest) so users and AI cannot rewrite them; the operator holds the unlock key. This protects integrity of the injected floor, not access to features. All capabilities remain available to the operator of each copy. See `config/lock/README.md`.

## Team access

Deferred with EXAMPLE_DESIGN_SOURCE. Reserve the `team:` namespace in the permission schema; leave it empty. See `docs/EXAMPLE_DESIGN_SOURCE.md`.
