import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("all marketplace bottom navigations open the same hub sheet", () => {
  const hubsSheet = read("src/components/mobile-hubs-sheet.tsx");
  const home = read("src/components/marketplace-home.tsx");
  const marketplace = read("src/components/mp-marketplace.tsx");
  const sectionHeader = read("src/components/marketplace-section-header.tsx");

  assert.match(home, /sheet === "hubs"\) return <MobileHubsSheet/);
  assert.match(marketplace, /isHubsOpen && <MobileHubsSheet/);
  assert.match(sectionHeader, /isHubsOpen && <MobileHubsSheet/);
  assert.match(sectionHeader, /onClick=\{\(\) => setIsHubsOpen\(true\)\}/);
  assert.match(marketplace, /onClick=\{\(\) => setIsHubsOpen\(true\)\}/);
  assert.match(hubsSheet, /Explore hubs/);
  for (const href of ["/mp", "/services", "/food", "/storage", "/earn-with-us"]) {
    assert.ok(hubsSheet.includes(`href="${href}"`), `hub sheet should link to ${href}`);
  }
  assert.match(hubsSheet, /event\.key === "Escape"/);
});
