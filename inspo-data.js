const HELPER = "http://127.0.0.1:8767";
const LOCAL_KEY = "neles-shop-inspo-v1";
const DELETED_KEY = "neles-shop-inspo-deleted-v1";

function readLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

function writeLocal(items) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify({ items }));
}

function readDeleted() {
  try {
    const raw = localStorage.getItem(DELETED_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

function writeDeleted(set) {
  localStorage.setItem(DELETED_KEY, JSON.stringify([...set]));
}

function markDeleted(id) {
  const set = readDeleted();
  set.add(String(id));
  writeDeleted(set);
}

function newId() {
  return `i_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function readHelper() {
  try {
    const res = await fetch(`${HELPER}/inspo`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.items) ? data.items : null;
  } catch {
    return null;
  }
}

async function readFile() {
  try {
    const res = await fetch("./inspo.json", { cache: "no-store" });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

function mergeInspo(...lists) {
  const map = new Map();
  // later lists win (local dataUrls beat empty remote file paths)
  for (const list of lists) {
    for (const item of list || []) {
      if (!item?.id) continue;
      map.set(String(item.id), item);
    }
  }
  return [...map.values()].sort((a, b) =>
    String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
  );
}

export async function loadInspo() {
  const helper = (await readHelper()) || [];
  const file = await readFile();
  const local = readLocal();
  const deleted = readDeleted();
  // Merge so pasted local shots still show even if helper/file is empty/stale.
  return mergeInspo(file, helper, local).filter(
    (item) => !deleted.has(String(item.id))
  );
}

/** Always keep a local copy so the board can show items without the helper. */
export function rememberLocalInspo(item, items) {
  if (!item) return items || readLocal();
  const deleted = readDeleted();
  if (deleted.delete(String(item.id))) writeDeleted(deleted);
  const next = [item, ...(items || readLocal()).filter((x) => x.id !== item.id)];
  writeLocal(next);
  return next;
}

/**
 * Resize/compress a pasted File or Blob to a JPEG data URL.
 */
export function blobToInspoDataUrl(blob, maxSide = 1600, quality = 0.84) {
  return new Promise((resolve, reject) => {
    if (!blob || !String(blob.type || "").startsWith("image/")) {
      reject(new Error("no image"));
      return;
    }
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image load failed"));
    };
    img.src = url;
  });
}

export async function addInspoItem(dataUrl, note = "") {
  const cleaned = String(note || "").trim();
  // Always keep a displayable local copy (data URL) so the board never goes blank.
  const localItem = {
    id: newId(),
    src: dataUrl,
    createdAt: new Date().toISOString(),
  };
  if (cleaned) localItem.note = cleaned;

  try {
    const res = await fetch(`${HELPER}/inspo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dataUrl, note }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.item) {
      // Prefer helper id/path, but keep dataUrl fallback for display.
      const item = {
        ...data.item,
        src: data.item.src || dataUrl,
        preview: dataUrl,
      };
      const items = rememberLocalInspo(item);
      return { via: "helper", item, items };
    }
  } catch {
    // fall through to local-only
  }

  const items = rememberLocalInspo(localItem);
  return { via: "local", item: localItem, items };
}

export async function deleteInspoItem(id, items) {
  markDeleted(id);
  const next = (items || readLocal()).filter((x) => String(x.id) !== String(id));
  writeLocal(next);

  try {
    const res = await fetch(`${HELPER}/inspo`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) return { via: "helper", items: next };
  } catch {
    // local already updated
  }

  return { via: "local", items: next };
}

export function inspoSrc(item) {
  const preview = String(item?.preview || "");
  if (preview.startsWith("data:")) return preview;
  const src = String(item?.src || "");
  if (!src) return "";
  if (src.startsWith("data:") || /^https?:\/\//i.test(src)) return src;
  return `./${src.replace(/^\.\//, "")}`;
}
