/**
 * Liquid-glass StealthCode watermark for the terminal UI.
 *
 * Native path: kitty's graphics protocol draws the full-resolution PNG behind
 * the transcript text (z=-1, transparent/default-bg cells). The 72x18 cell art
 * below is kept as the deterministic fallback for terminals without graphics.
 *
 * Source artwork: ~/Downloads/stealthcode-logo.jpeg
 * (2048x2048 — dark liquid-glass checker with a bright blue "stealthcode"
 * wordmark). The UI core is dependency-free, so the JPEG is not decoded at
 * runtime. The native asset is built once, at build time, with Python 3 and
 * Pillow 10.2.0 + numpy: the checker is discarded entirely, the wordmark is
 * faded, and four blurred blue halos provide the holy glare. Reproduce it
 * with this exact command:
 *
 *   python3 - <<'PY'
 *   from PIL import Image, ImageFilter
 *   import numpy as np
 *   SRC = '~/Downloads/stealthcode-logo.jpeg'
 *   OUT = '~/Projects/stealthcode/config/icons/stealthcode-logo-glow.png'
 *   crop = Image.open(SRC).convert('RGB').crop((0, 640, 2048, 1408))
 *   a = np.asarray(crop).astype(np.float32)
 *   R, G, B = a[..., 0], a[..., 1], a[..., 2]
 *   mask = (B > R * 1.25) & (B > G * 1.1) & (B > 70)
 *   m8 = mask.astype(np.uint8) * 255
 *   cov = np.asarray(Image.fromarray(m8, 'L').filter(ImageFilter.GaussianBlur(1.0))).astype(np.float32) / 255.0
 *   H, W = cov.shape
 *   light = np.zeros((H, W, 3), np.float32)
 *   ga = np.zeros((H, W), np.float32)
 *   for radius, color, strength in [
 *       (8,  (0x6f, 0xa8, 0xff), 45),
 *       (20, (0x3d, 0x7b, 0xff), 36),
 *       (45, (0x3d, 0x7b, 0xff), 28),
 *       (90, (0x6f, 0xa8, 0xff), 18),
 *   ]:
 *       blurred = np.asarray(Image.fromarray(m8, 'L').filter(ImageFilter.GaussianBlur(radius))).astype(np.float32) / 255.0
 *       aa = blurred * (strength / 255.0)
 *       light += aa[..., None] * (np.array(color, np.float32) / 255.0)
 *       ga = 1.0 - (1.0 - ga) * (1.0 - aa)
 *   glow_rgb = np.clip(light / np.maximum(ga[..., None], 1e-6), 0.0, 1.0)
 *   acc_rgb = glow_rgb * ga[..., None]
 *   acc_a = ga.copy()
 *   def over(color, alpha):
 *       global acc_rgb, acc_a
 *       aa = np.clip(alpha, 0.0, 1.0)
 *       acc_rgb = np.asarray(color, np.float32) * aa[..., None] + acc_rgb * (1.0 - aa)[..., None]
 *       acc_a = aa + acc_a * (1.0 - aa)
 *   dilated = np.asarray(Image.fromarray(m8, 'L').filter(ImageFilter.MaxFilter(9))).astype(np.float32) / 255.0
 *   eroded = np.asarray(Image.fromarray(m8, 'L').filter(ImageFilter.MinFilter(9))).astype(np.float32) / 255.0
 *   rim = np.clip(dilated - eroded, 0.0, 1.0)
 *   rim = np.asarray(Image.fromarray((rim * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(1.4))).astype(np.float32) / 255.0
 *   over((0x9f / 255.0, 0xc4 / 255.0, 1.0), rim * 0.30)
 *   over(np.clip(a / 255.0, 0.0, 1.0), cov * 0.62)
 *   out_rgb = np.clip(acc_rgb / np.maximum(acc_a[..., None], 1e-6), 0.0, 1.0)
 *   out_a = np.clip(acc_a, 0.0, 1.0)
 *   rgba = np.empty((H, W, 4), np.uint8)
 *   rgba[..., :3] = (out_rgb * 255.0 + 0.5).astype(np.uint8)
 *   rgba[..., 3] = (out_a * 255.0 + 0.5).astype(np.uint8)
 *   rgba[rgba[..., 3] <= 3, :] = 0
 *   Image.fromarray(rgba, 'RGBA').save(OUT, 'PNG', optimize=True)
 *   PY
 *
 * The 72x18 cell grid below is still sampled from the original checker band
 * and kept as the deterministic fallback for terminals without graphics.
 * The native PNG is 2048x768 RGBA with a fully transparent background: the
 * CLI's base black shows through, the letters are faded, and only soft blue
 * light halos remain around them.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

/** The downloaded reference image this art was derived from. */
export const BACKDROP_SOURCE = path.join(os.homedir(), "Downloads", "stealthcode-logo.jpeg")

