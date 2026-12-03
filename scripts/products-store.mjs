import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { syncGitHub } from "./sync-github.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PRODUCTS_PATH = join(root, "products.json");

function newId() {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function readProducts() {
  if (!existsSync(PRODUCTS_PATH)) return [];
  const data = JSON.parse(readFileSync(PRODUCTS_PATH, "utf8"));
  return Array.isArray(data.products) ? data.products : [];
}

export function writeProducts(products) {
  writeFileSync(
    PRODUCTS_PATH,
    JSON.stringify({ products }, null, 2) + "\n",
    "utf8"
  );
  // Local shop sees it immediately; GitHub Pages updates after this push.
  return syncGitHub(["products.json"]);
}

export function saveProduct(raw) {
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

  const products = readProducts();
  const item = {
    id: newId(),
    url,
    store,
    title,
    price,
    images,
    createdAt: new Date().toISOString(),
  };

  // replace same URL if already saved (also clears trash if re-hearted)
  const next = [
    item,
    ...products.filter((p) => p.url !== url),
  ];
  writeProducts(next);
  return item;
}

export function trashProduct(id) {
  const products = readProducts();
  const i = products.findIndex((p) => String(p.id) === String(id));
  if (i < 0) throw new Error("not found");
  products[i] = {
    ...products[i],
    trashed: true,
    trashedAt: new Date().toISOString(),
  };
  writeProducts(products);
  return products[i];
}

export function restoreProduct(id) {
  const products = readProducts();
  const i = products.findIndex((p) => String(p.id) === String(id));
  if (i < 0) throw new Error("not found");
  const { trashed, trashedAt, ...rest } = products[i];
  products[i] = rest;
  writeProducts(products);
  return products[i];
}

export function purgeProduct(id) {
  const products = readProducts();
  const next = products.filter((p) => String(p.id) !== String(id));
  if (next.length === products.length) throw new Error("not found");
  writeProducts(next);
  return { ok: true, count: next.length };
}

export function setProductNote(id, note) {
  const products = readProducts();
  const i = products.findIndex((p) => String(p.id) === String(id));
  if (i < 0) throw new Error("not found");
  const cleaned = String(note || "").trim();
  if (cleaned) {
    products[i] = {
      ...products[i],
      note: cleaned,
      noteAt: new Date().toISOString(),
    };
  } else {
    const { note: _n, noteAt: _a, ...rest } = products[i];
    products[i] = rest;
  }
  writeProducts(products);
  return products[i];
}
