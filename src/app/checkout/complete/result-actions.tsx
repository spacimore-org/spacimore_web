"use client";

import { useEffect } from "react";
import { clearCart } from "@/lib/cart";

export function CheckoutResultActions() {
  useEffect(() => {
    clearCart();
  }, []);

  return null;
}
