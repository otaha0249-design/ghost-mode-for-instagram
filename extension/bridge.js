// Runs in the isolated world: passes the popup settings to the page scripts.
(function () {
  const DEFAULTS = { stories: true, dms: true, music: true, noteTime: true };
  const apply = (s) => {
    const el = document.documentElement;
    if (!el) return;
    el.dataset.igGhostStories = s.stories === false ? "0" : "1";
    el.dataset.igGhostDms = s.dms === false ? "0" : "1";
    el.dataset.igGhostMusic = s.music === false ? "0" : "1";
    el.dataset.igGhostNotes = s.noteTime === false ? "0" : "1";
  };
  chrome.storage.local.get(DEFAULTS, apply);
  chrome.storage.onChanged.addListener(() => chrome.storage.local.get(DEFAULTS, apply));
})();
