import { CONFIG } from "./config.js";
import {
  downloadProductsJson,
  fetchLinkMeta,
  loadProducts,
  newId,
  saveProducts,
  storageMode,
  storeHintForUrl,
} from "./data.js";

const FAV_KEY = "neles-shop-favorites-v1";

const grid = document.getElementById("product-grid");
const statusEl = document.getElementById("shop-status");
const countEl = document.getElementById("shop-count");
const brandEl = document.getElementById("shop-brand");
const favCountEl = document.getElementById("fav-count");
const viewBrowse = document.getElementById("view-browse");
const viewAdd = document.getElementById("view-add");
const tabAll = document.getElementById("tab-all");
const tabFav = document.getElementById("tab-fav");
const tabAdd = document.getElementById("tab-add");
const toast = document.getElementById("toast");

const gallery = document.getElementById("gallery");
const galleryTrack = document.getElementById("gallery-track");
const galleryDots = document.getElementById("gallery-dots");
const galleryIndex = document.getElementById("gallery-index");
const galleryStore = document.getElementById("gallery-store");
const galleryTitle = document.getElementById("gallery-title");
const galleryPrice = document.getElementById("gallery-price");
const galleryCta = document.getElementById("gallery-cta");
const galleryFav = document.getElementById("gallery-fav");
const galleryFavLabel = document.getElementById("gallery-fav-label");
const galleryStage = document.getElementById("gallery-stage");

const modeHint = document.getElementById("mode-hint");
const fetchTip = document.getElementById("fetch-tip");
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

const shopName = CONFIG.shopName || "Neles shop";
brandEl.textContent = shopName;
document.title = shopName;

let products = [];
let favorites = loadFavorites();
let view = "all"; // all | favorites | add
let galleryProduct = null;
let galleryPos = 0;
let touchX = null;

function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveFavorites() {
  localStorage.setItem(FAV_KEY, JSON.stringify([...favorites]));
}

function showToast(msg) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    toast.hidden = true;
  }, 2200);
}

function heartSvg() {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M12 20s-7-4.4-9.5-8.2C.7 8.7 2.2 5.5 5.4 5.1c1.8-.2 3.5.7 4.6 2.1 1.1-1.4 2.8-2.3 4.6-2.1 3.2.4 4.7 3.6 2.9 6.7C19 15.6 12 20 12 20z"/>
  </svg>`;
}

function isFav(id) {
  return favorites.has(String(id));
}

function toggleFavorite(id) {
  const key = String(id);
  if (favorites.has(key)) {
    favorites.delete(key);
    saveFavorites();
    showToast("Aus Favoriten entfernt");
    return false;
  }
  favorites.add(key);
  saveFavorites();
  showToast("Zu Favoriten hinzugefügt");
  return true;
}

function visibleProducts() {
  if (view === "favorites") {
    return products.filter((p) => isFav(p.id));
  }
  return products;
}

function setView(next) {
  view = next;
  const browsing = next === "all" || next === "favorites";
  viewBrowse.hidden = !browsing;
  viewAdd.hidden = next !== "add";
  tabAll.classList.toggle("is-on", next === "all");
  tabFav.classList.toggle("is-on", next === "favorites");
  tabAdd.classList.toggle("is-on", next === "add");
  if (browsing) renderGrid();
  if (next === "add") {
    refreshModeHint();
    refreshList();
  }
  if (location.hash !== `#${next}`) {
    history.replaceState(null, "", `#${next === "all" ? "shop" : next}`);
  }
}

function updateFavUi() {
  favCountEl.textContent = String(favorites.size);
}

function renderGrid() {
  updateFavUi();
  const list = visibleProducts();
  countEl.textContent = `${list.length} Artikel`;
  grid.innerHTML = "";

  if (!products.length) {
    statusEl.hidden = false;
    statusEl.textContent = "Noch keine Picks — bald mehr.";
    grid.hidden = true;
    return;
  }

  if (!list.length) {
    statusEl.hidden = false;
    statusEl.textContent =
      view === "favorites"
        ? "Noch keine Favoriten — tippe aufs Herz."
        : "Noch keine Picks — bald mehr.";
    grid.hidden = true;
    return;
  }

  statusEl.hidden = true;
  grid.hidden = false;

  for (const p of list) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "card";
    btn.setAttribute("aria-label", `${p.store} — ${p.title}`);

    const media = document.createElement("div");
    media.className = "card__media";

    const img = document.createElement("img");
    img.className = "card__img";
    img.src = p.images?.[0] || "";
    img.alt = "";
    img.loading = "lazy";
    media.appendChild(img);

    const heart = document.createElement("button");
    heart.type = "button";
    heart.className = "card__heart" + (isFav(p.id) ? " is-on" : "");
    heart.setAttribute("aria-label", "Favorisieren");
    heart.setAttribute("aria-pressed", isFav(p.id) ? "true" : "false");
    heart.innerHTML = heartSvg();
    heart.addEventListener("click", (e) => {
      e.stopPropagation();
      const on = toggleFavorite(p.id);
      heart.classList.toggle("is-on", on);
      heart.setAttribute("aria-pressed", on ? "true" : "false");
      updateFavUi();
      if (view === "favorites" && !on) renderGrid();
      syncGalleryFav();
    });
    media.appendChild(heart);

    const store = document.createElement("p");
    store.className = "card__store";
    store.textContent = p.store || "STORE";

    const title = document.createElement("p");
    title.className = "card__title";
    title.textContent = p.title || "Item";

    const price = document.createElement("p");
    price.className = "card__price";
    price.textContent = p.price || "";

    btn.append(media, store, title, price);
    btn.addEventListener("click", () => openGallery(p));
    grid.appendChild(btn);
  }
}

