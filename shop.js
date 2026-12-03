import { CONFIG } from "./config.js";
import {
  loadProducts,
  trashProductById,
  restoreProductById,
  purgeProductById,
  setNoteById,
} from "./data.js";
import {
  loadInspo,
  addInspoItem,
  deleteInspoItem,
  blobToInspoDataUrl,
  inspoSrc,
} from "./inspo-data.js";

const FAV_KEY = "neles-shop-favorites-v1";
const PENDING_KEY = "neles-shop-pending-v1";

const grid = document.getElementById("product-grid");
const statusEl = document.getElementById("shop-status");
const countEl = document.getElementById("shop-count");
const brandEl = document.getElementById("shop-brand");
const favCountEl = document.getElementById("fav-count");
const trashCountEl = document.getElementById("trash-count");
const inspoCountEl = document.getElementById("inspo-count");
const tabAll = document.getElementById("tab-all");
const tabFav = document.getElementById("tab-fav");
const tabInspo = document.getElementById("tab-inspo");
const tabInspoAdd = document.getElementById("tab-inspo-add");
const tabTrash = document.getElementById("tab-trash");
const sortSelect = document.getElementById("sort-select");
const storeFilter = document.getElementById("store-filter");
const shopFilters = document.getElementById("shop-filters");
const viewBrowse = document.getElementById("view-browse");
const viewInspo = document.getElementById("view-inspo");
const viewInspoAdd = document.getElementById("view-inspo-add");
const inspoGrid = document.getElementById("inspo-grid");
const inspoEmpty = document.getElementById("inspo-empty");
const inspoDrop = document.getElementById("inspo-drop");
const inspoFile = document.getElementById("inspo-file");
const inspoViewer = document.getElementById("inspo-viewer");
const inspoViewerStage = document.getElementById("inspo-viewer-stage");
const inspoViewerImg = document.getElementById("inspo-viewer-img");
const inspoViewerClose = document.getElementById("inspo-viewer-close");
const inspoViewerTrash = document.getElementById("inspo-viewer-trash");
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
const galleryTrash = document.getElementById("gallery-trash");
const galleryTrashLabel = document.getElementById("gallery-trash-label");
const galleryPurge = document.getElementById("gallery-purge");
const galleryStage = document.getElementById("gallery-stage");
const noteModal = document.getElementById("note-modal");
const noteItem = document.getElementById("note-item");
const noteText = document.getElementById("note-text");
const noteClose = document.getElementById("note-close");
const noteClear = document.getElementById("note-clear");
const noteSave = document.getElementById("note-save");

const shopName = CONFIG.shopName || "Neles shop";
brandEl.textContent = shopName;
document.title = shopName;

let products = [];
let inspoItems = [];
let favorites = loadFavorites();
let view = "all"; // all | favorites | trash | inspo | inspo-add
let sortBy = "date-desc";
let storeBy = "";
let galleryProduct = null;
let galleryPos = 0;
let touchX = null;
let busy = false;
let noteProductId = null;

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

function heartIcon(on) {
  return on
    ? `<i class="fa-solid fa-heart" aria-hidden="true"></i>`
    : `<i class="fa-regular fa-heart" aria-hidden="true"></i>`;
}

function trashIcon() {
  return `<i class="fa-regular fa-trash-can" aria-hidden="true"></i>`;
}

function restoreIcon() {
  return `<i class="fa-solid fa-rotate-left" aria-hidden="true"></i>`;
}

function purgeIcon() {
  return `<i class="fa-solid fa-trash-can" aria-hidden="true"></i>`;
}

function noteIcon(hasNote) {
  return hasNote
    ? `<i class="fa-solid fa-comment" aria-hidden="true"></i>`
    : `<i class="fa-regular fa-comment" aria-hidden="true"></i>`;
}

function productNote(p) {
  return String(p?.note || "").trim();
}

function hasNote(p) {
  return Boolean(productNote(p));
}

