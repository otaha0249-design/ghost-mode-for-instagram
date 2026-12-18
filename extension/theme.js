// Manga Glass theme: turns the theme on/off, loads the wallpaper, and marks
// icons, buttons and input bars so theme.css can draw glass on them.
// It only adds classes - it never changes Instagram's content or events.
(function () {
  const root = document.documentElement;
  let on = false;
  let pending = false; // a scan is already queued

  // ---- settings ----------------------------------------------------------
  let look = window.IGG.withDefaults();
  function apply(s) {
    on = s.theme !== false;
    look = window.IGG.withDefaults(s.look);
    root.classList.toggle("igg-theme", on);
    // colours, glass strength, speed... as CSS variables (theme.css reads them)
    const vars = window.IGG.themeVars(look);
    for (const k in vars) root.style.setProperty(k, vars[k]);
    // Advanced switches: which parts get the glass
    root.classList.toggle("igg-no-icons", !look.icons);
    root.classList.toggle("igg-no-buttons", !look.buttons);
    root.classList.toggle("igg-no-bars", !look.bars);
    root.classList.toggle("igg-no-refract", !look.refract);
    root.classList.toggle("igg-still", !look.anim);
    if (!on || !look.shadowDom) themeShadows(true).catch(() => {}); // take the glass back out of other extensions' menus
    if (on) schedule();
  }
  const DEFAULTS = { theme: true, look: null };
  chrome.storage.local.get(DEFAULTS, apply);
  chrome.storage.onChanged.addListener((c) => {
    if (c.theme || c.look) chrome.storage.local.get(DEFAULTS, apply);
  });

  // ---- refraction filter used by the glass bars ---------------------------
  function addFilter() {
    if (document.getElementById("igg-defs") || !document.body) return;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.id = "igg-defs";
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.style.position = "absolute";
    const filter = document.createElementNS(ns, "filter");
    filter.id = "igg-refract";
    filter.setAttribute("x", "0");
    filter.setAttribute("y", "0");
    filter.setAttribute("width", "100%");
    filter.setAttribute("height", "100%");
    const turb = document.createElementNS(ns, "feTurbulence");
    turb.setAttribute("type", "fractalNoise");
    turb.setAttribute("baseFrequency", "0.008 0.02");
    turb.setAttribute("numOctaves", "2");
    turb.setAttribute("seed", "7");
    turb.setAttribute("result", "noise");
    const disp = document.createElementNS(ns, "feDisplacementMap");
    disp.setAttribute("in", "SourceGraphic");
    disp.setAttribute("in2", "noise");
    disp.setAttribute("scale", "14");
    disp.setAttribute("xChannelSelector", "R");
    disp.setAttribute("yChannelSelector", "G");
    filter.append(turb, disp);
    svg.appendChild(filter);
    document.body.appendChild(svg);
  }

  // ---- marking ------------------------------------------------------------
  const CLICKABLE = 'a, button, [role="button"], [role="link"], [role="tab"], [role="menuitem"]';
  const SKIP_LABELS = /^(Verified|Meta Verified)$/i;

  function markPositioned(el) {
    if (getComputedStyle(el).position === "static") el.classList.add("igg-rel");
  }

  // Each icon gets its own small piece of glass behind it.
  function markIcon(svg) {
    const r = svg.getBoundingClientRect();
    if (r.width === 0) return; // not on screen yet: try again on the next scan
    svg.dataset.igg = "1";
    const label = svg.getAttribute("aria-label") || "";
    if (SKIP_LABELS.test(label)) return;
    if (r.width < 12 || r.width > 34 || r.height < 12 || r.height > 34) return;

    const btn = svg.closest(CLICKABLE);
    let target = null;
    if (btn) {
      const b = btn.getBoundingClientRect();
      // The tile is drawn on the icon itself, so any normal-sized button/link can carry it
      if (b.width <= 420 && b.height <= 80 && getComputedStyle(btn).overflow !== "hidden") target = btn;
    }
    if (!target) {
      // Icons that aren't buttons (or sit in a clipped button): glass on the icon's own box
      const p = svg.parentElement;
      if (!p || p.closest("svg")) return;
      const pr = p.getBoundingClientRect();
      if (pr.width > 48 || pr.height > 48) return;
      target = p;
    }
    if (!target || target.classList.contains("igg-glass")) return;
    target._iggIcon = svg;
    placeGlass(target);
    markPositioned(target);
    target.classList.add("igg-glass");
  }

  // Glass tile = icon size + a small margin, centred on the icon (so it never covers counts/labels)
  function placeGlass(target) {
    const svg = target._iggIcon;
    if (!svg || !svg.isConnected) return;
    const s = svg.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    if (!s.width || !t.width) return;
    const size = Math.round(Math.min(32, Math.max(s.width, s.height) + 6)); // hugs the icon: 24px icon -> 30px tile
    target.style.setProperty("--igg-size", size + "px");
    target.style.setProperty("--igg-cx", Math.round(s.left + s.width / 2 - t.left - target.clientLeft) + "px");
    target.style.setProperty("--igg-cy", Math.round(s.top + s.height / 2 - t.top - target.clientTop) + "px");
    target.style.setProperty("--igg-radius", Math.round(size * 0.3) + "px"); // soft rounded square, not a circle
  }
  // Window size changes can move icons inside their buttons: re-measure
  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => document.querySelectorAll(".igg-glass").forEach(placeGlass), 200);
  });

  // Text buttons that already have a filled background (Follow, Message, Send...)
  function markButton(el) {
    const r = el.getBoundingClientRect();
    if (r.width === 0) return;
    el.dataset.iggb = "1";
    if (el.querySelector("img, video, input, textarea")) return;
    const text = (el.innerText || "").trim();
    if (!text || text.length > 28) return;
    if (r.height < 24 || r.height > 48 || r.width > 320) return;
    const bg = getComputedStyle(el).backgroundColor;
    const m = bg.match(/rgba?\(([^)]+)\)/);
    if (!m) return;
    const parts = m[1].split(",").map((x) => parseFloat(x));
    const alpha = parts.length > 3 ? parts[3] : 1;
    if (alpha < 0.05) return; // plain text links stay as they are
    el.classList.add("igg-btn");
    // Instagram's blue main buttons (Follow, Send, Log in...) become the accent colour
    if (alpha > 0.5 && parts[2] > parts[0] + 80) el.classList.add("igg-btn-main");
  }

  // Input bars: DM composer, search, comment box
  function markBar(input) {
    if (input.getBoundingClientRect().width === 0) return;
    input.dataset.iggbar = "1";
    let el = input.parentElement;
    for (let i = 0; el && i < 6; i++, el = el.parentElement) {
      const r = el.getBoundingClientRect();
      if (r.height > 120) break;     // reached the chat area itself: stop
      if (r.width < 160) continue;   // still inside the typing area: keep going up
      const cs = getComputedStyle(el);
      const rounded = parseFloat(cs.borderTopLeftRadius) >= 8;
      const filled = !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) || parseFloat(cs.borderTopWidth) > 0;
      if (rounded && filled) { el.classList.add("igg-bar"); return; }
    }
  }

  // Floating mini chat and the "Messages" pill
  function markPanels() {
    for (const el of document.querySelectorAll('[role="textbox"][contenteditable="true"]')) {
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        if (getComputedStyle(n).position === "fixed") {
          const r = n.getBoundingClientRect();
          if (r.width < 600 && r.width > 200) n.classList.add("igg-panel");
          break;
        }
      }
    }
  }

  // Slide-out panels (Notifications, Search) are see-through in the theme, so the feed behind
  // shows through their text. Find them by their heading and give them a dark frosted backing.
  const DRAWER_TITLES = ["Notifications", "Search"];
  let lastDrawerScan = 0;
  function markDrawers() {
    const now = Date.now();
    if (now - lastDrawerScan < 80) return;
    lastDrawerScan = now;
    const xp = DRAWER_TITLES.map((t) => `normalize-space(text())='${t}'`).join(" or ");
    const found = document.evaluate(`//body//*[${xp}]`, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    for (let i = 0; i < found.snapshotLength; i++) {
      const title = found.snapshotItem(i);
      if (title.closest(".igg-drawer")) continue;
      const tr = title.getBoundingClientRect();
      if (!tr.width) continue; // hidden copy of the word
      // walk up to the panel itself: prefer its fixed outer frame (stays put while the list
      // inside scrolls); otherwise the first tall box narrower than the page
      let tall = null, frame = null;
      for (let n = title.parentElement; n && n !== document.body; n = n.parentElement) {
        const r = n.getBoundingClientRect();
        if (r.width > 700) break;
        if (r.width < 250) continue;
        if (!tall && r.height >= innerHeight * 0.6) tall = n;
        if (getComputedStyle(n).position === "fixed" && r.height >= innerHeight * 0.6) { frame = n; break; }
      }
      const panel = frame || tall;
      if (panel) {
        panel.classList.add("igg-drawer");
        title.classList.add("igg-serif");
      }
    }
  }

  // Other extensions can draw their own Instagram menus inside a sealed "shadow" section
  // (e.g. the left icon strip). Give those the same glass: copy the glass styles in and mark icons.
  let rawCss = null;
  async function getShadowCss() {
    if (rawCss == null) rawCss = await (await fetch(chrome.runtime.getURL("theme.css"))).text();
    // Inside a shadow section there is no <html>: rules that start with html.<classes> keep
    // working only while <html> has those classes right now (":not(*)" never matches)
    return rawCss.replace(/html((?:\.[\w-]+)+)\s+/g, (m, cls) =>
      cls.split(".").filter(Boolean).every((c) => root.classList.contains(c)) ? "" : ":not(*) "
    );
  }
  function shadowRoots() {
    const hosts = [...document.documentElement.children, ...(document.body ? document.body.children : [])];
    return hosts.filter((h) => h.shadowRoot && h.id !== "igg-defs").map((h) => h.shadowRoot);
  }
  async function themeShadows(remove = false) {
    for (const sr of shadowRoots()) {
      let style = sr.getElementById("igg-shadow-style");
      if (remove || !on || !look.shadowDom) { if (style) style.remove(); continue; }
      const css = await getShadowCss();
      if (!style) {
        style = document.createElement("style");
        style.id = "igg-shadow-style";
        sr.appendChild(style);
      }
      if (style.textContent !== css) style.textContent = css; // only when a setting changed
      sr.querySelectorAll("svg:not([data-igg])").forEach(markIcon);
    }
  }

  function scan() {
    themeShadows().catch(() => {});
    if (!on || !document.body) return;
    addFilter();
    document.querySelectorAll("svg[aria-label]:not([data-igg])").forEach(markIcon);
    document.querySelectorAll('button:not([data-iggb]), div[role="button"]:not([data-iggb])').forEach(markButton);
    document
      .querySelectorAll('[role="textbox"]:not([data-iggbar]), textarea:not([data-iggbar]), input[type="text"]:not([data-iggbar]), input[type="search"]:not([data-iggbar])')
      .forEach(markBar);
    markPanels();
    markDrawers();
    markActiveNav(document);
    for (const sr of shadowRoots()) markActiveNav(sr);
    const name = document.querySelector("main header h2");
    if (name) name.classList.add("igg-serif");
  }

  // The page you're on gets a small accent mark next to its icon in the left menu
  function samePage(href) {
    try {
      const u = new URL(href, location.href);
      if (u.origin !== location.origin) return false;
      const a = u.pathname.replace(/\/+$/, "") || "/";
      const b = location.pathname.replace(/\/+$/, "") || "/";
      if (a === "/") return b === "/";
      return b === a || b.startsWith(a + "/");
    } catch (e) { return false; }
  }
  // Side menus drawn by other extensions use buttons instead of links: recognise the page
  // from the icon's name (e.g. "lucide-house")
  const ICON_PAGES = { house: "/", home: "/", "square-play": "/reels/", clapperboard: "/reels/", send: "/direct/inbox/",
    "message-circle": "/direct/inbox/", search: "/explore/", compass: "/explore/" };
  function iconPage(el) {
    const svg = el._iggIcon || el.querySelector("svg");
    const cls = svg && svg.getAttribute("class");
    if (!cls) return null;
    for (const name in ICON_PAGES) if (cls.split(/\s+/).includes("lucide-" + name)) return ICON_PAGES[name];
    return null;
  }
  function markActiveNav(scope) {
    for (const el of scope.querySelectorAll(".igg-glass")) {
      if (el._iggMenu === undefined) { // measured once: menu items don't move
        const r = el.getBoundingClientRect();
        if (!r.width) continue;
        el._iggMenu = r.left < 260 && r.height < 80; // the left navigation column
      }
      const inMenu = el._iggMenu;
      if (!inMenu) { if (el.classList.contains("igg-on")) el.classList.remove("igg-on"); continue; }
      let href = el.tagName === "A" ? el.getAttribute("href") : null;
      if (!href && inMenu) href = iconPage(el);
      const on = inMenu && !!href && href !== "#" && (samePage(href) ||
        (href.startsWith("/direct/") && location.pathname.startsWith("/direct/")));
      el.classList.toggle("igg-on", on);
    }
  }
  // Instagram changes pages without reloading: re-check the active mark when the address changes
  let lastPath = location.pathname;
  setInterval(() => {
    if (location.pathname !== lastPath) { lastPath = location.pathname; if (on) schedule(); }
  }, 500);

  // Re-scan when Instagram adds new things, at most a few times a second
  function schedule() {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      if (window.requestIdleCallback) requestIdleCallback(scan, { timeout: 1000 });
      else setTimeout(scan);
    }, 250);
  }
  // Panels (Notifications/Search) are checked almost immediately, so they never flash see-through
  let drawerTimer = null;
  function scheduleDrawers() {
    if (drawerTimer) return;
    drawerTimer = setTimeout(() => { drawerTimer = null; if (on && document.body) markDrawers(); }, 30);
  }
  new MutationObserver(() => { if (on) { scheduleDrawers(); schedule(); } }).observe(document, { childList: true, subtree: true });
  window.addEventListener("load", schedule);
})();
