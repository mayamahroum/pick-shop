# Neles shop — free cloud API

**Cost: $0** on free tiers (JSONBin + Cloudflare Workers).

This Worker is a tiny backend so the live GitHub Pages shop can save/delete/note
without putting your JSONBin Master Key in public JavaScript.

## 1) JSONBin (free)

1. Sign up at https://jsonbin.io (free)
2. Create a bin with body:

```json
{ "products": [] }
```

3. Access Control → enable **public read**
4. Copy **Bin ID** and **Master Key (X-Master-Key)**

Optional seed from your Mac (after step 1):

```bash
JSONBIN_BIN_ID=yourBinId JSONBIN_API_KEY=yourMasterKey node cloud/seed-jsonbin.mjs
```

## 2) Cloudflare Worker (free)

```bash
cd cloud
npx wrangler login
npx wrangler secret put JSONBIN_BIN_ID
# paste Bin ID
npx wrangler secret put JSONBIN_API_KEY
# paste Master Key
npx wrangler deploy
```

Wrangler prints a URL like:

`https://neles-shop-api.<you>.workers.dev`

## 3) Wire the shop + extension

In `../config.js`:

```js
apiBase: "https://neles-shop-api.<you>.workers.dev",
jsonbinBinId: "yourBinId", // optional fallback read
jsonbinApiKey: "",         // keep empty on GitHub Pages
```

In `../extension/background.js` → `CONFIG`:

```js
apiBase: "https://neles-shop-api.<you>.workers.dev",
jsonbinBinId: "",
jsonbinApiKey: "",
```

Reload the Chrome extension, commit + push `config.js`, wait for Pages.

## Result

| Action | Works on live site? |
| --- | --- |
| Browse picks | yes |
| Heart (extension) | yes |
| Trash / restore / purge / notes | yes |
| Mac helper needed | no |
