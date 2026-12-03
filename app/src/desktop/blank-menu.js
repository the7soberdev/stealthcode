/**
 * ADR-0007 §1 / §3 app-05 — THE blank composer menu.
 * Mirrors OpenCode's `+` composer-attach IconButton: ghost-muted plus glyph,
 * anchored top-start, min-width 180px, tooltip "Add images and files".
 * Ships with zero items. Five future slots are reserved but feature-flagged
 * off in code and are never rendered.
 */

import { escapeHtml } from "./html.js";

/** Five slots, in OpenCode's exact order. Every one is flag-gated off. */
export const FUTURE_SLOTS = Object.freeze([
  Object.freeze({
    id: "imagesAndFiles",
    kind: "item",
    label: "Images and files",
    shortcut: "Mod+U",
    flag: "blankMenu.imagesAndFiles",
    enabled: false,
  }),
  Object.freeze({
    id: "separator",
    kind: "separator",
    label: "",
    shortcut: "",
    flag: "blankMenu.separator",
    enabled: false,
  }),
  Object.freeze({
    id: "commands",
    kind: "item",
    label: "Commands",
    shortcut: "/",
    flag: "blankMenu.commands",
    enabled: false,
  }),
  Object.freeze({
    id: "context",
    kind: "item",
    label: "Context",
    shortcut: "@",
    flag: "blankMenu.context",
    enabled: false,
  }),
  Object.freeze({
    id: "shellCommand",
    kind: "item",
    label: "Shell command",
    shortcut: "!",
    flag: "blankMenu.shellCommand",
    enabled: false,
  }),
]);

export const BLANK_MENU = Object.freeze({
  id: "composer-attach-menu",
  action: "composer-attach",
  trigger: Object.freeze({
    tag: "IconButton",
    variant: "ghost-muted",
    glyph: "+",
    tooltip: "Add images and files",
    ariaLabel: "Add images and files",
  }),
  anchor: "top-start",
  minWidth: "180px",
  items: Object.freeze([]),
  empty: true,
});

/** The gate itself — no slot can render while any flag is off. */
export function isFutureSlotEnabled(slot) {
  return Boolean(slot && slot.enabled === true);
}

/** Always empty today; returns only flag-enabled slots. */
export function visibleSlots(slots = FUTURE_SLOTS) {
  return slots.filter(isFutureSlotEnabled);
}

function renderSlot(slot) {
  const shortcut = slot.shortcut
    ? `<span class="composer-attach__shortcut">${escapeHtml(slot.shortcut)}</span>`
    : "";
  return `<div class="composer-attach__slot" data-slot="${escapeHtml(slot.id)}" role="menuitem"><span class="composer-attach__slot-label">${escapeHtml(slot.label)}</span>${shortcut}</div>`;
}

/**
 * Render the trigger plus its reserved, empty menu container.
 * Only flag-enabled slots are emitted, so the menu is blank by construction.
 */
export function renderBlankMenu(options = {}) {
  const slots = Array.isArray(options.slots) ? options.slots : FUTURE_SLOTS;
  const rendered = visibleSlots(slots).map(renderSlot).join("");
  const trigger = BLANK_MENU.trigger;
  return [
    `<button type="button" class="composer-attach__trigger icon-button icon-button--ghost-muted"`,
    ` data-action="${BLANK_MENU.action}" aria-label="${escapeHtml(trigger.ariaLabel)}"`,
    ` title="${escapeHtml(trigger.tooltip)}" aria-haspopup="menu" aria-expanded="false">`,
    `<span aria-hidden="true">${escapeHtml(trigger.glyph)}</span></button>`,
    `<div class="composer-attach__menu" id="${BLANK_MENU.id}" role="menu"`,
    ` data-action="${BLANK_MENU.action}-menu" data-anchor="${BLANK_MENU.anchor}"`,
    ` data-empty="${rendered.length === 0}" style="min-width:${BLANK_MENU.minWidth}">`,
    rendered,
    `</div>`,
  ].join("");
}