function isTrashed(p) {
  return Boolean(p?.trashed);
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

function activeProducts() {
  return products.filter((p) => !isTrashed(p));
}

function trashedProducts() {
  return products.filter((p) => isTrashed(p));
}

function priceValue(p) {
  const raw = String(p?.price || "")
    .replace(/\s/g, "")
    .replace(",", ".");
  const m = raw.match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : Number.POSITIVE_INFINITY;
}

function storeName(p) {
  return String(p?.store || "").trim().toUpperCase() || "STORE";
}

function uniqueStores(list) {
  return [...new Set(list.map(storeName))].sort((a, b) =>
    a.localeCompare(b, "de")
  );
}

function sortProducts(list) {
  const next = [...list];
  next.sort((a, b) => {
    if (sortBy === "date-asc") {
      return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
    }
    if (sortBy === "price-asc") {
      const d = priceValue(a) - priceValue(b);
      if (d !== 0) return d;
    } else if (sortBy === "price-desc") {
      const d = priceValue(b) - priceValue(a);
      if (d !== 0) return d;
    } else if (sortBy === "store-asc") {
      const d = storeName(a).localeCompare(storeName(b), "de");
      if (d !== 0) return d;
    } else {
      // date-desc default
      const d = String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
      if (d !== 0) return d;
    }
    return String(a.title || "").localeCompare(String(b.title || ""), "de");
  });
  return next;
}

function filterByStore(list) {
  if (!storeBy) return list;
  return list.filter((p) => storeName(p) === storeBy);
}

function baseViewProducts() {
  if (view === "favorites") {
    return activeProducts().filter((p) => isFav(p.id));
  }
  if (view === "trash") {
    return trashedProducts();
  }
  return activeProducts();
}

function visibleProducts() {
  return sortProducts(filterByStore(baseViewProducts()));
}

function syncStoreFilterOptions() {
  const stores = uniqueStores(baseViewProducts());
  const prev = storeBy;
  storeFilter.innerHTML = "";
  const all = document.createElement("option");
  all.value = "";
  all.textContent = "Alle Stores";
  storeFilter.appendChild(all);
  for (const store of stores) {
    const opt = document.createElement("option");
    opt.value = store;
    opt.textContent = store;
    storeFilter.appendChild(opt);
  }
  storeBy = prev && stores.includes(prev) ? prev : "";
  storeFilter.value = storeBy;
}

function setView(next) {
  view = next;
  tabAll.classList.toggle("is-on", next === "all");
  tabFav.classList.toggle("is-on", next === "favorites");
  tabInspo.classList.toggle("is-on", next === "inspo");
  tabInspoAdd.classList.toggle("is-on", next === "inspo-add");
  tabTrash.classList.toggle("is-on", next === "trash");

  const inspoMode = next === "inspo" || next === "inspo-add";
  shopFilters.hidden = inspoMode;
  viewBrowse.hidden = inspoMode;
  viewInspo.hidden = next !== "inspo";
  viewInspoAdd.hidden = next !== "inspo-add";

  if (next === "inspo") {
    renderInspo();
  } else if (next === "inspo-add") {
    countEl.textContent = "Paste";
    updateCounts();
  } else {
    renderGrid();
  }

  const hash =
    next === "favorites"
      ? "favorites"
      : next === "trash"
        ? "trash"
        : next === "inspo"
          ? "inspo"
          : next === "inspo-add"
            ? "inspo-add"
            : "shop";
  if (location.hash.replace("#", "") !== hash) {
    history.replaceState(null, "", `#${hash}`);
  }
}

function updateCounts() {
  favCountEl.textContent = String(
    activeProducts().filter((p) => isFav(p.id)).length
  );
  trashCountEl.textContent = String(trashedProducts().length);
  inspoCountEl.textContent = String(inspoItems.length);
}

function emptyMessage() {
  if (storeBy && !filterByStore(baseViewProducts()).length) {
    return `Keine Artikel bei ${storeBy}.`;
  }
  if (view === "favorites") return "Noch keine Favoriten — tippe aufs Herz.";
  if (view === "trash") return "Papierkorb ist leer.";
  return "Noch keine Picks.";
}

function renderGrid() {
  updateCounts();
  syncStoreFilterOptions();
  const list = visibleProducts();
  countEl.textContent = `${list.length} Artikel`;
  grid.innerHTML = "";

  if (!products.length) {
    statusEl.hidden = false;
    statusEl.textContent = "Noch keine Picks — heart something with the extension.";
    grid.hidden = true;
    return;
  }

  if (!list.length) {
    statusEl.hidden = false;
    statusEl.textContent = emptyMessage();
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

    if (view === "trash") {
      const actions = document.createElement("div");
      actions.className = "card__actions";

      const restore = document.createElement("button");
      restore.type = "button";
      restore.className = "card__icon-btn";
      restore.setAttribute("aria-label", "Wiederherstellen");
      restore.innerHTML = restoreIcon();
      restore.addEventListener("click", (e) => {
        e.stopPropagation();
        handleRestore(p.id);
      });

      const purge = document.createElement("button");
      purge.type = "button";
      purge.className = "card__icon-btn card__icon-btn--danger";
      purge.setAttribute("aria-label", "Endgültig löschen");
      purge.innerHTML = purgeIcon();
      purge.addEventListener("click", (e) => {
        e.stopPropagation();
        handlePurge(p.id);
      });

      actions.append(restore, purge);
      media.appendChild(actions);
    } else {
      const heart = document.createElement("button");
      heart.type = "button";
      heart.className = "card__heart" + (isFav(p.id) ? " is-on" : "");
      heart.setAttribute("aria-label", "Favorisieren");
      heart.setAttribute("aria-pressed", isFav(p.id) ? "true" : "false");
      heart.innerHTML = heartIcon(isFav(p.id));
      heart.addEventListener("click", (e) => {
        e.stopPropagation();
        const on = toggleFavorite(p.id);
        heart.classList.toggle("is-on", on);
        heart.setAttribute("aria-pressed", on ? "true" : "false");
        heart.innerHTML = heartIcon(on);
        updateCounts();
        if (view === "favorites" && !on) renderGrid();
        syncGalleryFav();
      });
      media.appendChild(heart);

      const trash = document.createElement("button");
      trash.type = "button";
      trash.className = "card__trash";
      trash.setAttribute("aria-label", "In Papierkorb");
      trash.innerHTML = trashIcon();
      trash.addEventListener("click", (e) => {
        e.stopPropagation();
        handleTrash(p.id);
      });
      media.appendChild(trash);

      const noteBtn = document.createElement("button");
      noteBtn.type = "button";
      noteBtn.className = "card__note" + (hasNote(p) ? " has-note" : "");
      noteBtn.setAttribute(
        "aria-label",
        hasNote(p) ? "Notiz bearbeiten" : "Notiz hinzufügen"
      );
      noteBtn.innerHTML = noteIcon(hasNote(p));
      if (hasNote(p)) {
        const dot = document.createElement("span");
        dot.className = "card__note-dot";
        dot.setAttribute("aria-hidden", "true");
        noteBtn.appendChild(dot);
      }
      noteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openNoteModal(p);
      });
      media.appendChild(noteBtn);
    }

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
  const icon = galleryFav.querySelector(".gallery__fav-icon");
  if (icon) icon.innerHTML = heartIcon(on);
}

