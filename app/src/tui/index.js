/**
 * ADR-0007 TUI barrel — dependency-free ES modules, zero side effects.
 * Import { renderScreen } from "./src/tui/index.js" for the full surface.
 */
export * from "./cells.js";
export * from "./layout.js";
export * from "./screens.js";
export * from "./keybinds.js";
export * from "./render.js";
