/**
 * ADR-0007 §2.A — Ollie Code theme scales.
 *
 * Dependency-free ES module. No fs, no packages, no terminal I/O, no clocks.
 * All exported values are deeply frozen and deterministic.
 *
 * PROVENANCE — the only ADR-specified palette is `ollie`:
 *
 *   ollie       ADR-0007 §2.A exact seeds. Dark: bgBase #0a0a0a, bgSurface
 *               #141414, bgInput #1e1e1e, borderBase #2a2a2a,
 *               borderAccent #5c8ed9, textBase #e5e5e5, textMuted #a0a0a0,
 *               textSubtle #606060, primary #5c8ed9, success #6fbf73,
 *               warning #d9a85c, error #d96b6b, info #5cb8d9,
 *               diff.add #22c55e, diff.delete #ef4444.
 *               Light: four seeds in ADR order (#f5f5f5 / #ffffff /
 *               #171717 / #2563eb), mapped positionally to bgBase,
 *               bgSurface, textBase, primary (same mapping as
 *               design/themes/ollie.json).
 *
 * The other five are well-known published dark palettes, NOT ADR values.
 * Nothing below claims ADR fidelity for them; `source.adrFidelity` is false.
 *
 *   dracula     Dracula Theme official colors — https://draculatheme.com/contribute
 *               base #282a36, current line #44475a, foreground #f8f8f2,
 *               comment #6272a4, cyan #8be9fd, green #50fa7b,
 *               orange #ffb86c, pink #ff79c6, purple #bd93f9,
 *               red #ff5555, yellow #f1fa8c.
 *   tokyo-night Tokyo Night (enkia) — https://github.com/enkia/tokyo-night-vscode-theme
 *               bg #1a1b26, float #1f2335, highlight #292e42,
 *               fg #a9b1d6, comment #565f89, border #3b4261,
 *               blue #7aa2f7, cyan #7dcfff, green #9ece6a,
 *               orange #e0af68, red #f7768e.
 *   nord        Nord — https://www.nordtheme.com/docs/colors-and-palettes
 *               polar night #2e3440/#3b4252/#434c5e/#4c566a,
 *               snowstorm #d8dee9/#e5e9f0/#eceff4,
 *               frost #8fbcbb/#88c0d0/#81a1c1/#5e81ac,
 *               aurora #bf616a/#d08770/#ebcb8b/#a3be8c/#b48ead.
 *   catppuccin  Catppuccin Mocha — https://github.com/catppuccin/catppuccin
 *               base #1e1e2e, surface0 #313244, surface1 #45475a,
 *               overlay0 #6c7086, text #cdd6f4, subtext0 #a6adc8,
 *               blue #89b4fa, green #a6e3a1, yellow #f9e2af,
 *               red #f38ba8, teal #94e2d5.
 *   monokai     Monokai — https://monokai.nl/ and the published Monokai
 *               color list (background #272822, foreground #f8f8f2,
 *               comment #75715e, selection #49483e, line #3e3d32,
 *               pink/red #f92672, green #a6e22e, cyan #66d9ef,
 *               orange #fd971f, purple #ae81ff, yellow #e6db74).
 *
 * ADR §2.A says "expand seeds to OKLCH scales". `expandScale` interpolates
 * lightness and chroma in OKLCH, holds hue from the seed, and pins the exact
 * seed at step 500. Only dark scales are generated for the five published
 * themes: neither the ADR nor those sources provide a light variant, so none
 * is invented.
 */

export const DEFAULT_THEME = "ollie";
export const OKLCH_STEPS = Object.freeze([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]);

/* ── color math (sRGB ↔ OKLab ↔ OKLCH) ───────────────────────────────────── */

function parseHex(hex) {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!match) throw new TypeError(`[themes] invalid hex color: ${hex}`);
  const n = parseInt(match[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function toHex(r, g, b) {
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}

function srgbToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(c) {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return v * 255;
}

function rgbToOklab(hex) {
  const { r, g, b } = parseHex(hex);
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    L: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  };
}

function oklabToHex({ L, a, b }) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return toHex(
    linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
  );
}

function oklchFromHex(hex) {
  const { L, a, b } = rgbToOklab(hex);
  return { L, C: Math.hypot(a, b), H: (Math.atan2(b, a) * 180) / Math.PI };
}

function oklchToHex({ L, C, H }) {
  const h = (H * Math.PI) / 180;
  return oklabToHex({ L, a: C * Math.cos(h), b: C * Math.sin(h) });
}

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Expand one seed into an 11-step OKLCH scale.
 * Steps 50→500 interpolate from the surface anchor to the seed; steps
 * 500→950 interpolate toward the text anchor while fading chroma. The seed
 * itself is pinned verbatim at step 500 so exact ADR hexes survive the math.
 */
