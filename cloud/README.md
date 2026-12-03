# Neles shop — free cloud API

**Live:** https://neles-shop-api.nelesmaya.workers.dev  
**Cost:** $0 (Cloudflare Workers + KV free tier)

No JSONBin needed — products live in Cloudflare KV.

## Useful commands

```bash
cd cloud
npx wrangler deploy          # redeploy worker
npx wrangler kv key list --namespace-id=8013970d055e49f6bf6bf3ff8766f9ad --remote
```

Seed / replace all products from local `products.json`:

```bash
curl -X PUT https://neles-shop-api.nelesmaya.workers.dev/products \
  -H 'Content-Type: application/json' \
  --data-binary @<(node -e "console.log(JSON.stringify(require('../products.json')))")
```

## Wired into

- `../config.js` → `apiBase`
- `../extension/background.js` → `CONFIG.apiBase`
