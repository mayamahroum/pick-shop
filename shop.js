import { CONFIG } from "./config.js";
import { loadProducts } from "./data.js";

const FAV_KEY = "neles-shop-favorites-v1";

const grid = document.getElementById("product-grid");
const statusEl = document.getElementById("shop-status");
const countEl = document.getElementById("shop-count");
const brandEl = document.getElementById("shop-brand");
const favCountEl = document.getElementById("fav-count");
const tabAll = document.getElementById("tab-all");
const tabFav = document.getElementById("tab-fav");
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

const shopName = CONFIG.shopName || "Neles shop";
brandEl.textContent = shopName;
document.title = shopName;

let products = [];
let favorites = loadFavorites();
let view = "all"; // all | favorites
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

function updateFavUi() {
  favCountEl.textContent = String(favorites.size);
  tabAll.classList.toggle("is-on", view === "all");
  tabFav.classList.toggle("is-on", view === "favorites");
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

tabAll.addEventListener("click", () => {
  view = "all";
  renderGrid();
});

tabFav.addEventListener("click", () => {
  view = "favorites";
  renderGrid();
});

galleryFav.addEventListener("click", () => {
  if (!galleryProduct) return;
  toggleFavorite(galleryProduct.id);
  syncGalleryFav();
  updateFavUi();
  if (view === "favorites") renderGrid();
  else {
    // refresh heart on the card currently in the grid
    renderGrid();
  }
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
    renderGrid();
  } catch (err) {
    console.error(err);
    statusEl.hidden = false;
    statusEl.textContent = "Konnte Picks nicht laden.";
    showToast("Laden fehlgeschlagen");
  }
}

init();
