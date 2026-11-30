"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { readCart, removeFromCart, setCartQuantity, type CartItem } from "@/lib/cart";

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

  useEffect(() => {
    let active = true;

    async function loadCart() {
      const cart = readCart();
      if (!cart.length) {
        if (active) { setItems([]); setLoading(false); }
        return;
      }

      const supabase = createClient();
      const { data, error } = await supabase
        .from("products")
        .select("id, name, price_kobo, stock_quantity, product_images(storage_path, position)")
        .eq("status", "live")
        .in("id", cart.map((item) => item.productId));

      if (!active) return;
      if (error) { setItems([]); setLoading(false); return; }

      setItems(cart.map((item) => ({
        ...item,
        product: (data ?? []).find((product) => product.id === item.productId),
      })).filter((item) => item.product));
      setLoading(false);
    }

    loadCart();
    const refresh = () => loadCart();
    window.addEventListener("spacimore-cart-change", refresh);
    return () => { active = false; window.removeEventListener("spacimore-cart-change", refresh); };
  }, []);

  const total = items.reduce((sum, item) => sum + (item.product ? Number(item.product.price_kobo) / 100 * item.quantity : 0), 0);

  return (
    <main className="cart-page">
      <Link className="cart-back" href="/">← Continue shopping</Link>
      <h1>Shopping cart</h1>
      {loading ? <p>Loading cart...</p> : items.length ? (
        <>
          <div className="cart-layout">
            <section className="cart-items" aria-label="Cart items">
              {items.map(({ product, quantity }) => product && (
                <article className="cart-item" key={product.id}>
                  {product.product_images?.length ? (
                    <Image alt={product.name} height={120} src={createClient().storage.from("product-images").getPublicUrl([...product.product_images].sort((a, b) => a.position - b.position)[0].storage_path).data.publicUrl} unoptimized width={120} />
                  ) : <div className="cart-item-placeholder">No image</div>}
                  <div className="cart-item-info">
                    <Link href={`/products/${product.id}`}><strong>{product.name}</strong></Link>
                    <span>₦{(Number(product.price_kobo) / 100).toLocaleString("en-NG")}</span>
                    <label>Quantity
                      <input max={product.stock_quantity} min={1} onChange={(event) => setCartQuantity(product.id, Math.max(1, Math.min(product.stock_quantity, Number(event.target.value) || 1)))} type="number" value={quantity} />
                    </label>
                    <button onClick={() => removeFromCart(product.id)} type="button">Remove</button>
                  </div>
                </article>
              ))}
            </section>
            <aside className="cart-summary">
              <h2>Order summary</h2>
              <div><span>Subtotal</span><strong>₦{total.toLocaleString("en-NG")}</strong></div>
              <p>Checkout and delivery are not connected yet.</p>
              <button disabled type="button">Continue to checkout</button>
            </aside>
          </div>
        </>
      ) : (
        <div className="cart-empty"><h2>Your cart is empty</h2><Link href="/">Browse products</Link></div>
      )}
    </main>
  );
}
