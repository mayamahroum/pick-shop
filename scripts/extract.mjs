/**
 * Shared Playwright extraction for fashion PDPs (Weekday-first, Inditex/UO tolerant).
 */

export function storeFromUrl(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    if (host.includes("weekday")) return "WEEKDAY";
    if (host.includes("bershka")) return "BERSHKA";
    if (host.includes("stradivarius")) return "STRADIVARIUS";
    if (host.includes("pullandbear")) return "PULL&BEAR";
    if (host.includes("urbanoutfitters")) return "URBAN OUTFITTERS";
    return host.split(".")[0].replace(/-/g, " ").toUpperCase();
  } catch {
    return "";
  }
}

function upgradeWeekday(url) {
  try {
    const u = new URL(url);
    if (
      u.hostname.includes("weekday.com") ||
      u.hostname.includes("hmgroup.com")
    ) {
      u.searchParams.set("imwidth", "1600");
    }
    return u.toString();
  } catch {
    return url;
  }
}

function isProductImage(url) {
  const u = String(url || "").toLowerCase();
  if (!u.startsWith("http")) return false;
  if (/logo|favicon|sprite|icon|wordmark|svg(\?|$)/i.test(u)) return false;
  if (u.includes("media.weekday.com") || u.includes("hmgroup.com")) {
    return /\/assets\/\d{3}\/[a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{16,}.*(?:_xxl|_xl)/i.test(
      u
    );
  }
  if (
    u.includes("static.bershka.net") ||
    u.includes("static.stradivarius.net") ||
    u.includes("static.pullandbear.net")
  ) {
    return /\/(?:photos2|assets\/public)\//i.test(u) && /\.jpe?g(\?|$)/i.test(u);
  }
  if (u.includes("images.urbndata.com")) {
    return /\/is\/image\/urbanoutfitters\//i.test(u);
  }
  return /\.(jpe?g|webp)(\?|$)/i.test(u);
}

/**
 * @param {import('playwright').Page} page
 * @param {string} url
 */
export async function extractProduct(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  // let gallery hydrate
  await page.waitForTimeout(2500);

  // Cookie banners (best-effort)
  for (const label of [
    "Accept all",
    "Accept All",
    "Alle akzeptieren",
    "Alles akzeptieren",
    "Zustimmen",
    "OK",
  ]) {
    try {
      const btn = page.getByRole("button", { name: label });
      if (await btn.count()) {
        await btn.first().click({ timeout: 1500 });
        await page.waitForTimeout(500);
      }
    } catch {
      /* ignore */
    }
  }

  const data = await page.evaluate(() => {
    const out = { images: [], title: "", price: "", alts: [] };

    const pickImgs = (root) => {
      const urls = [];
      for (const img of root.querySelectorAll("img")) {
        const candidates = [];
        if (img.currentSrc) candidates.push(img.currentSrc);
        if (img.src) candidates.push(img.src);
        const srcset = img.getAttribute("srcset") || "";
        for (const part of srcset.split(",")) {
          const u = part.trim().split(/\s+/)[0];
          if (u) candidates.push(u);
        }
        const alt = (img.getAttribute("alt") || "").trim();
        for (const c of candidates) {
          urls.push({ url: c, alt });
        }
      }
      return urls;
    };

    const gallery =
      document.querySelector('[data-testid="main-gallery"]') ||
      document.querySelector(".mySwiper:not(.mySwiperThumbs)") ||
      document.querySelector(".swiper-horizontal") ||
      null;

    let found = gallery ? pickImgs(gallery) : [];
    if (found.length < 2) {
      // Weekday thumbs are same assets — still better than whole page
      const thumbs = document.querySelector(".mySwiperThumbs");
      if (thumbs) found = pickImgs(thumbs);
    }
    if (found.length < 1) found = pickImgs(document);

    out.images = found;

    const h1 = document.querySelector("h1");
    if (h1) out.title = h1.textContent.trim();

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

    // JSON-LD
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
              out.price = normPrice(o.price ?? o.lowPrice);
              if (out.price) break;
            }
          }
          for (const v of Object.values(n)) {
            if (v && typeof v === "object") stack.push(v);
          }
          if (out.price) break;
        }
      } catch {
        /* ignore */
      }
      if (out.price) break;
    }

    if (!out.price) {
      const meta =
        document.querySelector('meta[property="product:price:amount"]')?.content ||
        document.querySelector('meta[itemprop="price"]')?.content ||
        "";
      out.price = normPrice(meta);
    }

    if (!out.price) {
      for (const el of document.querySelectorAll(
        '[data-testid*="price" i], [class*="price" i], [itemprop="price"]'
      )) {
        out.price = normPrice(el.getAttribute("content") || el.textContent || "");
        if (out.price) break;
      }
    }

    if (!out.price) {
      const text = (document.querySelector("main") || document.body).innerText
        .replace(/\u00a0/g, " ")
        .slice(0, 16000);
      const re = /(\d+[.,]\d{2})\s*(?:€|EUR)|(?:€|EUR)\s*(\d+[.,]\d{2})/gi;
      let m;
      while ((m = re.exec(text))) {
        const val = (m[1] || m[2] || "").replace(",", ".");
        const num = parseFloat(val);
        if (num >= 1 && num <= 5000) {
          out.price = `${val} EUR`;
          break;
        }
      }
    }

    return out;
  });

  const brandOnly =
    /^(weekday|bershka|stradivarius|pull\s*&?\s*bear|urban\s*outfitters)$/i;

  // Keep only product CDN shots; group by alt like the paste parser
  const groups = new Map();
  for (const item of data.images) {
    const url = upgradeWeekday(item.url || "");
    if (!isProductImage(url)) continue;
    const altFull = (item.alt || "").trim();
    const base = altFull.replace(/\s*-\s*\d+\s*$/, "").trim();
    const key =
      base && base.length >= 6 && !brandOnly.test(base) ? base : "__noalt__";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({
      url,
      alt: base,
      index: (() => {
        const m = altFull.match(/\s-\s(\d+)\s*$/);
        return m ? Number(m[1]) : null;
      })(),
    });
  }

  let chosenKey = "__noalt__";
  let best = -1;
  for (const [key, list] of groups) {
    if (key === "__noalt__") continue;
    const n = new Set(list.map((i) => i.url.split("?")[0])).size;
    if (n > best) {
      best = n;
      chosenKey = key;
    }
  }

  let chosen = groups.get(chosenKey) || groups.get("__noalt__") || [];
  chosen = [...chosen].sort((a, b) => {
    if (a.index != null && b.index != null) return a.index - b.index;
    if (a.index != null) return -1;
    if (b.index != null) return 1;
    return 0;
  });

  const images = [];
  const seen = new Set();
  for (const item of chosen) {
    const key = item.url.split("?")[0];
    if (seen.has(key)) continue;
    seen.add(key);
    images.push(upgradeWeekday(item.url));
  }

  let title = chosenKey !== "__noalt__" ? chosenKey : data.title || "";
  if (brandOnly.test(title)) title = data.title || "";

  let price = (data.price || "").trim();
  const pm = price.match(/(\d+[.,]\d{2})/);
  if (pm) {
    price = `${pm[1].replace(",", ".")} EUR`;
  }

  return {
    url,
    store: storeFromUrl(url),
    title,
    price,
    images,
  };
}
