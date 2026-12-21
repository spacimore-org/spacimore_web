"use client";

export type CartItemSelection = {
  variantId?: string;
  options?: Record<string, string>;
  color?: string;
  size?: string;
};
export type CartItem = { productId: string; quantity: number } & CartItemSelection;
export type CartItemOptions = CartItemSelection;

const cartKey = "spacimore_cart";

export function readCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(cartKey) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value
      .filter((item) =>
        typeof item?.productId === "string" &&
        Number.isInteger(item.quantity) &&
        item.quantity > 0 &&
        (item.variantId === undefined || typeof item.variantId === "string") &&
        (item.color === undefined || (typeof item.color === "string" && item.color.length <= 40)) &&
        (item.size === undefined || (typeof item.size === "string" && item.size.length <= 40)) &&
        (item.options === undefined || (
          typeof item.options === "object" &&
          item.options !== null &&
          !Array.isArray(item.options) &&
          Object.keys(item.options).length <= 4 &&
          Object.entries(item.options).every(([key, option]) =>
            key.length <= 40 && typeof option === "string" && option.length <= 40)
        ))
      )
      .map((item) => ({
        productId: item.productId as string,
        quantity: item.quantity as number,
        ...(typeof item.variantId === "string" ? { variantId: item.variantId } : {}),
        ...(typeof item.options === "object" && item.options !== null ? { options: item.options as Record<string, string> } : {}),
        ...(typeof item.color === "string" ? { color: item.color } : {}),
        ...(typeof item.size === "string" ? { size: item.size } : {}),
      }))
      .slice(0, 100);
  } catch {
    return [];
  }
}

export function cartCount(): number {
  return readCart().reduce((count, item) => count + item.quantity, 0);
}

function sameCartItem(item: CartItem, productId: string, selection: CartItemSelection) {
  if (item.productId !== productId) return false;
  if (item.variantId || selection.variantId) return item.variantId === selection.variantId;
  return (item.color ?? "") === (selection.color ?? "") &&
    (item.size ?? "") === (selection.size ?? "");
}

export function addToCart(productId: string, quantity = 1, options: CartItemSelection = {}) {
  if (!productId) return;
  const current = readCart();
  const existing = current.find((item) => sameCartItem(item, productId, options));
  const next = existing
    ? current.map((item) => sameCartItem(item, productId, options)
        ? { ...item, quantity: item.quantity + quantity }
        : item)
    : [...current, { productId, quantity, ...options }];
  window.localStorage.setItem(cartKey, JSON.stringify(next));
  window.dispatchEvent(new Event("spacimore-cart-change"));
}

export function setCartQuantity(productId: string, quantity: number, options: CartItemSelection = {}) {
  const next = quantity <= 0
    ? readCart().filter((item) => !sameCartItem(item, productId, options))
    : readCart().map((item) => sameCartItem(item, productId, options) ? { ...item, quantity } : item);
  window.localStorage.setItem(cartKey, JSON.stringify(next));
  window.dispatchEvent(new Event("spacimore-cart-change"));
}

export function removeFromCart(productId: string, options: CartItemOptions = {}) {
  setCartQuantity(productId, 0, options);
}

export function clearCart() {
  window.localStorage.removeItem(cartKey);
  window.dispatchEvent(new Event("spacimore-cart-change"));
}
