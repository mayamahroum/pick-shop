/**
 * Live setup (optional cloud layer on top of GitHub Pages):
 *
 * Default today: heart → local helper → products.json → auto git push
 * → local shop + https://mayamahroum.github.io/pick-shop/ both update.
 *
 * Optional JSONBin (instant phone sync without waiting for Pages):
 * 1. Create a bin at https://jsonbin.io with { "products": [] } (public read)
 * 2. Put Bin ID here (safe to commit — read-only for the public shop)
 * 3. Put Master Key ONLY in extension/config.js (do not commit a write key here)
 */
export const CONFIG = {
  shopName: "Neles shop",
  jsonbinBinId: "", // public read id, optional
  jsonbinApiKey: "", // leave empty on GitHub Pages
};
