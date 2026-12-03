# Pick shop

A private little browse-only shop you can share. White Weekday-style grid, swipeable gallery, tap through to the real store.

- **Shop:** `/` (or `index.html`)
- **Add picks:** `/add.html` (password in `config.js`)

## Quick start

```bash
cd pick-shop
python3 -m http.server 8765
# open http://localhost:8765
# add page: http://localhost:8765/add.html  (password: picks)
```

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