function imagesFor(p) {
  const imgs = Array.isArray(p.images) ? p.images.filter(Boolean) : [];
  return imgs.length ? imgs : [""];
}

function syncGalleryFav() {
  if (!galleryProduct) return;
  const on = isFav(galleryProduct.id);
  galleryFav.classList.toggle("is-on", on);
  galleryFav.setAttribute("aria-pressed", on ? "true" : "false");
  galleryFavLabel.textContent = on ? "Favorisiert" : "Favorisieren";
}

function openGallery(p) {
  galleryProduct = p;
  galleryPos = 0;
  galleryStore.textContent = p.store || "";
  galleryTitle.textContent = p.title || "";
  galleryPrice.textContent = p.price || "";
  galleryCta.href = p.url || "#";
  document.querySelector(".gallery__fav-icon").innerHTML = heartSvg();
  syncGalleryFav();

  const imgs = imagesFor(p);
  galleryTrack.innerHTML = "";
  galleryDots.innerHTML = "";

  imgs.forEach((src, i) => {
    const slide = document.createElement("div");
    slide.className = "gallery__slide";
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    slide.appendChild(img);
    galleryTrack.appendChild(slide);

    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "gallery__dot";
    dot.setAttribute("aria-label", `Bild ${i + 1}`);
    dot.addEventListener("click", () => {
      galleryPos = i;
      paintGallery();
    });
    galleryDots.appendChild(dot);
  });

  gallery.hidden = false;
  document.body.style.overflow = "hidden";
  paintGallery();
}

function closeGallery() {
  gallery.hidden = true;
  document.body.style.overflow = "";
  galleryProduct = null;
}

function paintGallery() {
  if (!galleryProduct) return;
  const imgs = imagesFor(galleryProduct);
  const n = imgs.length;
  galleryPos = ((galleryPos % n) + n) % n;
  galleryTrack.style.transform = `translateX(-${galleryPos * 100}%)`;
  galleryIndex.textContent = `${galleryPos + 1} / ${n}`;
  [...galleryDots.children].forEach((d, i) => {
    d.classList.toggle("is-on", i === galleryPos);
  });
}

/* —— Add panel —— */
function refreshModeHint() {
  const mode = storageMode();
  if (mode === "jsonbin") {
    modeHint.textContent =
      "Cloud sync on — picks appear for her after you save.";
  } else if (mode === "jsonbin-readonly") {
    modeHint.textContent =
      "JSONBin Bin ID set but API key missing — can’t write yet.";
  } else {
    modeHint.textContent =
      "Local mode: saves in this browser. For her phone, set JSONBin in config.js or download products.json and push.";
  }
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function refreshList() {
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
        if (view !== "add") renderGrid();
      } catch (err) {
        console.error(err);
        showToast("Delete failed");
      }
    });
    row.append(img, text, del);
    listEl.appendChild(row);
  }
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

urlInput.addEventListener("input", () => {
  const hint = storeHintForUrl(urlInput.value.trim());
  if (hint.store && !storeInput.value.trim()) storeInput.value = hint.store;
  if (hint.tip) {
    fetchTip.hidden = false;
    fetchTip.textContent = hint.tip;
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
    if (meta.tip) {
      fetchTip.hidden = false;
      fetchTip.textContent = meta.tip;
    } else {
      fetchTip.hidden = true;
    }
    paintPreview();
    showToast(
      meta.images?.length
        ? "Preview loaded — check store & price"
        : "No image found — paste image URL"
    );
  } catch (err) {
    console.error(err);
    showToast("Fetch failed — fill fields manually");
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
    fetchTip.hidden = true;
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

tabAll.addEventListener("click", () => setView("all"));
tabFav.addEventListener("click", () => setView("favorites"));
tabAdd.addEventListener("click", () => setView("add"));

galleryFav.addEventListener("click", () => {
  if (!galleryProduct) return;
  toggleFavorite(galleryProduct.id);
  syncGalleryFav();
  updateFavUi();
  if (view === "favorites" || view === "all") renderGrid();
});

document.getElementById("gallery-close").addEventListener("click", closeGallery);
document.getElementById("gallery-prev").addEventListener("click", () => {
  galleryPos -= 1;
  paintGallery();
});
document.getElementById("gallery-next").addEventListener("click", () => {
  galleryPos += 1;
  paintGallery();
});

galleryStage.addEventListener(
  "touchstart",
  (e) => {
    touchX = e.changedTouches[0].clientX;
  },
  { passive: true }
);

galleryStage.addEventListener(
  "touchend",
  (e) => {
    if (touchX == null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) < 40) return;
    galleryPos += dx < 0 ? 1 : -1;
    paintGallery();
  },
  { passive: true }
);

document.addEventListener("keydown", (e) => {
  if (gallery.hidden) return;
  if (e.key === "Escape") closeGallery();
  if (e.key === "ArrowLeft") {
    galleryPos -= 1;
    paintGallery();
  }
  if (e.key === "ArrowRight") {
    galleryPos += 1;
    paintGallery();
  }
});

async function init() {
  try {
    products = await loadProducts();
    products = [...products].sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    );
  } catch (err) {
    console.error(err);
    statusEl.hidden = false;
    statusEl.textContent = "Konnte Picks nicht laden.";
    showToast("Laden fehlgeschlagen");
  }

  const hash = (location.hash || "").replace("#", "");
  if (hash === "add" || hash === "favorites" || hash === "fav") {
    setView(hash === "fav" ? "favorites" : hash === "add" ? "add" : "favorites");
  } else {
    setView("all");
  }
}

init();
