import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  unlinkSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { syncGitHub } from "./sync-github.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const INSPO_DIR = join(root, "inspo");
const INSPO_PATH = join(root, "inspo.json");

function newId() {
  return `i_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function ensureDir() {
  if (!existsSync(INSPO_DIR)) mkdirSync(INSPO_DIR, { recursive: true });
}

export function readInspo() {
  if (!existsSync(INSPO_PATH)) return [];
  const data = JSON.parse(readFileSync(INSPO_PATH, "utf8"));
  return Array.isArray(data.items) ? data.items : [];
}

export function writeInspo(items) {
  writeFileSync(
    INSPO_PATH,
    JSON.stringify({ items }, null, 2) + "\n",
    "utf8"
  );
  return syncGitHub(["inspo.json", "inspo"]);
}

function parseDataUrl(dataUrl) {
  const m = String(dataUrl || "").match(
    /^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i
  );
  if (!m) throw new Error("image dataUrl required");
  const mime = m[1].toLowerCase().replace("image/jpg", "image/jpeg");
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  return { mime, ext, buffer: Buffer.from(m[2], "base64") };
}

/** Save a pasted/uploaded screenshot. Body: { dataUrl, note? } */
export function saveInspoItem(raw) {
  const { ext, buffer } = parseDataUrl(raw.dataUrl);
  const id = newId();
  const filename = `${id}.${ext}`;
  ensureDir();
  writeFileSync(join(INSPO_DIR, filename), buffer);

  const item = {
    id,
    src: `inspo/${filename}`,
    createdAt: new Date().toISOString(),
  };
  const note = String(raw.note || "").trim();
  if (note) item.note = note;

  const items = [item, ...readInspo()];
  writeInspo(items);
  return item;
}

export function deleteInspoItem(id) {
  const items = readInspo();
  const item = items.find((x) => String(x.id) === String(id));
  if (!item) throw new Error("not found");
  const next = items.filter((x) => String(x.id) !== String(id));
  writeInspo(next);
  if (item.src) {
    const file = join(root, item.src);
    if (existsSync(file)) {
      try {
        unlinkSync(file);
      } catch {
        // ignore missing file cleanup
      }
    }
  }
  return { ok: true, count: next.length };
}
