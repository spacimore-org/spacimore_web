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

test("filters saved category attributes to fields available for the selected category", () => {
  const values = { Brand: "Xiaomi", Model: "A7", Unknown: "stale value" };
  const definitions = [
    { name: "Brand", type: "text", required: false },
    { name: "Model", type: "text", required: false },
  ];
  assert.deepEqual(
    JSON.parse(JSON.stringify(helper.filterCategoryAttributeValues(values, definitions))),
    { Brand: "Xiaomi", Model: "A7" },
  );
  assert.equal(Object.keys(helper.filterCategoryAttributeValues(values, [])).length, 0);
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

test("validates category attributes and preserves incomplete product drafts", () => {
  const definitions = [
    { name: "Material", type: "text", required: true },
    { name: "Storage", type: "select", required: false, options: ["Room temperature", "Refrigerated"] },
    { name: "Perishable", type: "boolean", required: false },
    { name: "Features", type: "multiselect", required: false, options: ["Organic", "Gluten free"] },
  ];
  const attributes = helper.parseCategoryAttributeValues(
    JSON.stringify({ Material: " Cotton ", Storage: "Refrigerated", Perishable: "false", Features: ["Organic"] }),
    definitions,
  );
  assert.deepEqual(Array.from(attributes.attributes, ({ name, value }) => [name, value]), [
    ["Material", "Cotton"],
    ["Storage", "Refrigerated"],
    ["Perishable", "No"],
    ["Features", "Organic"],
  ]);
  assert.match(helper.parseCategoryAttributeValues("{}", definitions).error, /Material is required/);
  assert.match(helper.parseCategoryAttributeValues(JSON.stringify({ Material: "Cotton", Storage: "Frozen" }), definitions).error, /valid value/);
  assert.match(helper.parseCategoryAttributeValues(JSON.stringify({ Material: "Cotton", Unknown: "value" }), definitions).error, /not available/);

  const draft = helper.parseProductDraftForm(form({
    name: "Handmade bag",
    condition: "new",
    categoryId: "",
    price: "",
    compareAtPrice: "",
    costPrice: "",
    stock: "",
    optionGroups: JSON.stringify([{ name: "Material", type: "text", choices: [{ label: "Cotton" }] }]),
    variants: JSON.stringify([{ options: { Material: "Cotton" }, price: "", stockQuantity: "" }]),
    attributes: "[]",
    categoryAttributes: JSON.stringify({}),
    currentStep: "3",
  }));
  assert.equal(draft.input.name, "Handmade bag");
  assert.equal(draft.input.priceKobo, 0);
  assert.equal(draft.wizardData.currentStep, "3");
  assert.match(draft.wizardData.optionGroups, /Cotton/);
});

test("parses generic option groups, variant inventory, and product specifications", () => {
  const parsed = helper.parseProductForm(form({
    name: "Leather trainers",
    price: "18500",
    stock: "12",
    optionGroups: JSON.stringify([
      { name: "Color", type: "color", choices: [{ label: "Navy", color: "#172d5d" }, { label: "Cream", color: "#f5f0e6" }] },
      { name: "Shoe size", type: "text", choices: [{ label: "UK 7" }, { label: "UK 8" }] },
    ]),
    variants: JSON.stringify([
      { options: { Color: "Navy", "Shoe size": "UK 7" }, sku: "NAVY-7", price: "18500", stockQuantity: "3", unitWeightKg: "", unitLengthCm: "", unitWidthCm: "", unitHeightCm: "" },
      { options: { Color: "Cream", "Shoe size": "UK 8" }, sku: "", price: "19500", stockQuantity: "2", unitWeightKg: "", unitLengthCm: "", unitWidthCm: "", unitHeightCm: "" },
    ]),
    attributes: JSON.stringify([{ name: "Material", value: "Leather" }, { name: "Care", value: "Wipe clean" }]),
  }));
  assert.equal(parsed.input.priceKobo, 1850000);
  assert.equal(parsed.input.stockQuantity, 5);
  assert.deepEqual(Array.from(parsed.input.optionGroups[0].choices, ({ label, color }) => [label, color]), [
    ["Navy", "#172d5d"],
    ["Cream", "#f5f0e6"],
  ]);
  assert.deepEqual(Array.from(parsed.input.variants, ({ priceKobo, stockQuantity }) => [priceKobo, stockQuantity]), [
    [1850000, 3],
    [1950000, 2],
  ]);
  assert.deepEqual(Array.from(parsed.input.attributes, ({ name, value }) => [name, value]), [
    ["Material", "Leather"],
    ["Care", "Wipe clean"],
  ]);
});

test("rejects incomplete or duplicate product variants and invalid specifications", () => {
  const base = {
    name: "Bottle",
    price: "500",
    stock: "5",
    optionGroups: JSON.stringify([{ name: "Capacity", type: "text", choices: [{ label: "500 ml" }] }]),
  };
  const validVariant = { options: { Capacity: "500 ml" }, sku: "", price: "500", stockQuantity: "5", unitWeightKg: "", unitLengthCm: "", unitWidthCm: "", unitHeightCm: "" };
  assert.match(helper.parseProductForm(form({ ...base, variants: JSON.stringify([{ ...validVariant, stockQuantity: "" }]), attributes: "[]" })).error, /stock quantity/);
  assert.match(helper.parseProductForm(form({ ...base, variants: JSON.stringify([validVariant, validVariant]), attributes: "[]" })).error, /only be listed once/);
  assert.match(helper.parseProductForm(form({ ...base, variants: JSON.stringify([validVariant]), attributes: JSON.stringify([{ name: "Material", value: "" }]) })).error, /Specifications need/);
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
  const wizard = readFileSync(new URL("../src/components/vendor-product-wizard.tsx", import.meta.url), "utf8");
  const editPage = readFileSync(new URL("../src/app/vendor/products/[id]/edit/page.tsx", import.meta.url), "utf8");
  const migration = readFileSync(new URL("../supabase/migrations/20261207190000_vendor_edit_live_products.sql", import.meta.url), "utf8");
  const variantFix = readFileSync(new URL("../supabase/migrations/20261221020000_fix_variant_option_object_count.sql", import.meta.url), "utf8");
  const updateAction = actions.slice(actions.indexOf("export async function updateProductAction"), actions.indexOf("export async function productStatusAction"));
  assert.match(actions, /export async function updateProductAction/);
  assert.match(actions, /\.eq\("vendor_id", vendor\.userId\)/);
  assert.match(actions, /\.in\("status", \["draft", "rejected", "live"\]\)/);
  assert.match(updateAction, /product\.status === "live"\s*\? "pending"\s*:\s*input\.submitForReview \? product\.status : "draft"/);
  assert.ok(updateAction.indexOf('rpc("save_vendor_product_options"') < updateAction.indexOf('update({ status: "pending"'));
  assert.match(actions, /reviewed_by: null/);
  assert.match(actions, /uniqueRemoveImageIds/);
  assert.match(forms, /href=\{`\/vendor\/products\/\$\{productId\}\/edit`\}/);
  assert.match(wizard, /product\?\.requiresReview/);
  assert.match(editPage, /product\.status === "draft" \|\| product\.status === "rejected" \|\| product\.status === "live"/);
  assert.match(editPage, /product\.status === "rejected" && product\.review_note/);
  assert.match(migration, /status in \('draft', 'pending', 'rejected', 'live'\)/);
  assert.match(migration, /status in \('draft', 'pending'\)/);
  assert.match(variantFix, /jsonb_object_keys\(v_variant -> 'option_values'\)/);
  assert.doesNotMatch(variantFix, /jsonb_object_length/);
});

test("the product wizard preserves drafts, ordered media, and a non-interactive preview", () => {
  const wizard = readFileSync(new URL("../src/components/vendor-product-wizard.tsx", import.meta.url), "utf8");
  const detail = readFileSync(new URL("../src/components/product-detail.tsx", import.meta.url), "utf8");
  const actions = readFileSync(new URL("../src/app/vendor/products/actions.ts", import.meta.url), "utf8");
  assert.match(wizard, /Step \{currentStep \+ 1\} of \{steps\.length\}/);
  assert.match(wizard, /name="productId"/);
  assert.match(wizard, /: "continue"/);
  assert.match(wizard, /value="draft"/);
  assert.match(wizard, /: "submit"/);
  assert.match(wizard, /name="imageOrder"/);
  assert.match(wizard, /previewMode/);
  assert.match(actions, /applyProductImageOrder/);
  assert.match(actions, /continueToStep/);
  assert.match(detail, /\{!previewMode && product\.stock > 0/);
  assert.match(detail, /\{!previewMode \? <div className="product-detail-utility-actions">/);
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

test("product queries disambiguate the parent category relationship", () => {
  const listing = readFileSync(new URL("../src/lib/live-products-server.ts", import.meta.url), "utf8");
  const detail = readFileSync(new URL("../src/app/mp/products/[id]/page.tsx", import.meta.url), "utf8");
  assert.match(listing + detail, /categories!products_category_id_fkey\(name\)/);
});
