import { CONFIG } from "./config.js";

const LOCAL_KEY = "pick-shop-products-v1";

function hasJsonBinRead() {
  return Boolean(CONFIG.jsonbinBinId);
}

function hasJsonBinWrite() {
  return Boolean(CONFIG.jsonbinBinId && CONFIG.jsonbinApiKey);
}

export function storageMode() {
  return hasJsonBinWrite() ? "jsonbin" : hasJsonBinRead() ? "jsonbin-readonly" : "local";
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
  // Public bins need no key; private bins need the master key (add page / testing).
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

/** Shop + add page: load products (newest first). */
export async function loadProducts() {
  if (hasJsonBinRead()) {
    return await readJsonBin();
  }
  const local = readBrowserLocal();
  if (local && local.length) return local;
  return await readLocalFile();
}

/** Add page only: save full list. */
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

/**
 * Fetch Open Graph / meta preview for a product URL via Microlink.
 */
export async function fetchLinkMeta(url) {
  const endpoint = `https://api.microlink.io?url=${encodeURIComponent(
    url
  )}&meta=true&palette=false`;
  const res = await fetch(endpoint);
  if (!res.ok) throw new Error("Could not fetch link preview");
  const json = await res.json();
  if (json.status !== "success" || !json.data) {
    throw new Error(json.message || "Preview failed");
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
    d.publisher ||
    d.author ||
    d.logo?.publisher ||
    "";
  if (!store) {
    try {
      store = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      store = "";
    }
  }

  return {
    title: (d.title || "").trim(),
    description: (d.description || "").trim(),
    store: String(store).trim(),
    price,
    images,
    url,
  };
}

export function newId() {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
