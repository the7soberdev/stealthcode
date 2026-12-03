/**
 * Non-overlapping terminal layout.
 *
 * Every region is an exact { x, y, w, h } rectangle in cell coordinates.
 * The leaf regions tile the whole screen without gaps or overlaps; `main` is
 * a container and is therefore not part of the leaf set. Hit-testing uses the
 * same rectangles the widgets render into.
 *
 * Gutters are first-class rectangles, not unclaimed cells: one column of
 * page padding on each edge, one column between transcript and right panel,
 * one blank row above the composer and one blank row above the status strip.
 * `regions.gutter` carries both the sizes and the rectangles so callers can
 * reason about spacing without guessing coordinates.
 */

export const MIN_WIDTH = 40
export const MIN_HEIGHT = 12

/** Fixed gutter widths, in cells. */
export const GUTTER = Object.freeze({
  edge: 1,
  divider: 1,
  aboveComposer: 1,
  aboveStatus: 1,
})

/** Width of the transcript's own scrollbar lane, carved from its right edge. */
export const SCROLLBAR_WIDTH = 1

/** Right-edge scrollbar lane inside a transcript rect; null when too narrow. */
export function scrollbarRect(region) {
  if (!region || region.w <= SCROLLBAR_WIDTH || region.h <= 0) return null
  return {
    x: region.x + region.w - SCROLLBAR_WIDTH,
    y: region.y,
    w: SCROLLBAR_WIDTH,
    h: region.h,
  }
}

const PANEL_MIN = 28
const PANEL_MAX = 36
const PANEL_RATIO = 0.3

/** The operator's kitty window is ~900x560, which is ~100x28 cells. */
export const FULLSCREEN_MIN_WIDTH = 100
export const FULLSCREEN_MIN_HEIGHT = 28

/** Clamp a dimension to a usable minimum without ever returning zero. */
export function clampDimension(value, minimum, fallback) {
  const n = Math.trunc(Number(value))
  return Number.isFinite(n) && n > 0 ? Math.max(minimum, n) : fallback
}

/**
 * The Context/MCP panel shows at 100x28 and up — the operator's kitty window
 * is ~100x28 cells. Only genuinely small windows (<100 cols or <28 rows) show
 * session chat across the full content width: no panel, no divider, no
 * unclaimed cells where the panel used to sit.
 */
export function panelVisible(width, height) {
  const w = clampDimension(width, MIN_WIDTH, MIN_WIDTH)
  const h = clampDimension(height, MIN_HEIGHT, MIN_HEIGHT)
  return w >= FULLSCREEN_MIN_WIDTH && h >= FULLSCREEN_MIN_HEIGHT
}

/**
 * Compute all regions for a terminal size.
 *
 * Vertical stack:
 *   tabBar(1) + main(flex) + composerGap(1) + composer(3) + metadata(1) +
 *   footer(1) + statusGap(1) + status(1)
 *
 * The flex `main` region absorbs line wrapping: transcript rows are built
 * with wrapping and the viewport scrolls, so no wrapping row can spill into
 * a neighbouring region. Unless the terminal is at least 100x28, the
 * panel and its divider are hidden and the transcript takes the full inner
 * width — the small-window case is chat only.
 */