function syncGalleryTrash() {
  if (!galleryProduct) return;
  const trashed = isTrashed(galleryProduct);
  galleryTrash.dataset.mode = trashed ? "restore" : "trash";
  galleryTrashLabel.textContent = trashed ? "Wiederherstellen" : "Papierkorb";
  galleryTrash.setAttribute(
    "aria-label",
    trashed ? "Wiederherstellen" : "In Papierkorb"
  );
  const icon = galleryTrash.querySelector(".gallery__trash-icon");
  if (icon) icon.innerHTML = trashed ? restoreIcon() : trashIcon();
  galleryFav.hidden = trashed;
  galleryCta.hidden = trashed;
  galleryPurge.hidden = !trashed;
  gallery.classList.toggle("gallery--trash", trashed);
}

function openGallery(p) {
  galleryProduct = p;
  galleryPos = 0;
  galleryStore.textContent = p.store || "";
  galleryTitle.textContent = p.title || "";
  galleryPrice.textContent = p.price || "";
  galleryCta.href = p.url || "#";
  syncGalleryFav();
  syncGalleryTrash();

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

async function refreshProducts(next) {
  if (Array.isArray(next)) {
    products = next;
  } else {
    products = await loadProducts();
  }
  products = [...products].sort((a, b) =>
    String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
  );
}

async function refreshInspo(next) {
  if (Array.isArray(next)) {
    inspoItems = next;
  } else {
    inspoItems = await loadInspo();
  }
  inspoItems = [...inspoItems].sort((a, b) =>
    String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
  );
  updateCounts();
}

let inspoViewId = null;
let inspoZoom = { scale: 1, x: 0, y: 0 };
let inspoPointers = new Map();
let inspoPinchStart = null;
let inspoPanStart = null;
let inspoLastTap = 0;

function applyInspoZoom() {
  const { scale, x, y } = inspoZoom;
  inspoViewerImg.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
}

function resetInspoZoom() {
  inspoZoom = { scale: 1, x: 0, y: 0 };
  applyInspoZoom();
}

function openInspoViewer(item) {
  if (!item) return;
  inspoViewId = String(item.id);
  inspoViewerImg.src = inspoSrc(item);
  resetInspoZoom();
  inspoViewer.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeInspoViewer() {
  inspoViewer.hidden = true;
  inspoViewId = null;
  inspoPointers.clear();
  inspoPinchStart = null;
  inspoPanStart = null;
  inspoViewerImg.removeAttribute("src");
  resetInspoZoom();
  if (gallery.hidden) document.body.style.overflow = "";
}

function renderInspo() {
  updateCounts();
  countEl.textContent = `${inspoItems.length} Screens`;
  inspoGrid.innerHTML = "";

  const empty = !inspoItems.length;
  inspoEmpty.hidden = !empty;
  inspoGrid.hidden = empty;
  if (empty) {
    if (inspoViewId) closeInspoViewer();
    return;
  }

  for (const item of inspoItems) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "card inspo-card";
    btn.dataset.id = String(item.id);
    btn.setAttribute("aria-label", "Inspo öffnen");

    const media = document.createElement("div");
    media.className = "card__media";

    const img = document.createElement("img");
    img.className = "card__img";
    img.src = inspoSrc(item);
    img.alt = "";
    img.loading = "lazy";
    media.appendChild(img);

    const trash = document.createElement("button");
    trash.type = "button";
    trash.className = "card__trash";
    trash.setAttribute("aria-label", "Entfernen");
    trash.innerHTML = '<i class="fa-regular fa-trash-can" aria-hidden="true"></i>';
    trash.addEventListener("click", (e) => {
      e.stopPropagation();
      handleInspoDelete(item.id);
    });
    media.appendChild(trash);

    btn.appendChild(media);

    if (item.note) {
      const note = document.createElement("p");
      note.className = "card__title";
      note.textContent = item.note;
      btn.appendChild(note);
    }

    btn.addEventListener("click", () => openInspoViewer(item));
    inspoGrid.appendChild(btn);
  }
}

async function ingestInspoBlobs(blobs) {
  const images = [...blobs].filter((b) =>
    String(b?.type || "").startsWith("image/")
  );
  if (!images.length) {
    showToast("Kein Bild im Clipboard");
    return;
  }
  if (busy) return;
  busy = true;
  try {
    for (const blob of images) {
      const dataUrl = await blobToInspoDataUrl(blob);
      const result = await addInspoItem(dataUrl);
      if (Array.isArray(result.items)) {
        await refreshInspo(result.items);
      } else {
        await refreshInspo();
      }
    }
    showToast(images.length > 1 ? "Screenshots hinzugefügt" : "Screenshot hinzugefügt");
    // Always jump to the board so the new shot is visible.
    setView("inspo");
  } catch (err) {
    console.error(err);
    showToast("Paste fehlgeschlagen");
  } finally {
    busy = false;
  }
}

async function handleInspoDelete(id) {
  if (!id || busy) return;
  // Hide instantly like shop deletes.
  inspoItems = inspoItems.filter((x) => String(x.id) !== String(id));
  if (inspoViewId && String(inspoViewId) === String(id)) closeInspoViewer();
  if (view === "inspo") renderInspo();
  busy = true;
  try {
    const result = await deleteInspoItem(id, inspoItems);
    await refreshInspo(result.items);
    showToast("Entfernt");
    if (view === "inspo") renderInspo();
  } catch (err) {
    console.error(err);
    showToast("Löschen fehlgeschlagen");
    await refreshInspo();
    if (view === "inspo") renderInspo();
  } finally {
    busy = false;
  }
}

function inspoPointerDist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function inspoPointerMid(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

inspoViewerClose.addEventListener("click", () => closeInspoViewer());
inspoViewerTrash.addEventListener("click", () => {
  if (inspoViewId) handleInspoDelete(inspoViewId);
});

inspoViewerStage.addEventListener("pointerdown", (e) => {
  if (inspoViewer.hidden) return;
  inspoViewerStage.setPointerCapture(e.pointerId);
  inspoPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  inspoViewerStage.classList.add("is-dragging");

  if (inspoPointers.size === 1) {
    const now = Date.now();
    if (now - inspoLastTap < 280) {
      // Double-tap toggle zoom
      if (inspoZoom.scale > 1.05) {
        resetInspoZoom();
      } else {
        const rect = inspoViewerStage.getBoundingClientRect();
        const cx = e.clientX - rect.left - rect.width / 2;
        const cy = e.clientY - rect.top - rect.height / 2;
        inspoZoom = { scale: 2.5, x: -cx * 1.5, y: -cy * 1.5 };
        applyInspoZoom();
      }
      inspoLastTap = 0;
    } else {
      inspoLastTap = now;
    }
    inspoPanStart = {
      x: e.clientX,
      y: e.clientY,
      ox: inspoZoom.x,
      oy: inspoZoom.y,
    };
    inspoPinchStart = null;
  } else if (inspoPointers.size === 2) {
    const [a, b] = [...inspoPointers.values()];
    inspoPinchStart = {
      dist: inspoPointerDist(a, b),
      scale: inspoZoom.scale,
      mid: inspoPointerMid(a, b),
      x: inspoZoom.x,
      y: inspoZoom.y,
    };
    inspoPanStart = null;
  }
});

inspoViewerStage.addEventListener("pointermove", (e) => {
  if (!inspoPointers.has(e.pointerId)) return;
  inspoPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (inspoPointers.size === 2 && inspoPinchStart) {
    const [a, b] = [...inspoPointers.values()];
    const dist = inspoPointerDist(a, b);
    const next = Math.min(5, Math.max(1, inspoPinchStart.scale * (dist / inspoPinchStart.dist)));
    const mid = inspoPointerMid(a, b);
    const dx = mid.x - inspoPinchStart.mid.x;
    const dy = mid.y - inspoPinchStart.mid.y;
    inspoZoom = {
      scale: next,
      x: inspoPinchStart.x + dx,
      y: inspoPinchStart.y + dy,
    };
    applyInspoZoom();
    return;
  }

  if (inspoPointers.size === 1 && inspoPanStart && inspoZoom.scale > 1.02) {
    inspoZoom = {
      ...inspoZoom,
      x: inspoPanStart.ox + (e.clientX - inspoPanStart.x),
      y: inspoPanStart.oy + (e.clientY - inspoPanStart.y),
    };
    applyInspoZoom();
  }
});

function endInspoPointer(e) {
  inspoPointers.delete(e.pointerId);
  if (inspoPointers.size < 2) inspoPinchStart = null;
  if (inspoPointers.size === 0) {
    inspoPanStart = null;
    inspoViewerStage.classList.remove("is-dragging");
  } else if (inspoPointers.size === 1) {
    const only = [...inspoPointers.values()][0];
    inspoPanStart = {
      x: only.x,
      y: only.y,
      ox: inspoZoom.x,
      oy: inspoZoom.y,
    };
  }
}

inspoViewerStage.addEventListener("pointerup", endInspoPointer);
inspoViewerStage.addEventListener("pointercancel", endInspoPointer);
inspoViewerStage.addEventListener(
  "wheel",
  (e) => {
    if (inspoViewer.hidden) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    const next = Math.min(5, Math.max(1, inspoZoom.scale * delta));
    if (next === 1) {
      resetInspoZoom();
      return;
    }
    inspoZoom = { ...inspoZoom, scale: next };
    applyInspoZoom();
  },
  { passive: false }
);

function loadPending() {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return {
      trash: new Set((data.trash || []).map(String)),
      restore: new Set((data.restore || []).map(String)),
      purge: new Set((data.purge || []).map(String)),
    };
  } catch {
    return { trash: new Set(), restore: new Set(), purge: new Set() };
  }
}

function savePending(pending) {
  localStorage.setItem(
    PENDING_KEY,
    JSON.stringify({
      trash: [...pending.trash],
      restore: [...pending.restore],
      purge: [...pending.purge],
    })
  );
}

let pending = loadPending();
let flushing = false;

function queuePending(kind, id) {
  const key = String(id);
  if (kind === "trash") {
    pending.trash.add(key);
    pending.restore.delete(key);
    pending.purge.delete(key);
  } else if (kind === "restore") {
    pending.restore.add(key);
    pending.trash.delete(key);
    pending.purge.delete(key);
  } else if (kind === "purge") {
    pending.purge.add(key);
    pending.trash.delete(key);
    pending.restore.delete(key);
  }
  savePending(pending);
}

function clearPending(kind, id) {
  pending[kind].delete(String(id));
  savePending(pending);
}

/** Apply queued local deletes so refresh still looks correct offline. */
function applyPendingToProducts() {
  if (pending.purge.size) {
    products = products.filter((p) => !pending.purge.has(String(p.id)));
  }
  if (pending.trash.size || pending.restore.size) {
    products = products.map((p) => {
      const key = String(p.id);
      if (pending.trash.has(key)) {
        return {
          ...p,
          trashed: true,
          trashedAt: p.trashedAt || new Date().toISOString(),
        };
      }
      if (pending.restore.has(key)) {
        const { trashed, trashedAt, ...rest } = p;
        return rest;
      }
      return p;
    });
  }
}

async function flushPending() {
  if (flushing) return;
  flushing = true;
  const snap = products;
  try {
    for (const id of [...pending.trash]) {
      try {
        await trashProductById(id, snap);
        clearPending("trash", id);
      } catch (err) {
        console.error("pending trash", id, err);
      }
    }
    for (const id of [...pending.restore]) {
      try {
        await restoreProductById(id, snap);
        clearPending("restore", id);
      } catch (err) {
        console.error("pending restore", id, err);
      }
    }
    for (const id of [...pending.purge]) {
      try {
        await purgeProductById(id, snap);
        clearPending("purge", id);
      } catch (err) {
        console.error("pending purge", id, err);
      }
    }
  } finally {
    flushing = false;
  }
}

function patchProductLocally(id, patch) {
  const key = String(id);
  products = products.map((p) =>
    String(p.id) === key ? { ...p, ...patch } : p
  );
}

function removeProductLocally(id) {
  const key = String(id);
  products = products.filter((p) => String(p.id) !== key);
}

/** Instant hide — sync UI only. Network happens later in the background. */
function handleTrash(id) {
  patchProductLocally(id, {
    trashed: true,
    trashedAt: new Date().toISOString(),
  });
  queuePending("trash", id);
  if (galleryProduct && String(galleryProduct.id) === String(id)) closeGallery();
  renderGrid();
  showToast("In Papierkorb");
  void flushPending();
}

function handleRestore(id) {
  const key = String(id);
  products = products.map((p) => {
    if (String(p.id) !== key) return p;
    const { trashed, trashedAt, ...rest } = p;
    return rest;
  });
  queuePending("restore", id);
  if (galleryProduct && String(galleryProduct.id) === key) {
    galleryProduct = products.find((p) => String(p.id) === key) || null;
    if (galleryProduct) syncGalleryTrash();
    else closeGallery();
  }
  renderGrid();
  showToast("Wiederhergestellt");
  void flushPending();
}

function handlePurge(id) {
  if (!confirm("Endgültig löschen? Das kann nicht rückgängig gemacht werden.")) {
    return;
  }
  removeProductLocally(id);
  favorites.delete(String(id));
  saveFavorites();
  queuePending("purge", id);
  if (galleryProduct && String(galleryProduct.id) === String(id)) closeGallery();
  renderGrid();
  showToast("Endgültig gelöscht");
  void flushPending();
}

function openNoteModal(p) {
  noteProductId = p.id;
  noteItem.textContent = `${p.store || "STORE"} — ${p.title || "Item"}`;
  noteText.value = productNote(p);
  noteModal.hidden = false;
  document.body.style.overflow = "hidden";
  noteText.focus();
}

function closeNoteModal() {
  noteModal.hidden = true;
  noteProductId = null;
  if (gallery.hidden) document.body.style.overflow = "";
}

async function saveNote(nextNote) {
  if (busy || noteProductId == null) return;
  busy = true;
  const id = noteProductId;
  try {
    const result = await setNoteById(id, nextNote, products);
    const cleaned = String(nextNote || "").trim();
    if (Array.isArray(result.products)) {
      products = result.products;
    } else if (cleaned) {
      patchProductLocally(id, {
        note: cleaned,
        noteAt: new Date().toISOString(),
      });
    } else {
      const key = String(id);
      products = products.map((p) => {
        if (String(p.id) !== key) return p;
        const { note, noteAt, ...rest } = p;
        return rest;
      });
    }
    if (galleryProduct && String(galleryProduct.id) === String(id)) {
      galleryProduct =
        products.find((p) => String(p.id) === String(id)) || galleryProduct;
    }
    closeNoteModal();
    renderGrid();
    showToast(cleaned ? "Notiz gespeichert" : "Notiz gelöscht");
    void flushPending();
  } catch (err) {
    console.error(err);
    showToast("Notiz speichern fehlgeschlagen");
  } finally {
    busy = false;
  }
}

tabAll.addEventListener("click", () => setView("all"));
tabFav.addEventListener("click", () => setView("favorites"));
tabInspo.addEventListener("click", () => setView("inspo"));
tabInspoAdd.addEventListener("click", () => setView("inspo-add"));
tabTrash.addEventListener("click", () => setView("trash"));

sortSelect.addEventListener("change", () => {
  sortBy = sortSelect.value || "date-desc";
  renderGrid();
});

storeFilter.addEventListener("change", () => {
  storeBy = storeFilter.value || "";
  renderGrid();
});

inspoDrop.addEventListener("click", () => inspoFile.click());

inspoFile.addEventListener("change", async () => {
  const files = [...(inspoFile.files || [])];
  inspoFile.value = "";
  if (!files.length) return;
  await ingestInspoBlobs(files);
});

["dragenter", "dragover"].forEach((type) => {
  inspoDrop.addEventListener(type, (e) => {
    e.preventDefault();
    inspoDrop.classList.add("is-drag");
  });
});
["dragleave", "drop"].forEach((type) => {
  inspoDrop.addEventListener(type, (e) => {
    e.preventDefault();
    inspoDrop.classList.remove("is-drag");
  });
});
inspoDrop.addEventListener("drop", async (e) => {
  const files = [...(e.dataTransfer?.files || [])];
  if (!files.length) return;
  await ingestInspoBlobs(files);
});

document.addEventListener("paste", (e) => {
  if (view !== "inspo" && view !== "inspo-add") return;
  if (!noteModal.hidden) return;
  const items = [...(e.clipboardData?.items || [])];
  const blobs = items
    .filter((it) => it.type.startsWith("image/"))
    .map((it) => it.getAsFile())
    .filter(Boolean);
  if (!blobs.length) return;
  e.preventDefault();
  ingestInspoBlobs(blobs);
});

galleryFav.addEventListener("click", () => {
  if (!galleryProduct || isTrashed(galleryProduct)) return;
  toggleFavorite(galleryProduct.id);
  syncGalleryFav();
  updateCounts();
  renderGrid();
});

galleryTrash.addEventListener("click", () => {
  if (!galleryProduct) return;
  if (isTrashed(galleryProduct)) {
    handleRestore(galleryProduct.id);
  } else {
    handleTrash(galleryProduct.id);
  }
});

galleryPurge.addEventListener("click", () => {
  if (!galleryProduct || !isTrashed(galleryProduct)) return;
  handlePurge(galleryProduct.id);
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

noteClose.addEventListener("click", closeNoteModal);
noteModal.addEventListener("click", (e) => {
  if (e.target === noteModal) closeNoteModal();
});
noteSave.addEventListener("click", () => saveNote(noteText.value));
noteClear.addEventListener("click", () => saveNote(""));

document.addEventListener("keydown", (e) => {
  if (!noteModal.hidden) {
    if (e.key === "Escape") closeNoteModal();
    return;
  }
  if (!inspoViewer.hidden) {
    if (e.key === "Escape") closeInspoViewer();
    return;
  }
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
    await Promise.all([refreshProducts(), refreshInspo()]);
    applyPendingToProducts();
  } catch (err) {
    console.error(err);
    statusEl.hidden = false;
    statusEl.textContent = "Konnte Picks nicht laden.";
    showToast("Laden fehlgeschlagen");
  }

  const hash = (location.hash || "").replace("#", "");
  if (hash === "favorites" || hash === "fav") setView("favorites");
  else if (hash === "trash" || hash === "papierkorb") setView("trash");
  else if (hash === "inspo") setView("inspo");
  else if (hash === "inspo-add" || hash === "add-inspo") setView("inspo-add");
  else setView("all");

  // Finish any deletes that were hidden instantly but not synced yet.
  void flushPending();
}

// refresh when you come back after hearting
window.addEventListener("focus", () => {
  init();
});

window.addEventListener("online", () => {
  void flushPending();
});

init();
