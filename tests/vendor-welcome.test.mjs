import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = readFileSync(new URL("../src/components/vendor-welcome.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const modules = {
  "react/jsx-runtime": require("react/jsx-runtime"),
  "lucide-react": require("lucide-react"),
  "next/image": { default: ({ src, alt }) => React.createElement("img", { src, alt }) },
  "./vendor-welcome.css": {},
};
const exports = {};
vm.runInNewContext(compiled, { exports, require: (name) => {
  if (!(name in modules)) throw new Error(`Unexpected import: ${name}`);
  return modules[name];
} });

test("individual welcome matches the business reference while retaining its controls", () => {
  const html = renderToStaticMarkup(React.createElement(exports.VendorWelcome, {
    sellerType: "individual", onContinue() {}, onCancel() {},
  }));
  for (const text of ["Welcome <span", ">Vendor</span>", "Join MarketPlace and grow your store<br/>with thousands of customers", "Store Information", "Owner&#x27;s Personal Information", "Store Logo &amp; Banner", "Store Category", "Bank Details (test only)", "Email Verification &amp; Password", "/stash.svg", "Continue", "Cancel Registration"]) {
    assert.ok(html.includes(text), text);
  }
  assert.ok(!html.includes("Business Information"));
});

test("business welcome keeps its existing content", () => {
  const html = renderToStaticMarkup(React.createElement(exports.VendorWelcome, {
    sellerType: "business", onContinue() {}, onCancel() {},
  }));
  for (const text of ["grow your business", "Business Information", "Valid ID (BVN or NIN)", "Business Address", "Owner &amp; Contact Details", "Bank Details (test only)", "Email Verification", "/stash.svg"]) {
    assert.ok(html.includes(text), text);
  }
  assert.ok(!html.includes("Store Logo &amp; Banner"));
});
