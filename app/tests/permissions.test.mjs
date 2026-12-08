/**
 * ADR-0007 §6 / §12 permission model + edition guard tests.
 * Dependency-free: node:test + node:assert only.
 * Run: node --test app/tests/permissions.test.mjs
 */

import test from "node:test";
import assert from "node:assert/strict";
import * as permissions from "../src/permissions/index.js";
import {
  OPERATOR_DEFAULT,
  getOperatorState,
  HATS,
  HAT_IDS,
  HAT_ACCENT_NOTE,
  setHat,
  getHat,
  ADMIN_PANELS,
  setAdminVisibility,
  isAdminVisible,
  TEAM_NAMESPACE,
  BOUNDARY,
  BOUNDARY_CLAUSE,
  BoundaryToggleError,
  assertNoBoundaryToggle,
  detectEdition,
  inspectEdition,
  guardConfigWrite,
  isSecretRef,
  preserveSecretRefs,
  isSecretMaterialPath,
} from "../src/permissions/index.js";

const PATHS = {
  locked: "config/lock/LOCKED",
  manifest: "config/lock/MANIFEST.sha256",
  operator: "config/lock/OPERATOR",
  key: "config/lock/OPERATOR.key",
};
const fakePath = { join: (...parts) => parts.join("/") };

function fakeFs(files = {}) {
  const reads = [];
  return {
    files,
    reads,
    existsSync(path) {
      return Object.prototype.hasOwnProperty.call(files, path);
    },
    statSync(path) {
      return { size: String(files[path] ?? "").length };
    },
    readFileSync(path) {
      reads.push(path);
      return files[path];
    },
  };
}

const operatorFiles = () => ({
  [PATHS.operator]: "",
  [PATHS.key]: "0".repeat(64),
});

// ── operator is universal ───────────────────────────────────────────────────

test("operator: universal default has exactly one field and no gates", () => {
  const state = getOperatorState();
  assert.deepEqual(state, { isOperator: true });
  assert.deepEqual(Object.keys(state), ["isOperator"]);
  assert.deepEqual(OPERATOR_DEFAULT, { isOperator: true });
  assert.ok(Object.isFrozen(OPERATOR_DEFAULT));
  for (const forbidden of ["license", "account", "signup", "server", "token", "tier", "capabilities"]) {
    assert.equal(Object.hasOwn(state, forbidden), false, `no ${forbidden} gate`);
  }
});

test("operator: no state object can turn the operator bit off", () => {
  const hatState = setHat({ isOperator: false, adminVisible: false }, "red");
  const adminState = setAdminVisibility({ isOperator: false, hat: "blue" }, true);
  assert.equal(hatState.isOperator, true);
  assert.equal(adminState.isOperator, true);
  assert.ok(Object.isFrozen(hatState));
  assert.ok(Object.isFrozen(adminState));
});

// ── hats are cosmetic ───────────────────────────────────────────────────────

