import { CONFIG } from "./config.js";
import {
  downloadProductsJson,
  fetchLinkMeta,
  loadProducts,
  newId,
  saveProducts,
  storageMode,
} from "./data.js";

const lock = document.getElementById("lock");
const editor = document.getElementById("editor");
const passwordInput = document.getElementById("password");
const modeHint = document.getElementById("mode-hint");
const toast = document.getElementById("toast");

const urlInput = document.getElementById("url");
const storeInput = document.getElementById("store");
const priceInput = document.getElementById("price");
const titleInput = document.getElementById("title");
const imagesInput = document.getElementById("images");
const preview = document.getElementById("preview");
const previewImg = document.getElementById("preview-img");
const previewStore = document.getElementById("preview-store");
const previewTitle = document.getElementById("preview-title");
const previewPrice = document.getElementById("preview-price");
const listEl = document.getElementById("list");

const AUTH_KEY = "pick-shop-auth-v1";

let products = [];

function showToast(msg) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    toast.hidden = true;
  }, 2400);
}

function unlock() {
  lock.hidden = true;
  editor.hidden = false;
  sessionStorage.setItem(AUTH_KEY, "1");
  refreshModeHint();
  refreshList();
}

function refreshModeHint() {
  const mode = storageMode();
  if (mode === "jsonbin") {
    modeHint.textContent =
      "Cloud sync on (JSONBin) — picks appear for her after you save.";
  } else if (mode === "jsonbin-readonly") {
    modeHint.textContent =
      "JSONBin Bin ID is set but API key is missing — shop can read, add page can’t write. Add jsonbinApiKey in config.js.";
  } else {
    modeHint.textContent =
      "Local mode: saves in this browser. For her phone, set JSONBin in config.js — or download products.json, replace the file in the repo, and push.";
  }
}

async function refreshList() {
  try {
    products = await loadProducts();
  } catch (err) {
    console.error(err);
    products = [];
    showToast("Could not load products");
  }

  listEl.innerHTML = "";
  const sorted = [...products].sort((a, b) =>
    String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
  );

  for (const p of sorted) {
    const row = document.createElement("div");
    row.className = "list-item";
    const img = document.createElement("img");
    img.src = p.images?.[0] || "";
    img.alt = "";
    const text = document.createElement("div");
    text.innerHTML = `<p class="tiny">${escapeHtml(
      p.store || ""
    )}</p><p>${escapeHtml(p.title || "")}</p><p>${escapeHtml(
      p.price || ""
    )}</p>`;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn btn--ghost";
    del.textContent = "Delete";
    del.addEventListener("click", async () => {
      products = products.filter((x) => x.id !== p.id);
      try {
        await saveProducts(products);
        showToast("Deleted");
        refreshList();
      } catch (err) {
        console.error(err);
        showToast("Delete failed");
      }
    });
    row.append(img, text, del);
    listEl.appendChild(row);
  }
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function paintPreview() {
  const store = storeInput.value.trim();
  const title = titleInput.value.trim();
  const price = priceInput.value.trim();
  const images = imagesInput.value
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (!store && !title && !images.length) {
    preview.hidden = true;
    return;
  }
  preview.hidden = false;
  previewImg.src = images[0] || "";
  previewStore.textContent = store || "STORE";
  previewTitle.textContent = title || "Title";
  previewPrice.textContent = price || "Price";
}

document.getElementById("btn-unlock").addEventListener("click", () => {
  if (passwordInput.value === CONFIG.addPassword) {
    unlock();
  } else {
    showToast("Wrong password");
  }
});

passwordInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    document.getElementById("btn-unlock").click();
  }
});

document.getElementById("btn-fetch").addEventListener("click", async () => {
  const url = urlInput.value.trim();
  if (!url) {
    showToast("Paste a URL first");
    return;
  }
  const btn = document.getElementById("btn-fetch");
  btn.disabled = true;
  btn.textContent = "Fetching…";
  try {
    const meta = await fetchLinkMeta(url);
    if (meta.store) storeInput.value = meta.store.toUpperCase();
    if (meta.title) titleInput.value = meta.title;
    if (meta.price) priceInput.value = meta.price;
    if (meta.images?.length) imagesInput.value = meta.images.join("\n");
    paintPreview();
    showToast("Preview loaded — check store & price");
  } catch (err) {
    console.error(err);
    showToast("Fetch failed — fill fields manually");
    try {
      storeInput.value = new URL(url).hostname
        .replace(/^www\./, "")
        .toUpperCase();
    } catch {
      /* ignore */
    }
  } finally {
    btn.disabled = false;
    btn.textContent = "Fetch from link";
  }
});

for (const el of [storeInput, priceInput, titleInput, imagesInput]) {
  el.addEventListener("input", paintPreview);
}

document.getElementById("btn-save").addEventListener("click", async () => {
  const url = urlInput.value.trim();
  const store = storeInput.value.trim();
  const price = priceInput.value.trim();
  const title = titleInput.value.trim();
  const images = imagesInput.value
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (!url) {
    showToast("URL required");
    return;
  }
  if (!store || !price) {
    showToast("Store name and price are required");
    return;
  }
  if (!images.length) {
    showToast("Add at least one image URL");
    return;
  }

  const item = {
    id: newId(),
    url,
    store,
    title: title || store,
    price,
    images,
    createdAt: new Date().toISOString(),
  };

  const btn = document.getElementById("btn-save");
  btn.disabled = true;
  try {
    products = [item, ...products.filter((p) => p.url !== url)];
    const mode = await saveProducts(products);
    showToast(mode === "jsonbin" ? "Saved to cloud" : "Saved locally");
    urlInput.value = "";
    storeInput.value = "";
    priceInput.value = "";
    titleInput.value = "";
    imagesInput.value = "";
    preview.hidden = true;
    await refreshList();
  } catch (err) {
    console.error(err);
    showToast("Save failed");
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btn-download").addEventListener("click", () => {
  downloadProductsJson(products);
  showToast("Downloaded products.json");
});

if (sessionStorage.getItem(AUTH_KEY) === "1") {
  unlock();
}