/** Wordmark lifted from the source image. */
export const BACKDROP_WORDMARK = "stealthcode"

/** Dimensions of the embedded sample grid. */
export const BACKDROP_ART_WIDTH = 72
export const BACKDROP_ART_HEIGHT = 18

/** One glyph per sampled cell — the checker texture and pixel wordmark. */
export const BACKDROP_ART_GLYPHS = Object.freeze([
  "░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░",
  "  ░░░ ░░░ ░░░ ░░░  ░░  ░░░ ░░░ ░░░  ░░  ░░░ ░░░ ░░░ ░░░  ░░  ░░░ ░░░ ░░░",
  "░░  ░░░ ░░░ ░░░  ░░  ░░  ░░░ ░░░ ░░░  ░░  ░░░ ░░░ ░░░  ░░  ░░  ░░░ ░░░ ░",
  "░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░",
  "░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░",
  "░░  ░░░ ░░░  ░   ░░  ░░░ ░░░ ░░  ░░  ░░   ░░░ ░░░ ░░░  ░░  ░░  ░░░ ░░░ ░",
  "  ░░░░▒▒▒▒░░▒▓▒▒░▒▒▒▒▒░▒▒▒▒▒░▒▓ ▒▓▓▒░▒▓▒▒░ ░▒▒▒▒░▒▒▒▒▒░░▒▒▒▓▒░▒▒▒▒▒░ ░░░",
  "░░░░ ▒▓▒▒▒▒▒▓▓▓▒ ▓▓▒▓▓░▒▒▒▒▓▒▒▓ ▒▓▓▒░▒▓▒▒▒░▒▓▒▒▒░▒▓▒▒▓▒▒▓▒▒▓▒▒▓▒▒▓▒ ░░░░",
  "░░   ▒▓▒▒▒░ ░▓░  ▓▓▒▒▓░▒▒▒▒▓▒▒▓  ▒▒  ▒▓  ▓▒▒▓░░░ ▒▓░░▓▒▒▓░░▓▒▒▓▒▒▓▒░░░ ░",
  "  ░░ ░▒▒▒▒▒░░▒░░ ▒▒▒▒▒░▒▒▒▒▒▒▒▒ ░▒▒ ░▒▒  ▒▒▒▒░░░░▒▒░░▒░▒▒░░▒▒▒▒▒▒▒░  ░░░",
  "░░░░ ▒▒▒▒▒▒ ░▒▒▒ ▒▒▒▒▒░▒▒▒▒▒▒▒▒  ▒▒▒░▒▒  ▒░▒▒▒▒▒░▒▒▒▒▒░▒▒▒▒▒▒▒▒▒▒▒▒ ░░░░",
  "░░░░ ░▒▒▒▒░  ▒▒▒ ▒▒▒▒▒ ░▒▒▒▒░░▒  ░▒▒░░▒  ▒░░▒▒▒▒ ░▒▒▒▒░░▒▒▒▒░░▒▒▒▒░░░░░░",
  "  ░░       ░                    ░                                    ░░░",
  "░░  ░░░ ░░░ ░░░ ░░░  ░░░ ░░░ ░░░ ░░░  ░░  ░░░ ░░░ ░░░ ░░░  ░░░ ░░░ ░░░ ░",
  "░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░",
  "  ░░░ ░░░ ░░░ ░░░  ░░  ░░░ ░░░ ░░░  ░░  ░░░ ░░░ ░░░ ░░░  ░░  ░░░ ░░░ ░░░",
  "░░  ░░░ ░░░ ░░░  ░░  ░░░ ░░░ ░░░ ░░░  ░░  ░░░ ░░░ ░░░  ░░  ░░  ░░░ ░░░ ░",
  "░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░",
])

