# Pick shop

A private little browse-only shop you can share. White Weekday-style grid, swipeable gallery, tap through to the real store.

- **Shop / Favoriten / + Add:** all on `/` (tabs)

## Quick start

```bash
cd pick-shop
python3 -m http.server 8765
# open http://localhost:8765
# add tab: http://localhost:8765/#add
```

## Fashion shops & images

Weekday, Bershka, Stradivarius, Pull&Bear, and Urban Outfitters **block** simple link previews (bot protection). Their photos live on CDNs (`public.assets.hmgroup.com`, `static.bershka.net`, `images.urbndata.com`, …) but the product page won’t hand them to a static site.

**Workaround:** open the product → right‑click the photo → **Copy Image Address** → paste into Image URL(s) on the + Add tab. Store name is filled from the link when possible.

## Sync to her phone (JSONBin)

GitHub Pages is static — picks won’t sync across devices until JSONBin is set:

1. Sign up at [jsonbin.io](https://jsonbin.io)
2. Create a bin with body `{ "products": [] }`
3. Set **Access Control → Enable public read**
4. Copy Bin ID + Master Key into [`config.js`](config.js)
5. Push / redeploy

Until then, the add page saves in **this browser** and can **Download products.json** for you to commit.

## Notes

- Store name + price are required before save.
- Link preview uses [Microlink](https://microlink.io) (some shops block it — paste image/price by hand).
- No checkout. Hearts are visual only.
- `add.html` password is light protection only (visible in source). Don’t reuse a real password.
