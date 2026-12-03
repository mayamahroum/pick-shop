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
const tabTrash = document.getElementById("tab-trash");
const sortSelect = document.getElementById("sort-select");
const storeFilter = document.getElementById("store-filter");
const shopFilters = document.getElementById("shop-filters");
const viewBrowse = document.getElementById("view-browse");
const viewInspo = document.getElementById("view-inspo");
const inspoStage = document.getElementById("inspo-stage");
const inspoTrack = document.getElementById("inspo-track");
const inspoEmpty = document.getElementById("inspo-empty");
const inspoAdd = document.getElementById("inspo-add");
const inspoDelete = document.getElementById("inspo-delete");
const inspoFile = document.getElementById("inspo-file");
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
let view = "all"; // all | favorites | trash | inspo
let sortBy = "date-desc";
let storeBy = "";
let galleryProduct = null;
let galleryPos = 0;
let touchX = null;
let busy = false;
let noteProductId = null;
let inspoPos = 0;
let inspoDragX = null;
let inspoDragDX = 0;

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
  tabTrash.classList.toggle("is-on", next === "trash");

  const inspoMode = next === "inspo";
  shopFilters.hidden = inspoMode;
  viewBrowse.hidden = inspoMode;
  viewInspo.hidden = !inspoMode;

  if (inspoMode) {
    renderInspo();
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

function paintInspo(offsetPx = 0) {
  const n = inspoItems.length;
  if (!n) {
    inspoTrack.style.transform = "translateX(0)";
    return;
  }
  inspoPos = ((inspoPos % n) + n) % n;
  const base = -inspoPos * 100;
  if (offsetPx) {
    const w = inspoStage.clientWidth || 1;
    const pct = (offsetPx / w) * 100;
    inspoTrack.style.transform = `translateX(calc(${base}% + ${pct}%))`;
  } else {
    inspoTrack.style.transform = `translateX(${base}%)`;
  }
  inspoDelete.hidden = false;
}

function renderInspo() {
  updateCounts();
  countEl.textContent = `${inspoItems.length} Screens`;
  inspoTrack.innerHTML = "";

  const empty = !inspoItems.length;
  inspoEmpty.hidden = !empty;
  inspoDelete.hidden = empty;

  if (empty) {
    inspoPos = 0;
    paintInspo();
    return;
  }

  if (inspoPos >= inspoItems.length) inspoPos = inspoItems.length - 1;
  if (inspoPos < 0) inspoPos = 0;

  for (const item of inspoItems) {
    const slide = document.createElement("div");
    slide.className = "inspo-slide";
    const img = document.createElement("img");
    img.src = inspoSrc(item);
    img.alt = "";
    img.draggable = false;
    slide.appendChild(img);
    inspoTrack.appendChild(slide);
  }

  paintInspo();
}

function endInspoDrag() {
  if (inspoDragX == null) return;
  const dx = inspoDragDX;
  inspoDragX = null;
  inspoDragDX = 0;
  inspoTrack.classList.remove("is-dragging");
  if (Math.abs(dx) > 50) {
    inspoPos += dx < 0 ? 1 : -1;
  }
  paintInspo();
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
    inspoPos = 0;
    showToast(images.length > 1 ? "Screenshots hinzugefügt" : "Screenshot hinzugefügt");
    if (view === "inspo") renderInspo();
  } catch (err) {
    console.error(err);
    showToast("Paste fehlgeschlagen");
  } finally {
    busy = false;
  }
}

async function handleInspoDelete() {
  const item = inspoItems[inspoPos];
  if (!item || busy) return;
  busy = true;
  try {
    const result = await deleteInspoItem(item.id, inspoItems);
    await refreshInspo(result.items);
    if (inspoPos >= inspoItems.length) {
      inspoPos = Math.max(0, inspoItems.length - 1);
    }
    showToast("Entfernt");
    if (view === "inspo") renderInspo();
  } catch (err) {
    console.error(err);
    showToast("Löschen fehlgeschlagen");
  } finally {
    busy = false;
  }
}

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
tabTrash.addEventListener("click", () => setView("trash"));

sortSelect.addEventListener("change", () => {
  sortBy = sortSelect.value || "date-desc";
  renderGrid();
});

storeFilter.addEventListener("change", () => {
  storeBy = storeFilter.value || "";
  renderGrid();
});

inspoAdd.addEventListener("click", () => inspoFile.click());
inspoDelete.addEventListener("click", () => handleInspoDelete());

inspoFile.addEventListener("change", async () => {
  const files = [...(inspoFile.files || [])];
  inspoFile.value = "";
  if (!files.length) return;
  await ingestInspoBlobs(files);
});

inspoStage.addEventListener(
  "touchstart",
  (e) => {
    if (!inspoItems.length) return;
    inspoDragX = e.changedTouches[0].clientX;
    inspoDragDX = 0;
    inspoTrack.classList.add("is-dragging");
  },
  { passive: true }
);

inspoStage.addEventListener(
  "touchmove",
  (e) => {
    if (inspoDragX == null) return;
    inspoDragDX = e.changedTouches[0].clientX - inspoDragX;
    paintInspo(inspoDragDX);
  },
  { passive: true }
);

inspoStage.addEventListener(
  "touchend",
  () => {
    endInspoDrag();
  },
  { passive: true }
);

inspoStage.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "touch") return;
  if (!inspoItems.length) return;
  inspoDragX = e.clientX;
  inspoDragDX = 0;
  inspoTrack.classList.add("is-dragging");
  inspoStage.setPointerCapture(e.pointerId);
});

inspoStage.addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch") return;
  if (inspoDragX == null) return;
  inspoDragDX = e.clientX - inspoDragX;
  paintInspo(inspoDragDX);
});

inspoStage.addEventListener("pointerup", (e) => {
  if (e.pointerType === "touch") return;
  endInspoDrag();
});

inspoStage.addEventListener("pointercancel", (e) => {
  if (e.pointerType === "touch") return;
  endInspoDrag();
});

document.addEventListener("paste", (e) => {
  if (view !== "inspo") return;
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
  if (view === "inspo" && inspoItems.length) {
    if (e.key === "ArrowLeft") {
      inspoPos -= 1;
      paintInspo();
      return;
    }
    if (e.key === "ArrowRight") {
      inspoPos += 1;
      paintInspo();
      return;
    }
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
