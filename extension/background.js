// Keep in sync with ../config.js (no ES modules — Chrome SW is more reliable).
const CONFIG = {
  /** Same Cloudflare Worker URL as config.js apiBase */
  apiBase: "", // e.g. "https://neles-shop-api.you.workers.dev"
  jsonbinBinId: "",
  jsonbinApiKey: "",
};

const HELPER = "http://127.0.0.1:8767";

function cloudBase() {
  return String(CONFIG.apiBase || "").replace(/\/+$/, "");
}

function hasCloud() {
  return Boolean(cloudBase());
}

function hasJsonBin() {
  return Boolean(CONFIG.jsonbinBinId && CONFIG.jsonbinApiKey);
}

function newId() {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function readJsonBinProducts() {
  const res = await fetch(
    `https://api.jsonbin.io/v3/b/${CONFIG.jsonbinBinId}/latest`,
    {
      headers: { "X-Master-Key": CONFIG.jsonbinApiKey },
      cache: "no-store",
    }
  );
  if (!res.ok) throw new Error(`JSONBin read failed (${res.status})`);
  const json = await res.json();
  const record = json.record || json;
  return Array.isArray(record.products) ? record.products : [];
}

async function writeJsonBinProducts(products) {
  const res = await fetch(`https://api.jsonbin.io/v3/b/${CONFIG.jsonbinBinId}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "X-Master-Key": CONFIG.jsonbinApiKey,
    },
    body: JSON.stringify({ products }),
  });
  if (!res.ok) throw new Error(`JSONBin write failed (${res.status})`);
}

async function saveViaJsonBin(raw) {
  const url = String(raw.url || "").trim();
  const store = String(raw.store || "").trim();
  const title = String(raw.title || store || "Item").trim();
  const price = String(raw.price || "").trim() || "—";
  const images = Array.isArray(raw.images)
    ? raw.images.map(String).filter(Boolean)
    : [];
  if (!url) throw new Error("url required");
  if (!store) throw new Error("store required");
  if (!images.length) throw new Error("images required");

  const item = {
    id: newId(),
    url,
    store,
    title,
    price,
    images,
    createdAt: new Date().toISOString(),
  };
  const products = await readJsonBinProducts();
  const next = [item, ...products.filter((p) => p.url !== url)];
  await writeJsonBinProducts(next);
  return { item, via: "jsonbin", count: next.length };
}

async function saveViaHelperFromSw(raw) {
  const health = await fetch(`${HELPER}/health`).catch(() => null);
  if (!health?.ok) return null;
  const res = await fetch(`${HELPER}/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(raw),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Save failed");
  return { item: data.item, via: "helper", count: data.count };
}

/** Page-world fetch — bypasses Chrome blocking localhost from the service worker. */
async function saveViaHelperFromTab(tabId, raw) {
  let injected;
  try {
    injected = await chrome.scripting.executeScript({
      target: { tabId },
      args: [HELPER, raw],
      func: async (helper, payload) => {
        try {
          const health = await fetch(`${helper}/health`);
          if (!health.ok) return { ok: false, error: "helper-down" };
          const res = await fetch(`${helper}/save`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) return { ok: false, error: data.error || "Save failed" };
          return { ok: true, item: data.item, count: data.count };
        } catch (err) {
          return { ok: false, error: String(err?.message || err) };
        }
      },
    });
  } catch (err) {
    throw new Error(
      /No tab with id/i.test(String(err?.message || err))
        ? "Tab closed before save finished — keep the product tab open."
        : err?.message || String(err)
    );
  }
  const result = injected?.[0]?.result;
  if (!result?.ok) {
    throw new Error(
      result?.error === "helper-down" ||
        /Failed to fetch|NetworkError/i.test(result?.error || "")
        ? "Helper not reachable. Keep `npm run fetch` running, then reload this extension."
        : result?.error || "Save failed"
    );
  }
  return { item: result.item, via: "helper", count: result.count };
}

async function saveViaHelper(tabId, raw) {
  try {
    const fromSw = await saveViaHelperFromSw(raw);
    if (fromSw) return fromSw;
  } catch {
    /* try page-world next */
  }
  return saveViaHelperFromTab(tabId, raw);
}

async function saveViaCloud(raw) {
  const res = await fetch(`${cloudBase()}/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(raw),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Cloud save failed");
  return { item: data.item, via: "cloud", count: data.count };
}

async function saveProduct(tabId, raw) {
  // Prefer free cloud Worker, then JSONBin, then local helper.
  if (hasCloud()) {
    const cloud = await saveViaCloud(raw);
    try {
      await saveViaHelper(tabId, raw);
    } catch {
      /* local mirror optional */
    }
    return cloud;
  }
  if (hasJsonBin()) {
    const cloud = await saveViaJsonBin(raw);
    try {
      await saveViaHelper(tabId, raw);
    } catch {
      /* helper optional when JSONBin is primary */
    }
    return cloud;
  }
  return saveViaHelper(tabId, raw);
}

/** Injected into the product tab (must be self-contained). */
function extractFromPage() {
  const storeFromHost = (host) => {
    host = host.replace(/^www\./, "").toLowerCase();
    if (host.includes("weekday")) return "WEEKDAY";
    if (host.includes("bershka")) return "BERSHKA";
    if (host.includes("stradivarius")) return "STRADIVARIUS";
    if (host.includes("pullandbear")) return "PULL&BEAR";
    if (host.includes("urbanoutfitters")) return "URBAN OUTFITTERS";
    return host.split(".")[0].replace(/-/g, " ").toUpperCase();
  };

  const upgrade = (u) => {
    try {
      const x = new URL(u);
      if (x.hostname.includes("weekday") || x.hostname.includes("hmgroup")) {
        x.searchParams.set("imwidth", "1600");
      }
      return x.toString();
    } catch {
      return u;
    }
  };

  const isProduct = (u) => {
    u = (u || "").toLowerCase();
    if (!/^https?:/.test(u)) return false;
    if (/logo|favicon|sprite|icon|wordmark|badge|payment|svg(\?|$)/.test(u)) {
      return false;
    }
    if (u.includes("media.weekday.com") || u.includes("hmgroup.com")) {
      return /\/assets\/\d{3}\/[a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{16,}.*(?:_xxl|_xl|_l)/.test(
        u
      );
    }
    if (/static\.(bershka|stradivarius|pullandbear)\.net/.test(u)) {
      return /\/(?:photos2|assets\/public)\//.test(u) && /\.jpe?g(\?|$)/.test(u);
    }
    if (u.includes("pxlecdn.com")) {
      return /\/photos\/\d+\//.test(u);
    }
    if (u.includes("urbndata.com")) {
      return /\/is\/image\/urbanoutfitters\//.test(u);
    }
    return /\.(jpe?g|webp)(\?|$)/.test(u);
  };

  const isSoftProduct = (u) => {
    u = (u || "").toLowerCase();
    if (!/^https?:/.test(u)) return false;
    if (/logo|favicon|sprite|icon|wordmark|badge|payment|svg(\?|$)|pixel|tracking/.test(u)) {
      return false;
    }
    return (
      u.includes("weekday") ||
      u.includes("hmgroup") ||
      u.includes("bershka") ||
      u.includes("stradivarius") ||
      u.includes("pullandbear") ||
      u.includes("pxlecdn") ||
      u.includes("urbndata") ||
      /\.(jpe?g|webp)(\?|$)/.test(u)
    );
  };

  const collect = (root, soft = false) => {
    const out = [];
    const check = soft ? isSoftProduct : isProduct;
    for (const img of root.querySelectorAll("img")) {
      const alt = (img.getAttribute("alt") || "").trim();
      const cands = [img.currentSrc, img.src];
      const ss = img.getAttribute("srcset") || "";
      for (const part of ss.split(",")) cands.push(part.trim().split(/\s+/)[0]);
      for (const c of cands) {
        if (check(c)) out.push({ url: upgrade(c), alt });
      }
    }
    return out;
  };

  const gallery =
    document.querySelector('[data-testid="main-gallery"]') ||
    document.querySelector(".mySwiper:not(.mySwiperThumbs)") ||
    document.querySelector(".swiper-horizontal");

  let found = gallery ? collect(gallery) : [];
  if (found.length < 2) {
    const thumbs = document.querySelector(".mySwiperThumbs");
    if (thumbs) found = collect(thumbs);
  }
  if (found.length < 1) found = collect(document);
  if (found.length < 1) found = collect(document, true);

  const groups = new Map();
  for (const item of found) {
    const base = item.alt.replace(/\s*-\s*\d+\s*$/, "").trim();
    const key = base.length >= 6 ? base : "__x__";
    if (!groups.has(key)) groups.set(key, []);
    const idx = (item.alt.match(/\s-\s(\d+)\s*$/) || [])[1];
    groups.get(key).push({
      url: item.url,
      index: idx != null ? +idx : null,
      alt: base,
    });
  }

  let bestKey = "__x__";
  let bestN = -1;
  for (const [k, list] of groups) {
    if (k === "__x__") continue;
    const n = new Set(list.map((i) => i.url.split("?")[0])).size;
    if (n > bestN) {
      bestN = n;
      bestKey = k;
    }
  }

  let chosen = groups.get(bestKey) || groups.get("__x__") || [];
  chosen.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));

  const images = [];
  const seen = new Set();
  for (const i of chosen) {
    const k = i.url.split("?")[0];
    if (seen.has(k)) continue;
    seen.add(k);
    images.push(i.url);
  }

  let title =
    bestKey !== "__x__"
      ? bestKey
      : (document.querySelector("h1")?.textContent || "").trim();

  const normPrice = (raw) => {
    if (raw == null || raw === "") return "";
    const s = String(raw).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    // 29,99 / 29.99 / 29,99 € / EUR 29.99 / €29,99
    const m =
      s.match(/(?:€|EUR)\s*(\d+[.,]\d{2})/i) ||
      s.match(/(\d+[.,]\d{2})\s*(?:€|EUR)/i) ||
      s.match(/^(\d+[.,]\d{2})$/);
    if (!m) return "";
    return `${m[1].replace(",", ".")} EUR`;
  };

  let price = "";

  // 1) JSON-LD Product offers
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(s.textContent || "null");
      const nodes = Array.isArray(data) ? data : [data];
      const stack = [...nodes];
      while (stack.length) {
        const n = stack.pop();
        if (!n || typeof n !== "object") continue;
        if (Array.isArray(n)) {
          stack.push(...n);
          continue;
        }
        const t = n["@type"];
        const types = Array.isArray(t) ? t : [t];
        if (types.some((x) => String(x).toLowerCase() === "product") && n.offers) {
          const offers = Array.isArray(n.offers) ? n.offers : [n.offers];
          for (const o of offers) {
            price = normPrice(o.price ?? o.lowPrice ?? o.highPrice);
            if (price) break;
          }
        }
        if (n.offers) stack.push(n.offers);
        for (const v of Object.values(n)) {
          if (v && typeof v === "object") stack.push(v);
        }
        if (price) break;
      }
    } catch {
      /* ignore bad json-ld */
    }
    if (price) break;
  }

  // 2) meta tags
  if (!price) {
    const metaAmount =
      document.querySelector('meta[property="product:price:amount"]')?.content ||
      document.querySelector('meta[itemprop="price"]')?.content ||
      "";
    const metaCur =
      document.querySelector('meta[property="product:price:currency"]')?.content ||
      "";
    price = normPrice(
      metaCur && /eur/i.test(metaCur) ? `${metaAmount} EUR` : metaAmount
    );
  }

  // 3) obvious price nodes (Weekday / fashion PDPs)
  if (!price) {
    const nodes = [
      ...document.querySelectorAll(
        '[data-testid*="price" i], [class*="price" i], [itemprop="price"]'
      ),
    ].slice(0, 20);
    for (const el of nodes) {
      price = normPrice(el.getAttribute("content") || el.textContent || "");
      if (price) break;
    }
  }

  // 4) scan visible text for € / EUR (prefer amounts near the title)
  if (!price) {
    const chunk =
      (document.querySelector("main") || document.body).innerText || "";
    const text = chunk.replace(/\u00a0/g, " ").slice(0, 16000);
    const re = /(\d+[.,]\d{2})\s*(?:€|EUR)|(?:€|EUR)\s*(\d+[.,]\d{2})/gi;
    const hits = [];
    let m;
    while ((m = re.exec(text))) {
      const val = (m[1] || m[2] || "").replace(",", ".");
      const num = parseFloat(val);
      // skip tiny junk / huge outliers
      if (num >= 1 && num <= 5000) hits.push(val);
    }
    if (hits.length) {
      // first reasonable € hit on a PDP is usually the product price
      price = `${hits[0]} EUR`;
    }
  }

  return {
    url: location.href.split("#")[0],
    store: storeFromHost(location.hostname),
    title,
    price,
    images,
  };
}

let badgeClearTimer = null;

/** Global badge only — never pass tabId (avoids "No tab with id" errors). */
function setBadge(text, color = "#111111") {
  try {
    chrome.action.setBadgeBackgroundColor({ color });
    chrome.action.setBadgeText({ text: text || "" });
  } catch {
    /* ignore */
  }
  if (badgeClearTimer) clearTimeout(badgeClearTimer);
  badgeClearTimer = null;
  if (text && text !== "…") {
    badgeClearTimer = setTimeout(() => {
      try {
        chrome.action.setBadgeText({ text: "" });
      } catch {
        /* ignore */
      }
    }, 2500);
  }
}

function notify(title, message) {
  try {
    chrome.notifications.create({
      type: "basic",
      iconUrl: "icons/heart128.png",
      title,
      message: String(message || "").slice(0, 180),
    });
  } catch {
    /* optional */
  }
}

chrome.action.onClicked.addListener((tab) => {
  // Never return a Promise to Chrome — rejected ones show under Errors.
  handleHeartClick(tab).catch((err) => {
    console.error(err);
    setBadge("!", "#e11d48");
    notify("Neles shop", err?.message || String(err));
  });
});

async function handleHeartClick(tab) {
  if (!tab?.id) {
    setBadge("!", "#e11d48");
    notify("Neles shop", "No active tab.");
    return;
  }
  const tabId = tab.id;

  if (!tab.url || !/^https?:/i.test(tab.url)) {
    setBadge("!", "#e11d48");
    notify("Neles shop", "Open a product page first (Weekday, etc.).");
    return;
  }

  setBadge("…", "#111111");

  let injected;
  try {
    injected = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractFromPage,
    });
  } catch (err) {
    setBadge("!", "#e11d48");
    notify(
      "Neles shop",
      `Can't read this page (${err.message || err}). Try a normal product URL.`
    );
    return;
  }

  const result = injected?.[0]?.result;
  if (!result?.images?.length) {
    setBadge("!", "#e11d48");
    notify(
      "Neles shop",
      "No product images found — open the product photo gallery, then heart again."
    );
    return;
  }

  try {
    const saved = await saveProduct(tabId, result);
    setBadge("♥", "#e11d48");
    const where =
      saved.via === "cloud" || saved.via === "jsonbin" ? "cloud" : "local";
    notify(
      `Saved to Neles shop (${where})`,
      `${result.store || "Item"} — ${result.title || "saved"} (${result.images.length} imgs)`
    );
  } catch (err) {
    setBadge("!", "#e11d48");
    notify("Neles shop", err?.message || String(err));
  }
}
