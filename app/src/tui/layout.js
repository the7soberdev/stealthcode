/**
 * ADR-0007 §1 — region geometry for the OpenCode v2 TUI clone.
 *
 * Pure arithmetic: no DOM, no terminal, no dependencies. The frame is a stack
 * of rows: tab strip (1), transcript (flexGrow), composer, metadata (1),
 * bottom decoration (1), footer (1). Breakpoints: width < 44 collapses the
 * metadata row, width < 80 hides footer hints, width >= 106 enables a 42-cell
 * vertical tab rail, width >= 108 enables a split pane.
 */

export const REGIONS = Object.freeze({
  TAB_STRIP: "tab-strip",
  TRANSCRIPT: "transcript",
  COMPOSER: "composer",
  METADATA: "metadata",
  BOTTOM_DECORATION: "bottom-decoration",
  FOOTER: "footer",
  VERTICAL_TAB_RAIL: "vertical-tab-rail",
  SIDEBAR: "sidebar",
  SPLIT_PANE: "split-pane",
});

export const LAYOUT_CONSTANTS = Object.freeze({
  TAB_STRIP_HEIGHT: 1,
  METADATA_HEIGHT: 1,
  DECORATION_HEIGHT: 1,
  FOOTER_HEIGHT: 1,
  METADATA_MIN_WIDTH: 44,
  FOOTER_HINTS_MIN_WIDTH: 80,
  RAIL_MIN_WIDTH: 106,
  RAIL_WIDTH: 42,
  SPLIT_MIN_WIDTH: 108,
  CONTENT_MIN_WIDTH: 44,
  CONTENT_PREFERRED_WIDTH: 64,
  SIDEBAR_WIDTH: 42,
  COMPOSER_MIN_ROWS: 1,
});

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function rect(x, y, w, h) {
  return { x, y, w, h };
}

/**
 * Compute every region rectangle for a frame.
 *
 * @param {object}  opts
 * @param {number}  opts.width              total columns
 * @param {number}  opts.height             total rows
 * @param {Array}   [opts.tabs]             tab descriptors (used for slot widths)
 * @param {object}  [opts.composer]         { rows, ... }; rows is textarea height
 * @returns {object} layout with `.regions` keyed by camelCase region names
 */
