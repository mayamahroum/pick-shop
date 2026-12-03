/**
 * Drag the generated link from the Add tab to your bookmarks bar.
 * On a product page, click it → copies gallery JSON → Paste grab in Neles shop.
 */
export function buildBookmarklet() {
  const code = `(() => {
  const storeFromHost = (host) => {
    host = host.replace(/^www\\./, "").toLowerCase();
    if (host.includes("weekday")) return "WEEKDAY";
    if (host.includes("bershka")) return "BERSHKA";
    if (host.includes("stradivarius")) return "STRADIVARIUS";
    if (host.includes("pullandbear")) return "PULL&BEAR";
    if (host.includes("urbanoutfitters")) return "URBAN OUTFITTERS";
    return host.split(".")[0].toUpperCase();
  };
  const upgrade = (u) => {
    try {
      const x = new URL(u);
      if (x.hostname.includes("weekday") || x.hostname.includes("hmgroup")) {
        x.searchParams.set("imwidth", "1600");
      }
      return x.toString();
    } catch { return u; }
  };
  const isProduct = (u) => {
    u = (u || "").toLowerCase();
    if (!/^https?:/.test(u)) return false;
    if (/logo|favicon|sprite|icon|wordmark|svg(\\?|$)/.test(u)) return false;
    if (u.includes("media.weekday.com") || u.includes("hmgroup.com")) {
      return /\\/assets\\/\\d{3}\\/[a-f0-9]{2}\\/[a-f0-9]{2}\\/[a-f0-9]{16,}.*(?:_xxl|_xl)/.test(u);
    }
    if (/static\\.(bershka|stradivarius|pullandbear)\\.net/.test(u)) {
      return /\\/(?:photos2|assets\\/public)\\//.test(u) && /\\.jpe?g(\\?|$)/.test(u);
    }
    if (u.includes("urbndata.com")) return /\\/is\\/image\\/urbanoutfitters\\//.test(u);
    return /\\.(jpe?g|webp)(\\?|$)/.test(u);
  };
  const collect = (root) => {
    const out = [];
    for (const img of root.querySelectorAll("img")) {
      const alts = (img.getAttribute("alt") || "").trim();
      const cands = [img.currentSrc, img.src];
      const ss = img.getAttribute("srcset") || "";
      for (const part of ss.split(",")) cands.push(part.trim().split(/\\s+/)[0]);
      for (const c of cands) {
        if (isProduct(c)) out.push({ url: upgrade(c), alt: alts });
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
    const base = item.alt.replace(/\\s*-\\s*\\d+\\s*$/, "").trim();
    const key = base.length >= 6 ? base : "__x__";
    if (!groups.has(key)) groups.set(key, []);
    const idx = (item.alt.match(/\\s-\\s(\\d+)\\s*$/) || [])[1];
    groups.get(key).push({ url: item.url, index: idx != null ? +idx : null, alt: base });
  }
  let bestKey = "__x__", bestN = -1;
  for (const [k, list] of groups) {
    if (k === "__x__") continue;
    const n = new Set(list.map((i) => i.url.split("?")[0])).size;
    if (n > bestN) { bestN = n; bestKey = k; }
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

  let title = bestKey !== "__x__" ? bestKey : (document.querySelector("h1")?.textContent || "").trim();
  let price = "";
  const body = document.body.innerText.slice(0, 10000);
  const pm = body.match(/(\\d+[.,]\\d{2})\\s*€/) || body.match(/€\\s*(\\d+[.,]\\d{2})/);
  if (pm) price = pm[1].replace(",", ".") + " EUR";

  const product = {
    url: location.href.split("?")[0],
    store: storeFromHost(location.hostname),
    title,
    price,
    images,
  };
  const text = JSON.stringify(product);
  const done = () => {
    alert(images.length
      ? ("Neles: " + images.length + " images copied.\\nOpen the shop Add tab → Paste grab")
      : "Neles: no gallery images found on this page.");
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => {
      prompt("Copy this JSON", text);
      done();
    });
  } else {
    prompt("Copy this JSON", text);
    done();
  }
})();`;

  return `javascript:${encodeURIComponent(code)}`;
}
