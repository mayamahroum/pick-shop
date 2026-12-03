/**
 * Free Cloudflare Worker API for Neles shop.
 * Storage: Workers KV (no JSONBin needed).
 *
 * Routes:
 *   GET  /health
 *   GET  /products
 *   POST /save    { url, store, title, price, images }
 *   POST /trash   { id }
 *   POST /restore { id }
 *   POST /purge   { id }
 *   POST /note    { id, note }
 *   PUT  /products  { products }   (seed / replace)
 */

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}

function newId() {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function readProducts(env) {
  const raw = await env.PRODUCTS.get("products");
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : Array.isArray(data.products) ? data.products : [];
  } catch {
    return [];
  }
}

async function writeProducts(env, products) {
  await env.PRODUCTS.put("products", JSON.stringify(products));
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    if (!env.PRODUCTS) {
      return json({ error: "KV binding PRODUCTS missing" }, 500);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    try {
      if (path === "/health" && request.method === "GET") {
        return json({ ok: true, cloud: true, store: "kv" });
      }

      if (path === "/products" && request.method === "GET") {
        return json({ products: await readProducts(env) });
      }

      if (path === "/products" && request.method === "PUT") {
        const body = await request.json().catch(() => ({}));
        const products = Array.isArray(body.products) ? body.products : [];
        await writeProducts(env, products);
        return json({ ok: true, count: products.length, via: "cloud" });
      }

      if (request.method !== "POST") {
        return json({ error: "Not found" }, 404);
      }

      const body = await request.json().catch(() => ({}));
      let products = await readProducts(env);

      if (path === "/save") {
        const itemUrl = String(body.url || "").trim();
        const store = String(body.store || "").trim();
        const title = String(body.title || store || "Item").trim();
        const price = String(body.price || "").trim() || "—";
        const images = Array.isArray(body.images)
          ? body.images.map(String).filter(Boolean)
          : [];
        if (!itemUrl) return json({ error: "url required" }, 400);
        if (!store) return json({ error: "store required" }, 400);
        if (!images.length) return json({ error: "images required" }, 400);

        const item = {
          id: newId(),
          url: itemUrl,
          store,
          title,
          price,
          images,
          createdAt: new Date().toISOString(),
        };
        products = [item, ...products.filter((p) => p.url !== itemUrl)];
        await writeProducts(env, products);
        return json({ ok: true, item, count: products.length, via: "cloud" });
      }

      if (path === "/trash") {
        const i = products.findIndex((p) => String(p.id) === String(body.id));
        if (i < 0) return json({ error: "not found" }, 400);
        products[i] = {
          ...products[i],
          trashed: true,
          trashedAt: new Date().toISOString(),
        };
        await writeProducts(env, products);
        return json({ ok: true, item: products[i], via: "cloud" });
      }

      if (path === "/restore") {
        const i = products.findIndex((p) => String(p.id) === String(body.id));
        if (i < 0) return json({ error: "not found" }, 400);
        const { trashed, trashedAt, ...rest } = products[i];
        products[i] = rest;
        await writeProducts(env, products);
        return json({ ok: true, item: products[i], via: "cloud" });
      }

      if (path === "/purge") {
        const next = products.filter((p) => String(p.id) !== String(body.id));
        if (next.length === products.length) {
          return json({ error: "not found" }, 400);
        }
        await writeProducts(env, next);
        return json({ ok: true, count: next.length, via: "cloud" });
      }

      if (path === "/note") {
        const i = products.findIndex((p) => String(p.id) === String(body.id));
        if (i < 0) return json({ error: "not found" }, 400);
        const cleaned = String(body.note || "").trim();
        if (cleaned) {
          products[i] = {
            ...products[i],
            note: cleaned,
            noteAt: new Date().toISOString(),
          };
        } else {
          const { note, noteAt, ...rest } = products[i];
          products[i] = rest;
        }
        await writeProducts(env, products);
        return json({ ok: true, item: products[i], via: "cloud" });
      }

      return json({ error: "Not found" }, 404);
    } catch (err) {
      return json({ error: String(err.message || err) }, 500);
    }
  },
};
