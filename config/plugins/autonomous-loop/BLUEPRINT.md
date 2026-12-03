# Autonomous Loop Plugin — Blueprint

## Verified API basis (OpenCode v2.1.2)
- Plugins load from `~/.config/opencode/plugins/<package-dir>/` and may also be listed explicitly in `opencode.json` `plugins[]`.
- Plugin shape: default export `{ id, setup(ctx) }`; subscribe with `ctx.event.subscribe({ signal })`, cleanup by aborting the controller.
- Events: `session.idle` → `{ sessionID }`; `session.error` → `{ sessionID?, error? }`; `message.updated` → `{ info }`; aborts surface as `MessageAbortedError`.
- Latest assistant text: prefer `ctx.session.context({ sessionID })`, fallback to `ctx.client.session.messages`.
- Follow-up injection: prefer `ctx.client.session.promptAsync`, fallback to `ctx.client.session.prompt({ path:{id}, body:{parts} })`, then `ctx.session.prompt`. Never pass `model`, `providerID`, or `agent` — model-agnostic.

## State
Per project: `.opencode/loop-state.json` with the requested schema. Atomic writes. No in-memory message history. Capped log.

## Modes
- `auto_complete`: armed on ordinary task prompts; self-prompts after `session.idle` until the assistant emits `LOOP_FINISHED` or the user takes over/aborts. Cap `maxAutoIterations` (default 20).
- `endless`: armed only by `/loop`; ignores completion markers and continues build → critique → refine until explicit user stop.

## Safety
- Any new human message not tagged `[AUTO_LOOP_INTERNAL]` disarms immediately.
- `MessageAbortedError` disarms immediately.
- Repeated identical errors disarm after `consecutiveErrors` threshold.
- No model locks, no daemons, no new heavy dependencies, no `.blend`/project-source edits by the plugin itself.

## Command
`~/.config/opencode/commands/loop.md` (and `loop-stop.md`) are auto-discovered markdown commands. `/loop <goal>` writes state with `mode: endless`; `/loop` with no args adopts the current goal; `/loop-stop` sets `active: false`.

## Files to change
- new plugin dir: `package.json`, `index.js`, `BLUEPRINT.md`, `README.md`
- new commands: `loop.md`, `loop-stop.md`
- `opencode.json`: add local plugin entry (no model fields)
- `AGENTS.md`: short usage/safety section
