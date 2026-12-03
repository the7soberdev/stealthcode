// Community edition stub. Implementation is operator-only.
// layout.js — exported names and signatures preserved, behavior omitted.

export const MIN_WIDTH = undefined;

export const MIN_HEIGHT = undefined;

export const GUTTER = Object.freeze({});

export const SCROLLBAR_WIDTH = undefined;

export function scrollbarRect(region) {
  throw new Error("Not implemented in community edition")
}

export const FULLSCREEN_MIN_WIDTH = undefined;

export const FULLSCREEN_MIN_HEIGHT = undefined;

export function clampDimension(value, minimum, fallback) {
  throw new Error("Not implemented in community edition")
}

export function panelVisible(width, height) {
  throw new Error("Not implemented in community edition")
}

export function computeRegions(width, height) {
  throw new Error("Not implemented in community edition")
}

export function leafRegions(regions) {
  throw new Error("Not implemented in community edition")
}

export function rowRegions(regions) {
  throw new Error("Not implemented in community edition")
}

export function contains(rect, x, y) {
  throw new Error("Not implemented in community edition")
}

export function regionAt(regions, x, y) {
  throw new Error("Not implemented in community edition")
}

export function validateRegions(regions) {
  throw new Error("Not implemented in community edition")
}

export default computeRegions;
