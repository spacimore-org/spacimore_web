"use client";

export type CartItem = { productId: string; quantity: number; color?: string; size?: string };
export type CartItemOptions = Pick<CartItem, "color" | "size">;

const cartKey = "spacimore_cart";

export function readCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(cartKey) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value
      .filter((item) => typeof item?.productId === "string" && Number.isInteger(item.quantity) && item.quantity > 0)
      .map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        ...(typeof item.color === "string" && item.color.length <= 40 ? { color: item.color } : {}),
        ...(typeof item.size === "string" && item.size.length <= 40 ? { size: item.size } : {}),
      }))
      .slice(0, 100);
  } catch {
    return [];
  }
}

export function cartCount(): number {
  return readCart().reduce((count, item) => count + item.quantity, 0);
}

function sameCartItem(item: CartItem, productId: string, options: CartItemOptions) {
  return item.productId === productId &&
    (item.color ?? "") === (options.color ?? "") &&
    (item.size ?? "") === (options.size ?? "");
}

export function addToCart(productId: string, quantity = 1, options: CartItemOptions = {}) {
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

export function setCartQuantity(productId: string, quantity: number, options: CartItemOptions = {}) {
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
