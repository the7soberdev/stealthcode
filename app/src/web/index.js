/**
 * ADR-0007 §1 / §12 — web barrel.
 * Same view model and renderer as desktop; the pairing numbers below are the
 * only web-specific override (§1: automated web server + `opencode pair`).
 */
export * from "../desktop/index.js";

export const WEB_OVERRIDES = Object.freeze({
  port: 49374,
  windowsPort: 28894,
  pairCommand: "opencode pair",
  linkExpirySeconds: 300,
  cookieLifetimeDays: 30,
  note: "Desktop/web pairing note (ADR-0007 §1): the automated web server binds port 49374 on mac/Linux/WSL and 28894 on Windows; `opencode pair` creates a one-time link with a 5-minute expiry and a 30-day cookie. Base engine stays pinned at OpenCode 2.1.2.",
  theme: "stealthcode",
});

export function webPairingInfo() {
  return {
    port: WEB_OVERRIDES.port,
    windowsPort: WEB_OVERRIDES.windowsPort,
    pairCommand: WEB_OVERRIDES.pairCommand,
    linkExpirySeconds: WEB_OVERRIDES.linkExpirySeconds,
    cookieLifetimeDays: WEB_OVERRIDES.cookieLifetimeDays,
    note: WEB_OVERRIDES.note,
  };
}
