// Ghost Mode 2.0 popup. Every control here changes a real setting in chrome.storage.local:
//   stories, dms, theme, keys, music, fixChat, noteTime  (on/off switches)
//   look       (appearance: wallpaper, sliders, accent, motion, advanced - see appearance.js)
//   wallpaper  (your own image, as a data URL) + wallpaperName
const IGG = window.IGG;
const $ = (id) => document.getElementById(id);
const SWITCHES = { stories: true, dms: true, theme: true, keys: true, music: true, fixChat: true, noteTime: true };
const RULESETS = ["stories", "dms"];
const PREVIEW_BLUR = 0.2; // the preview is ~1/6 of a screen wide: scale the blur down with it

let look = IGG.withDefaults();
let customUrl = null;
let customName = "";
let themeOn = true;

// ---------------------------------------------------------------- hint line
let hintTimer;
function hint(msg, strong = true) {
  $("hint").textContent = msg;
  $("hint").classList.toggle("changed", strong);
  clearTimeout(hintTimer);
}

// ---------------------------------------------------------------- tabs
const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(tab, focus = false) {
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute("aria-selected", on);
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute("aria-controls")).hidden = !on;
  });
  if (focus) tab.focus();
  // the preview card follows you into the Look and Wallpaper tabs
  const slot = $(tab.getAttribute("aria-controls")).querySelector("[data-preview]");
  if (slot) slot.appendChild($("preview"));
  $("preview").hidden = !slot;
  moveInk(tab);
  localStorage.setItem("iggTab", tab.id);
}
function moveInk(tab) {
  const ink = $("tabInk");
  const w = Math.min(44, tab.offsetWidth - 20);
  ink.style.width = w + "px";
  ink.style.transform = `translateX(${tab.offsetLeft + (tab.offsetWidth - w) / 2}px)`;
}
tabs.forEach((t, i) => {
  t.addEventListener("click", () => selectTab(t));
  t.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (d) selectTab(tabs[(i + d + tabs.length) % tabs.length], true);
  });
});

// ---------------------------------------------------------------- privacy + extras switches
function updateStatus() {
  const s = $("stories").checked, d = $("dms").checked;
  const st = $("status");
  st.classList.toggle("part", s !== d);
  st.classList.toggle("off", !s && !d);
  $("statusText").textContent = s && d ? "Hidden" : s || d ? "Partly hidden" : "Visible";
  st.title = s && d
    ? "Nobody can see that you viewed their stories or read their DMs"
    : s ? "Your story views are hidden, but DM “Seen” is shown"
    : d ? "DM “Seen” is hidden, but your story views are shown"
    : "People can see your story views and “Seen”";
}
Object.keys(SWITCHES).forEach((id) => {
  $(id).addEventListener("change", (e) => {
    const on = e.target.checked;
    chrome.storage.local.set({ [id]: on });
    if (RULESETS.includes(id)) {
      chrome.declarativeNetRequest.updateEnabledRulesets(on ? { enableRulesetIds: [id] } : { disableRulesetIds: [id] });
    }
    updateStatus();
    if (id === "theme") {
      themeOn = on;
      render();
      hint(on ? "Theme on" : "Theme off");
    } else if (id === "noteTime") {
      hint(on ? "Shown the next time you open a note" : "Note times off");
    } else {
      hint("Reload Instagram to apply this");
    }
  });
});

// ---------------------------------------------------------------- saving the look
let saveTimer;
function saveLook(msg = "Applied to Instagram") {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    chrome.storage.local.set({ look }, () => {
      if (chrome.runtime.lastError) return hint("Couldn't save: " + chrome.runtime.lastError.message);
      hint(msg, false);
    });
  }, 120);
}
function markCustom() {
  if (look.preset !== "custom") { look.preset = "custom"; renderPresets(); }
}

// ---------------------------------------------------------------- sliders
const sliders = [...document.querySelectorAll(".sl[data-k]")];
sliders.forEach((el) => {
  const k = el.dataset.k;
  const name = el.textContent.trim();
  el.textContent = "";
  const lab = document.createElement("label");
  lab.textContent = name;
  lab.htmlFor = "sl-" + k;
  const range = document.createElement("input");
  range.type = "range";
  range.id = "sl-" + k;
  range.min = el.dataset.min;
  range.max = el.dataset.max;
  range.step = 1;
  const out = document.createElement("output");
  out.htmlFor = range.id;
  el.append(lab, range, out);
  el._range = range;
  el._out = out;
  range.addEventListener("input", () => {
    look[k] = +range.value;
    if (k !== "speed") markCustom();
    paintSlider(el);
    render(); // live preview while dragging
  });
  range.addEventListener("change", () => saveLook()); // apply to Instagram when you let go
});
function paintSlider(el) {
  const r = el._range;
  const p = ((r.value - r.min) / (r.max - r.min)) * 100;
  r.style.setProperty("--p", p + "%");
  el._out.textContent = r.value + el.dataset.unit;
}
function syncSliders() {
  sliders.forEach((el) => {
    el._range.value = look[el.dataset.k];
    paintSlider(el);
  });
}

