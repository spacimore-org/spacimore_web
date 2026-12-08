"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { readCart, removeFromCart, setCartQuantity, type CartItem } from "@/lib/cart";
import { startCheckoutAction, type CheckoutState } from "./actions";
import "../../marketplace.css";

type CartProduct = {
  id: string;
  name: string;
  price_kobo: number;
  stock_quantity: number;
  product_images: { storage_path: string; position: number }[];
};

export default function CartPage() {
  const [items, setItems] = useState<(CartItem & { product?: CartProduct })[]>([]);
  const [loading, setLoading] = useState(true);
  const [cartError, setCartError] = useState("");
  const [deliveryFeeKobo, setDeliveryFeeKobo] = useState<number | null>(null);
  const [checkoutState, checkoutAction, checkoutPending] = useActionState<CheckoutState, FormData>(
    startCheckoutAction,
    {},
  );

  useEffect(() => {
    let active = true;

    async function loadCart() {
      if (active) {
        setCartError("");
        setDeliveryFeeKobo(null);
        setLoading(true);
      }
      const cart = readCart();
      if (!cart.length) {
        if (active) {
          setItems([]);
          setDeliveryFeeKobo(null);
          setLoading(false);
        }
        return;
      }

      const supabase = createClient();
      const [productsResult, feeResult] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, price_kobo, stock_quantity, product_images(storage_path, position)")
          .eq("status", "live")
          .in("id", cart.map((item) => item.productId)),
        supabase.rpc("get_checkout_delivery_fee_kobo"),
      ]);

      if (!active) return;
      if (productsResult.error) {
        setCartError("Your cart could not be refreshed. Checkout is disabled until products can be checked.");
        setLoading(false);
        return;
      }

      setItems(cart.map((item) => ({
        ...item,
        product: (productsResult.data ?? []).find((product) => product.id === item.productId),
      })));

      const feeKobo = Number(feeResult.data);
      if (feeResult.error || !Number.isSafeInteger(feeKobo) || feeKobo < 0) {
        setCartError("The delivery fee could not be confirmed. Checkout is disabled until pricing can be checked.");
        setLoading(false);
        return;
      }

      setDeliveryFeeKobo(feeKobo);
      setLoading(false);
    }

    loadCart();
    const refresh = () => loadCart();
    window.addEventListener("spacimore-cart-change", refresh);
    return () => { active = false; window.removeEventListener("spacimore-cart-change", refresh); };
  }, []);

  useEffect(() => {
    if (checkoutState.authorizationUrl) {
      window.location.assign(checkoutState.authorizationUrl);
    }
  }, [checkoutState.authorizationUrl]);

  const subtotal = items.reduce((sum, item) => sum + (item.product ? Number(item.product.price_kobo) / 100 * item.quantity : 0), 0);
  const total = deliveryFeeKobo === null ? null : subtotal + deliveryFeeKobo / 100;
  const hasUnavailableItems = items.some((item) => !item.product);

  return (
    <main className="cart-page">
      <Link className="cart-back" href="/mp">← Continue shopping</Link>
      <h1>Shopping cart</h1>
      {loading ? <p>Loading cart...</p> : items.length ? (
        <>
          <div className="cart-layout">
            <section className="cart-items" aria-label="Cart items">
              {items.map(({ product, productId, quantity, color, size }) => product ? (
                <article className="cart-item" key={`${product.id}:${color ?? ""}:${size ?? ""}`}>
                  {product.product_images?.length ? (
                    <Image alt={product.name} height={120} src={createClient().storage.from("product-images").getPublicUrl([...product.product_images].sort((a, b) => a.position - b.position)[0].storage_path).data.publicUrl} unoptimized width={120} />
                  ) : <div className="cart-item-placeholder">No image</div>}
                  <div className="cart-item-info">
                    <Link href={`/mp/products/${product.id}`}><strong>{product.name}</strong></Link>
                    <span>₦{(Number(product.price_kobo) / 100).toLocaleString("en-NG")}</span>
                    {color || size ? <span>{[color && `Color: ${color}`, size && `Size: ${size}`].filter(Boolean).join(" · ")}</span> : null}
                    <label>Quantity
                      <input max={product.stock_quantity} min={1} onChange={(event) => setCartQuantity(product.id, Math.max(1, Math.min(product.stock_quantity, Number(event.target.value) || 1)), { color, size })} type="number" value={quantity} />
                    </label>
                    <button onClick={() => removeFromCart(product.id, { color, size })} type="button">Remove</button>
                  </div>
                </article>
              ) : (
                <article className="cart-item cart-item-unavailable" key={`${productId}:${color ?? ""}:${size ?? ""}`}>
                  <div className="cart-item-placeholder">Unavailable</div>
                  <div className="cart-item-info">
                    <strong>This product is no longer available</strong>
                    {color || size ? <span>{[color && `Color: ${color}`, size && `Size: ${size}`].filter(Boolean).join(" · ")}</span> : null}
                    <button onClick={() => removeFromCart(productId, { color, size })} type="button">Remove from cart</button>
                  </div>
                </article>
              ))}
            </section>
            <aside className="cart-summary">
              <h2>Order summary</h2>
              <div><span>Items subtotal</span><strong>₦{subtotal.toLocaleString("en-NG")}</strong></div>
              <div><span>Flat delivery fee</span><strong>{deliveryFeeKobo === null ? "Not confirmed" : `₦${(deliveryFeeKobo / 100).toLocaleString("en-NG")}`}</strong></div>
              <div className="cart-total"><span>Total</span><strong>{total === null ? "Not confirmed" : `₦${total.toLocaleString("en-NG")}`}</strong></div>
              <form action={checkoutAction} className="checkout-form">
                <h3>Delivery address</h3>
                <input name="items" type="hidden" value={JSON.stringify(items.map(({ productId, quantity, color, size }) => ({ productId, quantity, color, size })))} />
                <label>Recipient name<input autoComplete="name" maxLength={120} name="full_name" required /></label>
                <label>Phone<input autoComplete="tel" maxLength={24} name="phone" required type="tel" /></label>
                <label>Address line 1<input autoComplete="address-line1" maxLength={160} name="address_line_1" required /></label>
                <label>Address line 2 (optional)<input autoComplete="address-line2" maxLength={160} name="address_line_2" /></label>
                <label>City<input autoComplete="address-level2" maxLength={100} name="city" required /></label>
                <label>State<input autoComplete="address-level1" maxLength={100} name="state" required /></label>
                <p className="checkout-country">Delivery country: Nigeria</p>
                {cartError ? <p className="checkout-error" role="alert">{cartError}</p> : null}
                {checkoutState.error ? (
                  <p className="checkout-error" role="alert">
                    {checkoutState.error}
                    {checkoutState.reference ? <> <Link href={`/mp/checkout/complete?reference=${encodeURIComponent(checkoutState.reference)}`}>Check payment status</Link>.</> : null}
                  </p>
                ) : null}
                <p className="checkout-payment-note">You’ll be redirected to Paystack to pay securely. Prices, stock and the delivery fee are rechecked on the server.</p>
                <button disabled={checkoutPending || loading || deliveryFeeKobo === null || Boolean(cartError) || hasUnavailableItems || !items.length} type="submit">
                  {checkoutPending ? "Preparing secure checkout..." : "Continue to secure payment"}
                </button>
              </form>
            </aside>
          </div>
        </>
      ) : (
        <div className="cart-empty">
          {cartError ? <p className="checkout-error" role="alert">{cartError}</p> : null}
          <h2>Your cart is empty</h2><Link href="/mp">Browse products</Link>
        </div>
      )}
    </main>
  );
}
