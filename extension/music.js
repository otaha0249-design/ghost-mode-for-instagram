// Plays the music attached to photo posts (the web site leaves it silent).
// Runs in the page (MAIN world) so it can use your logged-in Instagram session.
(function () {
  if (window.__igGhostMusic) return;
  window.__igGhostMusic = true;

  const enabled = () => document.documentElement?.dataset.igGhostMusic !== "0";
  const log = (...a) => console.debug("[GhostMode music]", ...a);
  const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

  function shortcodeToId(code) {
    let n = 0n;
    for (const c of code.slice(0, 11)) n = n * 64n + BigInt(ALPHA.indexOf(c));
    return n.toString();
  }

  const CODE_RE = /\/p\/([A-Za-z0-9_-]+)/;

  function visibleDialog() {
    const ds = [...document.querySelectorAll('[role="dialog"]')].filter(
      (d) => d.getBoundingClientRect().width > 0 && d.querySelector("img")
    );
    return ds[ds.length - 1] || null;
  }

  // The feed post nearest the middle of the screen.
  function middleArticle() {
    const mid = innerHeight / 2;
    let best = null, bestDist = Infinity;
    for (const a of document.querySelectorAll("article")) {
      const r = a.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight || r.height < 100) continue;
      const d = r.top <= mid && r.bottom >= mid ? 0 : Math.abs(r.top + r.height / 2 - mid);
      if (d < bestDist) { bestDist = d; best = a; }
    }
    return best;
  }

  // Which post should be playing music right now, and where it is on the page.
  //  - an opened post (/p/CODE/ page or pop-up)
  //  - otherwise the feed post in the middle of the screen (photo posts only)
  function currentTarget() {
    const m = location.pathname.match(CODE_RE);
    if (m) return { code: m[1], root: visibleDialog() || document.querySelector("main") || document.body };
    const art = middleArticle();
    if (!art || art.querySelector("video")) return null; // video/reel: it has its own sound
    const code = codeFromPageData(art);
    if (code) return { code, root: art };
    for (const a of art.querySelectorAll('a[href*="/p/"]')) {
      const c = (a.getAttribute("href") || "").match(CODE_RE);
      if (c) return { code: c[1], root: art };
    }
    return null;
  }

  // Feed posts have no /p/ link anymore, but Instagram's own page data for the
  // post (React props) holds its code. The closest one up the tree is this post's.
  function codeFromPageData(el) {
    const key = Object.keys(el).find((k) => k.startsWith("__reactFiber"));
    if (!key) return null;
    const isMedia = (v) => v && typeof v === "object" && typeof v.code === "string" && v.pk;
    for (let f = el[key], d = 0; f && d < 30; d++, f = f.return) {
      const p = f.memoizedProps;
      if (!p || typeof p !== "object") continue;
      for (const v of Object.values(p)) {
        if (isMedia(v)) return v.code;
        if (v && typeof v === "object" && !Array.isArray(v) && !v.$$typeof) {
          for (const w of Object.values(v)) if (isMedia(w)) return w.code;
        }
      }
    }
    return null;
  }

  // Search the post data for the music file, wherever Instagram put it.
  function findMusic(obj) {
    let url = null, start = null, dur = null, title = "", artist = "";
    (function walk(o, inMusic) {
      if (!o || typeof o !== "object") return;
      for (const [k, v] of Object.entries(o)) {
        const musicy = inMusic || /music|audio|sound/i.test(k);
        if (v && typeof v === "object") { walk(v, musicy); continue; }
        if (!musicy) continue;
        if (!url && /progressive_download_url$/.test(k) && typeof v === "string") url = v;
        if (start == null && k === "audio_asset_start_time_in_ms") start = +v;
        if (dur == null && k === "overlap_duration_in_ms") dur = +v;
        if (!title && k === "title" && typeof v === "string") title = v;
        if (!artist && /^(display_artist|artist_name)$/.test(k) && typeof v === "string") artist = v;
      }
    })(obj, false);
    return url ? { url, start: start || 0, dur: dur || 0, title, artist } : null;
  }

  const cache = new Map();
  async function getMusic(code) {
    if (cache.has(code)) return cache.get(code);
    const id = shortcodeToId(code);
    const res = await fetch(`/api/v1/media/${id}/info/`, {
      credentials: "include",
      headers: { "X-IG-App-ID": "936619743392459", "X-Requested-With": "XMLHttpRequest" },
    });
    if (!res.ok) throw new Error("media info " + res.status);
    const json = await res.json();
    const item = json.items?.[0];
    // Videos and reels already have their own sound
    const music = item && item.media_type !== 2 ? findMusic(item) : null;
    cache.set(code, music);
    return music;
  }

  // ---- Player -----------------------------------------------------------------
  let audio = null, playingCode = null, segment = null, song = "";
  // Your on/off choice is remembered for the next post
  let soundOn = localStorage.getItem("igGhostMusicSound") !== "0";

  const isOn = () => audio && !audio.paused && !audio.muted;

  // ---- Round speaker button on the photo -----------------------------------
  const SVG = "http://www.w3.org/2000/svg";
  let btn = null, icon = null;

  function speakerPaths(on) {
    // Speaker body + waves (on) or a cross (off)
    return on
      ? ["M3 9v6h4l5 4V5L7 9H3z", "M16 8.5a5 5 0 0 1 0 7", "M18.5 6a8.5 8.5 0 0 1 0 12"]
      : ["M3 9v6h4l5 4V5L7 9H3z", "M16 9l6 6", "M22 9l-6 6"];
  }

  function drawIcon() {
    while (icon.firstChild) icon.removeChild(icon.firstChild);
    speakerPaths(isOn()).forEach((d, i) => {
      const p = document.createElementNS(SVG, "path");
      p.setAttribute("d", d);
      p.setAttribute("fill", i === 0 ? "#fff" : "none");
      p.setAttribute("stroke", "#fff");
      p.setAttribute("stroke-width", "2");
      p.setAttribute("stroke-linecap", "round");
      icon.appendChild(p);
    });
    btn.title = (isOn() ? "Turn music off" : "Turn music on") + (song ? " - " + song : "");
  }

  function makeButton() {
    btn = document.createElement("div");
    btn.setAttribute("role", "button");
    // small dark glass tile, matching the theme's buttons
    btn.style.cssText =
      "position:fixed;z-index:2147483646;width:30px;height:30px;border-radius:9px;" +
      "background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.03)),rgba(10,10,10,.55);" +
      "-webkit-backdrop-filter:blur(8px) saturate(1.2);backdrop-filter:blur(8px) saturate(1.2);" +
      "box-shadow:inset 0 0 0 .5px rgba(255,255,255,.16),inset 0 .5px 0 rgba(255,255,255,.25),0 2px 8px -3px rgba(0,0,0,.6);" +
      "display:none;align-items:center;justify-content:center;color:#e8e5df;" +
      "cursor:pointer;transition:filter .15s, transform .12s";
    btn.onmouseenter = () => (btn.style.filter = "brightness(1.25)");
    btn.onmouseleave = () => { btn.style.filter = ""; btn.style.transform = ""; };
    btn.onmousedown = () => (btn.style.transform = "scale(.94)");
    btn.onmouseup = () => (btn.style.transform = "");
    icon = document.createElementNS(SVG, "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("width", "16");
    icon.setAttribute("height", "16");
    btn.appendChild(icon);
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      flipSound();
    }, true);
    document.body.appendChild(btn);
  }

  // The post's photo: the biggest picture on screen inside the playing post.
  let activeRoot = null;
  function photoRect() {
    const root = activeRoot && activeRoot.isConnected ? activeRoot : document.body;
    let best = null, bestArea = 0;
    for (const img of root.querySelectorAll("img")) {
      const r = img.getBoundingClientRect();
      const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
      const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
      if (w < 150 || h < 150) continue;
      if (w * h > bestArea) { bestArea = w * h; best = r; }
    }
    return best;
  }

  function placeButton() {
    if (!btn || !audio) return;
    const r = photoRect();
    const right = r ? Math.min(r.right, innerWidth) : innerWidth;
    const bottom = r ? Math.min(r.bottom, innerHeight) : innerHeight;
    btn.style.left = right - 32 - 16 + "px";
    btn.style.top = bottom - 32 - 16 + "px";
    btn.style.display = "flex";
  }
  setInterval(placeButton, 250);
  window.addEventListener("scroll", placeButton, true);
  window.addEventListener("resize", placeButton);

  // Click on the speaker: music on <-> off
  function flipSound() {
    if (!audio) return;
    if (isOn()) {
      audio.muted = true;
      soundOn = false;
    } else {
      audio.muted = false;
      soundOn = true;
      if (audio.paused) audio.play().catch(() => {});
    }
    localStorage.setItem("igGhostMusicSound", soundOn ? "1" : "0");
    drawIcon();
  }

  // Space key (keys.js): pause/play when the post has no video
  document.addEventListener("igghost-music-toggle", () => {
    if (!audio) return;
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  });

  // Switching to another tab pauses the music; coming back resumes it
  let resumeOnShow = false;
  document.addEventListener("visibilitychange", () => {
    if (!audio) return;
    if (document.hidden) {
      resumeOnShow = !audio.paused;
      audio.pause();
    } else if (resumeOnShow) {
      resumeOnShow = false;
      audio.play().catch(() => {});
    }
  });

  function stop() {
    resumeOnShow = false;
    if (audio) { audio.pause(); audio.src = ""; }
    audio = null;
    playingCode = null;
    if (btn) btn.style.display = "none";
    delete document.documentElement.dataset.igGhostMusicOn;
  }

  async function start(code) {
    playingCode = code;
    let m;
    try {
      m = await getMusic(code);
    } catch (e) {
      log("could not load post info", e);
      return;
    }
    if (playingCode !== code) return; // you already moved on
    if (!m) return log("no music on this post");
    log("music found", m);

    if (!btn) makeButton();
    song = [m.title, m.artist].filter(Boolean).join(" · ");
    audio = new Audio(m.url);
    audio.loop = !m.dur;
    audio.muted = !soundOn;
    segment = m;
    audio.addEventListener("loadedmetadata", () => { audio.currentTime = m.start / 1000; });
    audio.addEventListener("timeupdate", () => {
      if (segment.dur && audio.currentTime * 1000 >= segment.start + segment.dur) {
        audio.currentTime = segment.start / 1000; // loop the clip the poster picked
      }
    });
    ["play", "pause", "volumechange"].forEach((ev) => audio.addEventListener(ev, drawIcon));
    audio.addEventListener("error", () => log("audio failed to load", audio?.error));
    document.documentElement.dataset.igGhostMusicOn = "1";
    drawIcon();
    placeButton();
    if (document.hidden) resumeOnShow = true; // background tab: wait until you look at it
    else audio.play().catch(() => drawIcon()); // browser may need a click first: icon shows "off"
  }

  let lastCode = null;
  setInterval(() => {
    const t = enabled() ? currentTarget() : null;
    const code = t ? t.code : null;
    if (t) activeRoot = t.root; // keep the button on the right post
    if (code === lastCode) return;
    lastCode = code; // moved to another post, a reel, or away: stop the old music
    stop();
    if (code) start(code);
  }, 300);
})();