export function expandScale(seedHex, surfaceHex, textHex) {
  const seed = oklchFromHex(seedHex);
  const surface = oklchFromHex(surfaceHex);
  const text = oklchFromHex(textHex);
  const out = {};
  for (const step of OKLCH_STEPS) {
    if (step <= 500) {
      const t = (step - 50) / 450;
      out[step] = oklchToHex({
        L: lerp(surface.L, seed.L, t),
        C: lerp(surface.C, seed.C, t),
        H: seed.H,
      });
    } else {
      const t = (step - 500) / 450;
      out[step] = oklchToHex({
        L: lerp(seed.L, Math.min(text.L, 0.985), t * 0.82),
        C: lerp(seed.C, text.C * 0.35, t * 0.82),
        H: seed.H,
      });
    }
  }
  out[500] = String(seedHex).toLowerCase();
  return out;
}

/* ── theme definitions ───────────────────────────────────────────────────── */

const TOKEN_ROLES = [
  "bgBase", "bgSurface", "bgInput", "borderBase", "borderAccent",
  "textBase", "textMuted", "textSubtle", "primary", "success",
  "warning", "error", "info",
];

function buildVariant(tokens) {
  const scales = {};
  for (const role of TOKEN_ROLES) {
    scales[role] = expandScale(tokens[role], tokens.bgSurface, tokens.textBase);
  }
  scales.diffAdd = expandScale(tokens.diff.add, tokens.bgSurface, tokens.textBase);
  scales.diffDelete = expandScale(tokens.diff.delete, tokens.bgSurface, tokens.textBase);
  return { tokens, scales: Object.freeze(scales) };
}

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const item of Object.values(value)) deepFreeze(item);
  }
  return value;
}

function makeTheme(def) {
  const dark = buildVariant(def.dark);
  const variants = { dark };
  if (def.light) variants.light = buildVariant(def.light);
  return deepFreeze({
    id: def.id,
    name: def.name,
    default: def.default === true,
    source: Object.freeze({
      type: def.source.type,
      ref: def.source.ref,
      url: def.source.url ?? null,
      adrFidelity: def.source.type === "adr",
      note: def.source.note,
    }),
    variants: Object.freeze(variants),
    // Convenience aliases onto the dark variant for shell surfaces.
    tokens: dark.tokens,
    scales: dark.scales,
  });
}

const OLLIE_DARK = Object.freeze({
  bgBase: "#0a0a0a",
  bgSurface: "#141414",
  bgInput: "#1e1e1e",
  borderBase: "#2a2a2a",
  borderAccent: "#5c8ed9",
  textBase: "#e5e5e5",
  textMuted: "#a0a0a0",
  textSubtle: "#606060",
  primary: "#5c8ed9",
  success: "#6fbf73",
  warning: "#d9a85c",
  error: "#d96b6b",
  info: "#5cb8d9",
  diff: Object.freeze({ add: "#22c55e", delete: "#ef4444" }),
});

// ADR gives four light seeds without token names; mapped in listed order,
// matching design/themes/ollie.json variants.light._note.
const OLLIE_LIGHT = Object.freeze({
  bgBase: "#f5f5f5",
  bgSurface: "#ffffff",
  textBase: "#171717",
  primary: "#2563eb",
  // Unspecified by the ADR: derived from the four seeds via OKLCH scales.
  bgInput: expandScale("#f5f5f5", "#ffffff", "#171717")[100],
  borderBase: expandScale("#f5f5f5", "#ffffff", "#171717")[300],
  borderAccent: "#2563eb",
  textMuted: expandScale("#171717", "#ffffff", "#171717")[500],
  textSubtle: expandScale("#606060", "#ffffff", "#171717")[500],
  success: "#6fbf73",
  warning: "#d9a85c",
  error: "#d96b6b",
  info: "#5cb8d9",
  diff: Object.freeze({ add: "#22c55e", delete: "#ef4444" }),
});

