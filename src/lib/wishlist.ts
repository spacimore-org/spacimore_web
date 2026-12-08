"use client";

const wishlistKey = "spacimore_wishlist";
const productIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readWishlist(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(wishlistKey) ?? "[]");
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((id): id is string => typeof id === "string" && productIdPattern.test(id)))].slice(0, 100);
  } catch {
    return [];
  }
}

function writeWishlist(productIds: string[]) {
  window.localStorage.setItem(wishlistKey, JSON.stringify(productIds.slice(0, 100)));
  window.dispatchEvent(new Event("spacimore-wishlist-change"));
}

export function isWishlisted(productId: string) {
  return readWishlist().includes(productId);
}

export function addToWishlist(productId: string) {
  if (!productIdPattern.test(productId)) return false;
  const current = readWishlist();
  if (current.includes(productId)) return true;
  if (current.length >= 100) return false;
  writeWishlist([...current, productId]);
  return true;
}

export function removeFromWishlist(productId: string) {
  const current = readWishlist();
  if (current.includes(productId)) writeWishlist(current.filter((id) => id !== productId));
}
