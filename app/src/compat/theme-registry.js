/**
 * ADR-0007 §12.4.4 / §12.1 — local three-theme registry for the 2.1.2 base.
 *
 * Dependency-free and browser/node agnostic: no fs, no fetch, no framework.
 * A theme source is either a plain object or a path string. Path strings are
 * handed to an injected loader via setThemeLoader(); in a browser the default
 * loader uses fetch for absolute URLs only. In Node, inject:
 *   setThemeLoader((path) => JSON.parse(readFileSync(path, "utf8")))
 *
 * 2.1.2 has zero occurrences of `opencode-classic`, so any id containing
 * "classic" is rejected before any load is attempted.
 */

export const THEME_IDS = Object.freeze(["stealthcode", "opencode", "ollie"]);
export const THEMES_DIR = "design/themes";

const registry = new Map();
let activeId = "stealthcode";
let loader = defaultLoader;

function defaultThemePath(id) {
  return `${THEMES_DIR}/${id}.json`;
}

function defaultLoader(path) {
  if (typeof fetch === "function" && /^(?:https?:)?\/\//.test(path)) {
    return fetch(path).then((response) => {
      if (!response.ok) {
        throw new Error(`[theme-registry] failed to load ${path}: HTTP ${response.status}`);
      }
      return response.json();
    });
  }
  throw new Error(
    `[theme-registry] no loader configured for "${path}". Call setThemeLoader(fn) ` +
      "with a function that returns a theme object (or a promise of one) for a path.",
  );
}

export function setThemeLoader(fn) {
  if (typeof fn !== "function") {
    throw new TypeError("[theme-registry] theme loader must be a function");
  }
  loader = fn;
  return fn;
}

export function getThemeLoader() {
  return loader;
}

function validateThemeId(id) {
  const key = String(id ?? "");
  if (/classic/i.test(key)) {
    throw new Error(
      `[theme-registry] theme "${key}" is unavailable: opencode-classic does not exist ` +
        "in the pinned 2.1.2 base (ADR-0007 §12.1).",
    );
  }
  if (!THEME_IDS.includes(key)) {
    throw new Error(
      `[theme-registry] unknown theme "${key}". Supported ids: ${THEME_IDS.join(", ")}.`,
    );
  }
  return key;
}

function isPromise(value) {
  return !!value && typeof value === "object" && typeof value.then === "function";
}

function commitTheme(id, data, path) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error(`[theme-registry] theme "${id}" must load to an object`);
  }
  const record = Object.freeze({ id, path, data });
  registry.set(id, record);
  return record;
}

/** Register a theme from an object or from a path resolved by the loader. */
export function registerTheme(id, source) {
  const key = validateThemeId(id);
  const from = source === undefined ? defaultThemePath(key) : source;

  if (typeof from === "string") {
    const loaded = loader(from);
    if (isPromise(loaded)) {
      return loaded.then((data) => commitTheme(key, data, from));
    }
    return commitTheme(key, loaded, from);
  }
  return commitTheme(key, from, from?.path ?? defaultThemePath(key));
}

/** Switch the active theme; an unregistered id is loaded from design/themes/. */
export function switchTheme(id) {
  const key = validateThemeId(id);

  function finish() {
    if (!registry.has(key)) {
      throw new Error(`[theme-registry] theme "${key}" is not registered.`);
    }
    activeId = key;
    return registry.get(key);
  }

  if (registry.has(key)) return finish();
  const prepared = registerTheme(key, defaultThemePath(key));
  if (isPromise(prepared)) return prepared.then(finish);
  return finish();
}

/** All three ids with registration and active state, for a theme picker. */
export function listThemes() {
  return THEME_IDS.map((id) => {
    const record = registry.get(id);
    return {
      id,
      registered: !!record,
      active: id === activeId,
      path: record?.path ?? defaultThemePath(id),
    };
  });
}

export function getTheme(id) {
  const key = validateThemeId(id);
  return registry.get(key) ?? null;
}

export function getActiveTheme() {
  return (
    registry.get(activeId) ?? {
      id: activeId,
      registered: false,
      active: true,
      path: defaultThemePath(activeId),
    }
  );
}

/** Test/hot-reload helper: clears registrations, keeps the configured loader. */
export function resetThemeRegistry() {
  registry.clear();
  activeId = "stealthcode";
}

export { defaultThemePath };
