/**
 * ADR-0007 §12.4.1 / §12.3 — event translation for the pinned OpenCode 2.1.2 base.
 *
 * 2.1.2 removed `message.aborted` and `session.compacted` from the public event
 * surface. An abort arrives as `message.updated` carrying
 * `info.error.name === "MessageAbortedError"`; compaction arrives as
 * `session.compaction.started` / `.ended`. The 2.4-shaped UI still expects the
 * old names, so this module synthesizes them and passes everything else through
 * by identity (no copy, no field rewriting).
 */

export const ABORT_ERROR_NAME = "MessageAbortedError";

/** Compaction spellings accepted at the shim boundary. */
export const COMPACTION_EVENTS = Object.freeze(
  new Set(["session.compaction.ended", "session.compaction", "session.compacted"]),
);

/**
 * Event types that disarm the autonomous loop in the live plugin
 * (~/.stealthcode/config/opencode/plugins/autonomous-loop/index.js).
 *
 * Unconditional deactivations: session.deleted, the three compaction
 * spellings, message.aborted / message.removed, and message.updated with the
 * abort error. Conditional deactivations: session.error (abort signature or
 * 1000 identical errors), session.status / session.idle (idle handler finishes
 * the auto-complete loop). Use isLoopKillEvent() when the condition matters.
 */
export const LOOP_KILL_EVENTS = Object.freeze(
  new Set([
    "session.deleted",
    "session.compaction.ended",
    "session.compaction",
    "session.compacted",
    "message.aborted",
    "message.removed",
    "message.updated",
    "session.error",
    "session.status",
    "session.idle",
  ]),
);

function eventInfo(rawEvent) {
  return rawEvent?.properties?.info ?? rawEvent?.data?.info ?? {};
}

function eventProperties(rawEvent) {
  return rawEvent?.properties ?? rawEvent?.data ?? {};
}

function isAbortUpdate(rawEvent) {
  const name = eventInfo(rawEvent)?.error?.name;
  return (
    name === ABORT_ERROR_NAME ||
    (typeof name === "string" && /messageabortederror/i.test(name))
  );
}

function synthesize(rawEvent, type) {
  return {
    ...rawEvent,
    type,
    properties: { ...eventProperties(rawEvent) },
  };
}

/**
 * Normalize one base-2.1.2 event for a 2.4-shaped UI consumer.
 * Pass-through events keep their original object identity.
 */
export function translateEvent(rawEvent) {
  if (!rawEvent || typeof rawEvent !== "object") return rawEvent;

  if (rawEvent.type === "message.updated" && isAbortUpdate(rawEvent)) {
    return synthesize(rawEvent, "message.aborted");
  }
  if (COMPACTION_EVENTS.has(rawEvent.type)) {
    return synthesize(rawEvent, "session.compacted");
  }
  return rawEvent;
}

/** Translate an array of events in order. */
export function translateEvents(rawEvents) {
  if (!Array.isArray(rawEvents)) return [];
  return rawEvents.map((event) => translateEvent(event));
}

/** True when the event would deactivate the live loop, including conditions. */
export function isLoopKillEvent(rawEvent) {
  if (!rawEvent || typeof rawEvent !== "object") return false;
  const type = rawEvent.type;

  if (type === "message.updated") return isAbortUpdate(rawEvent);

  if (type === "session.status") {
    const props = eventProperties(rawEvent);
    const status = props.status?.type ?? props.status?.status ?? props.status ?? "";
    return status === "idle";
  }

  if (type === "session.error") {
    const props = eventProperties(rawEvent);
    const error = props.error ?? {};
    return /abort|messageaborted|cancel/i.test(
      `${error?.name ?? ""} ${error?.message ?? ""}`,
    );
  }

  return LOOP_KILL_EVENTS.has(type);
}
