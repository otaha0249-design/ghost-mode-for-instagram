const DEFAULTS = { stories: true, dms: true, theme: true, keys: true, music: true, fixChat: true };
const rulesets = ["stories", "dms"];
const $ = (id) => document.getElementById(id);

function updateStatus() {
  const hidden = $("stories").checked && $("dms").checked;
  const some = $("stories").checked || $("dms").checked;
  $("dot").classList.toggle("off", !hidden);
  $("statusText").textContent = hidden ? "Ghost mode on" : some ? "Ghost mode partly on" : "Ghost mode off - you're visible";
}

function changed(msg = "Reload Instagram to apply your changes") {
  $("hint").textContent = msg;
  $("hint").classList.add("changed");
}

chrome.storage.local.get(DEFAULTS, (s) => {
  Object.keys(DEFAULTS).forEach((id) => ($(id).checked = s[id]));
  updateStatus();
});

Object.keys(DEFAULTS).forEach((id) => {
  $(id).addEventListener("change", (e) => {
    const on = e.target.checked;
    chrome.storage.local.set({ [id]: on });
    if (rulesets.includes(id)) {
      chrome.declarativeNetRequest.updateEnabledRulesets(
        on ? { enableRulesetIds: [id] } : { disableRulesetIds: [id] }
      );
    }
    updateStatus();
    // The theme switches on/off live; everything else needs a reload
    if (id !== "theme") changed();
  });
});

// ---- Wallpaper ---------------------------------------------------------------
function showWallpaper(s) {
  const url = s.wallpaper || "wallpapers/default.jpg";
  $("wallThumb").style.backgroundImage = `url("${url}")`;
  $("wallName").textContent = s.wallpaper ? s.wallpaperName || "Your image" : "Ink wash (built-in)";
  $("wallReset").style.display = s.wallpaper ? "" : "none";
}
chrome.storage.local.get({ wallpaper: null, wallpaperName: "" }, showWallpaper);

$("wallPick").addEventListener("click", () => $("wallFile").click());

$("wallFile").addEventListener("change", async () => {
  const file = $("wallFile").files[0];
  if (!file) return;
  try {
    const dataUrl = await shrink(file, 1920, 0.85);
    const name = file.name.length > 26 ? file.name.slice(0, 24) + "…" : file.name;
    chrome.storage.local.set({ wallpaper: dataUrl, wallpaperName: name }, () => {
      if (chrome.runtime.lastError) return changed("Couldn't save that image - try a smaller one");
      showWallpaper({ wallpaper: dataUrl, wallpaperName: name });
      changed("Wallpaper updated ✓");
    });
  } catch (e) {
    changed("That file isn't an image Opera can read");
  }
  $("wallFile").value = "";
});

$("wallReset").addEventListener("click", () => {
  chrome.storage.local.remove(["wallpaper", "wallpaperName"], () => {
    showWallpaper({});
    changed("Back to the built-in wallpaper ✓");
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

// ---- Reload ------------------------------------------------------------------
$("reload").addEventListener("click", async () => {
  const tabs = await chrome.tabs.query({ url: "*://*.instagram.com/*" });
  tabs.forEach((t) => chrome.tabs.reload(t.id));
  $("hint").classList.remove("changed");
  $("hint").textContent = tabs.length
    ? `Reloaded ${tabs.length} Instagram tab${tabs.length > 1 ? "s" : ""} ✓`
    : "No Instagram tabs open";
});
