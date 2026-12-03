#!/usr/bin/env node
/**
 * One-shot: node scripts/fetch-product.mjs <product-url>
 * Prints JSON and writes last-fetch.json
 */
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { extractProduct } from "./extract.mjs";

const url = process.argv[2];
if (!url) {
  console.error("Usage: npm run add -- <product-url>");
  process.exit(1);
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  userAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  locale: "de-DE",
});
try {
  const product = await extractProduct(page, url);
  writeFileSync(
    new URL("../last-fetch.json", import.meta.url),
    JSON.stringify(product, null, 2)
  );
  console.log(JSON.stringify(product, null, 2));
  if (!product.images?.length) {
    console.error("\nNo gallery images found — page may have blocked the bot.");
    process.exit(2);
  }
} finally {
  await browser.close();
}
