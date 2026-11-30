import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("live product detail route validates UUID and renders a stock-aware detail", () => {
  const page = read("src/app/products/[id]/page.tsx");
  const detail = read("src/components/product-detail.tsx");
  assert.match(page, /export const instant = false/);
  assert.match(page, /!uuidPattern\.test\(id\)/);
  assert.match(page, /\.eq\("status", "live"\)/);
  assert.match(detail, /quantity/);
  assert.match(detail, /Out of stock/);
});

test("cart stores product ids and quantities in local storage", () => {
  const cart = read("src/lib/cart.ts");
  assert.match(cart, /spacimore_cart/);
  assert.match(cart, /addToCart/);
  assert.match(cart, /setCartQuantity/);
  assert.match(cart, /removeFromCart/);
});

test("marketplace cards link live products to the detail route", () => {
  const home = read("src/components/marketplace-home.tsx");
  assert.match(home, /href=\{`\/products\/\$\{product\.id\}`\}/);
  assert.match(home, /href="\/cart"/);
});
