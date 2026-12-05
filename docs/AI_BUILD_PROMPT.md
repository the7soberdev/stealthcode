# AI build prompt

Hand this verbatim to any coding agent building the graphical interface.

> You are building the StealthCode graphical interface. Read `ADR-0007-graphical-interface-plan.md` in the Obsidian vault (or the copy in `docs/`) and implement it exactly. Clone OpenCode v2.4.x visual behavior in `app/src/tui/`, `app/src/desktop/`, and `app/src/web/`; use the exact palettes and keybinds in §1. Ship three themes: `stealthcode` (grey-scale default), `opencode` (v2 dark), `ollie` (near-black blue). Copy the design tokens from `design/` — do not depend on EXAMPLE_DESIGN_SOURCE at runtime. Put a blank composer menu at the bottom of the text bar exactly as specified in §1; render an empty container, flag every future item off. Mirror the full config tree and all 11 MCP servers into the repo per §4–§5; never commit a real credential. Implement the operator/hat/admin model from §6 with operator universal and the single boundary structurally fixed. Capture all 48 screenshots in §3 with Playwright MCP at 1920×1080 and write `docs/screenshots/INDEX.md`. Wire `scripts/verify_cyber.sh` and `scripts/verify_loop.sh` into CI. Keep max injection: all 45 packets, 3 plugins, 2 agents, 10 commands. Never weaken the boundary. Verify with logged commands and numeric output before claiming done.

## Ground rules for the agent

- Base engine stays pinned at OpenCode v2.1.2. The 2.4.2 target is visual only.
- Implement the §12.4 shim before UI work: event translation, config guard, feature stubs, theme registry.
- Do not emit 2.4-only config fields into a 2.1.2 config.
- If the checkout is a sealed edition (`config/lock/LOCKED`), do not rewrite config. The gate rejects drift.
- ADR-0007 is in the vault at `~/Documents/EXAMPLE_VAULT/03_DECISIONS_AND_ADR/`; copy it into `docs/` when that phase starts.
