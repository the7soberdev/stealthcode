# autonomous-loop

Model-agnostic dual-mode autonomous self-prompting loop for OpenCode v2.1.2.

## Modes

- `auto_complete` — armed automatically on task-like user prompts. After each `session.idle`, the plugin reads the latest assistant message and, unless it ends with `Finished.` or `ALL REQUIREMENTS VERIFIABLY COMPLETE`, injects a follow-up prompt to continue. Stops at `maxAutoIterations` (default 20).
- `endless` — armed only by `/loop <goal>` or `/loop`. Continues build → critique → refine until the user explicitly stops it.

## Commands

- `/loop <goal>` — activate endless mode with the given goal.
- `/loop` — activate endless mode using the existing/current goal.
- `/loop-stop` — deactivate immediately.

You can also type `stop the loop` or interrupt (Esc / Ctrl+C); both disarm immediately.

## State

Per project: `.opencode/loop-state.json`. Atomic writes, exact schema from the goal. No message history is retained in memory except the last processed assistant message ID.

## Safety

- No model, provider, or agent is hardcoded.
- No heavy daemons; only an event subscription and short idle debounce.
- Any new human message not tagged `[AUTONOMOUS_LOOP_SELF_PROMPT]` disarms the loop.
- `MessageAbortedError` disarms immediately.
- Three repeated identical errors disarm.
- Log capped at 1 MB: `~/.local/share/opencode/log/autonomous-loop.log`.

## Verification

`node --check index.js` and a mock-event harness (see parent task log) were run before install. The plugin never touches `.blend` files or project source code.
