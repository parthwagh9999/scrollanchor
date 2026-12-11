// ScrollAnchor — MV3 Service Worker (Backfill & Defaults)
const DEFAULT_SETTINGS = {
  autoScroll: false,
  showBar: true,
  minRatio: 2.0,
  ignoredDomains: ["youtube.com", "x.com", "twitter.com"],
  theme: "auto"
};

async function backfillTabs() {
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) {
    if (!t.id || t.discarded || !t.url || !/^https?:/i.test(t.url)) continue;
    try {
      await chrome.scripting.executeScript({
        target: { tabId: t.id },
        files: ["content/scroll_anchor.js"]
      });
    } catch {}
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const { saSettings } = await chrome.storage.local.get("saSettings");
  await chrome.storage.local.set({ saSettings: { ...DEFAULT_SETTINGS, ...(saSettings || {}) } });
  await backfillTabs();
});

chrome.runtime.onStartup.addListener(() => {
  backfillTabs();
});
