// Keybinds for all of Instagram (feed, posts, post pop-ups, reels):
//   W = previous, S = next, A/D = previous/next picture (or post, in a pop-up with one picture),
//   Space = pause/play, Space Space = like/unlike.
(function () {
  let enabled = true;
  chrome.storage.local.get({ keys: true }, (s) => (enabled = s.keys));
  chrome.storage.onChanged.addListener((c) => {
    if (c.keys) enabled = c.keys.newValue !== false;
  });

  const onReelsPage = () => /^\/reels?\//.test(location.pathname);
  const LIKE_SEL = 'svg[aria-label="Like"], svg[aria-label="Unlike"]';

  function isTyping(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
  }

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 50 && r.height > 50 && r.bottom > 0 && r.top < window.innerHeight &&
      r.right > 0 && r.left < window.innerWidth;
  };

  // Of these elements, the one nearest the middle of the screen.
  function nearestMiddle(els) {
    const mid = window.innerHeight / 2;
    let best = null, bestDist = Infinity;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      const d = r.top <= mid && r.bottom >= mid ? 0 : Math.abs(r.top + r.height / 2 - mid);
      if (d < bestDist) { bestDist = d; best = el; }
    }
    return best;
  }

  const visibleVideos = () => [...document.querySelectorAll("video")].filter(visible);

  // A post opened in a pop-up (from the feed, profile or explore).
  function openDialog() {
    const ds = [...document.querySelectorAll('[role="dialog"]')].filter(
      (d) => visible(d) && d.querySelector(LIKE_SEL)
    );
    return ds[ds.length - 1] || null;
  }

  // The post/reel you're looking at right now.
  function currentItem() {
    const dlg = openDialog();
    if (dlg) return dlg;
    const articles = [...document.querySelectorAll("article")].filter(visible);
    if (articles.length) return nearestMiddle(articles);
    const v = nearestMiddle(visibleVideos());
    if (v) {
      for (let n = v; n && n !== document.body; n = n.parentElement) {
        if (n.querySelector(LIKE_SEL)) return n;
      }
      return v;
    }
    // Single post page with a photo
    const likes = [...document.querySelectorAll(LIKE_SEL)].filter((s) => s.getBoundingClientRect().width > 0);
    return likes.length ? document.querySelector("main") || document.body : null;
  }

  function currentVideo(item) {
    if (!item) return null;
    if (item.tagName === "VIDEO") return item;
    const vids = [...item.querySelectorAll("video")].filter(visible);
    return nearestMiddle(vids);
  }

  // The post's own like button (the biggest heart, not a comment's small one).
  function likeButton(item) {
    let best = null, bestW = 0;
    for (const svg of item.querySelectorAll(LIKE_SEL)) {
      const w = svg.getBoundingClientRect().width;
      if (w > bestW) { bestW = w; best = svg; }
    }
    return best;
  }

  // ---- W / S ---------------------------------------------------------------
  function clickEdgeArrow(label, pickRightmost) {
    const dlg = openDialog();
    if (!dlg) return false;
    // Arrows that flip to the next post sit at the screen edges; carousel arrows sit inside the photo.
    const svgs = [...document.querySelectorAll(`svg[aria-label="${label}"]`)].filter(
      (s) => s.getBoundingClientRect().width > 0
    );
    if (!svgs.length) return false;
    svgs.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    const svg = pickRightmost ? svgs[svgs.length - 1] : svgs[0];
    const r = svg.getBoundingClientRect();
    const atEdge = pickRightmost ? r.right > window.innerWidth * 0.85 : r.left < window.innerWidth * 0.15;
    if (!atEdge) return false;
    (svg.closest('[role="button"], button, a') || svg).click();
    return true;
  }

  function go(dir) {
    // Post pop-up: flip to the next/previous post
    if (openDialog()) {
      if (dir > 0 ? clickEdgeArrow("Next", true) : clickEdgeArrow("Go back", false)) return;
    }
    // Reels page: snap to the next/previous reel
    if (onReelsPage()) {
      const vids = visibleVideos().length ? [...document.querySelectorAll("video")] : [];
      const sorted = vids.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      const cur = nearestMiddle(visibleVideos());
      const target = sorted[sorted.indexOf(cur) + dir];
      if (target) return target.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    // Feed: jump to the next/previous post and stop with its photo/video exactly in the middle
    // of the screen, so only that post plays (and its song) - not the one above or below it
    const articles = [...document.querySelectorAll("article")].filter(
      (a) => a.getBoundingClientRect().height > 100 // skip empty placeholders
    );
    if (articles.length) {
      const cur = nearestMiddle(articles.filter(visible));
      const i = articles.indexOf(cur);
      const target = articles[i + dir];
      if (cur && target) return centerPost(target);
    }
    // Anything else (profile, explore...): scroll most of a screen
    window.scrollBy({ top: dir * window.innerHeight * 0.8, behavior: "smooth" });
  }

  // The post's main photo/video (the biggest one; avatars and thumbnails are smaller)
  function postMedia(article) {
    let best = null, bestH = 0;
    for (const m of article.querySelectorAll("img, video")) {
      const r = m.getBoundingClientRect();
      if (r.width < 200 || r.height < 150) continue;
      if (r.height > bestH) { bestH = r.height; best = m; }
    }
    return best;
  }

  // The element that actually scrolls the feed (normally the page itself)
  function scrollerOf(el) {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const oy = getComputedStyle(n).overflowY;
      if ((oy === "auto" || oy === "scroll") && n.scrollHeight > n.clientHeight + 10) return n;
    }
    return window;
  }

  // Scroll straight down/up (never sideways, so a multi-picture post keeps its picture) until the
  // centre of the post's photo/video sits on the centre of the screen
  function centerPost(article) {
    const media = postMedia(article);
    const r = (media || article).getBoundingClientRect();
    const delta = r.top + r.height / 2 - innerHeight / 2;
    scrollerOf(article).scrollBy({ top: delta, behavior: "smooth" });
  }

  // ---- A / D: previous / next picture in a multi-picture post ---------------
  // The carousel arrows inside a post (not the post-to-post arrows at the screen edges)
  function albumArrows(scope, labels) {
    const sel = labels.map((l) => `[aria-label="${l}"]`).join(",");
    return [...scope.querySelectorAll(sel)]
      .map((el) => el.closest('button, [role="button"]') || el)
      .filter((el, i, all) => all.indexOf(el) === i)
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0) return false;
        return r.left > innerWidth * 0.1 && r.right < innerWidth * 0.9;
      });
  }

  function slide(dir) {
    const item = currentItem();
    if (!item) return;
    const dlg = openDialog();
    // In a pop-up, the album lives in the post itself; the arrows at the screen edges flip posts
    const scope = (item === dlg && item.querySelector("article")) || item;
    const NEXT = ["Next"], BACK = ["Go back", "Previous"];
    const arrows = albumArrows(scope, dir > 0 ? NEXT : BACK);
    if (arrows.length) return arrows[0].click();
    const isAlbum = albumArrows(scope, dir > 0 ? BACK : NEXT).length > 0;
    if (isAlbum) return toast(dir > 0 ? "Last picture" : "First picture");
    // A post with just one photo/video: nothing to slide. In a pop-up, A/D flip to the
    // previous/next post instead (like W/S); anywhere else they do nothing.
    if (dlg) (dir > 0 ? clickEdgeArrow("Next", true) : clickEdgeArrow("Go back", false));
  }

  // ---- Space ---------------------------------------------------------------
  function togglePause() {
    const v = currentVideo(currentItem());
    if (!v) {
      // Photo post with music (music.js plays it): pause/play that instead
      if (document.documentElement.dataset.igGhostMusicOn === "1") {
        return document.dispatchEvent(new CustomEvent("igghost-music-toggle"));
      }
      return toast("No video here");
    }
    if (v.paused) {
      v.play().catch(() => {});
      toast("▶ Playing");
    } else {
      v.pause();
      toast("⏸ Paused");
    }
  }

  function toggleLike() {
    const item = currentItem();
    if (!item) return;
    const svg = likeButton(item);
    if (svg) {
      const liked = svg.getAttribute("aria-label") === "Unlike";
      (svg.closest('[role="button"], button') || svg).click();
      return toast(liked ? "Unliked 💔" : "Liked ❤️");
    }
    // Fallback: double-click the media (Instagram's double-tap like, never unlikes)
    const media = currentVideo(item) || item.querySelector("img");
    if (!media) return;
    media.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, view: window }));
    toast("Liked ❤️");
  }

  // Space once = pause/play, Space twice quickly = like/unlike.
  const DOUBLE_MS = 300;
  let spaceTimer = null;
  function onSpace() {
    if (spaceTimer) {
      clearTimeout(spaceTimer);
      spaceTimer = null;
      toggleLike();
    } else {
      spaceTimer = setTimeout(() => {
        spaceTimer = null;
        togglePause();
      }, DOUBLE_MS);
    }
  }

  // ---- Little pop-up message ----------------------------------------------
  let toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.style.cssText =
        "position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:2147483647;" +
        "background:rgba(0,0,0,.8);color:#fff;padding:8px 16px;border-radius:20px;" +
        "font:600 14px system-ui,sans-serif;pointer-events:none;transition:opacity .2s";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.style.opacity = "1";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.style.opacity = "0"), 900);
  }

  window.addEventListener(
    "keydown",
    (e) => {
      if (!enabled || isTyping(e.target)) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (/^\/(direct|stories)\//.test(location.pathname)) return; // leave DMs and stories alone
      const k = e.key.toLowerCase();
      if (k === "w" || k === "s" || k === "a" || k === "d" || k === " ") {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat && k === " ") return;
        if (k === "w") go(-1);
        else if (k === "s") go(1);
        else if (k === "a") slide(-1);
        else if (k === "d") slide(1);
        else onSpace();
      }
    },
    true
  );
})();
