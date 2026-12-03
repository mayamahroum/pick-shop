/**
 * Runs inside the product tab. Returns { url, store, title, price, images }.
 */
export function extractFromPage() {
  const storeFromHost = (host) => {
    host = host.replace(/^www\./, "").toLowerCase();
    if (host.includes("weekday")) return "WEEKDAY";
    if (host.includes("bershka")) return "BERSHKA";
    if (host.includes("stradivarius")) return "STRADIVARIUS";
    if (host.includes("pullandbear")) return "PULL&BEAR";
    if (host.includes("urbanoutfitters")) return "URBAN OUTFITTERS";
    return host.split(".")[0].replace(/-/g, " ").toUpperCase();
  };

  const upgrade = (u) => {
    try {
      const x = new URL(u);
      if (x.hostname.includes("weekday") || x.hostname.includes("hmgroup")) {
        x.searchParams.set("imwidth", "1600");
      }
      return x.toString();
    } catch {
      return u;
    }
  };

  const isProduct = (u) => {
    u = (u || "").toLowerCase();
    if (!/^https?:/.test(u)) return false;
    if (/logo|favicon|sprite|icon|wordmark|svg(\?|$)/.test(u)) return false;
    if (u.includes("media.weekday.com") || u.includes("hmgroup.com")) {
      return /\/assets\/\d{3}\/[a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{16,}.*(?:_xxl|_xl)/.test(
        u
      );
    }
    if (/static\.(bershka|stradivarius|pullandbear)\.net/.test(u)) {
      return /\/(?:photos2|assets\/public)\//.test(u) && /\.jpe?g(\?|$)/.test(u);
    }
    if (u.includes("urbndata.com")) {
      return /\/is\/image\/urbanoutfitters\//.test(u);
    }
    return /\.(jpe?g|webp)(\?|$)/.test(u);
  };

  const collect = (root) => {
    const out = [];
    for (const img of root.querySelectorAll("img")) {
      const alt = (img.getAttribute("alt") || "").trim();
      const cands = [img.currentSrc, img.src];
      const ss = img.getAttribute("srcset") || "";
      for (const part of ss.split(",")) cands.push(part.trim().split(/\s+/)[0]);
      for (const c of cands) {
        if (isProduct(c)) out.push({ url: upgrade(c), alt });
      }
    }
    return out;
  };

  const gallery =
    document.querySelector('[data-testid="main-gallery"]') ||
    document.querySelector(".mySwiper:not(.mySwiperThumbs)") ||
    document.querySelector(".swiper-horizontal");

  let found = gallery ? collect(gallery) : [];
  if (found.length < 2) {
    const thumbs = document.querySelector(".mySwiperThumbs");
    if (thumbs) found = collect(thumbs);
  }
  if (found.length < 1) found = collect(document);

  const groups = new Map();
  for (const item of found) {
    const base = item.alt.replace(/\s*-\s*\d+\s*$/, "").trim();
    const key = base.length >= 6 ? base : "__x__";
    if (!groups.has(key)) groups.set(key, []);
    const idx = (item.alt.match(/\s-\s(\d+)\s*$/) || [])[1];
    groups.get(key).push({
      url: item.url,
      index: idx != null ? +idx : null,
      alt: base,
    });
  }

  let bestKey = "__x__";
  let bestN = -1;
  for (const [k, list] of groups) {
    if (k === "__x__") continue;
    const n = new Set(list.map((i) => i.url.split("?")[0])).size;
    if (n > bestN) {
      bestN = n;
      bestKey = k;
    }
  }

  let chosen = groups.get(bestKey) || groups.get("__x__") || [];
  chosen.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));

  const images = [];
  const seen = new Set();
  for (const i of chosen) {
    const k = i.url.split("?")[0];
    if (seen.has(k)) continue;
    seen.add(k);
    images.push(i.url);
  }

  let title =
    bestKey !== "__x__"
      ? bestKey
      : (document.querySelector("h1")?.textContent || "").trim();

  const normPrice = (raw) => {
    if (raw == null || raw === "") return "";
    const s = String(raw).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    const m =
      s.match(/(?:€|EUR)\s*(\d+[.,]\d{2})/i) ||
      s.match(/(\d+[.,]\d{2})\s*(?:€|EUR)/i) ||
      s.match(/^(\d+[.,]\d{2})$/);
    if (!m) return "";
    return `${m[1].replace(",", ".")} EUR`;
  };

  let price = "";
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(s.textContent || "null");
      const stack = Array.isArray(data) ? [...data] : [data];
      while (stack.length) {
        const n = stack.pop();
        if (!n || typeof n !== "object") continue;
        if (Array.isArray(n)) {
          stack.push(...n);
          continue;
        }
        const types = [].concat(n["@type"] || []);
        if (types.some((x) => String(x).toLowerCase() === "product") && n.offers) {
          for (const o of [].concat(n.offers)) {
            price = normPrice(o.price ?? o.lowPrice);
            if (price) break;
          }
        }
        for (const v of Object.values(n)) {
          if (v && typeof v === "object") stack.push(v);
        }
        if (price) break;
      }
    } catch {
      /* ignore */
    }
    if (price) break;
  }
  if (!price) {
    for (const el of document.querySelectorAll(
      '[data-testid*="price" i], [class*="price" i], [itemprop="price"]'
    )) {
      price = normPrice(el.getAttribute("content") || el.textContent || "");
      if (price) break;
    }
  }
  if (!price) {
    const text = (document.querySelector("main") || document.body).innerText
      .replace(/\u00a0/g, " ")
      .slice(0, 16000);
    const re = /(\d+[.,]\d{2})\s*(?:€|EUR)|(?:€|EUR)\s*(\d+[.,]\d{2})/gi;
    let m;
    while ((m = re.exec(text))) {
      const val = (m[1] || m[2] || "").replace(",", ".");
      if (parseFloat(val) >= 1 && parseFloat(val) <= 5000) {
        price = `${val} EUR`;
        break;
      }
    }
  }

  return {
    url: location.href.split("#")[0],
    store: storeFromHost(location.hostname),
    title,
    price,
    images,
  };
}
