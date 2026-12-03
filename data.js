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

function hasJsonBinRead() {
  return Boolean(CONFIG.jsonbinBinId);
}

function hasJsonBinWrite() {
  return Boolean(CONFIG.jsonbinBinId && CONFIG.jsonbinApiKey);
}

export function storageMode() {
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

export async function loadProducts() {
  if (hasJsonBinRead()) {
    return await readJsonBin();
  }
  const local = readBrowserLocal();
  if (local && local.length) return local;
  return await readLocalFile();
}

export async function saveProducts(products) {
  if (hasJsonBinWrite()) {
    await writeJsonBin(products);
    return "jsonbin";
  }
  writeBrowserLocal(products);
  return "local";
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
