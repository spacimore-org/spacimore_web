import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const vendorOrdersSource = readFileSync(new URL("../src/lib/vendor-orders.ts", import.meta.url), "utf8");
const vendorOrdersCompiled = ts.transpileModule(vendorOrdersSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const vendorOrders = await import(`data:text/javascript;base64,${Buffer.from(vendorOrdersCompiled).toString("base64")}`);
const jsx = (type, props) => ({ type, props });
const user = {
  id: "vendor-id",
  email: "vendor@example.test",
  email_confirmed_at: "2026-01-01",
  user_metadata: { account_role: "seller", seller_type: "business", account_verified: true },
};

test("vendor dashboard summary accepts valid RPC data and rejects invalid or failed results", async () => {
  const response = {
    products: {
      totalProducts: "3",
      liveProducts: 2,
      pendingProducts: 1,
      rejectedProducts: 0,
      totalStock: 8,
      lowStockProducts: 1,
      outOfStockProducts: 0,
    },
    totalOrders: 1,
    grossSalesKobo: 25000,
    recentOrders: [{
      id: "order-id",
      status: "processing",
      paymentStatus: "paid",
      createdAt: "2026-01-01T00:00:00Z",
      vendorSubtotalKobo: "20000",
      itemCount: 1,
      products: ["Product × 1"],
    }],
  };
  const valid = await vendorOrders.getVendorDashboardSummary({
    rpc: async (name) => {
      assert.equal(name, "get_vendor_dashboard_summary");
      return { data: response, error: null };
    },
  });
  assert.equal(valid.error, null);
  assert.equal(valid.summary.totalOrders, 1);
  assert.equal(valid.summary.products.totalProducts, 3);
  assert.equal(valid.summary.recentOrders[0].vendorSubtotalKobo, 20000);

  const invalid = await vendorOrders.getVendorDashboardSummary({
    rpc: async () => ({ data: { ...response, totalOrders: -1 }, error: null }),
  });
  assert.equal(invalid.summary, null);
  assert.match(invalid.error.message, /invalid result/);

  const rpcError = new Error("database unavailable");
  const failed = await vendorOrders.getVendorDashboardSummary({
    rpc: async () => ({ data: null, error: rpcError }),
  });
  assert.equal(failed.summary, null);
  assert.equal(failed.error, rpcError);
});

function load(path, options = {}) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const currentUser = "user" in options ? options.user : user;
  const dashboardSummary = options.dashboardSummary ?? {
    products: {
      totalProducts: 0,
      liveProducts: 0,
      pendingProducts: 0,
      rejectedProducts: 0,
      totalStock: 0,
      lowStockProducts: 0,
      outOfStockProducts: 0,
    },
    totalOrders: 0,
    grossSalesKobo: 0,
    recentOrders: [],
  };
  let queriedId;
  const modules = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "react": { Suspense: "Suspense" },
    "next/navigation": { redirect: (url) => { throw new Error(`redirect:${url}`); } },
    "next/server": { connection: async () => {} },
    "@supabase/auth-js": { isAuthApiError: () => false },
    "@supabase/supabase-js": { isAuthSessionMissingError: (error) => error?.message === "session missing" },
    "@/components/business-vendor-dashboard": { BusinessVendorDashboard: "BusinessVendorDashboard" },
    "@/components/business-vendor-workspace": { BusinessVendorWorkspace: "BusinessVendorWorkspace" },
    "@/components/individual-vendor-dashboard": { IndividualVendorDashboard: "IndividualVendorDashboard" },
    "@/components/marketplace-home": { MarketplaceHome: "MarketplaceHome" },
    "@/lib/live-products-server": { getLiveProducts: async () => options.liveProducts ?? [] },
    "@/lib/supabase/server": { createClient: async () => ({
      auth: { getUser: async () => ({ data: { user: currentUser }, error: options.authError ?? null }) },
      from: (table) => ({ select: () => ({ eq: (_field, id) => {
        if (table === "vendor_profiles") {
          queriedId = id;
          return { maybeSingle: async () => ({
            data: "profile" in options ? options.profile : { seller_type: "business", business_name: "Example Shop", verification_status: "pending" },
            error: options.profileError ?? null,
          }) };
        }
        return Promise.resolve({ data: options.products ?? [], error: options.productsError ?? null });
      } }) }),
    }) },
    "@/lib/vendor-orders": {
      getVendorDashboardSummary: async () => ({
        summary: dashboardSummary,
        error: options.summaryError ?? null,
      }),
    },
    "@/lib/notifications": { getUnreadNotificationCount: async () => options.unreadNotifications ?? 0 },
    "./marketplace.css": {},
    "../marketplace.css": {},
  };
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: (name) => {
    if (!(name in modules)) throw new Error(`Unexpected import: ${name}`);
    return modules[name];
  } });
  return { page: exports.default, queriedId: () => queriedId };
}

test("vendor dashboard requires a verified vendor and their own profile", async () => {
  for (const [candidate, expected] of [
    [null, "/login"],
    [{ ...user, user_metadata: { ...user.user_metadata, account_role: "buyer" } }, "/dashboard"],
    [{ ...user, user_metadata: { ...user.user_metadata, account_verified: false } }, "/verify-account"],
    [{ ...user, email_confirmed_at: null }, "/verify-account"],
  ]) {
    const { page } = load("../src/app/vendor/dashboard/page.tsx", { user: candidate });
    await assert.rejects(page(), (error) => error.message === `redirect:${expected}`);
  }
  const result = load("../src/app/vendor/dashboard/page.tsx");
  const rendered = await result.page();
  assert.equal(result.queriedId(), "vendor-id");
  assert.equal(rendered.props.businessName, "Example Shop");
  assert.equal(rendered.props.verificationStatus, "pending");
  const missing = load("../src/app/vendor/dashboard/page.tsx", { profile: null });
  await assert.rejects(missing.page(), /profile is missing or invalid/);
  const invalid = load("../src/app/vendor/dashboard/page.tsx", {
    profile: { seller_type: "business", business_name: "Example Shop", verification_status: "unknown" },
  });
  await assert.rejects(invalid.page(), /profile is missing or invalid/);
  const failed = load("../src/app/vendor/dashboard/page.tsx", { profileError: new Error("database unavailable") });
  await assert.rejects(failed.page(), /database unavailable/);
  const authFailed = load("../src/app/vendor/dashboard/page.tsx", { authError: new Error("auth unavailable") });
  await assert.rejects(authFailed.page(), /auth unavailable/);
});