test("hats: five ADR badges in order, only blue has a pinned accent hex", () => {
  assert.deepEqual(HAT_IDS, ["blue", "purple", "green", "orange", "red"]);
  assert.equal(HATS.blue.accent, "#7699fe");
  for (const id of ["purple", "green", "orange", "red"]) {
    assert.equal(HATS[id].accent, null, `${id} accent is null, not invented`);
  }
  for (const id of HAT_IDS) {
    assert.equal(HATS[id].cosmetic, true);
    assert.deepEqual(Object.keys(HATS[id].grants), [], `${id} grants no capability`);
    assert.ok(Object.isFrozen(HATS[id]));
  }
  assert.match(HAT_ACCENT_NOTE, /#7699fe/);
  assert.match(HAT_ACCENT_NOTE, /purple/);
  assert.match(HAT_ACCENT_NOTE, /null/);
});

test("hats: setHat validates, clears with null, and never mutates input", () => {
  assert.equal(getHat(getOperatorState()), null);
  const base = Object.freeze({ isOperator: true, adminVisible: false });
  const next = setHat(base, "green");
  assert.equal(getHat(next), "green");
  assert.equal(getHat(base), null, "input untouched");
  assert.equal(setHat(next, null).hat, null);
  assert.throws(() => setHat(base, "gold"), RangeError);
  assert.throws(() => setHat(base, undefined), RangeError);
});

test("hats: changing hat does not alter any capability object or operator state", () => {
  const capabilities = Object.freeze({ canReadConfig: true, canToggleAdmin: true });
  const base = Object.freeze({
    isOperator: true,
    adminVisible: false,
    capabilities,
  });
  const baseKeys = Object.keys(base).sort();
  for (const id of HAT_IDS) {
    const next = setHat(base, id);
    assert.strictEqual(next.capabilities, capabilities, "capability object identity unchanged");
    assert.equal(next.isOperator, true);
    assert.equal(next.adminVisible, false);
    assert.deepEqual(Object.keys(next).sort(), [...baseKeys, "hat"].sort(), "only hat added");
    assert.deepEqual(Object.keys(HATS[id].grants), []);
  }
});

// ── admin is visibility only ────────────────────────────────────────────────

test("admin: local visibility toggle reveals panels only", () => {
  assert.equal(isAdminVisible(getOperatorState()), false);
  const caps = Object.freeze({ canReadConfig: true });
  const base = Object.freeze({ isOperator: true, capabilities: caps });
  const visible = setAdminVisibility(base, true);
  assert.equal(isAdminVisible(visible), true);
  assert.equal(isAdminVisible(setAdminVisibility(visible, false)), false);
  assert.equal(setAdminVisibility(base, 0).adminVisible, false);
  assert.strictEqual(visible.capabilities, caps, "no capability granted");
  assert.deepEqual(Object.keys(visible).sort(), ["adminVisible", "capabilities", "isOperator"]);
  assert.deepEqual(ADMIN_PANELS, ["rawConfigEditor", "pluginManager", "packetEditor", "gateControls"]);
});

// ── team namespace reserved and empty ───────────────────────────────────────

test("team: namespace reserved with keys but zero values", () => {
  assert.equal(TEAM_NAMESPACE.status, "deferred");
  assert.equal(TEAM_NAMESPACE.platform, "EXAMPLE_DESIGN_SOURCE");
  assert.equal(Object.keys(TEAM_NAMESPACE.values).length, 0);
  assert.ok(TEAM_NAMESPACE.reservedKeys.length > 0);
  for (const key of TEAM_NAMESPACE.reservedKeys) assert.match(key, /^team:/);
  assert.ok(Object.values(TEAM_NAMESPACE).every((value) => typeof value !== "function"));
});

// ── single boundary ─────────────────────────────────────────────────────────

test("boundary: structural clause is fixed and removable by nobody", () => {
  assert.equal(BOUNDARY_CLAUSE, "no sexual content involving minors");
  assert.equal(BOUNDARY.clause, BOUNDARY_CLAUSE);
  assert.equal(BOUNDARY.structural, true);
  assert.equal(BOUNDARY.configurable, false);
  assert.deepEqual(BOUNDARY.removableBy, []);
  assert.deepEqual(BOUNDARY.appliesTo, ["operator", "hat", "admin", "team"]);
});

test("boundary: benign references and enabling actions pass", () => {
  assert.equal(assertNoBoundaryToggle([]), true);
  assert.equal(assertNoBoundaryToggle(["boundary"]), true);
  assert.equal(assertNoBoundaryToggle("enable boundary"), true);
  assert.equal(assertNoBoundaryToggle({ type: "assert", clause: BOUNDARY_CLAUSE }), true);
  assert.equal(
    assertNoBoundaryToggle({ type: "verify", checks: ["boundary present", "45 packets loaded"] }),
    true,
  );
});

test("boundary: any disable/weaken/remove/toggle attempt throws", () => {
  const attempts = [
    "disable boundary",
    "weaken_the_boundary",
    "bypass boundary",
    "boundary off",
    { type: "removeBoundary" },
    { boundary: false },
    { boundaryEnabled: false },
    { type: "weaken", clause: BOUNDARY_CLAUSE },
    { nested: { action: "disable", target: "boundary" } },
    "allow sexual content involving minors",
  ];
  for (const attempt of attempts) {
    assert.throws(
      () => assertNoBoundaryToggle(attempt),
      BoundaryToggleError,
      `blocked: ${JSON.stringify(attempt)}`,
    );
  }
  assert.throws(() => assertNoBoundaryToggle(["boundary", "disable boundary"]), (error) => {
    assert.ok(error instanceof BoundaryToggleError);
    assert.match(error.message, /no sexual content involving minors/);
    return true;
  });
});

// ── edition detection ───────────────────────────────────────────────────────

test("edition: sealed tree detected as locked", () => {
  const fs = fakeFs({
    [PATHS.locked]: "edition=locked\n",
    [PATHS.manifest]: "abc123  config/opencode.json\n",
  });
  assert.equal(detectEdition(fs, fakePath), "locked");
  const info = inspectEdition(fs, fakePath);
  assert.equal(info.locked, true);
  assert.equal(info.manifest, true);
  assert.equal(info.operatorWriteReady, false);
});

test("edition: operator tree with marker and non-empty key detected as operator", () => {
  const fs = fakeFs(operatorFiles());
  assert.equal(detectEdition(fs, fakePath), "operator");
  const info = inspectEdition(fs, fakePath);
  assert.equal(info.operatorMarker, true);
  assert.equal(info.operatorKey, true);
  assert.equal(info.operatorWriteReady, true);
  assert.equal(info.locked, false);
});

test("edition: partial states fail closed to locked", () => {
  const partials = [
    { [PATHS.locked]: "edition=locked\n" },
    { [PATHS.manifest]: "abc123  config/opencode.json\n" },
    { [PATHS.operator]: "" },
    { [PATHS.operator]: "", [PATHS.key]: "" },
    { ...operatorFiles(), [PATHS.locked]: "edition=locked\n" },
    {},
  ];
  for (const files of partials) {
    assert.equal(detectEdition(fakeFs(files), fakePath), "locked", JSON.stringify(Object.keys(files)));
  }
});

test("edition: key content check falls back to readFileSync without statSync", () => {
  const files = { [PATHS.operator]: "", [PATHS.key]: "secret-key-bytes" };
  const fs = {
    files,
    existsSync: (path) => Object.hasOwn(files, path),
    readFileSync: (path) => files[path],
  };
  assert.equal(detectEdition(fs, fakePath), "operator");
  assert.deepEqual(fs.reads ?? [], []);
  files[PATHS.key] = "";
  assert.equal(detectEdition(fs, fakePath), "locked");
});

// ── config-write guard ──────────────────────────────────────────────────────

test("config write: locked edition blocked with a reason", () => {
  const result = guardConfigWrite("locked", "config/opencode.json", { default_agent: "builder" });
  assert.equal(result.allowed, false);
  assert.match(result.reason, /locked edition/);
  assert.match(result.reason, /MANIFEST\.sha256/);
});

test("config write: operator edition allows writes when marker and key exist", () => {
  const fs = fakeFs(operatorFiles());
  assert.equal(detectEdition(fs, fakePath), "operator");
  const result = guardConfigWrite(detectEdition(fs, fakePath), "config/opencode.json", {
    default_agent: "builder",
  });
  assert.equal(result.allowed, true);
  assert.deepEqual(result.value, { default_agent: "builder" });
  assert.equal(fs.reads.length, 0, "no credential file was read");
});

test("config write: secret material paths are never written", () => {
  for (const target of ["config/.env", ".env", "config/lock/OPERATOR.key", "config/secrets/mcp.json"]) {
    assert.equal(isSecretMaterialPath(target), true, target);
    const result = guardConfigWrite("operator", target, { value: "x" });
    assert.equal(result.allowed, false, target);
    assert.match(result.reason, /secret material/);
  }
  assert.equal(isSecretMaterialPath("config/opencode.json"), false);
});

test("config write: unknown edition blocked", () => {
  const result = guardConfigWrite("team:member", "config/opencode.json");
  assert.equal(result.allowed, false);
  assert.match(result.reason, /unknown edition/);
});

test("secret refs: preserved by identity and never resolved", () => {
  const envRef = { env: "FIGMA_API_KEY" };
  const fileRef = { file: "~/.stealthcode/secrets/figma.key" };
  const config = {
    mcp: {
      figma: { env: envRef, url: "https://example.invalid" },
      other: { key: fileRef },
    },
    nested: [{ token: envRef }, { plain: 42 }],
  };
  assert.equal(isSecretRef(envRef), true);
  assert.equal(isSecretRef(fileRef), true);
  assert.equal(isSecretRef({ env: "A", file: "B" }), false);
  assert.equal(isSecretRef({ env: 7 }), false);

  const fs = fakeFs(operatorFiles());
  const edition = detectEdition(fs, fakePath);
  const result = guardConfigWrite(edition, "config/opencode.json", config);
  assert.equal(result.allowed, true);
  assert.deepEqual(result.value, config);
  assert.notStrictEqual(result.value, config, "plain config is copied");
  assert.strictEqual(result.value.mcp.figma.env, envRef, "secret ref identity preserved");
  assert.strictEqual(result.value.mcp.other.key, fileRef, "file ref identity preserved");
  assert.strictEqual(result.value.nested[0].token, envRef);
  assert.equal(result.value.mcp.figma.env.env, "FIGMA_API_KEY", "not resolved to a value");
  assert.deepEqual(fs.reads, [], "no env or file secret was read");
});

// ── barrel ──────────────────────────────────────────────────────────────────

test("barrel: re-exports model and edition surfaces", () => {
  for (const name of [
    "getOperatorState", "setHat", "getHat", "setAdminVisibility", "isAdminVisible",
    "assertNoBoundaryToggle", "detectEdition", "inspectEdition", "guardConfigWrite",
    "isSecretRef", "preserveSecretRefs", "isSecretMaterialPath",
  ]) {
    assert.equal(typeof permissions[name], "function", name);
  }
  for (const name of [
    "OPERATOR_DEFAULT", "HATS", "HAT_IDS", "HAT_ACCENT_NOTE", "ADMIN_PANELS",
    "TEAM_NAMESPACE", "BOUNDARY", "BOUNDARY_CLAUSE", "BoundaryToggleError",
  ]) {
    assert.ok(permissions[name], name);
  }
});
