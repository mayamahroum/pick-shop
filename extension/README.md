# Neles shop — Chrome heart

Project path: `~/Documents/Nele/neles-shop`

## Both local + live site (default)

Keep the helper running. Hearts write `products.json` and **auto-push to GitHub**, so:

- local shop (`npm run shop`) updates immediately  
- https://mayamahroum.github.io/pick-shop/ updates after Pages rebuild (~1 min)

1. Terminal: `npm run fetch` (keep open)
2. Terminal: `npm run shop` → http://127.0.0.1:8766/
3. Chrome → `chrome://extensions` → Developer mode → **Load unpacked** → this folder
4. Heart a product → badge **♥**

## Optional: JSONBin (instant cloud)

1. Create a bin at [jsonbin.io](https://jsonbin.io) with `{ "products": [] }` (public read)
2. Put Bin ID in `../config.js` and Bin ID + Master Key in `background.js` → `CONFIG`
3. Reload the extension — hearts go to JSONBin (and still mirror to helper when it’s up)

Badge **♥** = saved. Badge **!** = no images / helper not running / config missing.

If `npm run fetch` says port 8767 in use: `lsof -ti:8767 | xargs kill -9` then run it again.
