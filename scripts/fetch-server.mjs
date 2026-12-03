#!/usr/bin/env node
/**
 * Local helper:
 *   npm run fetch
 *
 * GET  /health
 * GET  /products
 * GET  /fetch?url=...
 * POST /save    { url, store, title, price, images }
 * POST /trash   { id }
 * POST /restore { id }
 * POST /purge   { id }
 * POST /note    { id, note }
 * GET  /inspo
 * POST /inspo   { dataUrl, note? }
 * DELETE /inspo { id }
 */
import http from "node:http";
import { chromium } from "playwright";
import { extractProduct } from "./extract.mjs";
import {
  readProducts,
  saveProduct,
  trashProduct,
  restoreProduct,
  purgeProduct,
  setProductNote,
} from "./products-store.mjs";
import {
  readInspo,
  saveInspoItem,
  deleteInspoItem,
} from "./inspo-store.mjs";
import { syncGitHub } from "./sync-github.mjs";

async function afterWrite(result) {
  // Ensure push finishes (or logs failure) so live site can catch up.
  await syncGitHub(["products.json"]);
  return result;
}

const PORT = 8767;

let browser;
async function getBrowser() {
  if (browser) return browser;
  const headed = process.env.HEADED === "1";
  try {
    browser = await chromium.launch({
      headless: !headed,
      channel: process.env.CHROME === "1" ? "chrome" : undefined,
    });
  } catch {
    browser = await chromium.launch({ headless: !headed });
  }
  return browser;
}

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(json);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    send(res, 204, {});
    return;
  }

  const u = new URL(req.url, `http://127.0.0.1:${PORT}`);

  if (u.pathname === "/health") {
    send(res, 200, { ok: true });
    return;
  }

  if (u.pathname === "/products" && req.method === "GET") {
    send(res, 200, { products: readProducts() });
    return;
  }

  if (u.pathname === "/save" && req.method === "POST") {
    try {
      const body = await readBody(req);
      const item = saveProduct(body);
      await afterWrite();
      send(res, 200, {
        ok: true,
        item,
        count: readProducts().length,
        synced: true,
      });
    } catch (err) {
      send(res, 400, { error: String(err.message || err) });
    }
    return;
  }

  if (u.pathname === "/trash" && req.method === "POST") {
    try {
      const body = await readBody(req);
      const item = trashProduct(body.id);
      await afterWrite();
      send(res, 200, { ok: true, item, synced: true });
    } catch (err) {
      send(res, 400, { error: String(err.message || err) });
    }
    return;
  }

  if (u.pathname === "/restore" && req.method === "POST") {
    try {
      const body = await readBody(req);
      const item = restoreProduct(body.id);
      await afterWrite();
      send(res, 200, { ok: true, item, synced: true });
    } catch (err) {
      send(res, 400, { error: String(err.message || err) });
    }
    return;
  }

  if (u.pathname === "/purge" && req.method === "POST") {
    try {
      const body = await readBody(req);
      const result = purgeProduct(body.id);
      await afterWrite();
      send(res, 200, { ...result, synced: true });
    } catch (err) {
      send(res, 400, { error: String(err.message || err) });
    }
    return;
  }

  if (u.pathname === "/note" && req.method === "POST") {
    try {
      const body = await readBody(req);
      const item = setProductNote(body.id, body.note);
      await afterWrite();
      send(res, 200, { ok: true, item, synced: true });
    } catch (err) {
      send(res, 400, { error: String(err.message || err) });
    }
    return;
  }

  if (u.pathname === "/sync" && req.method === "POST") {
    try {
      await syncGitHub(["products.json", "inspo.json", "inspo"]);
      send(res, 200, { ok: true, synced: true });
    } catch (err) {
      send(res, 500, { error: String(err.message || err) });
    }
    return;
  }

  if (u.pathname === "/inspo" && req.method === "GET") {
    send(res, 200, { items: readInspo() });
    return;
  }

  if (u.pathname === "/inspo" && req.method === "POST") {
    try {
      const body = await readBody(req);
      const item = saveInspoItem(body);
      send(res, 200, { ok: true, item, count: readInspo().length });
    } catch (err) {
      send(res, 400, { error: String(err.message || err) });
    }
    return;
  }

  if (u.pathname === "/inspo" && req.method === "DELETE") {
    try {
      const body = await readBody(req);
      const result = deleteInspoItem(body.id);
      send(res, 200, result);
    } catch (err) {
      send(res, 400, { error: String(err.message || err) });
    }
    return;
  }

  if (u.pathname === "/fetch") {
    const target = u.searchParams.get("url");
    if (!target) {
      send(res, 400, { error: "Missing url" });
      return;
    }
    if (!/^https?:\/\//i.test(target)) {
      send(res, 400, { error: "Invalid url — paste a normal https link" });
      return;
    }
    try {
      const b = await getBrowser();
      const page = await b.newPage({
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        locale: "de-DE",
      });
      try {
        const product = await extractProduct(page, target);
        send(res, 200, product);
      } finally {
        await page.close();
      }
    } catch (err) {
      console.error(err);
      send(res, 500, { error: String(err.message || err) });
    }
    return;
  }

  send(res, 404, { error: "Not found" });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Helper on http://127.0.0.1:${PORT}`);
  console.log(`Shop:    http://127.0.0.1:8766/`);
  console.log(`Keep this open while using the heart extension.`);
});

process.on("SIGINT", async () => {
  if (browser) await browser.close();
  process.exit(0);
});
