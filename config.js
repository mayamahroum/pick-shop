/**
 * Neles shop config
 *
 * Full free cloud deploy (recommended):
 * 1. Follow cloud/README.md (JSONBin + Cloudflare Worker — both free)
 * 2. Paste your Worker URL into apiBase below
 * 3. Optionally set jsonbinBinId for direct public reads
 * 4. Keep jsonbinApiKey EMPTY on GitHub Pages (secret stays in the Worker)
 * 5. Put the same apiBase into extension/background.js → CONFIG
 * 6. Commit + push this file
 *
 * Until apiBase is set, local helper (npm run fetch) + git sync still works.
 */
export const CONFIG = {
  shopName: "Neles shop",
  /** Cloudflare Worker URL (free KV-backed API) */
  apiBase: "https://neles-shop-api.nelesmaya.workers.dev",
  /** Optional public JSONBin id (unused when apiBase is set) */
  jsonbinBinId: "",
  /** Leave empty on the public site */
  jsonbinApiKey: "",
};