/** The six Ollie Code scales. `ollie` is the default and the only ADR palette. */
export const THEMES = deepFreeze({
  ollie: makeTheme({
    id: "ollie",
    name: "Ollie",
    default: true,
    dark: OLLIE_DARK,
    light: OLLIE_LIGHT,
    source: {
      type: "adr",
      ref: "ADR-0007 §2.A",
      note: "Exact dark seeds and four positional light seeds from the ADR. No values invented for the named variants.",
    },
  }),
  dracula: makeTheme({
    id: "dracula",
    name: "Dracula",
    dark: {
      bgBase: "#282a36", bgSurface: "#44475a", bgInput: "#44475a",
      borderBase: "#6272a4", borderAccent: "#bd93f9",
      textBase: "#f8f8f2", textMuted: "#6272a4", textSubtle: "#6272a4",
      primary: "#bd93f9", success: "#50fa7b", warning: "#ffb86c",
      error: "#ff5555", info: "#8be9fd",
      diff: { add: "#50fa7b", delete: "#ff5555" },
    },
    source: {
      type: "published",
      url: "https://draculatheme.com/contribute",
      note: "Published Dracula dark palette; base #282a36. ADR §2.A names Dracula but supplies no seeds. Dark only.",
    },
  }),
  "tokyo-night": makeTheme({
    id: "tokyo-night",
    name: "Tokyo Night",
    dark: {
      bgBase: "#1a1b26", bgSurface: "#1f2335", bgInput: "#292e42",
      borderBase: "#3b4261", borderAccent: "#7aa2f7",
      textBase: "#a9b1d6", textMuted: "#565f89", textSubtle: "#565f89",
      primary: "#7aa2f7", success: "#9ece6a", warning: "#e0af68",
      error: "#f7768e", info: "#7dcfff",
      diff: { add: "#9ece6a", delete: "#f7768e" },
    },
    source: {
      type: "published",
      url: "https://github.com/enkia/tokyo-night-vscode-theme",
      note: "Published Tokyo Night palette; bg #1a1b26. ADR §2.A names it but supplies no seeds. Dark only.",
    },
  }),
  nord: makeTheme({
    id: "nord",
    name: "Nord",
    dark: {
      bgBase: "#2e3440", bgSurface: "#3b4252", bgInput: "#434c5e",
      borderBase: "#4c566a", borderAccent: "#5e81ac",
      textBase: "#eceff4", textMuted: "#d8dee9", textSubtle: "#4c566a",
      primary: "#5e81ac", success: "#a3be8c", warning: "#ebcb8b",
      error: "#bf616a", info: "#88c0d0",
      diff: { add: "#a3be8c", delete: "#bf616a" },
    },
    source: {
      type: "published",
      url: "https://www.nordtheme.com/docs/colors-and-palettes",
      note: "Published Nord palette; polar night #2e3440. ADR §2.A names it but supplies no seeds. Dark only.",
    },
  }),
  catppuccin: makeTheme({
    id: "catppuccin",
    name: "Catppuccin",
    dark: {
      bgBase: "#1e1e2e", bgSurface: "#313244", bgInput: "#45475a",
      borderBase: "#585b70", borderAccent: "#89b4fa",
      textBase: "#cdd6f4", textMuted: "#a6adc8", textSubtle: "#6c7086",
      primary: "#89b4fa", success: "#a6e3a1", warning: "#f9e2af",
      error: "#f38ba8", info: "#94e2d5",
      diff: { add: "#a6e3a1", delete: "#f38ba8" },
    },
    source: {
      type: "published",
      url: "https://github.com/catppuccin/catppuccin",
      note: "Published Catppuccin Mocha palette; base #1e1e2e. ADR §2.A names it but supplies no seeds. Dark only.",
    },
  }),
  monokai: makeTheme({
    id: "monokai",
    name: "Monokai",
    dark: {
      bgBase: "#272822", bgSurface: "#49483e", bgInput: "#3e3d32",
      borderBase: "#75715e", borderAccent: "#66d9ef",
      textBase: "#f8f8f2", textMuted: "#75715e", textSubtle: "#75715e",
      primary: "#ae81ff", success: "#a6e22e", warning: "#fd971f",
      error: "#f92672", info: "#66d9ef",
      diff: { add: "#a6e22e", delete: "#f92672" },
    },
    source: {
      type: "published",
      url: "https://monokai.nl/",
      note: "Published Monokai palette; background #272822. ADR §2.A names it but supplies no seeds. Dark only.",
    },
  }),
});

export const THEME_IDS = Object.freeze(Object.keys(THEMES));

const ID_ALIASES = Object.freeze({
  ollie: "ollie",
  "ollie-code": "ollie",
  dracula: "dracula",
  "tokyo-night": "tokyo-night",
  tokyonight: "tokyo-night",
  nord: "nord",
  catppuccin: "catppuccin",
  "catppuccin-mocha": "catppuccin",
  monokai: "monokai",
});

/**
 * Look up a theme by id (case-insensitive; accepts the documented aliases).
 * @throws {Error} for an unknown id.
 */
export function getTheme(id) {
  const key = String(id ?? "").trim().toLowerCase();
  const canonical = ID_ALIASES[key];
  if (!canonical) {
    throw new Error(`[themes] unknown theme "${id}". Supported: ${THEME_IDS.join(", ")}`);
  }
  return THEMES[canonical];
}

/** Frozen metadata list in registry order; Ollie is first and default. */
export function listThemes() {
  return Object.freeze(THEME_IDS.map((id) => Object.freeze({
    id,
    name: THEMES[id].name,
    default: THEMES[id].default,
    sourceType: THEMES[id].source.type,
    adrFidelity: THEMES[id].source.adrFidelity,
  })));
}
