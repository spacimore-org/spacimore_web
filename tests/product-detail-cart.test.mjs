import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("live product detail route validates UUID and renders a stock-aware detail", () => {
  const page = read("src/app/mp/products/[id]/page.tsx");
  const detail = read("src/components/product-detail.tsx");
  const nextConfig = read("next.config.ts");
  assert.match(page, /export const instant = false/);
  assert.match(page, /!uuidPattern\.test\(id\)/);
  assert.match(page, /\.eq\("status", "live"\)/);
  assert.match(nextConfig, /source: "\/products\/:id"/);
  assert.match(nextConfig, /destination: "\/mp\/products\/:id"/);
  assert.match(detail, /quantity/);
  assert.match(detail, /Decrease quantity/);
  assert.match(detail, /Increase quantity/);
  assert.match(detail, /Add to wishlist/);
  assert.match(detail, /Share product/);
  assert.match(detail, /Out of stock/);
});

test("live products link to a safe public seller profile and seller pages list available products", () => {
  const page = read("src/app/mp/products/[id]/page.tsx");
  const detail = read("src/components/product-detail.tsx");
  const sellerPage = read("src/app/seller/[slug]/page.tsx");
  const sellerProfilePage = read("src/app/seller/[slug]/profile/page.tsx");
  const migration = read("supabase/migrations/20261222050000_seller_store_slugs.sql");

  assert.match(page, /vendor_id/);
  assert.match(page, /get_public_seller_profile/);
  assert.match(page, /href: `\/seller\/\$\{sellerProfile\.store_slug\}`/);
  assert.match(detail, /aria-label="Seller information"/);
  assert.match(detail, /View seller store/);
  assert.match(sellerPage, /get_public_seller_profile/);
  assert.match(sellerPage, /\.eq\("vendor_id", seller\.user_id\)/);
  assert.match(sellerPage, /\.eq\("status", "live"\)/);
  assert.match(sellerPage, /permanentRedirect\(`\/seller\/\$\{seller\.store_slug\}`\)/);
  assert.match(sellerPage, /\/profile/);
  assert.match(sellerProfilePage, /Seller information/);
  assert.match(sellerProfilePage, /permanentRedirect\(`\/seller\/\$\{seller\.store_slug\}\/profile`\)/);
  assert.match(migration, /add column if not exists store_slug text/);
  assert.match(migration, /create unique index if not exists vendor_profiles_store_slug_unique/);
  assert.match(migration, /create trigger set_vendor_store_slug/);
  assert.match(migration, /vendor\.store_slug/);
  assert.match(migration, /security definer/);
  assert.match(migration, /vendor\.verification_status = 'approved'/);
  assert.match(migration, /revoke all on function public\.get_public_seller_profile/);
  assert.doesNotMatch(migration, /contact_email|contact_phone|business_address|registration_number/);
});

test("cart stores product ids and quantities in local storage", () => {
  const cart = read("src/lib/cart.ts");
  assert.match(cart, /spacimore_cart/);
  assert.match(cart, /addToCart/);
  assert.match(cart, /setCartQuantity/);
  assert.match(cart, /removeFromCart/);
});

test("selected product options are checked and saved with checkout items", () => {
  const checkout = read("src/app/mp/cart/actions.ts");
  const migration = read("supabase/migrations/20261208040000_product_options_and_checkout_selections.sql");
  assert.match(checkout, /selectionKey/);
  assert.match(checkout, /\.\.\.\(color \? \{ color \} : \{\}\)/);
  assert.match(checkout, /\.\.\.\(size \? \{ size \} : \{\}\)/);
  assert.match(migration, /selected_options jsonb/);
  assert.match(migration, /v_color = any\(v_product\.color_options\)/);
  assert.match(migration, /v_size = any\(v_product\.size_options\)/);
});

test("generic variants preserve exact choices and validate price and stock at checkout", () => {
  const cart = read("src/lib/cart.ts");
  const detail = read("src/components/product-detail.tsx");
  const checkout = read("src/app/mp/cart/actions.ts");
  const migration = read("supabase/migrations/20261221000000_flexible_product_variants.sql");
  assert.match(cart, /variantId/);
  assert.match(cart, /options\?: Record<string, string>/);
  assert.match(detail, /selectedVariant\.id/);
  assert.match(detail, /product\.optionGroups\.map/);
  assert.match(detail, /variant\.stockQuantity > 0/);
  assert.match(checkout, /variant_id: variantId/);
  assert.match(migration, /save_vendor_product_options/);
  assert.match(migration, /v_variant\.stock_quantity < v_total_quantity/);
  assert.match(migration, /v_unit_price := v_variant\.price_kobo/);
  assert.match(migration, /is_active/);
});

test("marketplace cards link live products to the detail route", () => {
  const home = read("src/components/marketplace-home.tsx");
  const marketplace = read("src/components/mp-marketplace.tsx");
  const cartPage = read("src/app/mp/cart/page.tsx");
  assert.match(home, /href=\{`\/mp\/products\/\$\{product\.id\}`\}/);
  assert.match(home, /href="\/mp\/cart"/);
  assert.match(marketplace, /product\.live \? <Link href=\{`\/mp\/products\/\$\{product\.id\}`\}/);
  assert.match(cartPage, /href=\{`\/mp\/products\/\$\{product\.id\}`\}/);
  assert.match(cartPage, /aria-label=\{`Decrease quantity of \$\{product\.name\}`\}/);
  assert.match(cartPage, /Math\.max\(1, quantity - 1\)/);
  assert.match(cartPage, /aria-label=\{`Increase quantity of \$\{product\.name\}`\}/);
  assert.match(cartPage, /Math\.min\(product\.stock_quantity, quantity \+ 1\)/);
  assert.match(cartPage, /href=\{`\/mp\/checkout\/complete\?reference=/);
});

test("cart deletion requires confirmation", () => {
  const cartPage = read("src/app/mp/cart/page.tsx");
  assert.match(cartPage, /aria-label=\{`Delete \$\{product\.name\} from cart`\}/);
  assert.match(cartPage, /role="alertdialog"/);
  assert.match(cartPage, /Keep item/);
  assert.match(cartPage, /removeFromCart\(pendingRemoval\.productId/);
});

test("empty cart offers shopping links and live products that can be added directly", () => {
  const cartPage = read("src/app/mp/cart/page.tsx");
  assert.match(cartPage, /Your cart is waiting for its first find/);
  assert.match(cartPage, /Shop all products/);
  assert.match(cartPage, /A few lovely places to start/);
  assert.match(cartPage, /\.eq\("status", "live"\)/);
  assert.match(cartPage, /\.gt\("stock_quantity", 0\)/);
  assert.match(cartPage, /onClick=\{\(\) => addToCart\(product\.id\)\}/);
  assert.match(cartPage, /product\.color_options\?\.length \|\| product\.size_options\?\.length/);
  assert.match(cartPage, /Choose options/);
});

test("legacy cart and checkout URLs redirect to the marketplace routes", () => {
  const cartPage = read("src/app/cart/page.tsx");
  const nextConfig = read("next.config.ts");
  assert.match(cartPage, /permanentRedirect\("\/mp\/cart"\)/);
  assert.match(nextConfig, /source: "\/checkout\/complete"/);
  assert.match(nextConfig, /destination: "\/mp\/checkout\/complete"/);
  assert.match(nextConfig, /permanent: true/);
});
