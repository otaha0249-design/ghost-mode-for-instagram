// Appearance settings shared by the popup (live preview) and Instagram (theme.js / wallpaper.js):
// wallpapers, accent colours, presets, defaults, and how a setting turns into styles.
// Everything is stored in chrome.storage.local under the key "look".
(function (g) {
  if (g.IGG) return; // already loaded in this page

  // ---- Wallpapers -----------------------------------------------------------
  // Each one has its own treatment so it reads well behind Instagram:
  //   gray: black & white (1) or keep colours (0); invert: white ink on black (1)
  //   bright/contrast: base values the sliders are multiplied with; pos/zoom: framing
  const WALLPAPERS = [
    { id: "eclipse", name: "Eclipse", note: "Original artwork", file: "wallpapers/eclipse.jpg",
      thumb: "wallpapers/eclipse.thumb.jpg", gray: 0, invert: 0, bright: 1, contrast: 1, pos: "center 35%", zoom: 1 },
    { id: "sword", name: "Lone Sword", note: "Original artwork", file: "wallpapers/sword.jpg",
      thumb: "wallpapers/sword.thumb.jpg", gray: 0, invert: 0, bright: 1, contrast: 1, pos: "center 40%", zoom: 1 },
    { id: "ink", name: "Ink Wash", note: "Original artwork", file: "wallpapers/ink.jpg",
      thumb: "wallpapers/ink.thumb.jpg", gray: 1, invert: 0, bright: .95, contrast: 1.15, pos: "center", zoom: 1 },
    { id: "abyss", name: "Abyss", note: "Original artwork", file: "wallpapers/abyss.jpg",
      thumb: "wallpapers/abyss.thumb.jpg", gray: 0, invert: 0, bright: 1, contrast: 1, pos: "center 45%", zoom: 1 },
    { id: "castle", name: "Gothic Castle", note: "Original artwork", file: "wallpapers/castle.jpg",
      thumb: "wallpapers/castle.thumb.jpg", gray: 0, invert: 0, bright: 1, contrast: 1, pos: "left 30%", zoom: 1 },
    { id: "feathers", name: "White Feathers", note: "Original artwork", file: "wallpapers/feathers.jpg",
      thumb: "wallpapers/feathers.thumb.jpg", gray: 0, invert: 0, bright: 1, contrast: 1, pos: "center", zoom: 1 },
  ];
  const CUSTOM = { id: "custom", name: "Your image", note: "From your PC", gray: 1, invert: 0, bright: .7, contrast: 1.15, pos: "center", zoom: 1 };
  const FALLBACK_WALL = "ink"; // built-in wallpaper used by default, by Reset and if an image fails
  const FALLBACK_NAME = "the built-in ink wash";

  // ---- Accent colours ("R, G, B") -------------------------------------------
  //   accent: selected states, focus lines, switches; bubble: your sent DMs and main buttons;
  //   link: text links such as "Follow" (light enough to read on black)
  const ACCENTS = {
    crimson: { name: "Crimson", accent: [165, 31, 43], bubble: [92, 22, 31], link: [214, 92, 104] },
    wine: { name: "Dark wine", accent: [120, 29, 41], bubble: [57, 16, 22], link: [190, 100, 112] },
    mono: { name: "Monochrome", accent: [165, 165, 165], bubble: [58, 58, 62], link: [205, 205, 210] },
    black: { name: "Pure black", accent: [232, 229, 223], bubble: [30, 30, 32], link: [232, 229, 223] },
  };

  // ---- Defaults & presets ---------------------------------------------------
  const DEFAULT_LOOK = {
    preset: "ink",
    wall: FALLBACK_WALL,
    // background
    blur: 4, bright: 100, contrast: 100, dark: 40, opacity: 100, vignette: 75, grain: 50, tone: 50,
    // glass
    glass: 100, panel: 62, border: 100, gblur: 6, shine: 100, shadow: 100,
    // colour
    accent: "crimson", accentCustom: "#a51f2b",
    // motion
    anim: true, speed: 100, hover: true, parallax: true, drift: true, particles: false,
    // advanced
    icons: true, buttons: true, bars: true, refract: true, shadowDom: true,
  };

  const PRESETS = {
    ink: { name: "Ink Wash", look: { wall: "ink", accent: "crimson", blur: 4, bright: 100, contrast: 100, dark: 40, vignette: 75, grain: 50, tone: 50, glass: 100, panel: 62, particles: false } },
    eclipse: { name: "Eclipse", look: { wall: "eclipse", accent: "crimson", blur: 3, bright: 100, contrast: 105, dark: 34, vignette: 80, grain: 55, tone: 40, glass: 100, panel: 64, particles: true } },
    sword: { name: "Lone Sword", look: { wall: "sword", accent: "wine", blur: 2, bright: 95, contrast: 110, dark: 42, vignette: 85, grain: 65, tone: 35, glass: 90, panel: 68, particles: false } },
    manga: { name: "Monochrome Manga", look: { wall: "feathers", accent: "mono", blur: 2, bright: 105, contrast: 115, dark: 36, vignette: 70, grain: 75, tone: 85, glass: 100, panel: 60, particles: false } },
    minimal: { name: "Minimal Dark", look: { wall: "castle", accent: "black", blur: 14, bright: 80, contrast: 100, dark: 62, vignette: 60, grain: 20, tone: 0, glass: 70, panel: 74, particles: false } },
  };

  // ---- Helpers --------------------------------------------------------------
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return [165, 31, 43];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function accentOf(look) {
    if (look.accent === "custom") {
      const a = hexToRgb(look.accentCustom);
      return { accent: a, bubble: a.map((c) => Math.round(c * 0.45)), link: a.map((c) => Math.round(c + (255 - c) * 0.45)) };
    }
    return ACCENTS[look.accent] || ACCENTS.crimson;
  }
  function withDefaults(look) {
    return Object.assign({}, DEFAULT_LOOK, look || {});
  }
  function wallById(id) {
    if (id === "custom") return CUSTOM;
    return WALLPAPERS.find((w) => w.id === id) || WALLPAPERS.find((w) => w.id === FALLBACK_WALL) || WALLPAPERS[0];
  }

  // How the wallpaper image itself is drawn (used by wallpaper.js and the popup preview)
  function wallStyle(look, wall) {
    const blur = clamp(+look.blur, 0, 30);
    return {
      filter:
        `grayscale(${wall.gray}) invert(${wall.invert}) ` +
        `contrast(${(wall.contrast * clamp(+look.contrast, 40, 220) / 100).toFixed(3)}) ` +
        `brightness(${(wall.bright * clamp(+look.bright, 20, 180) / 100).toFixed(3)}) ` +
        (blur ? `blur(${blur}px)` : ""),
      opacity: clamp(+look.opacity, 0, 100) / 100,
      position: wall.pos,
      zoom: wall.zoom,
      bleed: blur * 3, // grow the image past the edges so the blur has no grey border
    };
  }

  // CSS variables for the whole theme (set on <html>; they also flow into other extensions' menus)
  function themeVars(look) {
    const { accent, bubble, link } = accentOf(look);
    const k = (v, d = 100) => (clamp(+v, 0, 300) / d).toFixed(3);
    const speed = look.anim ? clamp(+look.speed, 25, 300) / 100 : 0;
    return {
      "--igg-accent": accent.join(", "),
      "--igg-bubble": bubble.join(", "),
      "--igg-link": link.join(", "),
      "--igg-g": k(look.glass),             // glass frost amount
      "--igg-edge": k(look.border),         // hairline edge strength
      "--igg-gblur": clamp(+look.gblur, 0, 24) + "px",
      "--igg-shine": k(look.shine),         // top highlight
      "--igg-shade": k(look.shadow),        // drop shadow
      "--igg-panel-a": k(look.panel),       // how solid chat panels / menus / drawers are
      "--igg-speed": speed.toFixed(2),      // 0 = no transitions
      "--igg-lift": look.anim && look.hover ? "1" : "0",
    };
  }

  // Variables for the wallpaper overlay (set on the wallpaper element only)
  function overlayVars(look) {
    const k = (v) => (clamp(+v, 0, 100) / 100).toFixed(3);
    return {
      "--igg-dim": k(look.dark),
      "--igg-vig": k(look.vignette),
      "--igg-grain": k(look.grain),
      "--igg-tone": k(look.tone),
    };
  }

  g.IGG = { FALLBACK_WALL, FALLBACK_NAME, WALLPAPERS, CUSTOM, ACCENTS, PRESETS, DEFAULT_LOOK, withDefaults, wallById, wallStyle, themeVars, overlayVars, accentOf, hexToRgb };
})(typeof window !== "undefined" ? window : self);
