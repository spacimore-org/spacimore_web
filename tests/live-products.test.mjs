import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/live-products.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const helper = {};
vm.runInNewContext(compiled, { exports: helper });

const url = (path) => `https://cdn.example/${path}`;

test("maps a live row to a storefront product using kobo prices and the first image", () => {
  const product = helper.toMarketplaceProduct({
    id: "p1",
    name: "Sneakers",
    price_kobo: "1850050",
    categories: { name: "Fashion" },
    product_images: [{ storage_path: "b.jpg", position: 1 }, { storage_path: "a.jpg", position: 0 }],
  }, url);
  assert.equal(product.price, 18500.5);
  assert.equal(product.previousPrice, product.price);
  assert.equal(product.category, "Fashion");
  assert.equal(product.image, "https://cdn.example/a.jpg");
  assert.equal(product.live, true);
});

test("falls back to a neutral category and placeholder image", () => {
  const product = helper.toMarketplaceProduct({ id: "p2", name: "Lamp", price_kobo: 500, categories: null, product_images: null }, url);
  assert.equal(product.category, "Other");
  assert.equal(product.image, "/market.png");
  assert.equal(product.price, 5);
});

test("the loader only requests live, in-stock products", () => {
  const loader = readFileSync(new URL("../src/lib/live-products-server.ts", import.meta.url), "utf8");
  assert.match(loader, /\.eq\("status", "live"\)/);
  assert.match(loader, /\.gt\("stock_quantity", 0\)/);
});
