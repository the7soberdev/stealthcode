/**
 * ADR-0007 §12.4.3 / §12.1 / §12.3 — feature flags for surfaces absent at 2.1.2.
 *
 * Every flag is a disabled stub. Consumers must render an explicitly disabled
 * control with the flag label; no control may look live and do nothing.
 */

export const UNSUPPORTED_SURFACES = Object.freeze([
  "browserV2",
  "speedChip",
  "themeV2",
  "mcpPush",
]);

/** Nine 2.4 protocol groups with no route at 2.1.2. */
export const MISSING_PROTOCOL_GROUPS = Object.freeze([
  "artifact",
  "automation",
  "blob",
  "experimental",
  "job",
  "machine",
  "media",
  "push",
  "usage",
]);

const REASON = "requires newer base";
const FLAG_KEYS = [...UNSUPPORTED_SURFACES, ...MISSING_PROTOCOL_GROUPS];

export const FEATURE_FLAGS = Object.freeze(
  Object.fromEntries(
    FLAG_KEYS.map((key) => [
      key,
      Object.freeze({ available: false, label: REASON, stub: true }),
    ]),
  ),
);

function isFlagKey(feature) {
  return Object.prototype.hasOwnProperty.call(FEATURE_FLAGS, feature);
}

export function isSupported(feature) {
  return isFlagKey(feature) && FEATURE_FLAGS[feature].available === true;
}

export function describeStub(feature) {
  if (!isFlagKey(feature)) {
    return `Unknown feature "${String(feature)}": no implementation in the pinned OpenCode 2.1.2 base.`;
  }
  return `${feature} is a disabled stub — ${REASON} (OpenCode 2.4.x); pinned base is 2.1.2.`;
}

/** Ready-to-spread attributes so a stub control is visibly disabled. */
export function stubControlProps(feature) {
  return {
    disabled: true,
    "aria-disabled": true,
    title: describeStub(feature),
    "data-feature-flag": String(feature),
  };
}