test("individual vendors can enter their store dashboard after verification", async () => {
  const individualUser = {
    ...user,
    user_metadata: { ...user.user_metadata, seller_type: "individual" },
  };
  const individual = load("../src/app/vendor/dashboard/page.tsx", {
    user: individualUser,
    profile: { seller_type: "individual", store_name: "My Store", verification_status: "pending" },
  });
  const rendered = await individual.page();
  assert.equal(rendered.type, "IndividualVendorDashboard");
  assert.equal(rendered.props.storeName, "My Store");
  assert.equal(rendered.props.verificationStatus, "pending");
});

test("individual vendor dashboard summarizes stock and paid sales", async () => {
  const individualUser = {
    ...user,
    user_metadata: { ...user.user_metadata, seller_type: "individual" },
  };
  const individual = load("../src/app/vendor/dashboard/page.tsx", {
    user: individualUser,
    profile: { seller_type: "individual", store_name: "My Store", verification_status: "approved" },
    dashboardSummary: {
      products: {
        totalProducts: 4,
        liveProducts: 3,
        pendingProducts: 1,
        rejectedProducts: 0,
        totalStock: 12,
        lowStockProducts: 1,
        outOfStockProducts: 1,
      },
      totalOrders: 3,
      grossSalesKobo: 12500,
      recentOrders: [],
    },
  });
  const rendered = await individual.page();
  assert.deepEqual(JSON.parse(JSON.stringify(rendered.props.metrics)), {
    totalProducts: 4,
    liveProducts: 3,
    pendingProducts: 1,
    rejectedProducts: 0,
    totalStock: 12,
    lowStockProducts: 1,
    outOfStockProducts: 1,
    totalOrders: 3,
    grossSalesKobo: 12500,
  });
});

test("business workspace layout wraps business sellers without changing individual seller pages", async () => {
  const content = jsx("div", { children: "seller page" });
  const businessLayout = load("../src/app/vendor/layout.tsx").page({ children: content });
  const businessGate = businessLayout.props.children;
  const businessResult = await businessGate.type(businessGate.props);
  assert.equal(businessResult.type, "BusinessVendorWorkspace");
  assert.equal(businessResult.props.businessName, "Example Shop");
  assert.equal(businessResult.props.children, content);

  const individualLayout = load("../src/app/vendor/layout.tsx", {
    profile: { seller_type: "individual", business_name: null },
  }).page({ children: content });
  const individualGate = individualLayout.props.children;
  const individualResult = await individualGate.type(individualGate.props);
  assert.equal(individualResult, content);
});

test("marketplace home retains signed-in vendor identity and dashboard destination", async () => {
  for (const [candidate, expectedName, href] of [
    [user, "vendor", "/vendor/dashboard"],
    [{ ...user, user_metadata: { ...user.user_metadata, seller_type: "individual" } }, "vendor", "/vendor/dashboard"],
    [{ ...user, user_metadata: { account_role: "buyer", first_name: "Ada" } }, "Ada", undefined],
  ]) {
    const { page } = load("../src/app/page.tsx", { user: candidate });
    const suspended = page();
    const rendered = await suspended.props.children.type();
    assert.equal(rendered.props.signedInUser.displayName, expectedName);
    assert.equal(rendered.props.signedInUser.dashboardHref, href);
  }
  const anonymous = load("../src/app/page.tsx", { user: null, liveProducts: [{ id: "live-1" }] });
  const rendered = await anonymous.page().props.children.type();
  assert.equal(rendered.props.signedInUser, undefined);
  assert.deepEqual(rendered.props.liveProducts, [{ id: "live-1" }]);
  const missingSession = load("../src/app/page.tsx", { user: null, authError: new Error("session missing") });
  assert.equal((await missingSession.page().props.children.type()).props.signedInUser, undefined);
  const authFailed = load("../src/app/page.tsx", { user: null, authError: new Error("auth unavailable") });
  await assert.rejects(authFailed.page().props.children.type(), /auth unavailable/);
});

test("business vendors using the standard dashboard route are redirected", async () => {
  const business = load("../src/app/dashboard/page.tsx");
  await assert.rejects(business.page(), (error) => error.message === "redirect:/vendor/dashboard");
  const individual = load("../src/app/dashboard/page.tsx", {
    user: {
      ...user,
      user_metadata: { ...user.user_metadata, seller_type: "individual" },
    },
  });
  const individualDashboard = await individual.page();
  assert.equal(individualDashboard.props.signedInUser.dashboardHref, "/vendor/dashboard");
  const buyer = load("../src/app/dashboard/page.tsx", { user: { ...user, user_metadata: { account_role: "buyer", account_verified: true } } });
  const buyerDashboard = await buyer.page();
  assert.equal(buyerDashboard.type, "MarketplaceHome");
  assert.equal(buyerDashboard.props.signedInUser.dashboardHref, "/dashboard/account/overview");
});
