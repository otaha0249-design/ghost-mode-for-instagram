// Moves the reel left when the floating chat box covers its like/comment/share buttons.
(function () {
  let enabled = true;
  chrome.storage.local.get({ fixChat: true }, (s) => (enabled = s.fixChat));
  chrome.storage.onChanged.addListener((c) => {
    if (c.fixChat) enabled = c.fixChat.newValue !== false;
  });

  const onReels = () => /^\/reels?\//.test(location.pathname);
  const DEBUG = () => localStorage.getItem("igGhostDebug") === "1";
  let shifted = null; // element we moved
  let shift = 0;

  function setShift(el, px) {
    px = Math.max(0, Math.round(px));
    if (shifted && shifted !== el) clear();
    if (!el || (px === shift && shifted === el)) return;
    shifted = el;
    shift = px;
    el.style.transition = "transform .25s ease";
    el.style.transform = px ? `translateX(-${px}px)` : "";
  }

  function clear() {
    if (shifted) shifted.style.transform = "";
    shifted = null;
    shift = 0;
  }

  function currentVideo() {
    const mid = window.innerHeight / 2;
    let best = null, bestDist = Infinity;
    for (const v of document.querySelectorAll("video")) {
      const r = v.getBoundingClientRect();
      if (r.width < 50 || r.height < 50) continue;
      const d = Math.abs(r.top + r.height / 2 - mid);
      if (d < bestDist) { bestDist = d; best = v; }
    }
    return best;
  }

  function likeButton(video) {
    let node = video;
    for (let i = 0; node && i < 20; i++, node = node.parentElement) {
      const svg = node.querySelector('svg[aria-label="Like"], svg[aria-label="Unlike"]');
      if (svg) return svg.closest('[role="button"], button') || svg;
    }
    return null;
  }

  // The whole column of buttons (like, comment, share, save, ...): grow up from the
  // like button while the parent is still a narrow strip.
  function buttonColumn(btn) {
    let col = btn;
    for (let n = btn.parentElement; n && n !== document.body; n = n.parentElement) {
      const r = n.getBoundingClientRect();
      if (r.width > 160) break;
      col = n;
    }
    return col;
  }

  const isFixed = (n) => {
    const p = getComputedStyle(n).position;
    return p === "fixed" || p === "sticky";
  };

  // The floating chat box: a small fixed panel that holds a message input.
  function findChatBox(video) {
    const inputs = document.querySelectorAll(
      '[contenteditable="true"], textarea, [role="textbox"]'
    );
    let best = null;
    for (const inp of inputs) {
      const ir = inp.getBoundingClientRect();
      if (ir.width === 0 || ir.height === 0) continue; // hidden input = chat not open
      let fixedAnc = null;
      for (let n = inp; n && n !== document.body; n = n.parentElement) {
        if (n.contains(video)) { fixedAnc = null; break; }
        if (isFixed(n)) fixedAnc = n; // keep the outermost fixed one
      }
      if (!fixedAnc) continue;
      // If the outermost fixed layer is a full-screen wrapper, step down to the panel itself
      let panel = fixedAnc;
      while (panel.getBoundingClientRect().width > window.innerWidth * 0.7) {
        const child = [...panel.children].find((c) => c.contains(inp));
        if (!child) break;
        panel = child;
      }
      const r = panel.getBoundingClientRect();
      if (r.width < 200 || r.height < 200) continue; // too small to be the open chat
      if (!best || r.width * r.height < best.r.width * best.r.height) best = { panel, r };
    }
    return best;
  }

  // Reel card (video + caption), used to know how far left we can slide.
  function card(video, col) {
    let c = video;
    for (let n = video.parentElement; n && n !== document.body; n = n.parentElement) {
      if (n.contains(col) || n.getBoundingClientRect().width > window.innerWidth * 0.9) break;
      c = n;
    }
    return c;
  }

  // What to slide: the reels list, or the highest ancestor that doesn't hold the chat box.
  function target(video, chat) {
    let t = null;
    for (let n = video.parentElement; n && n !== document.body; n = n.parentElement) {
      if (n.contains(chat)) break;
      t = n;
    }
    return t;
  }

  function check() {
    if (!enabled || !onReels()) return clear();
    const v = currentVideo();
    if (!v) return;
    const chat = findChatBox(v);
    if (!chat) {
      // Small chat closed: put the reel back where it was.
      if (DEBUG()) console.log("[GhostMode layout] chat closed");
      return setShift(shifted, 0);
    }
    const box = target(v, chat.panel);
    if (!box) return;

    // Small chat open: slide the reel left so its buttons end up left of the chat.
    const cur = shifted === box ? shift : 0;
    const btn = likeButton(v);
    const col = btn ? buttonColumn(btn) : v;
    const extra = btn ? 16 : 90; // no button found: leave room for the button column
    const colR = col.getBoundingClientRect().right + cur;
    const need = colR - chat.r.left + extra;
    if (need <= 0) return setShift(box, 0); // already clear of the chat
    const room = card(v, col).getBoundingClientRect().left + cur - 8;
    const px = Math.min(need, Math.max(room, 0));
    if (DEBUG()) console.log("[GhostMode layout]", { need, room, px });
    setShift(box, px);
  }

  setInterval(check, 500);
  window.addEventListener("resize", check);
})();
