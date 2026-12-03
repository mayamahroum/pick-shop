import { CONFIG } from "./config.js";

const HELPER = "http://127.0.0.1:8767";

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

async function saveViaHelper(raw) {
  const health = await fetch(`${HELPER}/health`).catch(() => null);
  if (!health?.ok) {
    throw new Error(
      "No JSONBin in extension/config.js, and local helper is not running (npm run fetch)."
    );
  }
  const res = await fetch(`${HELPER}/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(raw),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Save failed");
  return { item: data.item, via: "helper", count: data.count };
}

async function saveProduct(raw) {
  // Prefer cloud when configured; also mirror to local helper when it's up
  // so products.json + GitHub Pages stay in sync too.
  if (hasJsonBin()) {
    const cloud = await saveViaJsonBin(raw);
    try {
      await saveViaHelper(raw);
    } catch {
      /* helper optional when JSONBin is primary */
    }
    return cloud;
  }
  return saveViaHelper(raw);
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
    if (/logo|favicon|sprite|icon|wordmark|svg(\?|$)/.test(u)) return false;
    if (u.includes("media.weekday.com") || u.includes("hmgroup.com")) {
      return /\/assets\/\d{3}\/[a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{16,}.*(?:_xxl|_xl)/.test(
        u
      );
    }
    if (/static\.(bershka|stradivarius|pullandbear)\.net/.test(u)) {
      return /\/(?:photos2|assets\/public)\//.test(u) && /\.jpe?g(\?|$)/.test(u);
    }
    if (u.includes("urbndata.com")) {
      return /\/is\/image\/urbanoutfitters\//.test(u);
    }
    return /\.(jpe?g|webp)(\?|$)/.test(u);
  };

  const collect = (root) => {
    const out = [];
    for (const img of root.querySelectorAll("img")) {
      const alt = (img.getAttribute("alt") || "").trim();
      const cands = [img.currentSrc, img.src];
      const ss = img.getAttribute("srcset") || "";
      for (const part of ss.split(",")) cands.push(part.trim().split(/\s+/)[0]);
      for (const c of cands) {
        if (isProduct(c)) out.push({ url: upgrade(c), alt });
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

async function setBadge(tabId, text, color = "#111111") {
  await chrome.action.setBadgeBackgroundColor({ tabId, color });
  await chrome.action.setBadgeText({ tabId, text });
  if (text && text !== "…") {
    setTimeout(() => chrome.action.setBadgeText({ tabId, text: "" }), 2500);
  }
}

async function notify(title, message) {
  try {
    await chrome.notifications.create({
      type: "basic",
      iconUrl: "icons/heart128.png",
      title,
      message,
    });
  } catch {
    /* optional */
  }
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id) return;
  if (!tab.url || !/^https?:/i.test(tab.url)) {
    await setBadge(tab.id, "!", "#e11d48");
    await notify("Neles shop", "Open a product page first (Weekday, etc.).");
    return;
  }

  try {
    await setBadge(tab.id, "…", "#111111");

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractFromPage,
    });

    if (!result?.images?.length) {
      await setBadge(tab.id, "!", "#e11d48");
      await notify("Neles shop", "No gallery images found on this page.");
      return;
    }

    const saved = await saveProduct(result);

    await setBadge(tab.id, "♥", "#e11d48");
    const where = saved.via === "jsonbin" ? "cloud" : "local";
    await notify(
      `Saved to Neles shop (${where})`,
      `${result.store || "Item"} — ${result.title || "saved"} (${result.images.length} imgs)`
    );
  } catch (err) {
    console.error(err);
    await setBadge(tab.id, "!", "#e11d48");
    await notify("Neles shop", String(err.message || err));
  }
});
