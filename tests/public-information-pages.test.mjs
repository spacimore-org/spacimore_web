import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const readSource = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the public information routes share a branded layout and define page metadata", () => {
  for (const route of [
    "privacy-policy",
    "return-policy",
    "terms",
    "contact",
    "service-center",
    "sell-on-spacimore",
  ]) {
    const source = readSource(`../src/app/${route}/page.tsx`);
    assert.match(source, /export const metadata/);
    assert.match(source, /PublicInfoLayout/);
  }
});

test("home and about footers link to the new policy and support pages", () => {
  for (const path of ["../src/components/marketplace-home.tsx", "../src/app/about/page.tsx"]) {
    const source = readSource(path);
    for (const route of [
      "/privacy-policy",
      "/return-policy",
      "/terms",
      "/contact",
      "/service-center",
      "/sell-on-spacimore",
    ]) {
      assert.ok(source.includes(`href="${route}"`), `${path} should link to ${route}`);
    }
  }
});

test("the return page explains the current manual review process without promising automatic refunds", () => {
  const source = readSource("../src/app/return-policy/page.tsx");
  assert.match(source, /does not currently offer an in-app return or refund request workflow/);
  assert.match(source, /Do not send an item back without instructions/);
  assert.match(source, /does not automatically guarantee a return or refund/);
});

test("seller registration points to the existing seller onboarding flow", () => {
  const source = readSource("../src/app/sell-on-spacimore/page.tsx");
  assert.match(source, /href="\/signup\?role=seller"/);
  assert.match(source, /seller payout features are not fully connected yet/i);
});
