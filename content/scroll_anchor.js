// ScrollAnchor — Resilient Paragraph-Anchor Scroll Tracker
(() => {
  if (window.__saScrollAnchor) return;
  window.__saScrollAnchor = true;

  const HOST = location.hostname.replace(/^www\./, "").toLowerCase();
  const DEFAULT_SETTINGS = {
    autoScroll: false,
    showBar: true,
    minRatio: 2.0,
    ignoredDomains: ["youtube.com", "x.com", "twitter.com"],
    theme: "auto"
  };

  let settings = { ...DEFAULT_SETTINGS };
  let currentKey = getPageKey();
  let barHost = null;
  let pillHost = null;
  let saveTimer = null;
  let wordCountTimer = null;
  let cachedWordCount = 0;
  let storageLock = Promise.resolve();

  function withPagesLock(fn) {
    const next = storageLock.then(fn, fn);
    storageLock = next.catch(() => {});
    return next;
  }

  function getPageKey() {
    return location.origin + location.pathname + location.search;
  }

  function isIgnoredHost() {
    return (settings.ignoredDomains || []).some((d) => {
      const clean = String(d || "").trim().toLowerCase();
      return clean && (HOST === clean || HOST.endsWith("." + clean));
    });
  }

  function isLongPage() {
    return document.documentElement.scrollHeight >= window.innerHeight * (Number(settings.minRatio) || 2.0);
  }

  function refreshWordCount() {
    try {
      const target = document.querySelector("article, main") || document.body;
      const text = target ? (target.textContent || "") : "";
      cachedWordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
    } catch {
      cachedWordCount = 0;
    }
  }

  function estimateRemainingMins(pct) {
    const words = cachedWordCount || 200;
    const remWords = Math.max(0, Math.round(words * (1 - pct / 100)));
    return Math.max(1, Math.round(remWords / 225));
  }

  function findEyeLevelParagraph() {
    const els = document.querySelectorAll("article p, main p, p, h2, h3");
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.top >= 40 && r.top <= window.innerHeight * 0.45 && el.textContent.trim().length > 35) {
        return { el, text: el.textContent.trim().slice(0, 90) };
      }
    }
    return { el: null, text: "" };
  }

  function flashParagraph(el) {
    if (!el) return;
    const prevBg = el.style.backgroundColor;
    const prevTrans = el.style.transition;
    el.style.transition = "background-color 0.45s ease";
    el.style.backgroundColor = "rgba(251, 191, 36, 0.35)";
    setTimeout(() => {
      el.style.backgroundColor = prevBg;
      setTimeout(() => { el.style.transition = prevTrans; }, 500);
    }, 1500);
  }

  function scrollToSaved(entry) {
    if (entry.anchor) {
      const els = document.querySelectorAll("article p, main p, p, h2, h3");
      for (const el of els) {
        if (el.textContent.trim().startsWith(entry.anchor.slice(0, 50))) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          flashParagraph(el);
          return;
        }
      }
    }
    window.scrollTo({ top: entry.y || 0, behavior: "smooth" });
  }

  function unmountProgressBar() {
    barHost?.remove();
    barHost = null;
  }

  function mountProgressBar() {
    if (!settings.showBar || isIgnoredHost() || !isLongPage() || barHost) return;
    barHost = document.createElement("div");
    const sh = barHost.attachShadow({ mode: "open" });
    sh.innerHTML = `<style>
      .wrap{position:fixed;top:0;left:0;right:0;height:3px;z-index:2147483646;pointer-events:auto;}
      .fill{height:100%;width:0%;background:linear-gradient(90deg,#B45309,#0F766E);transition:width 0.12s linear;}
      .tip{position:fixed;top:8px;right:14px;background:#1C1917;color:#FFFDF9;font:600 11px -apple-system,sans-serif;
        padding:4px 9px;border-radius:9999px;opacity:0;transition:opacity 0.15s;pointer-events:none;}
      .wrap:hover + .tip{opacity:1;}
    </style><div class="wrap"><div class="fill" id="fill"></div></div><div class="tip" id="tip"></div>`;
    document.documentElement.appendChild(barHost);
    updateBar(currentScrollPct());
  }

  function currentScrollPct() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return Math.min(100, Math.max(0, Math.round((window.scrollY / maxScroll) * 100)));
  }

  function updateBar(pct) {
    if (!barHost) return;
    const fill = barHost.shadowRoot?.getElementById("fill");
    const tip = barHost.shadowRoot?.getElementById("tip");
    if (fill) fill.style.width = `${pct}%`;
    if (tip) tip.textContent = `${pct}% read · ~${estimateRemainingMins(pct)}m left`;
  }

  function showResumePill(entry) {
    pillHost?.remove();
    pillHost = document.createElement("div");
    const sh = pillHost.attachShadow({ mode: "open" });
    sh.innerHTML = `<style>
      .pill{position:fixed;bottom:22px;right:22px;z-index:2147483647;background:#1C1917;color:#FFFDF9;
        font:600 12.5px/1.3 -apple-system,sans-serif;padding:9px 14px;border-radius:9999px;
        box-shadow:0 14px 36px rgba(0,0,0,0.3);display:flex;align-items:center;gap:10px;}
      button{border:none;border-radius:9999px;padding:4px 11px;font-weight:700;cursor:pointer;font-size:11.5px;}
      .go{background:#F59E0B;color:#1C1917;}
      .no{background:transparent;color:#A8A29E;}
    </style><div class="pill"><span>Resume at ${Number(entry.pct) || 0}%</span><button class="go" id="go">Jump</button><button class="no" id="no">✕</button></div>`;
    sh.getElementById("go").addEventListener("click", () => {
      scrollToSaved(entry);
      pillHost?.remove();
      pillHost = null;
    });
    sh.getElementById("no").addEventListener("click", () => {
      pillHost?.remove();
      pillHost = null;
    });
    document.documentElement.appendChild(pillHost);
  }

  async function savePosition(targetKey = currentKey) {
    if (isIgnoredHost() || !isLongPage()) return;
    const pct = currentScrollPct();
    updateBar(pct);
    if (pct < 4) return;
    const eye = findEyeLevelParagraph();
    const snapY = Math.round(window.scrollY);
    const snapTitle = document.title || HOST;
    const minsLeft = estimateRemainingMins(pct);

    await withPagesLock(async () => {
      const { saPages = {} } = await chrome.storage.local.get("saPages");
      const prev = saPages[targetKey] || {};
      saPages[targetKey] = {
        url: targetKey,
        title: snapTitle,
        pct,
        y: snapY,
        anchor: eye.text,
        minsLeft,
        done: pct >= 92,
        pins: prev.pins || [],
        updatedAt: Date.now()
      };
      const keys = Object.keys(saPages);
      if (keys.length > 300) {
        keys
          .sort((a, b) => (saPages[a].updatedAt || 0) - (saPages[b].updatedAt || 0))
          .slice(0, keys.length - 300)
          .forEach((k) => delete saPages[k]);
      }
      await chrome.storage.local.set({ saPages });
    });
  }

  async function loadRoute(isInitial = false) {
    currentKey = getPageKey();
    refreshWordCount();
    unmountProgressBar();
    pillHost?.remove();
    pillHost = null;

    const res = await chrome.storage.local.get(["saSettings", "saPages"]);
    if (res.saSettings) settings = { ...DEFAULT_SETTINGS, ...res.saSettings };
    if (isIgnoredHost() || !isLongPage()) return;

    mountProgressBar();

    const saved = (res.saPages || {})[currentKey];
    if (saved && !saved.done && saved.pct >= 8) {
      if (settings.autoScroll) setTimeout(() => scrollToSaved(saved), isInitial ? 350 : 250);
      else showResumePill(saved);
    }
  }

  function handleRouteCheck() {
    const nextKey = getPageKey();
    if (nextKey !== currentKey) {
      clearTimeout(saveTimer);
      loadRoute(false);
    }
  }

  async function addPin() {
    if (isIgnoredHost()) return null;
    const key = getPageKey();
    const pct = currentScrollPct();
    const eye = findEyeLevelParagraph();
    const snapY = Math.round(window.scrollY);
    const snapTitle = document.title || HOST;
    const minsLeft = estimateRemainingMins(pct);
    let createdPin = null;

    await withPagesLock(async () => {
      const { saPages = {} } = await chrome.storage.local.get("saPages");
      const entry = saPages[key] || {
        url: key,
        title: snapTitle,
        pct,
        y: snapY,
        anchor: eye.text,
        minsLeft,
        done: false,
        pins: [],
        updatedAt: Date.now()
      };
      entry.pins = entry.pins || [];
      createdPin = {
        id: "pin_" + Date.now(),
        y: snapY,
        pct,
        label: eye.text || `Pin at ${pct}%`,
        at: Date.now()
      };
      entry.pins.unshift(createdPin);
      entry.pins = entry.pins.slice(0, 15);
      entry.updatedAt = Date.now();
      saPages[key] = entry;
      await chrome.storage.local.set({ saPages });
    });

    showPinToast(`Pinned spot at ${pct}%`);
    return createdPin;
  }

  function showPinToast(text) {
    const tHost = document.createElement("div");
    const sh = tHost.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent =
      ".t{position:fixed;bottom:22px;left:22px;z-index:2147483647;background:#1C1917;color:#FFFDF9;" +
      "font:600 12.5px -apple-system,sans-serif;padding:8px 14px;border-radius:9999px;box-shadow:0 10px 28px rgba(0,0,0,0.3);}";
    const div = document.createElement("div");
    div.className = "t";
    div.textContent = "📌 " + text;
    sh.append(style, div);
    document.documentElement.appendChild(tHost);
    setTimeout(() => tHost.remove(), 2200);
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes.saSettings?.newValue) return;
    settings = { ...DEFAULT_SETTINGS, ...changes.saSettings.newValue };
    if (isIgnoredHost()) {
      unmountProgressBar();
      pillHost?.remove();
      pillHost = null;
      return;
    }
    if (settings.showBar) mountProgressBar();
    else unmountProgressBar();
  });

  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    if (msg.type === "PING") {
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === "ADD_PIN") {
      addPin().then((pin) => sendResponse({ ok: Boolean(pin), pin })).catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (msg.type === "JUMP_PIN") {
      window.scrollTo({ top: msg.y || 0, behavior: "smooth" });
      const eye = findEyeLevelParagraph();
      if (eye.el) flashParagraph(eye.el);
      sendResponse({ ok: true });
    }
  });

  window.addEventListener("scroll", () => {
    if (isIgnoredHost()) return;
    handleRouteCheck();
    if (!isLongPage()) return;
    updateBar(currentScrollPct());
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => savePosition(currentKey), 1200);
  }, { passive: true });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") savePosition(currentKey);
  });

  window.addEventListener("popstate", handleRouteCheck);
  window.addEventListener("hashchange", handleRouteCheck);
  setInterval(handleRouteCheck, 900);

  const observer = new MutationObserver(() => {
    clearTimeout(wordCountTimer);
    wordCountTimer = setTimeout(() => {
      refreshWordCount();
      if (settings.showBar && !isIgnoredHost() && isLongPage()) mountProgressBar();
    }, 2000);
  });
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }

  document.addEventListener("keydown", (e) => {
    if (!e.altKey || e.key.toLowerCase() !== "m") return;
    const ae = document.activeElement;
    if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.tagName === "SELECT" || ae.isContentEditable)) {
      return;
    }
    e.preventDefault();
    addPin();
  });

  loadRoute(true);
})();
