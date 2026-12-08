import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function loadClientModule(path) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const stored = new Map();
  const exports = {};
  const window = {
    localStorage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
      removeItem: (key) => stored.delete(key),
    },
    dispatchEvent: () => true,
  };
  vm.runInNewContext(compiled, { exports, window, Event });
  return exports;
}

test("cart keeps different product selections as separate line items", () => {
  const cart = loadClientModule("src/lib/cart.ts");
  const productId = "ade4a8f5-4230-407f-9087-cd9f456d0ff0";

  cart.addToCart(productId, 1, { color: "Red", size: "M" });
  cart.addToCart(productId, 2, { color: "Blue", size: "M" });
  cart.addToCart(productId, 1, { color: "Red", size: "M" });
  assert.deepEqual(
    Array.from(cart.readCart(), ({ quantity, color, size }) => ({ quantity, color, size })),
    [
      { quantity: 2, color: "Red", size: "M" },
      { quantity: 2, color: "Blue", size: "M" },
    ],
  );

  cart.setCartQuantity(productId, 3, { color: "Red", size: "M" });
  cart.removeFromCart(productId, { color: "Blue", size: "M" });
  assert.deepEqual(
    Array.from(cart.readCart(), ({ quantity, color, size }) => ({ quantity, color, size })),
    [{ quantity: 3, color: "Red", size: "M" }],
  );
});

test("wishlist saves unique product ids and supports removal", () => {
  const wishlist = loadClientModule("src/lib/wishlist.ts");
  const productId = "ade4a8f5-4230-407f-9087-cd9f456d0ff0";

  wishlist.addToWishlist(productId);
  wishlist.addToWishlist(productId);
  assert.equal(wishlist.isWishlisted(productId), true);
  assert.deepEqual(Array.from(wishlist.readWishlist()), [productId]);
  wishlist.removeFromWishlist(productId);
  assert.equal(wishlist.isWishlisted(productId), false);
});
