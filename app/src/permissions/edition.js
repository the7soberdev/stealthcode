/**
 * ADR-0007 §6 / §12.2 edition detection and config-write guard.
 *
 * Mirrors scripts/{lock,unlock,verify_lock}.sh on disk:
 *   lock.sh    writes config/lock/MANIFEST.sha256, chmod 0444, drops LOCKED;
 *              refuses to seal a tree with config/lock/OPERATOR present.
 *   unlock.sh  requires config/lock/OPERATOR plus a non-empty OPERATOR.key,
 *              removes LOCKED and MANIFEST.sha256.
 *
 * fsLike  = { existsSync(p), statSync?(p), readFileSync?(p) }
 * pathLike = { join(...parts) }  (node:path works; a fake join works in tests)
 * Nothing here resolves or rewrites a credential value.
 */

const F = Object.freeze;

export const LOCK_DIR_PARTS = F(["config", "lock"]);
export const LOCK_FILES = F({
  locked: "LOCKED",
  manifest: "MANIFEST.sha256",
  operator: "OPERATOR",
  operatorKey: "OPERATOR.key",
});

function joinPath(pathLike, parts) {
  if (pathLike && typeof pathLike.join === "function") return pathLike.join(...parts);
  return parts.join("/");
}

/** Minimal path join fallback avoids importing node:path into this module. */
function lockPaths(pathLike) {
  const dir = joinPath(pathLike, LOCK_DIR_PARTS);
  return F({
    dir,
    locked: joinPath(pathLike, [...LOCK_DIR_PARTS, LOCK_FILES.locked]),
    manifest: joinPath(pathLike, [...LOCK_DIR_PARTS, LOCK_FILES.manifest]),
    operator: joinPath(pathLike, [...LOCK_DIR_PARTS, LOCK_FILES.operator]),
    operatorKey: joinPath(pathLike, [...LOCK_DIR_PARTS, LOCK_FILES.operatorKey]),
  });
}

function exists(fsLike, filePath) {
  return typeof fsLike.existsSync === "function" && fsLike.existsSync(filePath) === true;
}

/** Non-empty check uses statSync when available, then readFileSync, then exists. */
function hasContent(fsLike, filePath) {
  if (!exists(fsLike, filePath)) return false;
  if (typeof fsLike.statSync === "function") {
    try {
      const size = fsLike.statSync(filePath)?.size;
      if (typeof size === "number") return size > 0;
    } catch {
      return false;
    }
  }
  if (typeof fsLike.readFileSync === "function") {
    try {
      return String(fsLike.readFileSync(filePath) ?? "").length > 0;
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * Full lock-state read. All four markers are inspected. `operatorWriteReady`
 * is true only when the OPERATOR marker exists and OPERATOR.key has content.
 */
export function inspectEdition(fsLike, pathLike) {
  if (!fsLike || typeof fsLike.existsSync !== "function") {
    throw new TypeError("edition detection requires fsLike.existsSync");
  }
  const paths = lockPaths(pathLike);
  const locked = exists(fsLike, paths.locked);
  const manifest = exists(fsLike, paths.manifest);
  const operatorMarker = exists(fsLike, paths.operator);
  const operatorKey = hasContent(fsLike, paths.operatorKey);
  return F({
    paths,
    locked,
    manifest,
    operatorMarker,
    operatorKey,
    operatorWriteReady: operatorMarker && operatorKey,
  });
}

/**
 * 'locked'  — seal marker, manifest, or no valid operator marker+key (fail closed)
 * 'operator' — OPERATOR marker present with a non-empty OPERATOR.key, no seal
 *
 * Partial states (LOCKED without manifest, manifest without LOCKED, missing or
 * empty key, seal plus operator markers) all resolve to 'locked'.
 */
export function detectEdition(fsLike, pathLike) {
  const state = inspectEdition(fsLike, pathLike);
  if (state.locked || state.manifest) return "locked";
  if (state.operatorWriteReady) return "operator";
  return "locked";
}

/* ── secret refs: never resolve, never rewrite ────────────────────────────── */

/** True for an exact `{env: "..."}` or `{file: "..."}` secret reference. */
export function isSecretRef(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 1) return false;
  return (
    (keys[0] === "env" && typeof value.env === "string") ||
    (keys[0] === "file" && typeof value.file === "string")
  );
}

/**
 * Deep-copy a JSON-shaped config while leaving secret refs byte-for-byte and
 * reference-identical. No environment lookup, no file read, no coercion.
 */
export function preserveSecretRefs(value) {
  if (isSecretRef(value)) return value;
  if (Array.isArray(value)) return value.map(preserveSecretRefs);
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = preserveSecretRefs(item);
    return out;
  }
  return value;
}

/** Secret material is excluded from lock.sh's manifest and is never written. */
export function isSecretMaterialPath(targetPath) {
  const normalized = String(targetPath).replace(/\\/g, "/").toLowerCase();
  return (
    normalized === ".env" ||
    normalized.endsWith("/.env") ||
    normalized.endsWith(".key") ||
    /(^|\/)secrets(\/|$)/.test(normalized)
  );
}

/**
 * Gate a staged config write.
 *
 * @param {"locked"|"operator"} edition from detectEdition
 * @param {string} targetPath staged config path
 * @param {*} [value] optional JSON-shaped config payload
 * @returns {{allowed:boolean, reason?:string, value?:*}}
 *
 * 'operator' can only be obtained from detectEdition when the OPERATOR marker
 * and a non-empty OPERATOR.key exist, so this check enforces that requirement.
 * Secret refs inside `value` are preserved, never resolved.
 */
export function guardConfigWrite(edition, targetPath, value) {
  if (edition !== "locked" && edition !== "operator") {
    return { allowed: false, reason: `unknown edition: ${String(edition)}` };
  }
  if (edition === "locked") {
    return {
      allowed: false,
      reason: "locked edition: config files are sealed and hash-pinned by config/lock/MANIFEST.sha256",
    };
  }
  if (isSecretMaterialPath(targetPath)) {
    return { allowed: false, reason: "secret material paths are never written by the config guard" };
  }
  if (arguments.length < 3) return { allowed: true };
  return {
    allowed: true,
    value: preserveSecretRefs(value),
    note: "stage writes and apply via restart.sh; {env:...}/{file:...} refs preserved verbatim",
  };
}
