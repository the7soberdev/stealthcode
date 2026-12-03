/**
 * ADR-0007 §12.4.2 / §12.2 — config guard for the pinned OpenCode 2.1.2 base.
 *
 * Strips 2.4-only keys, converts percentage compaction buffers to integer
 * tokens, and drops unsupported policy actions. The input object is never
 * mutated. {env:...} and {file:...} secret references are copied atomically:
 * they are never resolved, dereferenced, or rewritten.
 */

/** Estimate basis for percentage buffers: 128K tokens, decimal (128000). */
export const CONTEXT_WINDOW_TOKENS = 128000;

export const ALLOWED_POLICY_ACTIONS = Object.freeze(
  new Set(["provider.use", "tool.use", "integration.use"]),
);

const SECRET_KEYS = ["env", "file"];

function has(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function isSecretRef(value) {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    SECRET_KEYS.some((key) => has(value, key))
  );
}

function deepClone(value, seen = new WeakMap()) {
  if (isSecretRef(value)) return { ...value };
  if (!value || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value);

  if (Array.isArray(value)) {
    const copy = [];
    seen.set(value, copy);
    for (const item of value) copy.push(deepClone(item, seen));
    return copy;
  }

  const copy = {};
  seen.set(value, copy);
  for (const [key, item] of Object.entries(value)) {
    copy[key] = deepClone(item, seen);
  }
  return copy;
}

/**
 * 2.1.2 accepts integer tokens only. "15%" means 15% of the 128000-token
 * context window -> 19200 tokens. Plain numeric strings are coerced to numbers.
 */
function normalizeBuffer(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return { ok: true, changed: !Number.isInteger(value), value: Math.round(value) };
  }
  if (typeof value === "string") {
    const percent = /^\s*(\d+(?:\.\d+)?)%\s*$/.exec(value);
    if (percent) {
      return {
        ok: true,
        changed: true,
        value: Math.round((Number(percent[1]) / 100) * CONTEXT_WINDOW_TOKENS),
      };
    }
    const integer = /^\s*(\d+)\s*$/.exec(value);
    if (integer) return { ok: true, changed: true, value: Number(integer[1]) };
  }
  return { ok: false, changed: false, value: undefined };
}

/**
 * @returns {{ok:boolean, config:object, dropped:string[], converted:string[], blocked:string[]}}
 *   ok is false only when a value had to be blocked (unparseable buffer or an
 *   unsupported policy action). Expected strips/conversions leave ok true.
 */
export function guardConfigForBase212(configObject) {
  const dropped = [];
  const converted = [];
  const blocked = [];

  if (!configObject || typeof configObject !== "object" || Array.isArray(configObject)) {
    return {
      ok: false,
      config: configObject,
      dropped,
      converted,
      blocked: ["config: expected a plain object"],
    };
  }

  const config = deepClone(configObject);

  for (const key of ["timezone", "automations"]) {
    if (has(config, key)) {
      delete config[key];
      dropped.push(key);
    }
  }

  if (config.experimental && typeof config.experimental === "object" && !Array.isArray(config.experimental)) {
    for (const key of ["model_speeds", "part_rows"]) {
      if (has(config.experimental, key)) {
        delete config.experimental[key];
        dropped.push(`experimental.${key}`);
      }
    }
  }

  if (config.compaction && typeof config.compaction === "object" && !Array.isArray(config.compaction)) {
    if (has(config.compaction, "background")) {
      delete config.compaction.background;
      dropped.push("compaction.background");
    }
    if (has(config.compaction, "buffer")) {
      const original = config.compaction.buffer;
      const result = normalizeBuffer(original);
      if (result.ok) {
        config.compaction.buffer = result.value;
        if (result.changed) {
          converted.push(
            `compaction.buffer: ${JSON.stringify(original)} -> ${result.value} tokens (${CONTEXT_WINDOW_TOKENS}-token context estimate)`,
          );
        }
      } else {
        delete config.compaction.buffer;
        blocked.push(
          `compaction.buffer: ${JSON.stringify(original)} is not an integer token count or percentage; dropped`,
        );
      }
    }
  }

  if (Array.isArray(config.policies)) {
    const kept = [];
    config.policies.forEach((policy, index) => {
      const action = policy && typeof policy === "object" ? policy.action : undefined;
      if (action === undefined || ALLOWED_POLICY_ACTIONS.has(action)) {
        kept.push(policy);
        return;
      }
      blocked.push(
        `policies[${index}].action: ${JSON.stringify(action)} unsupported at 2.1.2 — policy dropped`,
      );
    });
    config.policies = kept;
  } else if (config.policies && typeof config.policies === "object") {
    const kept = {};
    for (const [key, policy] of Object.entries(config.policies)) {
      const action = policy && typeof policy === "object" ? policy.action : undefined;
      if (action === undefined || ALLOWED_POLICY_ACTIONS.has(action)) {
        kept[key] = policy;
        continue;
      }
      blocked.push(
        `policies.${key}.action: ${JSON.stringify(action)} unsupported at 2.1.2 — policy dropped`,
      );
    }
    config.policies = kept;
  }

  if (
    config.warming &&
    typeof config.warming === "object" &&
    !Array.isArray(config.warming) &&
    has(config.warming, "interval") &&
    config.warming.interval === "auto"
  ) {
    delete config.warming.interval;
    dropped.push("warming.interval=auto");
  }

  return { ok: blocked.length === 0, config, dropped, converted, blocked };
}
