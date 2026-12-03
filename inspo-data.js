const HELPER = "http://127.0.0.1:8767";
const LOCAL_KEY = "neles-shop-inspo-v1";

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

export async function loadInspo() {
  const helper = await readHelper();
  if (helper) return helper;
  const file = await readFile();
  if (file.length) return file;
  return readLocal();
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
  try {
    const res = await fetch(`${HELPER}/inspo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dataUrl, note }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.item) {
      return { via: "helper", item: data.item, items: null };
    }
  } catch {
    // fall through to local
  }

  const item = {
    id: newId(),
    src: dataUrl,
    createdAt: new Date().toISOString(),
  };
  const cleaned = String(note || "").trim();
  if (cleaned) item.note = cleaned;
  const items = [item, ...readLocal()];
  writeLocal(items);
  return { via: "local", item, items };
}

export async function deleteInspoItem(id, items) {
  try {
    const res = await fetch(`${HELPER}/inspo`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) return { via: "helper", items: null };
  } catch {
    // fall through
  }

  const next = (items || readLocal()).filter((x) => String(x.id) !== String(id));
  writeLocal(next);
  return { via: "local", items: next };
}

export function inspoSrc(item) {
  const src = String(item?.src || "");
  if (!src) return "";
  if (src.startsWith("data:") || /^https?:\/\//i.test(src)) return src;
  return `./${src.replace(/^\.\//, "")}`;
}
