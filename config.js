/**
 * Setup (one-time) for sync across phones:
 * 1. Create a free account at https://jsonbin.io
 * 2. Create an empty bin with: { "products": [] }
 * 3. Make the bin public (Access Control → Public Read)
 * 4. Paste Bin ID + Master Key below
 * 5. Push / redeploy
 *
 * Until JSONBin is set, picks save in this browser (+ Download products.json).
 */
export const CONFIG = {
  shopName: "Neles shop",
  jsonbinBinId: "", // e.g. "67a1b2c3d4e5f6..."
  jsonbinApiKey: "", // X-Master-Key from jsonbin.io
};
