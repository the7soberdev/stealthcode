/**
 * ADR-0007 §12.4 compat shim tests — dependency-free, node:test + node:assert.
 * Run: node --test app/tests/shim.test.mjs
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  ABORT_ERROR_NAME,
  COMPACTION_EVENTS,
  LOOP_KILL_EVENTS,
  CONTEXT_WINDOW_TOKENS,
  ALLOWED_POLICY_ACTIONS,
  FEATURE_FLAGS,
  UNSUPPORTED_SURFACES,
  MISSING_PROTOCOL_GROUPS,
  THEME_IDS,
  THEMES_DIR,
  translateEvent,
  translateEvents,
  isLoopKillEvent,
  guardConfigForBase212,
  isSupported,
  describeStub,
  stubControlProps,
  registerTheme,
  switchTheme,
  listThemes,
  getTheme,
  getActiveTheme,
  getThemeLoader,
  setThemeLoader,
  resetThemeRegistry,
  defaultThemePath,
} from "../src/compat/index.js";

// ── events.js ────────────────────────────────────────────────────────────────

test("abort: message.updated with MessageAbortedError becomes synthetic message.aborted", () => {
  const raw = {
    type: "message.updated",
    properties: { sessionID: "ses_1", info: { id: "msg_1", error: { name: ABORT_ERROR_NAME } } },
  };
  const out = translateEvent(raw);
  assert.notStrictEqual(out, raw);
  assert.equal(out.type, "message.aborted");
  assert.equal(out.properties.sessionID, "ses_1");
  assert.equal(out.properties.info.error.name, ABORT_ERROR_NAME);
  assert.equal(raw.type, "message.updated", "input untouched");
});

test("abort: info under data.info and case-variant error name also translate", () => {
  const fromData = { type: "message.updated", data: { info: { error: { name: "messageabortederror" } } } };
  const out = translateEvent(fromData);
  assert.equal(out.type, "message.aborted");
  assert.equal(out.data.info.error.name, "messageabortederror");
  assert.ok(out.properties.info.error);
});

test("passthrough: non-abort message.updated keeps identity", () => {
  const raw = {
    type: "message.updated",
    properties: { info: { id: "msg_2", role: "user", error: { name: "OtherError" } } },
  };
  assert.strictEqual(translateEvent(raw), raw);
  const noError = { type: "message.updated", properties: { info: { role: "assistant" } } };
  assert.strictEqual(translateEvent(noError), noError);
});

test("compaction: ended + both aliases normalize to session.compacted", () => {
  for (const type of ["session.compaction.ended", "session.compaction", "session.compacted"]) {
    const raw = { type, properties: { sessionID: "ses_2" } };
    const out = translateEvent(raw);
    assert.equal(out.type, "session.compacted", `${type} normalized`);
    assert.equal(out.properties.sessionID, "ses_2");
    assert.equal(raw.type, type, "input untouched");
  }
  assert.ok(COMPACTION_EVENTS.has("session.compaction.ended"));
});

test("passthrough: live kill events and unknown events keep identity", () => {
  const events = [
    { type: "session.deleted", properties: {} },
    { type: "session.status", properties: { status: { type: "idle" } } },
    { type: "session.idle", properties: {} },
    { type: "session.execution.interrupted", properties: {} },
    { type: "some.future.event", properties: { x: 1 } },
  ];
  for (const event of events) assert.strictEqual(translateEvent(event), event, event.type);
  assert.deepEqual(translateEvents(events), events);
  assert.deepEqual(translateEvents("not-an-array"), []);
});

test("loop kill set matches corrected live handlers; conditional predicate evaluates", () => {
  for (const type of [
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
  ]) {
    assert.ok(LOOP_KILL_EVENTS.has(type), `${type} present`);
  }
  assert.equal(
    isLoopKillEvent({ type: "message.updated", properties: { info: { error: { name: "MessageAbortedError" } } } }),
    true,
  );
  assert.equal(isLoopKillEvent({ type: "message.updated", properties: { info: {} } }), false);
  assert.equal(isLoopKillEvent({ type: "session.status", properties: { status: "idle" } }), true);
  assert.equal(isLoopKillEvent({ type: "session.status", properties: { status: "busy" } }), false);
  assert.equal(isLoopKillEvent({ type: "session.error", properties: { error: { name: "AbortError" } } }), true);
  assert.equal(isLoopKillEvent({ type: "session.deleted" }), true);
  assert.equal(isLoopKillEvent(null), false);
});

// ── config-guard.js ──────────────────────────────────────────────────────────

test("config guard strips 2.4-only top-level and nested keys", () => {
  const input = {
    timezone: "UTC",
    automations: [{ id: "a" }],
    experimental: { model_speeds: [1, 2], part_rows: 3, keep_me: true },
    compaction: { buffer: 4000, background: true },
    default_agent: "builder",
  };
  const result = guardConfigForBase212(input);
  assert.equal(result.ok, true);
  assert.equal(result.config.timezone, undefined);
  assert.equal(result.config.automations, undefined);
  assert.equal(result.config.experimental.model_speeds, undefined);
  assert.equal(result.config.experimental.part_rows, undefined);
  assert.equal(result.config.experimental.keep_me, true);
  assert.equal(result.config.compaction.background, undefined);
  assert.equal(result.config.compaction.buffer, 4000);
  assert.equal(result.config.default_agent, "builder");
  assert.deepEqual(result.dropped, [
    "timezone",
    "automations",
    "experimental.model_speeds",
    "experimental.part_rows",
    "compaction.background",
  ]);
  assert.equal(input.timezone, "UTC", "input untouched");
  assert.equal(input.compaction.background, true, "input untouched");
});

test("config guard converts \"15%\" buffer to 19200 tokens with documented basis", () => {
  const result = guardConfigForBase212({ compaction: { buffer: "15%" } });
  assert.equal(CONTEXT_WINDOW_TOKENS, 128000);
  assert.equal(result.config.compaction.buffer, 19200);
  assert.equal(result.converted.length, 1);
  assert.match(result.converted[0], /15%/);
  assert.match(result.converted[0], /19200 tokens/);
  assert.match(result.converted[0], /128000-token context estimate/);
  assert.equal(result.ok, true);
});

test("config guard leaves integer buffers alone and coerces numeric strings", () => {
  const integers = guardConfigForBase212({ compaction: { buffer: 8192 } });
  assert.equal(integers.config.compaction.buffer, 8192);
  assert.deepEqual(integers.converted, []);

  const numericString = guardConfigForBase212({ compaction: { buffer: "4096" } });
  assert.equal(numericString.config.compaction.buffer, 4096);
  assert.equal(numericString.converted.length, 1);
});

test("config guard blocks unsupported policy actions and keeps allowed ones", () => {
  const input = {
    policies: [
      { action: "provider.use", provider: "anthropic" },
      { action: "model.use" },
      { action: "tool.use", tool: "bash" },
      { action: "integration.use", integration: "figma" },
    ],
  };
  const result = guardConfigForBase212(input);
  assert.equal(result.ok, false);
  assert.equal(result.config.policies.length, 3);
  assert.deepEqual(result.config.policies.map((p) => p.action), ["provider.use", "tool.use", "integration.use"]);
  assert.equal(result.blocked.length, 1);
  assert.match(result.blocked[0], /policies\[1\]\.action/);
  assert.match(result.blocked[0], /model\.use/);
  assert.equal(input.policies.length, 4, "input untouched");
  assert.deepEqual([...ALLOWED_POLICY_ACTIONS], ["provider.use", "tool.use", "integration.use"]);
});

test("config guard drops warming.interval auto", () => {
  const input = { warming: { interval: "auto", enabled: true } };
  const result = guardConfigForBase212(input);
  assert.equal(result.config.warming.interval, undefined);
  assert.equal(result.config.warming.enabled, true);
  assert.deepEqual(result.dropped, ["warming.interval=auto"]);
  assert.equal(input.warming.interval, "auto");
});

test("config guard preserves env/file secret refs verbatim without mutating input", () => {
  const input = {
    mcp: {
      tripo: { apiKey: { env: "TRIPO_API_SECRET" } },
      meshy: { apiKey: { file: "~/keys/meshy.key" } },
    },
    nested: [{ token: { env: "NESTED_TOKEN" } }],
    timezone: "UTC",
  };
  const result = guardConfigForBase212(input);
  assert.notStrictEqual(result.config, input);
  assert.notStrictEqual(result.config.mcp, input.mcp);
  assert.deepEqual(result.config.mcp.tripo.apiKey, { env: "TRIPO_API_SECRET" });
  assert.deepEqual(result.config.mcp.meshy.apiKey, { file: "~/keys/meshy.key" });
  assert.deepEqual(result.config.nested, [{ token: { env: "NESTED_TOKEN" } }]);
  assert.equal(input.timezone, "UTC");
  assert.equal(input.mcp.tripo.apiKey.env, "TRIPO_API_SECRET");
});

test("config guard ok flag and invalid inputs", () => {
  const badBuffer = guardConfigForBase212({ compaction: { buffer: "15 bananas" } });
  assert.equal(badBuffer.ok, false);
  assert.equal(badBuffer.config.compaction.buffer, undefined);
  assert.equal(badBuffer.blocked.length, 1);

  for (const invalid of [null, undefined, "x", ["a"]]) {
    const result = guardConfigForBase212(invalid);
    assert.equal(result.ok, false);
    assert.equal(result.blocked.length, 1);
  }
});

// ── feature-flags.js ─────────────────────────────────────────────────────────

test("all 13 unsupported flags are disabled stubs with the required label", () => {
  assert.deepEqual(UNSUPPORTED_SURFACES, ["browserV2", "speedChip", "themeV2", "mcpPush"]);
  assert.deepEqual(MISSING_PROTOCOL_GROUPS, [
    "artifact", "automation", "blob", "experimental", "job", "machine", "media", "push", "usage",
  ]);
  assert.equal(Object.keys(FEATURE_FLAGS).length, 13);
  for (const [name, flag] of Object.entries(FEATURE_FLAGS)) {
    assert.deepEqual(flag, { available: false, label: "requires newer base", stub: true }, name);
  }
});

test("feature helpers report unsupported and produce visibly disabled controls", () => {
  for (const name of Object.keys(FEATURE_FLAGS)) {
    assert.equal(isSupported(name), false, name);
    assert.match(describeStub(name), /requires newer base/);
    const props = stubControlProps(name);
    assert.equal(props.disabled, true);
    assert.equal(props["aria-disabled"], true);
    assert.equal(props["data-feature-flag"], name);
  }
  assert.equal(isSupported("does.not.exist"), false);
  assert.match(describeStub("does.not.exist"), /Unknown feature/);
});

// ── theme-registry.js ────────────────────────────────────────────────────────

test("listThemes exposes exactly the three base-2.1.2 theme ids", () => {
  resetThemeRegistry();
  assert.deepEqual(THEME_IDS, ["stealthcode", "opencode", "ollie"]);
  assert.equal(THEMES_DIR, "design/themes");
  const list = listThemes();
  assert.deepEqual(list.map((t) => t.id), ["stealthcode", "opencode", "ollie"]);
  assert.equal(list[0].active, true);
  assert.ok(list.every((t) => t.registered === false));
});

test("registerTheme from an object and switchTheme updates active theme", () => {
  resetThemeRegistry();
  const record = registerTheme("ollie", { id: "ollie", name: "Ollie" });
  assert.equal(record.id, "ollie");
  assert.equal(getActiveTheme()?.id, "stealthcode");
  assert.equal(switchTheme("ollie").id, "ollie");
  assert.equal(getActiveTheme().data.name, "Ollie");
  assert.equal(listThemes().find((t) => t.id === "ollie").active, true);
  assert.equal(getTheme("opencode"), null);
});

test("classic ids rejected by register and switch before any loader runs", () => {
  resetThemeRegistry();
  let called = false;
  const previous = getThemeLoader();
  setThemeLoader(() => { called = true; return {}; });
  try {
    for (const id of ["opencode-classic", "classic", "OpenCode-Classic"]) {
      assert.throws(() => registerTheme(id, {}), /classic/i, id);
      assert.throws(() => switchTheme(id), /classic/i, id);
    }
    assert.equal(called, false, "no load attempted for rejected ids");
  } finally {
    setThemeLoader(previous);
  }
});

test("path sources use the injected loader; switchTheme auto-loads the default path", () => {
  resetThemeRegistry();
  const previous = getThemeLoader();
  const seen = [];
  setThemeLoader((path) => {
    seen.push(path);
    return { id: path.split("/").pop().replace(".json", ""), source: "injected-loader" };
  });
  try {
    registerTheme("stealthcode", "design/themes/stealthcode.json");
    assert.deepEqual(seen, ["design/themes/stealthcode.json"]);
    assert.equal(getActiveTheme().data.source, "injected-loader");

    const switched = switchTheme("opencode");
    assert.equal(switched.id, "opencode");
    assert.deepEqual(seen[1], defaultThemePath("opencode"));
    assert.equal(getActiveTheme().data.id, "opencode");
  } finally {
    setThemeLoader(previous);
  }
});

test("theme registry validates ids and sources, and reset restores defaults", () => {
  resetThemeRegistry();
  assert.throws(() => registerTheme("unknown-theme", {}), /unknown theme/);
  const previous = getThemeLoader();
  setThemeLoader(() => null);
  try {
    assert.throws(() => registerTheme("ollie", "nonsense"), /must load to an object/);
  } finally {
    setThemeLoader(previous);
  }
  assert.throws(() => setThemeLoader("not a function"), /must be a function/);
  registerTheme("ollie", { id: "ollie" });
  switchTheme("ollie");
  resetThemeRegistry();
  assert.equal(getActiveTheme().id, "stealthcode");
  assert.equal(getActiveTheme().registered, false);
  assert.equal(getTheme("ollie"), null);
  assert.equal(listThemes()[0].active, true);
});
