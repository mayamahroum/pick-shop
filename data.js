import { CONFIG } from "./config.js";

const LOCAL_KEY = "pick-shop-products-v1";

/** Known fashion hosts → store label + notes for the add UI */
export const STORE_HINTS = {
  "weekday.com": {
    store: "WEEKDAY",
    tip: "Weekday blocks auto-fetch. Right‑click the product photo → Copy Image Address (CDN: public.assets.hmgroup.com) and paste below.",
  },
  "bershka.com": {
    store: "BERSHKA",
    tip: "Bershka blocks auto-fetch. Right‑click photo → Copy Image Address (CDN: static.bershka.net) and paste below.",
  },
  "stradivarius.com": {
    store: "STRADIVARIUS",
    tip: "Stradivarius blocks auto-fetch. Right‑click photo → Copy Image Address and paste below.",
  },
  "pullandbear.com": {
    store: "PULL&BEAR",
    tip: "Pull&Bear blocks auto-fetch. Right‑click photo → Copy Image Address and paste below.",
  },
  "urbanoutfitters.com": {
    store: "URBAN OUTFITTERS",
    tip: "UO often blocks auto-fetch. Right‑click photo → Copy Image Address (CDN: images.urbndata.com) and paste below.",
  },
};

function apiBase() {
  return String(CONFIG.apiBase || "").replace(/\/+$/, "");
}

function hasCloudApi() {
  return Boolean(apiBase());
}

function hasJsonBinRead() {
  return Boolean(CONFIG.jsonbinBinId);
}

function hasJsonBinWrite() {
  return Boolean(CONFIG.jsonbinBinId && CONFIG.jsonbinApiKey);
}

export function storageMode() {
  if (hasCloudApi()) return "cloud";
  return hasJsonBinWrite()
    ? "jsonbin"
    : hasJsonBinRead()
      ? "jsonbin-readonly"
      : "local";
}

async function readLocalFile() {
  const res = await fetch("./products.json", { cache: "no-store" });
  if (!res.ok) throw new Error("products.json missing");
  const data = await res.json();
  return Array.isArray(data.products) ? data.products : [];
}

function readBrowserLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return Array.isArray(data.products) ? data.products : null;
  } catch {
    return null;
  }
}

function writeBrowserLocal(products) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify({ products }));
}

async function readJsonBin() {
  const headers = {};
  if (CONFIG.jsonbinApiKey) {
    headers["X-Master-Key"] = CONFIG.jsonbinApiKey;
  }
  const res = await fetch(
    `https://api.jsonbin.io/v3/b/${CONFIG.jsonbinBinId}/latest`,
    { headers, cache: "no-store" }
  );
  if (!res.ok) throw new Error(`JSONBin read failed (${res.status})`);
  const json = await res.json();
  const record = json.record || json;
  return Array.isArray(record.products) ? record.products : [];
}

