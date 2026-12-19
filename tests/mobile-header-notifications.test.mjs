import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("mobile hub headers show unread notifications for buyer and seller accounts", () => {
  const notificationButton = read("src/components/marketplace-notification-button.tsx");
  const headers = [
    "src/components/marketplace-home.tsx",
    "src/components/mp-marketplace.tsx",
    "src/components/marketplace-section-header.tsx",
  ].map(read);

  for (const header of headers) {
    assert.match(header, /<MarketplaceNotificationButton signedInUser=\{signedInUser\}/);
  }
  assert.match(notificationButton, /\.from\("notifications"\)/);
  assert.match(notificationButton, /\.is\("read_at", null\)/);
  assert.match(notificationButton, /"\/vendor\/notifications"/);
  assert.match(notificationButton, /"\/dashboard\/account\/notifications"/);
  assert.match(notificationButton, /unreadCount > 99 \? "99\+"/);
});

test("section mobile headers share the marketplace tint and the bottom bar lifts 20px", () => {
  const styles = read("src/app/marketplace.css");
  assert.match(styles, /\.vertical-page\s*\{[^}]*--market-bg:\s*#F9F1F8/s);
  assert.match(styles, /bottom:\s*calc\(max\(10px,\s*env\(safe-area-inset-bottom,\s*0px\)\)\s*\+\s*20px\)/);
});
