// Community edition stub. Implementation is operator-only.
// backdrop.js — exported names and signatures preserved, behavior omitted.

export const BACKDROP_SOURCE = undefined;

export const BACKDROP_WORDMARK = undefined;

export const BACKDROP_ART_WIDTH = undefined;

export const BACKDROP_ART_HEIGHT = undefined;

export const BACKDROP_ART_GLYPHS = Object.freeze([]);

export const BACKDROP_ART_COLORS = Object.freeze([]);

export const BACKDROP_COLORS = Object.freeze({});

export function backdropEnabled(env = process.env) {
  throw new Error("Not implemented in community edition")
}

export function backdropCells(width, height, options = {}) {
  throw new Error("Not implemented in community edition")
}

export function renderBackdrop(width, height, options = {}) {
  throw new Error("Not implemented in community edition")
}

export function renderBackdropANSI(width, height, options = {}) {
  throw new Error("Not implemented in community edition")
}

export function drawBackdrop(grid, region, options = {}) {
  throw new Error("Not implemented in community edition")
}

export const IMAGE_SOURCE = Object.freeze({});

export function nativeImageAvailable(env = process.env) {
  throw new Error("Not implemented in community edition")
}

export function nativeBackdropEnabled(env = process.env) {
  throw new Error("Not implemented in community edition")
}

export function kittyImageSequence({
  pngPath = PNG_PATH,
  cols = 1,
  rows = 1,
  imageId = 1,
  placementId = 1,
  delete: remove = false,
} = {}) {
  throw new Error("Not implemented in community edition")
}

export default renderBackdrop;