/** Nearest xterm-256 index for each sampled cell, in row-major order. */
export const BACKDROP_ART_COLORS = Object.freeze([
  [233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233],
  [232, 232, 233, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 233, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 233, 232, 232, 233, 233, 232, 232, 233, 233, 233, 232, 233, 233, 233, 232, 233, 234, 233, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 233, 233, 233],
  [234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 234, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 233, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 234, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232],
  [232, 232, 233, 233, 233, 232, 233, 233, 233, 232, 233, 233, 233, 232, 233, 233, 233, 233, 233, 233, 233, 233, 232, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 232, 233, 233, 233, 233, 233, 233, 233, 233, 232, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 232, 233, 233, 233, 232, 233, 233, 233, 233, 233, 233, 233],
  [233, 232, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 232, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 232, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233],
  [234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 17, 232, 232, 232, 234, 234, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 17, 16, 232, 233, 233, 232, 232, 233, 234, 232, 232, 232, 233, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 234, 232, 16, 17, 233, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232],
  [232, 232, 233, 234, 232, 17, 18, 18, 18, 18, 234, 17, 18, 19, 18, 18, 233, 18, 18, 18, 18, 18, 233, 18, 18, 18, 18, 18, 234, 18, 19, 16, 18, 19, 19, 18, 233, 18, 19, 18, 18, 233, 232, 17, 18, 18, 18, 18, 233, 18, 18, 18, 18, 18, 234, 17, 18, 18, 18, 19, 18, 17, 18, 18, 18, 18, 18, 233, 232, 233, 234, 233],
  [233, 233, 233, 233, 232, 18, 19, 18, 18, 18, 18, 18, 19, 19, 19, 18, 16, 19, 19, 18, 19, 19, 17, 18, 18, 18, 18, 19, 18, 18, 19, 16, 18, 19, 19, 18, 17, 18, 19, 18, 18, 18, 233, 18, 19, 18, 18, 18, 233, 18, 19, 18, 18, 19, 18, 18, 19, 18, 18, 19, 18, 18, 19, 18, 18, 19, 18, 232, 233, 233, 233, 233],
  [234, 234, 232, 232, 232, 18, 19, 18, 18, 18, 17, 16, 17, 19, 17, 232, 16, 19, 19, 18, 18, 19, 17, 18, 18, 18, 18, 19, 18, 18, 19, 16, 16, 18, 18, 232, 16, 18, 19, 16, 232, 19, 18, 18, 19, 233, 233, 233, 232, 18, 19, 233, 17, 19, 18, 18, 19, 233, 233, 19, 18, 18, 19, 18, 18, 19, 18, 232, 234, 233, 232, 232],
  [232, 232, 234, 234, 232, 17, 18, 18, 18, 18, 18, 233, 17, 18, 17, 234, 232, 18, 18, 18, 18, 18, 233, 18, 18, 18, 18, 18, 18, 18, 18, 16, 232, 18, 18, 232, 233, 18, 18, 16, 16, 18, 18, 18, 18, 17, 17, 17, 233, 18, 18, 17, 17, 18, 17, 18, 18, 17, 17, 18, 18, 18, 18, 18, 18, 18, 17, 16, 232, 233, 234, 233],
  [233, 233, 233, 233, 232, 18, 18, 18, 18, 18, 18, 232, 233, 18, 18, 18, 232, 18, 18, 18, 18, 18, 233, 18, 18, 18, 18, 18, 18, 18, 18, 16, 232, 18, 18, 18, 17, 18, 18, 16, 16, 18, 17, 18, 18, 18, 18, 18, 233, 18, 18, 18, 18, 18, 17, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18, 232, 233, 233, 233, 233],
  [233, 233, 233, 232, 232, 17, 18, 18, 18, 18, 17, 232, 232, 18, 18, 18, 16, 18, 18, 18, 18, 18, 232, 17, 18, 18, 18, 18, 17, 17, 18, 16, 232, 17, 18, 18, 233, 17, 18, 16, 16, 18, 233, 17, 18, 18, 18, 18, 232, 17, 18, 18, 18, 18, 233, 17, 18, 18, 18, 18, 17, 17, 18, 18, 18, 18, 17, 232, 233, 233, 233, 233],
  [232, 232, 234, 234, 232, 232, 232, 232, 232, 232, 232, 233, 232, 232, 232, 232, 232, 232, 232, 232, 232, 232, 16, 232, 232, 232, 232, 232, 232, 232, 232, 16, 232, 232, 232, 232, 232, 232, 232, 16, 16, 232, 16, 232, 232, 232, 232, 232, 16, 232, 232, 232, 232, 232, 232, 232, 232, 232, 232, 232, 16, 232, 232, 232, 232, 232, 232, 232, 232, 233, 234, 233],
  [234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 233, 232, 232, 233, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 234, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232],
  [233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233],
  [232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 233, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 234, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 234, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 233, 234, 233],
  [234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 234, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 234, 232, 232, 234, 234, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232, 234, 234, 232, 232, 234, 234, 232, 232, 233, 234, 233, 232, 233, 234, 233, 232, 232],
  [233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233, 233],
])

