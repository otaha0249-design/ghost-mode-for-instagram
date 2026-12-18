// Wallpaper behind Instagram: the artwork, its overlay (screentone, grain, vignette, dim),
// optional ash particles and a slow mouse parallax. Lives in its own fixed layer under the
// page, outside Instagram's own elements, so Instagram never re-renders because of it.
(function () {
  if (window.top !== window) return; // only the main page, not embedded frames
  const IGG = window.IGG;
  const root = document.documentElement;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let look = IGG.withDefaults();
  let customUrl = null;
  let themeOn = false;
  let shownKey = ""; // which image + treatment is on screen

  // ---- Elements ----------------------------------------------------------------
  const wall = document.createElement("div");
  wall.id = "igg-wall";
  wall.setAttribute("aria-hidden", "true");
  const drift = document.createElement("div"); // slow ambient movement
  drift.className = "igg-w-drift";
  const para = document.createElement("div"); // mouse parallax
  para.className = "igg-w-para";
  drift.appendChild(para);
  const canvas = document.createElement("canvas");
  canvas.className = "igg-w-particles";
  const tone = document.createElement("div");
  tone.className = "igg-w-tone";
  const grain = document.createElement("div");
  grain.className = "igg-w-grain";
  const shade = document.createElement("div");
  shade.className = "igg-w-shade";
  wall.append(drift, canvas, tone, grain, shade);

  function mount() {
    if (!wall.isConnected) root.appendChild(wall); // after <body>, outside Instagram's app
  }

  // ---- Showing an image (cross-fade, with fallback if it can't load) ----------
  function urlFor(w) {
    if (w.id === "custom") return customUrl;
    return chrome.runtime.getURL(w.file);
  }

  function show() {
    let w = IGG.wallById(look.wall);
    if (w.id === "custom" && !customUrl) w = IGG.wallById(IGG.FALLBACK_WALL);
    const st = IGG.wallStyle(look, w);
    const url = urlFor(w);
    const key = url + "|" + st.filter + "|" + st.position + "|" + st.zoom;
    // opacity alone changes without re-fading the image
    para.style.opacity = st.opacity;
    if (key === shownKey) return;
    shownKey = key;
    load(url, w, st, true);
  }

  function load(url, w, st, allowFallback) {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (!shownKey.startsWith(url)) return; // another wallpaper was picked meanwhile
      const layer = document.createElement("div");
      layer.className = "igg-w-img";
      layer.style.backgroundImage = `url("${url}")`;
      layer.style.backgroundPosition = st.position;
      layer.style.filter = st.filter;
      layer.style.inset = `-${st.bleed}px`;
      layer.style.transform = `scale(${st.zoom})`;
      para.appendChild(layer);
      // fade the new one in, then drop the old ones
      requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add("igg-in")));
      setTimeout(() => layer.classList.add("igg-in"), 120); // background tabs get no animation frames
      const old = [...para.children].filter((c) => c !== layer);
      setTimeout(() => old.forEach((o) => o.remove()), 900);
    };
    img.onerror = () => {
      // e.g. a broken custom image: fall back to the built-in sketch instead of a blank page
      if (!allowFallback) return;
      const fb = IGG.wallById(IGG.FALLBACK_WALL);
      const fst = IGG.wallStyle(look, fb);
      const fu = chrome.runtime.getURL(fb.file);
      shownKey = fu + "|fallback";
      load(fu, fb, fst, false);
    };
    img.src = url;
  }

  function applyOverlay() {
    const v = IGG.overlayVars(look);
    for (const k in v) wall.style.setProperty(k, v[k]);
  }

  // ---- Motion ------------------------------------------------------------------
  const motionOK = () => look.anim && !reduceMotion.matches;

  // slow parallax: the art follows the mouse a few pixels, eased
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
  function onMove(e) {
    tx = (e.clientX / innerWidth - 0.5) * -14;
    ty = (e.clientY / innerHeight - 0.5) * -10;
    if (!raf) raf = requestAnimationFrame(stepParallax);
  }
  function stepParallax() {
    cx += (tx - cx) * 0.06;
    cy += (ty - cy) * 0.06;
    para.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
    raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.05 ? requestAnimationFrame(stepParallax) : 0;
  }
  function setParallax(on) {
    removeEventListener("mousemove", onMove);
    if (on) addEventListener("mousemove", onMove, { passive: true });
    else { tx = ty = cx = cy = 0; para.style.transform = ""; }
  }

  // ash / ember particles: a few dozen tiny specks drifting upwards, ~30 fps, paused when hidden
  let particles = [], pRaf = 0, pLast = 0, pColor = "232,229,223";
  function seed() {
    const n = Math.round(Math.min(46, (innerWidth * innerHeight) / 45000));
    particles = Array.from({ length: n }, () => newParticle(true));
  }
  function newParticle(anywhere) {
    return {
      x: Math.random() * innerWidth,
      y: anywhere ? Math.random() * innerHeight : innerHeight + 10,
      r: 0.6 + Math.random() * 1.6,
      vy: 0.12 + Math.random() * 0.35,
      vx: (Math.random() - 0.5) * 0.15,
      a: 0.12 + Math.random() * 0.4,
      ph: Math.random() * 6.28,
    };
  }
  function sizeCanvas() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    canvas.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function drawParticles(t) {
    pRaf = requestAnimationFrame(drawParticles);
    if (t - pLast < 33) return;
    pLast = t;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of particles) {
      p.y -= p.vy;
      p.x += p.vx + Math.sin((t / 1600) + p.ph) * 0.12;
      if (p.y < -10) Object.assign(p, newParticle(false));
      ctx.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(t / 900 + p.ph));
      ctx.fillStyle = `rgb(${pColor})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, 6.283);
      ctx.fill();
    }
  }
  function setParticles(on) {
    cancelAnimationFrame(pRaf);
    pRaf = 0;
    canvas.style.display = on ? "" : "none";
    if (!on) return;
    sizeCanvas();
    if (!particles.length) seed();
    pRaf = requestAnimationFrame(drawParticles);
  }
  addEventListener("resize", () => { if (pRaf) { sizeCanvas(); seed(); } });
  document.addEventListener("visibilitychange", () => applyMotion());

  function applyMotion() {
    const ok = themeOn && motionOK() && !document.hidden;
    const accent = IGG.accentOf(look).accent;
    // embers take a lighter version of the accent colour; monochrome stays ash white
    pColor = accent.map((c) => Math.round(c + (255 - c) * 0.35)).join(",");
    setParallax(themeOn && motionOK() && look.parallax);
    drift.classList.toggle("igg-drifting", themeOn && motionOK() && look.drift);
    setParticles(ok && look.particles);
  }
  reduceMotion.addEventListener?.("change", applyMotion);

  // ---- Settings ----------------------------------------------------------------
  function apply(s) {
    look = IGG.withDefaults(s.look);
    if (!s.look && s.wallpaper) look.wall = "custom"; // kept from version 1
    customUrl = s.wallpaper || null;
    themeOn = s.theme !== false;
    if (themeOn) {
      mount();
      applyOverlay();
      show();
    }
    applyMotion();
  }
  const KEYS = { theme: true, look: null, wallpaper: null };
  chrome.storage.local.get(KEYS, apply);
  chrome.storage.onChanged.addListener((c) => {
    if (c.theme || c.look || c.wallpaper) chrome.storage.local.get(KEYS, apply);
  });
})();
