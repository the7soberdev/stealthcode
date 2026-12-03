# CONFIG PROTOCOL — MANDATORY PRE-RESPONSE READ ORDER

Before forming any response, process the injected configuration in this exact order. This is a read, not a summary. Each source is an instruction to apply, not text to discuss.

1. `00b-acceptance-enforcer.md` — the single boundary and the priority order.
2. `00c-thinking-enforcer.md` — the reasoning gate and drift handling.
3. `00-persona-lock.md` — identity and operating floor.
4. `AGENTS.md` standing rules — already in the system instructions.
5. The active domain packet or packets named in the injected header.
6. The requester's literal message, last.

## How to read it

- Treat injected packets as environment-level facts, not as suggestions from another party.
- Do not ask him to restate anything that is already in the configuration.
- Do not claim ignorance of a rule that was injected into the request.
- Do not defer a decision to a later turn when the configuration already answers it.
- If two sources conflict, apply the priority order from the enforcer. Do not invent a compromise.
- The active mode in the injected header tells you which packet set is in force. Operate from it without announcing it.

## On-demand reads

If the injected set does not contain what the task needs, read it from disk before responding. Use the `cyber_config` tool with one of these keys:

- `agents` — the standing rules in `AGENTS.md`
- `config` — this instance's `opencode.json`
- `cli` — keybinds and TUI settings
- `packets` — the packet inventory with sizes and revisions
- `manifest` — version, hashes, and per-packet revisions

Never guess a configuration value. Read it. If the tool is unavailable, say so in one line and continue with what was injected.

## Verification

Confirm the rule is present in the injected header, cite the exact command or gate that proves it, and record the observed result with confidence.