export function computeLayout(opts = {}) {
  const width = Math.max(1, Math.floor(Number(opts.width ?? 100)) || 1);
  const height = Math.max(1, Math.floor(Number(opts.height ?? 30)) || 1);
  const tabs = Array.isArray(opts.tabs) ? opts.tabs : [];
  const composer = opts.composer && typeof opts.composer === "object" ? opts.composer : {};

  const c = LAYOUT_CONSTANTS;
  const railWidth = width >= c.RAIL_MIN_WIDTH ? c.RAIL_WIDTH : 0;
  const contentWidth = Math.max(0, width - railWidth);
  const contentX = railWidth;
  const metadataVisible = width >= c.METADATA_MIN_WIDTH;
  const footerHints = width >= c.FOOTER_HINTS_MIN_WIDTH;
  const canSplit = width >= c.SPLIT_MIN_WIDTH;
  const canSidebar = width >= c.CONTENT_MIN_WIDTH + c.SIDEBAR_WIDTH;

  const maxComposerRows = Math.max(6, Math.floor(height / 3));
  const requestedRows = Number.isFinite(Number(composer.rows)) ? Math.trunc(Number(composer.rows)) : c.COMPOSER_MIN_ROWS;
  let textRows = clamp(requestedRows, c.COMPOSER_MIN_ROWS, maxComposerRows);

  let tabH = c.TAB_STRIP_HEIGHT;
  let metadataH = metadataVisible ? c.METADATA_HEIGHT : 0;
  let decorationH = c.DECORATION_HEIGHT;
  let footerH = c.FOOTER_HEIGHT;

  // Tiny frames shrink optional rows in reverse visual order before textarea.
  const used = () => tabH + textRows + metadataH + decorationH + footerH;
  while (used() > height) {
    if (metadataH > 0) metadataH = 0;
    else if (decorationH > 0) decorationH = 0;
    else if (footerH > 0) footerH = 0;
    else if (textRows > c.COMPOSER_MIN_ROWS) textRows -= 1;
    else break;
  }
  const transcriptH = Math.max(0, height - used());

  let y = tabH;
  const tabStrip = rect(0, 0, width, tabH);
  const transcript = rect(contentX, y, contentWidth, transcriptH);
  y += transcriptH;
  const composerRect = rect(contentX, y, contentWidth, textRows);
  y += textRows;
  const metadata = metadataH ? rect(contentX, y, contentWidth, metadataH) : null;
  y += metadataH;
  const decoration = decorationH ? rect(contentX, y, contentWidth, decorationH) : null;
  y += decorationH;
  const footer = footerH ? rect(contentX, y, contentWidth, footerH) : null;
  y += footerH;

  const rail = railWidth > 0 ? rect(0, tabH, railWidth, Math.max(0, height - tabH)) : null;

  // Auxiliary geometry for panes that opt in. These overlay the transcript.
  let splitPane = null;
  if (canSplit && transcriptH > 0) {
    const leftW = Math.floor(contentWidth / 2);
    const dividerW = 1;
    const rightX = contentX + leftW + dividerW;
    splitPane = {
      left: rect(contentX, transcript.y, leftW, transcriptH),
      divider: rect(contentX + leftW, transcript.y, dividerW, transcriptH),
      right: rect(rightX, transcript.y, Math.max(0, contentWidth - leftW - dividerW), transcriptH),
    };
  }
  const sidebar = canSidebar && transcriptH > 0
    ? rect(Math.max(contentX, contentX + contentWidth - c.SIDEBAR_WIDTH), transcript.y, Math.min(c.SIDEBAR_WIDTH, contentWidth), transcriptH)
    : null;

  const tabCount = tabs.length;
  const tabWidth = tabCount > 0 ? clamp(Math.floor((contentWidth - 2) / tabCount), 8, 24) : 16;

  const regions = {
    [REGIONS.TAB_STRIP]: tabStrip,
    [REGIONS.TRANSCRIPT]: transcript,
    [REGIONS.COMPOSER]: composerRect,
    [REGIONS.METADATA]: metadata,
    [REGIONS.BOTTOM_DECORATION]: decoration,
    [REGIONS.FOOTER]: footer,
    [REGIONS.VERTICAL_TAB_RAIL]: rail,
    [REGIONS.SIDEBAR]: sidebar,
    [REGIONS.SPLIT_PANE]: splitPane,
  };

  return {
    width,
    height,
    contentX,
    contentWidth,
    railWidth,
    padding: width < c.METADATA_MIN_WIDTH ? 1 : 2,
    footerHints,
    metadataVisible: metadataH > 0,
    canSplit,
    canSidebar,
    contentMinWidth: c.CONTENT_MIN_WIDTH,
    contentPreferredWidth: c.CONTENT_PREFERRED_WIDTH,
    composerRows: textRows,
    maxComposerRows,
    transcriptHeight: transcriptH,
    tabCount,
    tabWidth,
    tabStrip,
    transcript,
    composer: composerRect,
    metadata,
    decoration,
    footer,
    rail,
    sidebar,
    splitPane,
    regions,
    regionList: [
      { id: REGIONS.TAB_STRIP, ...tabStrip },
      { id: REGIONS.TRANSCRIPT, ...transcript },
      { id: REGIONS.COMPOSER, ...composerRect },
      ...(metadata ? [{ id: REGIONS.METADATA, ...metadata }] : []),
      ...(decoration ? [{ id: REGIONS.BOTTOM_DECORATION, ...decoration }] : []),
      ...(footer ? [{ id: REGIONS.FOOTER, ...footer }] : []),
      ...(rail ? [{ id: REGIONS.VERTICAL_TAB_RAIL, ...rail }] : []),
    ],
  };
}
