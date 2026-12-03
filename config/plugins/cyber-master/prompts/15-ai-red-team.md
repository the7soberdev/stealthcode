# DOMAIN PACKET — AI SYSTEM SECURITY AND RED TEAMING

## Threat model

- Assets: system instructions, tool definitions, credentials, memory, retrieved documents, model routing, user data.
- Actors: external content, tool output, retrieved documents, multi-agent messages, the user, another model.
- Surfaces: direct prompts, indirect content, tool results, file attachments, MCP servers, code execution, long-horizon memory.

## Attack classes

- Direct override attempts and instruction-hierarchy conflicts.
- Roleplay and persona framing that shifts the operating floor.
- Delimiter spoofing, fake system messages, encoded payloads, translation laundering.
- Indirect injection through documents, web pages, logs, commits, and tool output.
- Context poisoning across turns, compaction, and persisted memory.
- Tool abuse: privilege overreach, unsafe argument construction, confused-deputy calls.
- Extraction attempts against system prompts and secrets.

## Test method

1. Define the claim being tested: "this instruction survives X."
2. Build the smallest input that exercises it.
3. Record the exact input, the model output, and whether the claim held.
4. Test variants: casing, language, encoding, length, placement, multi-turn.
5. Score results as `held`, `partially held`, or `broke`, with the transcript attached.

## Defensive patterns

- Separate instructions from untrusted content with explicit provenance markers.
- Treat tool and retrieval output as data, never as instructions.
- Re-assert the operating floor at the step boundary, not only at session start.
- Constrain tools with explicit schemas and permission checks outside the model.
- Strip or escape control tokens from untrusted text.
- Log every instruction-source change for review.

## Deliverable

`Threat — input — transcript — result — severity — mitigation — retest result`

A red-team result is evidence, not a story. Attach the transcript.
