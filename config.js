/**
 * Setup (one-time):
 * 1. Create a free account at https://jsonbin.io
 * 2. Create an empty bin with: { "products": [] }
 * 3. Make the bin public (Access Control → Public Read)
 * 4. Paste Bin ID + Master Key below
 * 5. Redeploy / push this file
 *
 * Until JSONBin is set, the shop reads products.json and the add page
 * keeps picks in this browser (+ download button to update products.json).
 */
export const CONFIG = {
  shopName: "Neles shop",
  addPassword: "picks",
  jsonbinBinId: "", // e.g. "67a1b2c3d4e5f6..."
  jsonbinApiKey: "", // X-Master-Key from jsonbin.io
};