// ---------------------------------------------------------------- motion + advanced switches
const lookSwitches = [...document.querySelectorAll("input[data-look]")];
lookSwitches.forEach((cb) =>
  cb.addEventListener("change", () => {
    look[cb.dataset.look] = cb.checked;
    syncDeps();
    render();
    saveLook();
  })
);
function syncDeps() {
  document.querySelectorAll("[data-dep]").forEach((el) => el.classList.toggle("off", !look[el.dataset.dep]));
}

// ---------------------------------------------------------------- presets
function renderPresets() {
  const box = $("presets");
  box.textContent = "";
  for (const [id, p] of Object.entries(IGG.PRESETS)) {
    const b = document.createElement("button");
    b.className = "chip";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", look.preset === id);
    b.textContent = p.name;
    b.addEventListener("click", () => {
      Object.assign(look, p.look, { preset: id });
      if (look.wall === "custom" && !customUrl) look.wall = IGG.FALLBACK_WALL;
      refreshAll();
      saveLook(p.name + " applied");
    });
    box.appendChild(b);
  }
  const c = document.createElement("span");
  c.className = "chip static";
  c.setAttribute("aria-checked", look.preset === "custom");
  c.textContent = "Custom";
  c.title = "Your own mix: changes any slider, colour or wallpaper";
  box.appendChild(c);
}

// ---------------------------------------------------------------- accents
const customSw = document.querySelector(".sw.custom");
function renderAccents() {
  const box = $("accents");
  box.querySelectorAll(".sw:not(.custom)").forEach((n) => n.remove());
  for (const [id, a] of Object.entries(IGG.ACCENTS)) {
    const b = document.createElement("button");
    b.className = "sw";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", look.accent === id);
    b.setAttribute("aria-label", a.name);
    b.title = a.name;
    b.style.setProperty("--c", `rgb(${a.accent.join(",")})`);
    b.addEventListener("click", () => {
      look.accent = id;
      markCustom();
      renderAccents();
      render();
      saveLook(a.name + " accent");
    });
    box.insertBefore(b, customSw);
  }
  customSw.setAttribute("aria-checked", look.accent === "custom");
  customSw.style.setProperty("--c", look.accentCustom);
  $("accentCustom").value = look.accentCustom;
}
$("accentCustom").addEventListener("input", (e) => {
  look.accent = "custom";
  look.accentCustom = e.target.value;
  markCustom();
  renderAccents();
  render();
});
$("accentCustom").addEventListener("change", () => saveLook("Custom accent"));

// ---------------------------------------------------------------- gallery
function tileFilter(w) {
  return IGG.wallStyle(Object.assign({}, IGG.DEFAULT_LOOK, { blur: 0 }), w).filter;
}
function renderGallery() {
  const box = $("gallery");
  box.textContent = "";
  for (const w of IGG.WALLPAPERS) box.appendChild(tile(w, w.thumb));
  // your own image
  if (customUrl) box.appendChild(tile(IGG.CUSTOM, customUrl, customName || "Your image"));
  else {
    const add = document.createElement("button");
    add.className = "tile add";
    add.title = "Use an image from your PC";
    add.innerHTML = '<span class="img">+</span><span class="nm">Your image</span>';
    add.addEventListener("click", () => $("wallFile").click());
    box.appendChild(add);
  }
  $("wallReset").hidden = !customUrl && look.wall === IGG.FALLBACK_WALL;
}
function tile(w, src, label) {
  const b = document.createElement("button");
  b.className = "tile";
  b.setAttribute("role", "radio");
  b.setAttribute("aria-checked", look.wall === w.id);
  b.title = `${label || w.name} · ${w.note}`;
  const img = document.createElement("span");
  img.className = "img";
  img.style.backgroundImage = `url("${src}")`;
  img.style.backgroundPosition = w.pos;
  img.style.filter = tileFilter(w);
  const nm = document.createElement("span");
  nm.className = "nm";
  nm.textContent = label || w.name;
  b.append(img, nm);
  b.addEventListener("click", () => {
    look.wall = w.id;
    markCustom();
    renderGallery();
    render();
    saveLook((label || w.name) + " ✓");
  });
  return b;
}

$("wallPick").addEventListener("click", () => $("wallFile").click());
$("wallFile").addEventListener("change", async () => {
  const file = $("wallFile").files[0];
  $("wallFile").value = "";
  if (!file) return;
  hint("Preparing your image…", false);
  try {
    const dataUrl = await shrink(file, 1920, 0.85);
    const name = file.name.length > 22 ? file.name.slice(0, 20) + "…" : file.name;
    look.wall = "custom";
    markCustom();
    chrome.storage.local.set({ wallpaper: dataUrl, wallpaperName: name, look }, () => {
      if (chrome.runtime.lastError) return hint("Couldn't save that image. Try a smaller one.");
      customUrl = dataUrl;
      customName = name;
      renderGallery();
      render();
      hint("Your image is now the wallpaper");
    });
  } catch (e) {
    hint("That file isn't an image the browser can open");
  }
});
$("wallReset").addEventListener("click", () => {
  look.wall = IGG.FALLBACK_WALL;
  chrome.storage.local.remove(["wallpaper", "wallpaperName"], () => {
    customUrl = null;
    customName = "";
    chrome.storage.local.set({ look }, () => {
      renderGallery();
      render();
      hint("Back to " + IGG.FALLBACK_NAME);
    });
  });
});