/** Near-black grays and deep navy blues only — no bright or accent colors. */
export const BACKDROP_COLORS = Object.freeze({
  void: 16,
  navyShadow: 17,
  navyMid: 18,
  navyCore: 19,
  navyFocus: 20,
  checkerA: 232,
  dark: 233,
  checkerB: 234,
})

function dim(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/** ON by default. STEALTHCODE_BACKDROP=0 opts out; {enabled:true} forces on. */
export function backdropEnabled(env = process.env) {
  return String(env?.STEALTHCODE_BACKDROP ?? "1") !== "0"
}

function isActive(options = {}) {
  return options.enabled === true || (options.enabled !== false && backdropEnabled())
}

function isNavy(index) {
  return index >= BACKDROP_COLORS.navyShadow && index <= BACKDROP_COLORS.navyCore
}

/**
 * Fit the 72x18 sample into a w x h rect, preserving its aspect and centering
 * the letterbox. Pure and deterministic: equal inputs always yield equal cells.
 */
export function backdropCells(width, height, options = {}) {
  if (!isActive(options)) return []
  const w = Math.max(0, Math.trunc(dim(width, 0)))
  const h = Math.max(0, Math.trunc(dim(height, 0)))
  if (w === 0 || h === 0) return []

  const scale = Math.min(w / BACKDROP_ART_WIDTH, h / BACKDROP_ART_HEIGHT)
  const artW = Math.max(1, Math.min(w, Math.round(BACKDROP_ART_WIDTH * scale)))
  const artH = Math.max(1, Math.min(h, Math.round(BACKDROP_ART_HEIGHT * scale)))
  const ox = Math.floor((w - artW) / 2)
  const oy = Math.floor((h - artH) / 2)
  const boost = (options.focus === true || options.dim === false) ? 1 : 0

  const cells = []
  for (let y = 0; y < h; y += 1) {
    const row = []
    for (let x = 0; x < w; x += 1) {
      let ch = " "
      let fg = BACKDROP_COLORS.dark
      if (x >= ox && x < ox + artW && y >= oy && y < oy + artH) {
        const ax = Math.min(BACKDROP_ART_WIDTH - 1,
          Math.floor(((x - ox) * BACKDROP_ART_WIDTH) / artW))
        const ay = Math.min(BACKDROP_ART_HEIGHT - 1,
          Math.floor(((y - oy) * BACKDROP_ART_HEIGHT) / artH))
        ch = BACKDROP_ART_GLYPHS[ay][ax]
        fg = BACKDROP_ART_COLORS[ay][ax]
        if (isNavy(fg)) fg = Math.min(BACKDROP_COLORS.navyFocus, fg + boost)
      }
      row.push({ ch, fg, bg: BACKDROP_COLORS.dark })
    }
    cells.push(row)
  }
  return cells
}

/** Plain glyph rows: deterministic, ANSI-free, exactly width cells each. */
export function renderBackdrop(width, height, options = {}) {
  return backdropCells(width, height, options).map((row) => row.map((cell) => cell.ch).join(""))
}

/** 256-color ANSI form of the same matrix, one SGR run per cell. */
export function renderBackdropANSI(width, height, options = {}) {
  const RESET = "\x1b[0m"
  return backdropCells(width, height, options)
    .map((row) => row.map((cell) =>
      `\x1b[38;5;${cell.fg}m\x1b[48;5;${cell.bg}m${cell.ch}`).join("") + RESET)
    .join("\n")
}

/**
 * Paint the watermark into a grid rect. All writes go through the grid's clip
 * rect, so nothing outside the transcript region can be touched.
 */
export function drawBackdrop(grid, region, options = {}) {
  if (!grid || !isActive(options)) return 0
  if (!region || !Number.isFinite(region.w) || !Number.isFinite(region.h)) return 0
  const w = Math.trunc(region.w)
  const h = Math.trunc(region.h)
  if (w <= 0 || h <= 0) return 0
  const cells = backdropCells(w, h, options)
  let written = 0
  grid.withClip(region, () => {
    for (let y = 0; y < cells.length; y += 1) {
      for (let x = 0; x < cells[y].length; x += 1) {
        const cell = cells[y][x]
        if (grid.set(region.x + x, region.y + y, cell.ch, cell.fg, cell.bg, false)) written += 1
      }
    }
  })
  return written
}

/**
 * Native kitty backdrop. The PNG is the 2048x768 processed wordmark band;
 * kitty scales it to the transcript rectangle when it is placed.
 */
const PNG_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../config/icons/stealthcode-logo-glow.png",
)

