#!/usr/bin/env node
/**
 * Upload local products.json into JSONBin (one-time seed).
 *
 *   JSONBIN_BIN_ID=... JSONBIN_API_KEY=... node cloud/seed-jsonbin.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const binId = process.env.JSONBIN_BIN_ID;
const apiKey = process.env.JSONBIN_API_KEY;
if (!binId || !apiKey) {
  console.error("Set JSONBIN_BIN_ID and JSONBIN_API_KEY");
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(readFileSync(join(root, "products.json"), "utf8"));
const products = Array.isArray(data.products) ? data.products : [];

const res = await fetch(`https://api.jsonbin.io/v3/b/${binId}`, {
  method: "PUT",
  headers: {
    "Content-Type": "application/json",
    "X-Master-Key": apiKey,
  },
  body: JSON.stringify({ products }),
});

if (!res.ok) {
  console.error("Seed failed", res.status, await res.text());
  process.exit(1);
}

console.log(`Seeded ${products.length} products into JSONBin ${binId}`);
