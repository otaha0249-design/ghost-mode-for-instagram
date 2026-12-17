// Runs in the page (MAIN world) at document_start, before Instagram's own code.
// It patches fetch, XHR and WebSocket so "seen" signals are never sent.
(function () {
  if (window.__igGhostLoaded) return;
  window.__igGhostLoaded = true;

  const on = (key) => document.documentElement?.dataset[key] !== "0"; // default ON
  const storiesOn = () => on("igGhostStories");
  const dmsOn = () => on("igGhostDms");
  const log = (...a) => console.debug("[GhostMode] blocked:", ...a);

  // --- What counts as a "seen" request -------------------------------------
  const STORY_URL = /\/api\/v1\/stories\/reel\/seen|\/api\/v2\/media\/seen/i;
  const DM_URL = /\/direct_v2\/threads\/[^/]+\/items\/[^/]+\/seen|\/direct_v2\/.*mark_?(as_)?read/i;
  // GraphQL "friendly names" Instagram uses for seen mutations
  const STORY_GQL = /(Reel|Stor(y|ies))[A-Za-z0-9_]*Seen|Seen[A-Za-z0-9_]*(Reel|Stor)/i;
  const DM_GQL = /(Direct|Thread|Message)[A-Za-z0-9_]*(Seen|Read)|Mark[A-Za-z0-9_]*(Read|Seen)/i;

  function bodyToString(body) {
    if (!body) return "";
    if (typeof body === "string") return body;
    if (body instanceof URLSearchParams) return body.toString();
    if (body instanceof FormData) {
      const parts = [];
      for (const [k, v] of body.entries()) if (typeof v === "string") parts.push(k + "=" + v);
      return parts.join("&");
    }
    return "";
  }

  function friendlyName(bodyStr) {
    const m = bodyStr.match(/fb_api_req_friendly_name=([^&]+)/);
    return m ? decodeURIComponent(m[1]) : "";
  }

  function shouldBlock(url, bodyStr) {
    url = String(url || "");
    if (storiesOn() && STORY_URL.test(url)) return "story (rest)";
    if (dmsOn() && DM_URL.test(url)) return "dm (rest)";
    if (/graphql/i.test(url) && bodyStr) {
      const name = friendlyName(bodyStr);
      if (storiesOn() && (STORY_GQL.test(name) || /reelMediaId|reel_media_id.*seen/i.test(bodyStr) && /seen/i.test(name)))
        return "story (graphql " + name + ")";
      if (dmsOn() && DM_GQL.test(name)) return "dm (graphql " + name + ")";
    }
    return null;
  }

  const FAKE_OK = '{"status":"ok"}';

  // --- fetch ----------------------------------------------------------------
  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    try {
      const url = typeof input === "string" ? input : input?.url;
      const reason = shouldBlock(url, bodyToString(init?.body));
      if (reason) {
        log(reason, url);
        return Promise.resolve(
          new Response(FAKE_OK, { status: 200, headers: { "Content-Type": "application/json" } })
        );
      }
    } catch (e) {}
    return origFetch.apply(this, arguments);
  };

  // --- XMLHttpRequest -------------------------------------------------------
  const XHR = XMLHttpRequest.prototype;
  const origOpen = XHR.open;
  const origSend = XHR.send;
  XHR.open = function (method, url) {
    this.__igUrl = url;
    return origOpen.apply(this, arguments);
  };
  XHR.send = function (body) {
    try {
      const reason = shouldBlock(this.__igUrl, bodyToString(body));
      if (reason) {
        log(reason, this.__igUrl);
        const xhr = this;
        const def = (k, v) => Object.defineProperty(xhr, k, { configurable: true, get: () => v });
        def("readyState", 4);
        def("status", 200);
        def("statusText", "OK");
        def("responseText", FAKE_OK);
        def("response", xhr.responseType === "json" ? JSON.parse(FAKE_OK) : FAKE_OK);
        setTimeout(() => {
          ["readystatechange", "load", "loadend"].forEach((t) => {
            const ev = new ProgressEvent(t);
            xhr.dispatchEvent(ev);
            const h = xhr["on" + t];
            if (typeof h === "function") h.call(xhr, ev);
          });
        }, 0);
        return;
      }
    } catch (e) {}
    return origSend.apply(this, arguments);
  };

  // --- WebSocket (DM read receipts go over the realtime chat socket) --------
  const decoder = new TextDecoder("utf-8", { fatal: false });
  function wsPayloadText(data) {
    try {
      if (typeof data === "string") return data;
      if (data instanceof ArrayBuffer) return decoder.decode(new Uint8Array(data));
      if (ArrayBuffer.isView(data)) return decoder.decode(data);
    } catch (e) {}
    return "";
  }
  // In Instagram/Messenger "LightSpeed" tasks, label 21 = mark thread read.
  const WS_READ = /mark_thread_read|"label"\s*:\s*"21"|\\"label\\"\s*:\s*\\"21\\"|mark_?read|last_read_watermark/i;

  const origWsSend = WebSocket.prototype.send;
  WebSocket.prototype.send = function (data) {
    try {
      if (dmsOn() && /instagram|facebook/i.test(this.url || "")) {
        const text = wsPayloadText(data);
        if (text && WS_READ.test(text)) {
          log("dm (websocket)");
          return; // drop it silently
        }
      }
    } catch (e) {}
    return origWsSend.apply(this, arguments);
  };

  console.info("[GhostMode] active - stories:", storiesOn(), "dms:", dmsOn());
})();
