import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/vendor-products.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const helper = {};
vm.runInNewContext(compiled, { exports: helper, File });

const form = (values) => {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
};

test("converts naira to kobo without floating point errors", () => {
  assert.equal(helper.nairaToKobo("18500"), 1850000);
  assert.equal(helper.nairaToKobo("1,250.5"), 125050);
  assert.equal(helper.nairaToKobo("0.07"), 7);
  for (const bad of ["", "0", "-5", "1.234", "abc", "12e3", "1000000000"]) {
    assert.equal(helper.nairaToKobo(bad), null, bad);
  }
});

test("parses a valid product and maps the intent to review submission", () => {
  const base = { name: " Sneakers ", price: "18500", stock: "10", description: "", categoryId: "" };
  const draft = helper.parseProductForm(form({ ...base, intent: "draft" }));
  assert.equal(draft.input.name, "Sneakers");
  assert.equal(draft.input.priceKobo, 1850000);
  assert.equal(draft.input.categoryId, null);
  assert.deepEqual(Array.from(draft.input.colorOptions), []);
  assert.deepEqual(Array.from(draft.input.sizeOptions), []);
  assert.equal(draft.input.submitForReview, false);
  assert.equal(helper.parseProductForm(form({ ...base, intent: "submit" })).input.submitForReview, true);
});

test("parses optional color and size labels and rejects invalid option lists", () => {
  const base = { name: "Sneakers", price: "100", stock: "1" };
  const parsed = helper.parseProductForm(form({
    ...base,
    colorOptions: " Burgundy, Black ",
    sizeOptions: " S, M, L ",
  }));
  assert.deepEqual(Array.from(parsed.input.colorOptions), ["Burgundy", "Black"]);
  assert.deepEqual(Array.from(parsed.input.sizeOptions), ["S", "M", "L"]);
  assert.match(helper.parseProductForm(form({ ...base, colorOptions: "Black, black" })).error, /unique/);
  assert.ok(helper.parseProductForm(form({ ...base, sizeOptions: Array(21).fill("M").join(",") })).error);
  assert.ok(helper.parseProductForm(form({ ...base, colorOptions: "x".repeat(41) })).error);
});

test("rejects invalid product input", () => {
  const base = { name: "Sneakers", price: "100", stock: "1" };
  assert.ok(helper.parseProductForm(form({ ...base, name: "x" })).error);
  assert.ok(helper.parseProductForm(form({ ...base, price: "free" })).error);
  assert.ok(helper.parseProductForm(form({ ...base, stock: "-1" })).error);
  assert.ok(helper.parseProductForm(form({ ...base, categoryId: "not-a-uuid" })).error);
});

test("detects images by signature and rejects disguised files", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
  const webp = new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")]);
  assert.equal(helper.detectImageKind(jpeg).extension, "jpg");
  assert.equal(helper.detectImageKind(png).mime, "image/png");
  assert.equal(helper.detectImageKind(webp).mime, "image/webp");
  assert.equal(helper.detectImageKind(new Uint8Array(Buffer.from("<svg onload=alert(1)>"))), null);
  assert.equal(helper.detectImageKind(new Uint8Array([1, 2])), null);
});

test("limits the number and size of product images", () => {
  const withFiles = (sizes) => {
    const data = new FormData();
    sizes.forEach((size) => data.append("images", new File([new Uint8Array(size)], "a.jpg")));
    return data;
  };
  assert.equal(helper.getImageFiles(withFiles([10, 10, 10])).files.length, 3);
  assert.ok(helper.getImageFiles(withFiles([10, 10, 10, 10])).error);
  assert.ok(helper.getImageFiles(withFiles([helper.maxProductImageBytes + 1])).error);
  assert.equal(helper.getImageFiles(withFiles([0])).files.length, 0);
});

test("vendor product actions never publish a product directly", () => {
  const actions = readFileSync(new URL("../src/app/vendor/products/actions.ts", import.meta.url), "utf8");
  assert.doesNotMatch(actions, /status:\s*["']live["']/);
  assert.doesNotMatch(actions, /Date\.now\(\)/);
  assert.match(actions, /verification_status !== "approved"/);
});

test("product edits are vendor-scoped and live changes require review", () => {
  const actions = readFileSync(new URL("../src/app/vendor/products/actions.ts", import.meta.url), "utf8");
  const forms = readFileSync(new URL("../src/components/vendor-product-forms.tsx", import.meta.url), "utf8");
  const editPage = readFileSync(new URL("../src/app/vendor/products/[id]/edit/page.tsx", import.meta.url), "utf8");
  const migration = readFileSync(new URL("../supabase/migrations/20261207190000_vendor_edit_live_products.sql", import.meta.url), "utf8");
  assert.match(actions, /export async function updateProductAction/);
  assert.match(actions, /\.eq\("vendor_id", vendor\.userId\)/);
  assert.match(actions, /\.in\("status", \["draft", "rejected", "live"\]\)/);
  assert.match(actions, /product\.status === "live" \|\| input\.submitForReview \? "pending" : "draft"/);
  assert.match(actions, /reviewed_by: null/);
  assert.match(actions, /uniqueRemoveImageIds/);
  assert.match(forms, /href=\{`\/vendor\/products\/\$\{productId\}\/edit`\}/);
  assert.match(forms, /product\.requiresReview/);
  assert.match(editPage, /product\.status === "draft" \|\| product\.status === "rejected" \|\| product\.status === "live"/);
  assert.match(editPage, /product\.status === "rejected" && product\.review_note/);
  assert.match(migration, /status in \('draft', 'pending', 'rejected', 'live'\)/);
  assert.match(migration, /status in \('draft', 'pending'\)/);
});

test("product management is separate from the add product page", () => {
  const addPage = readFileSync(new URL("../src/app/vendor/products/page.tsx", import.meta.url), "utf8");
  const managePage = readFileSync(new URL("../src/app/vendor/products/manage/page.tsx", import.meta.url), "utf8");
  assert.match(addPage, /redirect\("\/vendor\/products\/addproduct"\)/);
  assert.doesNotMatch(addPage, /Your products/);
  assert.match(managePage, /Manage Products/);
  assert.match(managePage, /product\.status === "rejected" && product\.review_note/);
  assert.match(managePage, /Reason for rejection: \{product\.review_note\}/);
  assert.match(managePage, /const pageSize = 25/);
  assert.match(managePage, /\.range\(start, start \+ pageSize\)/);
  assert.match(managePage, /vendor-product-pagination/);
  assert.match(managePage, /<ProductRowActions/);
});
