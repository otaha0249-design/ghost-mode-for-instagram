// Note times: when you open someone's note in the DM inbox, a line under their name shows
// when the note was posted and how long ago ("Posted today at 3:24 PM · 2 h 15 min ago").
// Runs in the page (MAIN world) because it reads the note's time from the page data
// Instagram has already loaded. It sends nothing to Instagram and changes nothing.
(function () {
  if (window.__iggNotes || window.top !== window) return;
  window.__iggNotes = true;

  const CLS = "igg-note-time";
  const on = () => document.documentElement.dataset.igGhostNotes !== "0";
  let env = null; // Instagram's page-data store, found once and kept

  const fiberOf = (el) => {
    for (const k in el) if (k.startsWith("__reactFiber$")) return el[k];
    return null;
  };

  // The note pop-up is a React component that receives the note ("trayItem") as a prop.
  function noteOf(dialog) {
    let tray = null;
    for (let f = fiberOf(dialog), i = 0; f && i < 400; i++, f = f.return) {
      const p = f.memoizedProps;
      if (!tray && i < 80 && p && p.trayItem && p.trayItem.__id) tray = p.trayItem;
      if (!env) {
        for (let c = f.dependencies && f.dependencies.firstContext; c; c = c.next) {
          const v = c.memoizedValue;
          if (v && v.environment && typeof v.environment.getStore === "function") { env = v.environment; break; }
        }
      }
      if (tray && env) break;
      if (!tray && i >= 80) return null; // not a note pop-up
    }
    if (!tray || !env) return null;
    try {
      const src = env.getStore().getSource();
      const item = src.get(tray.__id);
      if (!item || item.inbox_tray_item_type !== "note") return null;
      const key = Object.keys(item).find((k) => k.startsWith("note_dict"));
      const note = key && item[key] && src.get(item[key].__ref);
      return note && note.created_at ? note.created_at : null;
    } catch (e) {
      return null;
    }
  }

  function describe(ts) {
    const d = new Date(ts * 1000);
    const mins = Math.max(0, Math.floor((Date.now() - d) / 60000));
    const h = Math.floor(mins / 60), m = mins % 60;
    const ago = mins < 1 ? "just now"
      : h === 0 ? `${m} min ago`
      : `${h} h${m ? ` ${m} min` : ""} ago`;
    const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const yest = new Date(); yest.setDate(yest.getDate() - 1);
    const day = d.toDateString() === new Date().toDateString() ? "today"
      : d.toDateString() === yest.toDateString() ? "yesterday"
      : d.toLocaleDateString([], { day: "numeric", month: "short" });
    return { text: `Posted ${day} at ${time} · ${ago}`, full: d.toLocaleString([], { dateStyle: "full", timeStyle: "short" }) };
  }

  function paint(el) {
    const t = describe(+el.dataset.ts);
    el.lastChild.textContent = t.text;
    el.title = t.full;
  }

  function label(dialog, ts) {
    const el = document.createElement("div");
    el.className = CLS;
    el.dataset.ts = ts;
    el.setAttribute("style",
      "display:flex;align-items:center;justify-content:center;gap:5px;margin:2px 12px 10px;" +
      "font-size:12px;line-height:16px;color:rgb(var(--ig-secondary-text,168,168,168));" +
      "text-align:center;pointer-events:auto;font-variant-numeric:tabular-nums");
    el.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" style="flex:none;opacity:.8">' +
      '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span></span>';
    paint(el);

    // Put it just above the "Send message" box; on your own note (no box) at the bottom.
    const box = dialog.querySelector('[role="textbox"], textarea');
    if (box) {
      const H = dialog.getBoundingClientRect().height;
      let blk = box;
      while (blk.parentElement && blk.parentElement !== dialog && blk.parentElement.getBoundingClientRect().height < H - 4) blk = blk.parentElement;
      if (blk.parentElement) { blk.parentElement.insertBefore(el, blk); return; }
    }
    let inner = dialog;
    while (inner.children.length === 1) inner = inner.firstElementChild;
    inner.appendChild(el);
  }

  function scan() {
    if (!on()) return;
    for (const dialog of document.querySelectorAll('[role="dialog"]')) {
      if (dialog.__iggNoteDone) continue;
      dialog.__iggNoteDone = true;
      const ts = noteOf(dialog);
      if (ts) label(dialog, ts);
    }
  }

  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; scan(); }, 150);
  };
  const start = () => new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);

  // keep "how long ago" current while a note stays open
  setInterval(() => document.querySelectorAll("." + CLS).forEach(paint), 30000);
})();
