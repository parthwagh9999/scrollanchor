// ScrollAnchor Popup Controller
const $ = (id) => document.getElementById(id);

const DEFAULT_SETTINGS = {
  autoScroll: false,
  showBar: true,
  minRatio: 2.0,
  ignoredDomains: ["youtube.com", "x.com", "twitter.com"],
  theme: "auto"
};

let mode = "active";
let toastTimer = null;

function toast(m) {
  const t = $("toast");
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
}

function getWebHost(url = "") {
  try {
    const u = new URL(url);
    if (!/^https?:$/i.test(u.protocol)) return "";
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function parseDomain(raw = "") {
  return raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
}

async function sendTabMessageWithInject(tabId, payload) {
  try {
    return await chrome.tabs.sendMessage(tabId, payload);
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content/scroll_anchor.js"]
    });
    return await chrome.tabs.sendMessage(tabId, payload);
  }
}

async function render() {
  const { saPages = {}, saSettings = {} } = await chrome.storage.local.get(["saPages", "saSettings"]);
  const settings = { ...DEFAULT_SETTINGS, ...saSettings };
  document.documentElement.dataset.theme = settings.theme || "auto";

  $("autoToggle").checked = Boolean(settings.autoScroll);
  $("barToggle").checked = settings.showBar !== false;
  $("tabActive").classList.toggle("active", mode === "active");
  $("tabDone").classList.toggle("active", mode === "done");

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const webHost = getWebHost(activeTab?.url);
  $("internalBanner").classList.toggle("hidden", Boolean(webHost));
  $("pinNowBtn").disabled = !webHost;
  $("ignoreSiteBtn").disabled = !webHost;

  const pinBox = $("pinList");
  pinBox.textContent = "";
  let pageEntry = null;
  let pageKey = "";
  if (webHost && activeTab?.url) {
    try {
      const u = new URL(activeTab.url);
      pageKey = u.origin + u.pathname + u.search;
      pageEntry = saPages[pageKey];
    } catch {}
  }

  const pins = pageEntry?.pins || [];
  if (!pins.length) {
    const emptyPin = document.createElement("div");
    emptyPin.className = "empty";
    emptyPin.style.padding = "8px";
    emptyPin.textContent = webHost ? "Press Alt+M or click + Pin Spot on this page." : "Open a website to pin reading spots.";
    pinBox.appendChild(emptyPin);
  } else {
    pins.forEach((pin) => {
      const pr = document.createElement("div");
      pr.className = "list-item";
      const lbl = document.createElement("span");
      lbl.className = "truncate";
      lbl.style.cursor = "pointer";
      lbl.textContent = `📌 ${pin.pct}% · ${pin.label}`;
      lbl.addEventListener("click", async () => {
        if (!activeTab?.id || !webHost) return;
        try {
          await sendTabMessageWithInject(activeTab.id, { type: "JUMP_PIN", y: pin.y });
        } catch {
          toast("Reload tab to jump");
        }
      });
      const del = document.createElement("button");
      del.className = "btn btn-ghost";
      del.textContent = "×";
      del.style.padding = "2px 6px";
      del.addEventListener("click", async () => {
        const { saPages: latest = {} } = await chrome.storage.local.get("saPages");
        if (latest[pageKey]?.pins) {
          latest[pageKey].pins = latest[pageKey].pins.filter((x) => x.id !== pin.id);
          await chrome.storage.local.set({ saPages: latest });
        }
        render();
      });
      pr.append(lbl, del);
      pinBox.appendChild(pr);
    });
  }

  const q = $("shelfSearch").value.trim().toLowerCase();
  $("clearSearchBtn").classList.toggle("hidden", !q);

  const items = Object.entries(saPages)
    .map(([key, p]) => ({ key, ...p }))
    .filter((p) => (mode === "done" ? p.done : !p.done))
    .filter((p) => !q || (p.title || "").toLowerCase().includes(q) || (p.url || "").toLowerCase().includes(q))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  const shelf = $("shelf");
  shelf.textContent = "";
  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = q
      ? "No matching articles on shelf."
      : mode === "done"
        ? "No finished articles yet."
        : "Scroll through any long article to save your spot automatically.";
    shelf.appendChild(empty);
  } else {
    items.slice(0, 30).forEach((p) => {
      const row = document.createElement("div");
      row.className = "list-item";

      const info = document.createElement("div");
      info.className = "truncate";
      info.style.cursor = "pointer";
      info.style.flex = "1";
      const t = document.createElement("div");
      t.style.fontWeight = "600";
      t.className = "truncate";
      t.textContent = p.title || p.url;
      const sub = document.createElement("div");
      sub.style.fontSize = "11px";
      sub.style.color = "var(--muted)";
      sub.textContent = p.done ? "Finished ✓" : `${p.pct}% read · ~${p.minsLeft || 1}m left`;
      info.append(t, sub);
      info.addEventListener("click", () => chrome.tabs.create({ url: p.url }));

      const acts = document.createElement("div");
      acts.className = "shelf-acts";

      const pct = document.createElement("span");
      pct.className = "pill tabular" + (p.done ? " accent" : "");
      pct.textContent = `${p.pct}%`;

      const toggleDoneBtn = document.createElement("button");
      toggleDoneBtn.className = "btn btn-ghost btn-xs";
      toggleDoneBtn.textContent = p.done ? "↺" : "✓";
      toggleDoneBtn.title = p.done ? "Move back to Reading" : "Mark Finished";
      toggleDoneBtn.addEventListener("click", async () => {
        const { saPages: latest = {} } = await chrome.storage.local.get("saPages");
        if (latest[p.key]) {
          latest[p.key].done = !latest[p.key].done;
          latest[p.key].updatedAt = Date.now();
          await chrome.storage.local.set({ saPages: latest });
          toast(latest[p.key].done ? "Marked finished" : "Moved to Reading");
          render();
        }
      });

      const delBtn = document.createElement("button");
      delBtn.className = "btn btn-ghost btn-xs";
      delBtn.textContent = "×";
      delBtn.title = "Remove from shelf";
      delBtn.addEventListener("click", async () => {
        const { saPages: latest = {} } = await chrome.storage.local.get("saPages");
        delete latest[p.key];
        await chrome.storage.local.set({ saPages: latest });
        toast("Removed from shelf");
        render();
      });

      acts.append(pct, toggleDoneBtn, delBtn);
      row.append(info, acts);
      shelf.appendChild(row);
    });
  }

  const chips = $("ignoredChips");
  chips.textContent = "";
  const ignored = settings.ignoredDomains || [];
  if (!ignored.length) {
    const em = document.createElement("span");
    em.className = "empty-inline";
    em.textContent = "No ignored domains.";
    chips.appendChild(em);
  } else {
    ignored.forEach((dom) => {
      const pill = document.createElement("span");
      pill.className = "pill muted";
      pill.style.cursor = "pointer";
      pill.textContent = `${dom} ×`;
      pill.title = `Stop ignoring ${dom}`;
      pill.addEventListener("click", async () => {
        const next = ignored.filter((d) => d !== dom);
        await saveSet({ ignoredDomains: next });
        toast(`Removed ${dom}`);
      });
      chips.appendChild(pill);
    });
  }
}