async function writeJsonBin(products) {
  if (!CONFIG.jsonbinApiKey) {
    throw new Error("JSONBin API key missing in config.js");
  }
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

async function readCloudProducts() {
  const res = await fetch(`${apiBase()}/products`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Cloud read failed (${res.status})`);
  const data = await res.json();
  return Array.isArray(data.products) ? data.products : [];
}

async function readHelperProducts() {
  try {
    const res = await fetch("http://127.0.0.1:8767/products", {
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.products) ? data.products : null;
  } catch {
    return null;
  }
}

function mergeByUrl(primary, secondary) {
  const map = new Map();
  for (const p of [...secondary, ...primary]) {
    if (!p?.url) continue;
    map.set(p.url, p);
  }
  return [...map.values()].sort((a, b) =>
    String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
  );
}

export async function loadProducts() {
  if (hasCloudApi()) {
    try {
      return await readCloudProducts();
    } catch {
      // Cloud DNS/SSL may still be settling — fall through to helper/file.
    }
  }
  if (hasJsonBinRead()) {
    try {
      return await readJsonBin();
    } catch {
      /* fall through */
    }
  }
  // Prefer helper/file from heart extension, merge with browser local saves
  const helper = await readHelperProducts();
  const file = helper || (await readLocalFile().catch(() => []));
  const local = readBrowserLocal() || [];
  if (!file.length && !local.length) return [];
  if (!local.length) return file;
  if (!file.length) return local;
  return mergeByUrl(file, local);
}

export async function saveProducts(products) {
  if (hasJsonBinWrite()) {
    await writeJsonBin(products);
    return "jsonbin";
  }
  writeBrowserLocal(products);
  return "local";
}

const HELPER = "http://127.0.0.1:8767";

async function postApi(base, path, body) {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `API ${res.status}`);
  return data;
}

async function postHelper(path, body) {
  return postApi(HELPER, path, body);
}

async function postCloud(path, body) {
  return postApi(apiBase(), path, body);
}

function applyLocalTrash(products, id) {
  const key = String(id);
  let found = false;
  const next = products.map((p) => {
    if (String(p.id) !== key) return p;
    found = true;
    return {
      ...p,
      trashed: true,
      trashedAt: new Date().toISOString(),
    };
  });
  if (!found) throw new Error("not found");
  return next;
}

function applyLocalRestore(products, id) {
  const key = String(id);
  let found = false;
  const next = products.map((p) => {
    if (String(p.id) !== key) return p;
    found = true;
    const { trashed, trashedAt, ...rest } = p;
    return rest;
  });
  if (!found) throw new Error("not found");
  return next;
}

function applyLocalPurge(products, id) {
  const key = String(id);
  const next = products.filter((p) => String(p.id) !== key);
  if (next.length === products.length) throw new Error("not found");
  return next;
}

function isUnreachable(err) {
  const msg = String(err?.message || err);
  return (
    err instanceof TypeError ||
    /Failed to fetch|NetworkError|Load failed|Helper not reachable|Cloud read failed/i.test(
      msg
    )
  );
}

async function mutateProduct(id, products, path, localApply) {
  if (hasCloudApi()) {
    try {
      await postCloud(path, { id });
      return { via: "cloud", products: null };
    } catch (err) {
      // Cloud DNS/SSL still settling, etc. — try local helper next.
      if (!isUnreachable(err)) throw err;
    }
  }
  try {
    await postHelper(path, { id });
    return { via: "helper", products: null };
  } catch (err) {
    // Only fall back when helper is unreachable — not on real API errors.
    if (!isUnreachable(err)) throw err;
  }
  const next = localApply(products, id);
  await saveProducts(next);
  return { via: "local-only", products: next };
}

/** Soft-delete into Papierkorb. */
export function trashProductById(id, products) {
  return mutateProduct(id, products, "/trash", applyLocalTrash);
}

/** Restore from Papierkorb. */
export function restoreProductById(id, products) {
  return mutateProduct(id, products, "/restore", applyLocalRestore);
}

/** Permanently delete from Papierkorb. */
export function purgeProductById(id, products) {
  return mutateProduct(id, products, "/purge", applyLocalPurge);
}

function applyLocalNote(products, id, note) {
  const key = String(id);
  const cleaned = String(note || "").trim();
  let found = false;
  const next = products.map((p) => {
    if (String(p.id) !== key) return p;
    found = true;
    if (cleaned) {
      return {
        ...p,
        note: cleaned,
        noteAt: new Date().toISOString(),
      };
    }
    const { note: _n, noteAt: _a, ...rest } = p;
    return rest;
  });
  if (!found) throw new Error("not found");
  return next;
}

/** Save or clear a product note. */
export async function setNoteById(id, note, products) {
  const payload = { id, note: String(note || "").trim() };
  if (hasCloudApi()) {
    try {
      await postCloud("/note", payload);
      return { via: "cloud", products: null };
    } catch (err) {
      if (!isUnreachable(err)) throw err;
    }
  }
  try {
    await postHelper("/note", payload);
    return { via: "helper", products: null };
  } catch (err) {
    if (!isUnreachable(err)) throw err;
  }
  const next = applyLocalNote(products, id, note);
  await saveProducts(next);
  return { via: "local-only", products: next };
}

export function downloadProductsJson(products) {
  const blob = new Blob([JSON.stringify({ products }, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "products.json";
  a.click();
  URL.revokeObjectURL(url);
}

export function storeHintForUrl(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    for (const [domain, hint] of Object.entries(STORE_HINTS)) {
      if (host === domain || host.endsWith(`.${domain}`)) return hint;
    }
    return {
      store: host.split(".")[0].replace(/-/g, " ").toUpperCase(),
      tip: "",
    };
  } catch {
    return { store: "", tip: "" };
  }
}

/**
 * Try Open Graph via Microlink. Fashion shops often block this —
 * caller should fall back to manual image paste.
 */
export async function fetchLinkMeta(url) {
  const hint = storeHintForUrl(url);
  const endpoint = `https://api.microlink.io?url=${encodeURIComponent(
    url
  )}&meta=true`;
  let meta = {
    title: "",
    description: "",
    store: hint.store || "",
    price: "",
    images: [],
    url,
    tip: hint.tip || "",
    blocked: false,
  };

  try {
    const res = await fetch(endpoint);
    if (res.status === 429) {
      meta.blocked = true;
      meta.tip =
        hint.tip ||
        "Preview rate-limited. Paste store, price & image URL manually.";
      return meta;
    }
    if (!res.ok) throw new Error(`preview ${res.status}`);
    const json = await res.json();
    if (json.status !== "success" || !json.data) {
      meta.blocked = true;
      meta.tip =
        hint.tip ||
        "Couldn’t read this shop page. Paste image URL manually (right‑click → Copy Image Address).";
      return meta;
    }
    const d = json.data;
    const images = [];
    if (d.image?.url) images.push(d.image.url);
    if (Array.isArray(d.images)) {
      for (const img of d.images) {
        const u = typeof img === "string" ? img : img?.url;
        if (u && !images.includes(u)) images.push(u);
      }
    }

    let price = "";
    const priceRaw =
      d.price ||
      d.product?.price ||
      d.meta?.price ||
      d.meta?.["product:price:amount"] ||
      "";
    const currency =
      d.currency ||
      d.meta?.["product:price:currency"] ||
      d.meta?.currency ||
      "";
    if (priceRaw) {
      price = currency
        ? `${String(priceRaw).trim()} ${String(currency).trim()}`.trim()
        : String(priceRaw).trim();
    }

    let store =
      hint.store ||
      d.publisher ||
      d.author ||
      "";
    if (!store) {
      try {
        store = new URL(url).hostname.replace(/^www\./, "");
      } catch {
        store = "";
      }
    }

    meta = {
      ...meta,
      title: (d.title || "").trim(),
      description: (d.description || "").trim(),
      store: String(store).trim(),
      price,
      images,
      tip: images.length ? "" : hint.tip,
      blocked: !images.length && Boolean(hint.tip),
    };
    return meta;
  } catch {
    meta.blocked = true;
    meta.tip =
      hint.tip ||
      "Couldn’t fetch preview. Fill store, price & paste image URL manually.";
    return meta;
  }
}

export function newId() {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Prefer a large Weekday / H&M asset URL. */
function upgradeImageUrl(raw) {
  try {
    const u = new URL(raw.replace(/&amp;/g, "&"));
    const host = u.hostname.replace(/^www\./, "");
    if (
      host === "media.weekday.com" ||
      host === "public.assets.hmgroup.com" ||
      host.endsWith(".hmgroup.com")
    ) {
      u.searchParams.set("imwidth", "1600");
      return u.toString();
    }
    // strip tiny thumb query sizes when possible
    if (host.includes("urbndata.com")) {
      u.searchParams.set("wid", "1200");
      u.searchParams.set("qlt", "80");
      u.searchParams.set("fmt", "jpg");
    }
    return u.toString();
  } catch {
    return raw;
  }
}

function isProductCdn(url) {
  const u = url.toLowerCase();
  return (
    u.includes("media.weekday.com") ||
    u.includes("public.assets.hmgroup.com") ||
    u.includes("static.bershka.net") ||
    u.includes("static.stradivarius.net") ||
    u.includes("static.pullandbear.net") ||
    u.includes("images.urbndata.com") ||
    u.includes("lp.weekday.com")
  );
}

/** True product photos — skip logos, icons, payment marks, etc. */
function isLikelyProductImage(url) {
  const u = url.toLowerCase();

  // always drop UI / brand chrome
  if (
    /favicon|sprite|logo|icon|wordmark|badge|payment|visa|mastercard|paypal|apple-pay|svg(\?|$)|\/flags?\//i.test(
      u
    )
  ) {
    return false;
  }

  // Weekday / H&M Group: gallery shots look like
  // media.weekday.com/assets/003/ab/cd/<longhash>_xxl-1.jpg
  if (
    u.includes("media.weekday.com") ||
    u.includes("public.assets.hmgroup.com") ||
    u.includes("hmgroup.com")
  ) {
    return /\/assets\/\d{3}\/[a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{16,}.*(?:_xxl|_xl|_l)/i.test(
      u
    );
  }

  // Inditex: photos2/...jpg or assets/public/...jpg product frames
  if (
    u.includes("static.bershka.net") ||
    u.includes("static.stradivarius.net") ||
    u.includes("static.pullandbear.net")
  ) {
    return /\/(?:photos2|assets\/public)\//i.test(u) && /\.jpe?g(\?|$)/i.test(u);
  }

  // Urban Outfitters Scene7-style product ids
  if (u.includes("images.urbndata.com")) {
    return /\/is\/image\/urbanoutfitters\//i.test(u);
  }

  return /\.(jpe?g|webp)(\?|$)/i.test(u);
}

function cleanImgUrl(raw) {
  if (!raw) return "";
  let cleaned = String(raw).trim().replace(/&amp;/g, "&").split(/\s+/)[0];
  if (!/^https?:\/\//i.test(cleaned)) return "";
  if (!isProductCdn(cleaned)) return "";
  if (!isLikelyProductImage(cleaned)) return "";
  return upgradeImageUrl(cleaned);
}

function imageKey(url) {
  try {
    const u = new URL(url);
    u.search = "";
    return u.toString();
  } catch {
    return url;
  }
}

/** Prefer the PDP main gallery block so related products don’t leak in. */
function galleryHtmlSlice(text) {
  const patterns = [
    /data-testid=["']main-gallery["'][\s\S]{0,120000?}(?=data-testid=["']|<\/main>|$)/i,
    /class=["'][^"']*mySwiper(?!Thumbs)[^"']*["'][\s\S]{0,120000?}(?=class=["'][^"']*mySwiperThumbs|<\/section>|$)/i,
    /swiper-horizontal[\s\S]{0,80000?}(?=swiper-vertical|related|recommendation|$)/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[0].length > 200) return m[0];
  }
  return text;
}

function parseImgTags(text) {
  const items = [];
  const imgRe = /<img\b[^>]*>/gi;
  let m;
  while ((m = imgRe.exec(text))) {
    const tag = m[0];
    const alt = (tag.match(/\balt=["']([^"']*)["']/i) || [])[1] || "";
    const src = (tag.match(/\bsrc=["']([^"']+)["']/i) || [])[1] || "";
    const srcset = (tag.match(/\bsrcset=["']([^"']+)["']/i) || [])[1] || "";
    const candidates = [];
    if (src) candidates.push(src);
    if (srcset) {
      for (const part of srcset.split(",")) {
        candidates.push(part.trim().split(/\s+/)[0]);
      }
    }
    let url = "";
    for (const c of candidates) {
      url = cleanImgUrl(c);
      if (url) break;
    }
    if (!url) continue;

    const altFull = alt.trim();
    const indexMatch = altFull.match(/\s-\s(\d+)\s*$/);
    const index = indexMatch ? Number(indexMatch[1]) : null;
    const baseAlt = altFull
      .replace(/\s*-\s*\d+\s*$/, "")
      .replace(/\s*\|.*$/, "")
      .trim();

    items.push({ url, alt: baseAlt, index, altFull });
  }
  return items;
}

/**
 * Parse gallery HTML / copied DOM (e.g. Weekday Swiper) for product images.
 * Uses the main gallery when possible and groups by product alt so
 * “related” tiles on a full page paste don’t pollute the set.
 */
export function extractGalleryFromPaste(text) {
  const brandOnly =
    /^(weekday|bershka|stradivarius|pull\s*&?\s*bear|urban\s*outfitters|hm|h&m)$/i;

  const slice = galleryHtmlSlice(text);
  let items = parseImgTags(slice);
  // fallback: whole document if slice found nothing useful
  if (items.length < 2) items = parseImgTags(text);

  // group by product alt (Weekday: "Schwarz - Boxy Longsleeve…")
  const groups = new Map();
  for (const item of items) {
    const key =
      item.alt && item.alt.length >= 6 && !brandOnly.test(item.alt)
        ? item.alt
        : "__noalt__";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }

  let chosenKey = "__noalt__";
  let bestCount = -1;
  for (const [key, list] of groups) {
    if (key === "__noalt__") continue;
    // unique urls in group
    const n = new Set(list.map((i) => imageKey(i.url))).size;
    if (n > bestCount) {
      bestCount = n;
      chosenKey = key;
    }
  }
  // if main-gallery slice exists, prefer first non-brand alt in that slice
  if (slice !== text) {
    const first = items.find(
      (i) => i.alt && i.alt.length >= 6 && !brandOnly.test(i.alt)
    );
    if (first) chosenKey = first.alt;
  }

  let chosen = groups.get(chosenKey) || items;
  if ((!chosen || !chosen.length) && groups.has("__noalt__")) {
    chosen = groups.get("__noalt__");
  }

  // sort by gallery index when present (0,1,2…)
  chosen = [...chosen].sort((a, b) => {
    if (a.index != null && b.index != null) return a.index - b.index;
    if (a.index != null) return -1;
    if (b.index != null) return 1;
    return 0;
  });

  const images = [];
  const seen = new Set();
  for (const item of chosen) {
    const key = imageKey(item.url);
    if (seen.has(key)) continue;
    seen.add(key);
    images.push(item.url);
  }

  let title = chosenKey !== "__noalt__" ? chosenKey : "";
  if (!title) {
    const titleTag = text.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (titleTag) {
      title = titleTag[1]
        .replace(/\s*\|.*$/, "")
        .replace(/\s*-\s*Weekday.*$/i, "")
        .trim();
      if (brandOnly.test(title)) title = "";
    }
  }

  // price heuristics in page HTML / JSON-LD
  let price = "";
  const pricePatterns = [
    /"price"\s*:\s*"?(€?\s*\d+[.,]\d{2})"?/i,
    /"price"\s*:\s*(\d+[.,]\d{2})/i,
    /itemprop=["']price["'][^>]*content=["']([^"']+)["']/i,
    /content=["']([^"']+)["'][^>]*itemprop=["']price["']/i,
    /(\d+[.,]\d{2})\s*€/,
    /€\s*(\d+[.,]\d{2})/,
    /(\d+[.,]\d{2})\s*EUR/i,
  ];
  for (const re of pricePatterns) {
    const pm = text.match(re);
    if (pm) {
      const val = (pm[1] || "").replace(",", ".").replace(/[^\d.]/g, "");
      if (val) {
        price = `${val} EUR`;
        break;
      }
    }
  }

  return { images, title, price };
}
