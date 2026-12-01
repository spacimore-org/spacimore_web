"use client";

export type CartItem = { productId: string; quantity: number };

const cartKey = "spacimore_cart";

export function readCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(cartKey) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value
      .filter((item) => typeof item?.productId === "string" && Number.isInteger(item.quantity) && item.quantity > 0)
      .slice(0, 100);
  } catch {
    return [];
  }
}

export function cartCount(): number {
  return readCart().reduce((count, item) => count + item.quantity, 0);
}

export function addToCart(productId: string, quantity = 1) {
  if (!productId) return;
  const current = readCart();
  const existing = current.find((item) => item.productId === productId);
  const next = existing
    ? current.map((item) => item.productId === productId
        ? { ...item, quantity: item.quantity + quantity }
        : item)
    : [...current, { productId, quantity }];
  window.localStorage.setItem(cartKey, JSON.stringify(next));
  window.dispatchEvent(new Event("spacimore-cart-change"));
}

export function setCartQuantity(productId: string, quantity: number) {
  const next = quantity <= 0
    ? readCart().filter((item) => item.productId !== productId)
    : readCart().map((item) => item.productId === productId ? { ...item, quantity } : item);
  window.localStorage.setItem(cartKey, JSON.stringify(next));
  window.dispatchEvent(new Event("spacimore-cart-change"));
}

export function removeFromCart(productId: string) {
  setCartQuantity(productId, 0);
}

export function clearCart() {
  window.localStorage.removeItem(cartKey);
  window.dispatchEvent(new Event("spacimore-cart-change"));
}