async function saveSet(patch) {
  const { saSettings = {} } = await chrome.storage.local.get("saSettings");
  await chrome.storage.local.set({ saSettings: { ...DEFAULT_SETTINGS, ...saSettings, ...patch } });
  render();
}

async function addIgnoredDomain(raw) {
  const dom = parseDomain(raw);
  if (!dom) return toast("Enter a domain");
  const { saSettings = {} } = await chrome.storage.local.get("saSettings");
  const current = Array.isArray(saSettings.ignoredDomains) ? saSettings.ignoredDomains : [...DEFAULT_SETTINGS.ignoredDomains];
  if (!current.includes(dom)) {
    await saveSet({ ignoredDomains: [...current, dom] });
    $("ignoredInput").value = "";
    toast(`Ignored ${dom}`);
  } else {
    toast(`${dom} already ignored`);
  }
}

$("tabActive").addEventListener("click", () => { mode = "active"; render(); });
$("tabDone").addEventListener("click", () => { mode = "done"; render(); });
$("autoToggle").addEventListener("change", (e) => saveSet({ autoScroll: e.target.checked }));
$("barToggle").addEventListener("change", (e) => saveSet({ showBar: e.target.checked }));

$("shelfSearch").addEventListener("input", render);
$("clearSearchBtn").addEventListener("click", () => {
  $("shelfSearch").value = "";
  $("shelfSearch").focus();
  render();
});

$("clearReadingBtn").addEventListener("click", async () => {
  const { saPages = {} } = await chrome.storage.local.get("saPages");
  Object.keys(saPages).forEach((k) => { if (!saPages[k].done) delete saPages[k]; });
  await chrome.storage.local.set({ saPages });
  toast("Cleared reading items");
  render();
});

$("clearDoneBtn").addEventListener("click", async () => {
  const { saPages = {} } = await chrome.storage.local.get("saPages");
  Object.keys(saPages).forEach((k) => { if (saPages[k].done) delete saPages[k]; });
  await chrome.storage.local.set({ saPages });
  toast("Cleared finished reads");
  render();
});

$("clearAllBtn").addEventListener("click", () => $("clearAllConfirm").classList.remove("hidden"));
$("cancelClearAllBtn").addEventListener("click", () => $("clearAllConfirm").classList.add("hidden"));
$("confirmClearAllBtn").addEventListener("click", async () => {
  $("clearAllConfirm").classList.add("hidden");
  await chrome.storage.local.set({ saPages: {} });
  toast("Reading shelf cleared");
  render();
});

$("pinNowBtn").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !getWebHost(tab.url)) return toast("Unavailable on internal page");
  try {
    const res = await sendTabMessageWithInject(tab.id, { type: "ADD_PIN" });
    toast(res?.ok ? "Pinned current spot!" : "Domain is ignored");
    setTimeout(render, 150);
  } catch {
    toast("Reload tab to enable pinning");
  }
});

$("addIgnoredBtn").addEventListener("click", () => addIgnoredDomain($("ignoredInput").value));
$("ignoredInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addIgnoredDomain($("ignoredInput").value);
  }
});

$("ignoreSiteBtn").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const h = getWebHost(tab?.url);
  if (!h) return toast("Unavailable on internal page");
  await addIgnoredDomain(h);
});

$("clearIgnoredBtn").addEventListener("click", async () => {
  await saveSet({ ignoredDomains: [] });
  toast("Cleared ignored domains");
});

$("resetSettingsBtn").addEventListener("click", async () => {
  await chrome.storage.local.set({ saSettings: { ...DEFAULT_SETTINGS } });
  toast("Settings restored to defaults");
  render();
});

$("themeBtn").addEventListener("click", async () => {
  const { saSettings = {} } = await chrome.storage.local.get("saSettings");
  const cur = saSettings.theme || "auto";
  const next = cur === "dark" ? "light" : cur === "light" ? "auto" : "dark";
  await saveSet({ theme: next });
  toast(`Theme: ${next}`);
});

render();
