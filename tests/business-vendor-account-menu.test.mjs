import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function jsx(type, props) {
  return { type, props };
}

const signOutAction = () => {};
const source = readFileSync(
  new URL("../src/components/business-vendor-workspace.tsx", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const modules = {
  "react/jsx-runtime": { jsx, jsxs: jsx },
  "lucide-react": {
    Bell: "Bell",
    ChevronDown: "ChevronDown",
    LogOut: "LogOut",
    Store: "Store",
    UserRound: "UserRound",
  },
  "next/link": "Link",
  "@/app/actions": { signOutAction },
  "@/components/business-vendor-navigation": {
    BusinessVendorNavigation: "BusinessVendorNavigation",
    BusinessVendorPageTitle: "BusinessVendorPageTitle",
  },
  "./business-vendor-workspace.css": {},
};
const exports = {};
vm.runInNewContext(compiled, {
  exports,
  require: (name) => {
    if (!(name in modules)) throw new Error(`Unexpected import: ${name}`);
    return modules[name];
  },
});

function collectElements(node) {
  if (Array.isArray(node)) return node.flatMap(collectElements);
  if (!node || typeof node !== "object" || !("type" in node)) return [];
  return [node, ...collectElements(node.props?.children)];
}

test("business account avatar opens a menu with profile and sign-out actions", () => {
  const tree = exports.BusinessVendorWorkspace({
    businessName: "Example Shop",
    unreadNotifications: 0,
    children: "Dashboard",
  });
  const elements = collectElements(tree);
  const accountMenu = elements.find((element) => element.type === "details");
  assert.ok(accountMenu);
  assert.equal(accountMenu.props.className, "business-vendor-account-menu");

  const menuElements = collectElements(accountMenu.props.children);
  const trigger = menuElements.find((element) => element.type === "summary");
  assert.equal(trigger.props["aria-label"], "Account options for Example Shop");

  const profileLink = menuElements.find(
    (element) => element.props?.href === "/vendor/profile",
  );
  assert.equal(profileLink.props.className, "business-vendor-account-item");

  const signOutForm = menuElements.find((element) => element.type === "form");
  assert.equal(signOutForm.props.action, signOutAction);
  assert.equal(menuElements.some((element) => element.props?.className === "business-vendor-signout"), false);
});