// Downscale big photos so they load instantly and fit in storage
function shrink(file, maxSide, quality) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// ---------------------------------------------------------------- preview (and the popup's own colours)
function currentWall() {
  const w = IGG.wallById(look.wall);
  if (w.id === "custom" && !customUrl) return IGG.wallById(IGG.FALLBACK_WALL);
  return w;
}
function render() {
  const w = currentWall();
  const src = w.id === "custom" ? customUrl : w.thumb;
  const st = IGG.wallStyle(Object.assign({}, look, { blur: look.blur * PREVIEW_BLUR }), w);

  const art = $("pvArt");
  if (art.dataset.src !== src) { art.style.backgroundImage = `url("${src}")`; art.dataset.src = src; }
  art.style.backgroundPosition = w.pos;
  art.style.filter = st.filter;
  art.style.opacity = st.opacity;
  art.style.transform = `scale(${w.zoom * (1 + st.bleed / 600)})`;
  $("pvName").textContent = w.id === "custom" ? customName || "Your image" : w.name;

  const pv = $("preview");
  const ov = IGG.overlayVars(look);
  pv.style.setProperty("--dim-a", ov["--igg-dim"]);
  pv.style.setProperty("--vig", ov["--igg-vig"]);
  pv.style.setProperty("--grain-a", ov["--igg-grain"]);
  pv.style.setProperty("--tone-a", ov["--igg-tone"]);
  const tv = IGG.themeVars(look);
  pv.style.setProperty("--g", tv["--igg-g"]);
  pv.style.setProperty("--edge", tv["--igg-edge"]);
  pv.style.setProperty("--shine", tv["--igg-shine"]);
  pv.style.setProperty("--shade", tv["--igg-shade"]);
  pv.style.setProperty("--gblur", tv["--igg-gblur"]);
  pv.style.setProperty("--panel", tv["--igg-panel-a"]);
  pv.classList.toggle("off", !themeOn);

  // the popup itself wears the chosen accent and wallpaper
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty("--accent", tv["--igg-accent"]);
  rootStyle.setProperty("--bubble", tv["--igg-bubble"]);
  const plain = IGG.wallStyle(Object.assign({}, look, { blur: 0, opacity: 100 }), w).filter;
  for (const el of [$("topArt"), $("backdrop")]) {
    if (el.dataset.src !== src) { el.style.backgroundImage = `url("${src}")`; el.dataset.src = src; }
    el.style.backgroundPosition = w.pos;
  }
  $("topArt").style.filter = plain;
  $("backdrop").style.filter = plain + " blur(22px) brightness(.35)";
  $("backdrop").classList.add("ready");
}

function refreshAll() {
  syncSliders();
  lookSwitches.forEach((cb) => (cb.checked = !!look[cb.dataset.look]));
  syncDeps();
  renderPresets();
  renderAccents();
  renderGallery();
  render();
}

$("resetLook").addEventListener("click", () => {
  look = IGG.withDefaults({ wall: customUrl && look.wall === "custom" ? "custom" : IGG.FALLBACK_WALL });
  refreshAll();
  saveLook("Appearance reset to the defaults");
});

// ---------------------------------------------------------------- reload
$("reload").addEventListener("click", async () => {
  const btn = $("reload");
  btn.classList.remove("spin");
  void btn.offsetWidth;
  btn.classList.add("spin");
  const tabsFound = await chrome.tabs.query({ url: "*://*.instagram.com/*" });
  tabsFound.forEach((t) => chrome.tabs.reload(t.id));
  hint(tabsFound.length ? `Reloaded ${tabsFound.length} Instagram tab${tabsFound.length > 1 ? "s" : ""}` : "No Instagram tabs are open", !!tabsFound.length);
});

// ---------------------------------------------------------------- start
$("ver").textContent = `${chrome.runtime.getManifest().name} ${chrome.runtime.getManifest().version}`;
$("rmNote").hidden = !matchMedia("(prefers-reduced-motion: reduce)").matches;

chrome.storage.local.get(Object.assign({}, SWITCHES, { look: null, wallpaper: null, wallpaperName: "" }), (s) => {
  Object.keys(SWITCHES).forEach((id) => ($(id).checked = s[id]));
  themeOn = s.theme !== false;
  customUrl = s.wallpaper;
  customName = s.wallpaperName;
  look = IGG.withDefaults(s.look);
  if (!s.look && s.wallpaper) look.wall = "custom"; // kept from version 1
  updateStatus();
  refreshAll();
  const last = $(localStorage.getItem("iggTab") || "tab-ghost") || tabs[0];
  selectTab(last);
});