export const IMAGE_SOURCE = Object.freeze({
  jpeg: path.join(os.homedir(), "Downloads", "stealthcode-logo.jpeg"),
  png: PNG_PATH,
  note: "Pillow-processed 2048x768 RGBA glow asset: transparent background, faded wordmark, layered blue holy-glare halos, saved optimize=True; transmitted as kitty f=100 PNG",
})

const APC_START = "\x1b_G"
const APC_END = "\x1b\\"
const CHUNK_BYTES = 4096

/** Kitty sets KITTY_WINDOW_ID; some builds report TERM=xterm-kitty. */
export function nativeImageAvailable(env = process.env) {
  return String(env?.TERM ?? "").includes("kitty") || Boolean(env?.KITTY_WINDOW_ID)
}

/** Effective native mode: enabled by config and running under kitty. */
export function nativeBackdropEnabled(env = process.env) {
  return backdropEnabled(env) && nativeImageAvailable(env)
}

function imageIdOf(value) {
  const n = Math.trunc(dim(value, 1))
  return n > 0 ? n : 1
}

/**
 * Raw kitty graphics APC sequence for the logo. With `delete` set, only the
 * delete-by-id command is emitted. Otherwise the PNG is base64 encoded and
 * split into <=4096-byte chunks; every chunk is its own APC, the first carries
 * all control keys, and the last chunk terminates the transmission (m=0).
 */
export function kittyImageSequence({
  pngPath = PNG_PATH,
  cols = 1,
  rows = 1,
  imageId = 1,
  placementId = 1,
  delete: remove = false,
} = {}) {
  const i = imageIdOf(imageId)
  if (remove) return `${APC_START}a=d,d=I,i=${i},q=2${APC_END}`
  const p = imageIdOf(placementId)
  const c = Math.max(1, Math.trunc(dim(cols, 1)))
  const r = Math.max(1, Math.trunc(dim(rows, 1)))
  const encoded = fs.readFileSync(pngPath).toString("base64")
  const controls = `a=T,f=100,p=${p},q=2,z=-1,i=${i},r=${r},c=${c},C=1`
  let out = ""
  for (let offset = 0; offset < encoded.length; offset += CHUNK_BYTES) {
    const more = offset + CHUNK_BYTES < encoded.length
    const keys = offset === 0 ? `${controls},m=${more ? 1 : 0}` : `m=${more ? 1 : 0}`
    out += `${APC_START}${keys};${encoded.slice(offset, offset + CHUNK_BYTES)}${APC_END}`
  }
  return out
}

export default renderBackdrop