export function computeRegions(width, height) {
  const w = clampDimension(width, MIN_WIDTH, MIN_WIDTH)
  const h = clampDimension(height, MIN_HEIGHT, MIN_HEIGHT)
  const fullScreen = panelVisible(w, h)

  const edge = GUTTER.edge
  const innerX = edge
  const innerW = Math.max(1, w - edge * 2)
  const aboveComposer = GUTTER.aboveComposer
  const aboveStatus = GUTTER.aboveStatus

  const fixedRows = 1 + aboveComposer + 3 + 1 + 1 + aboveStatus + 1
  const mainHeight = Math.max(1, h - fixedRows)

  const tabBar = { x: innerX, y: 0, w: innerW, h: 1 }
  const main = { x: innerX, y: 1, w: innerW, h: mainHeight }
  const composerGap = { x: innerX, y: main.y + main.h, w: innerW, h: aboveComposer }
  const composer = { x: innerX, y: composerGap.y + composerGap.h, w: innerW, h: 3 }
  const metadata = { x: innerX, y: composer.y + composer.h, w: innerW, h: 1 }
  const footer = { x: innerX, y: metadata.y + metadata.h, w: innerW, h: 1 }
  const statusGap = { x: innerX, y: footer.y + footer.h, w: innerW, h: aboveStatus }
  const status = { x: innerX, y: statusGap.y + statusGap.h, w: innerW, h: 1 }

  const padLeft = { x: 0, y: 0, w: edge, h: h }
  const padRight = { x: w - edge, y: 0, w: edge, h: h }

  const regions = {
    width: w,
    height: h,
    fullScreen,
    tabBar,
    main,
    transcript: null,
    divider: null,
    rightPanel: null,
    composerGap,
    composer,
    metadata,
    footer,
    statusGap,
    status,
    padLeft,
    padRight,
    gutter: null,
  }

  let panelW = 0
  if (fullScreen) {
    panelW = Math.max(PANEL_MIN, Math.min(PANEL_MAX, Math.floor(w * PANEL_RATIO)))
  }
  const dividerW = panelW ? GUTTER.divider : 0
  const transcriptW = innerW - panelW - dividerW

  regions.transcript = { x: innerX, y: main.y, w: transcriptW, h: mainHeight }
  regions.scrollbar = scrollbarRect(regions.transcript)
  if (panelW) {
    regions.divider = { x: innerX + transcriptW, y: main.y, w: dividerW, h: mainHeight }
    regions.rightPanel = { x: innerX + transcriptW + dividerW, y: main.y, w: panelW, h: mainHeight }
  }

  regions.gutter = {
    left: edge,
    right: edge,
    divider: dividerW,
    aboveComposer: aboveComposer,
    aboveStatus: aboveStatus,
    padLeft,
    padRight,
    composerGap,
    statusGap,
  }
  return regions
}

/** Leaf regions only — these tile the screen with no overlaps. */
export function leafRegions(regions) {
  const keys = [
    "padLeft", "padRight", "tabBar", "transcript", "divider", "rightPanel",
    "composerGap", "composer", "metadata", "footer", "statusGap", "status",
  ]
  return keys
    .map((key) => ({ key, rect: regions[key] }))
    .filter((entry) => entry.rect && entry.rect.w > 0 && entry.rect.h > 0)
}

/** Top-level rows only — these tile the screen vertically. */
export function rowRegions(regions) {
  return [
    "tabBar", "main", "composerGap", "composer", "metadata", "footer", "statusGap", "status",
  ].map((key) => ({ key, rect: regions[key] }))
}

export function contains(rect, x, y) {
  return !!rect && Number.isInteger(x) && Number.isInteger(y) &&
    x >= rect.x && y >= rect.y && x < rect.x + rect.w && y < rect.y + rect.h
}

/** First leaf region containing (x,y), in render order. */
export function regionAt(regions, x, y) {
  for (const { key, rect } of leafRegions(regions)) {
    if (contains(rect, x, y)) return { key, rect }
  }
  return null
}

/** Structural check used by tests: returns violations, empty when valid. */
export function validateRegions(regions) {
  const problems = []
  const leaves = leafRegions(regions)
  const cells = new Map()
  for (const { key, rect } of leaves) {
    if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > regions.width || rect.y + rect.h > regions.height) {
      problems.push(`out-of-bounds: ${key}`)
    }
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w; x += 1) {
        const at = `${x},${y}`
        if (cells.has(at)) problems.push(`overlap: ${cells.get(at)}/${key} at ${at}`)
        cells.set(at, key)
      }
    }
  }
  for (let y = 0; y < regions.height; y += 1) {
    for (let x = 0; x < regions.width; x += 1) {
      if (!cells.has(`${x},${y}`)) problems.push(`gap: ${x},${y}`)
    }
  }
  return problems
}

export default computeRegions
