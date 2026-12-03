import { CONFIG } from "./config.js";
import { loadProducts } from "./data.js";

const grid = document.getElementById("product-grid");
const statusEl = document.getElementById("shop-status");
const countEl = document.getElementById("shop-count");
const brandEl = document.getElementById("shop-brand");
const toast = document.getElementById("toast");

const gallery = document.getElementById("gallery");
const galleryTrack = document.getElementById("gallery-track");
const galleryDots = document.getElementById("gallery-dots");
const galleryIndex = document.getElementById("gallery-index");
const galleryStore = document.getElementById("gallery-store");
const galleryTitle = document.getElementById("gallery-title");
const galleryPrice = document.getElementById("gallery-price");
const galleryCta = document.getElementById("gallery-cta");
const galleryStage = document.getElementById("gallery-stage");

brandEl.textContent = CONFIG.shopName || "FOR YOU";
document.title = CONFIG.shopName || "FOR YOU";

let products = [];
let galleryProduct = null;
let galleryPos = 0;
let touchX = null;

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

function renderGrid() {
  countEl.textContent = `${products.length} Artikel`;
  grid.innerHTML = "";

  if (!products.length) {
    statusEl.hidden = false;
    statusEl.textContent = "Noch keine Picks — bald mehr.";
    grid.hidden = true;
    return;
  }

  statusEl.hidden = true;
  grid.hidden = false;

  for (const p of products) {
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
    heart.className = "card__heart";
    heart.setAttribute("aria-label", "Merken");
    heart.innerHTML = heartSvg();
    heart.addEventListener("click", (e) => {
      e.stopPropagation();
      heart.classList.toggle("is-on");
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

function openGallery(p) {
  galleryProduct = p;
  galleryPos = 0;
  galleryStore.textContent = p.store || "";
  galleryTitle.textContent = p.title || "";
  galleryPrice.textContent = p.price || "";
  galleryCta.href = p.url || "#";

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
