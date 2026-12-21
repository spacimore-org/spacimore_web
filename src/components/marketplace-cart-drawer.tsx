"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Minus, Plus, ShoppingCart, Trash2, X } from "lucide-react";
import { readCart, removeFromCart, setCartQuantity, type CartItem } from "@/lib/cart";
import { createClient } from "@/lib/supabase/client";

type CartProduct = {
  id: string;
  name: string;
  price_kobo: number;
  stock_quantity: number;
  imageUrl?: string;
  variants: { id: string; options: Record<string, string>; priceKobo: number; stockQuantity: number }[];
};

type CartEntry = CartItem & {
  product?: CartProduct;
  variant?: CartProduct["variants"][number];
};

function formatPrice(price: number) {
  return `₦${price.toLocaleString("en-NG")}`;
}

export function MarketplaceCartDrawer({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<CartEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    async function refreshCart() {
      if (!active) return;
      const cart = readCart();
      setErrorMessage("");
      if (!cart.length) {
        setItems([]);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      const { data, error } = await supabase
        .from("products")
        .select("id, name, price_kobo, stock_quantity, product_images(storage_path, position), product_variants(id, option_values, price_kobo, stock_quantity)")
        .eq("status", "live")
        .in("id", cart.map((item) => item.productId));

      if (!active) return;
      if (error) {
        console.error("Unable to load products for the cart drawer.", error);
        setErrorMessage("Your cart couldn't be loaded. Please try again or open the full cart.");
        setIsLoading(false);
        return;
      }

      const productsById = new Map((data ?? []).map((product) => {
        const firstImage = [...(product.product_images ?? [])]
          .sort((left, right) => left.position - right.position)[0];
        const imageUrl = firstImage
          ? supabase.storage.from("product-images").getPublicUrl(firstImage.storage_path).data.publicUrl
          : undefined;
        return [product.id, {
          id: product.id,
          name: product.name,
          price_kobo: Number(product.price_kobo),
          stock_quantity: product.stock_quantity,
          imageUrl,
          variants: (product.product_variants ?? []).map((variant) => ({
            id: variant.id,
            options: variant.option_values,
            priceKobo: Number(variant.price_kobo),
            stockQuantity: variant.stock_quantity,
          })),
        }] as const;
      }));

      setItems(cart.map((item) => {
        const product = productsById.get(item.productId);
        const variant = product?.variants.find((candidate) => candidate.id === item.variantId);
        return { ...item, product, variant };
      }));
      setIsLoading(false);
    }

    void refreshCart();
    const handleCartChange = () => { void refreshCart(); };
    window.addEventListener("spacimore-cart-change", handleCartChange);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      active = false;
      window.removeEventListener("spacimore-cart-change", handleCartChange);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const subtotal = items.reduce(
    (total, item) => total + (item.product
      ? (item.variant?.priceKobo ?? item.product.price_kobo) / 100 * item.quantity
      : 0),
    0,
  );

  return (
    <div
      className="market-cart-drawer-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="market-cart-title"
        aria-modal="true"
        className="market-cart-drawer"
        role="dialog"
      >
        <header className="market-cart-drawer-header">
          <div className="market-cart-drawer-heading">
            <h2 id="market-cart-title">Shopping Cart</h2>
            <p>
              {isLoading
                ? "Loading your cart…"
                : errorMessage
                  ? "Cart unavailable"
                  : items.length
                    ? `${items.length} ${items.length === 1 ? "item" : "items"} in your cart`
                    : "Your Cart Is Empty"}
            </p>
          </div>
          <button aria-label="Close cart" className="market-cart-drawer-close" onClick={onClose} type="button">
            <X aria-hidden="true" size={20} />
          </button>
        </header>
        {isLoading ? (
          <p className="mobile-cart-state">Loading your cart…</p>
        ) : errorMessage ? (
          <div className="mobile-cart-state">
            <p role="alert">{errorMessage}</p>
            <Link href="/mp/cart" onClick={onClose}>Open full cart</Link>
          </div>
        ) : items.length ? (
          <>
            <div className="mobile-cart-items">
              {items.map(({ productId, quantity, color, size, options, variantId, product, variant }) => (
                <article className="mobile-cart-item" key={`${productId}:${variantId ?? `${color ?? ""}:${size ?? ""}`}`}>
                  {product?.imageUrl ? (
                    <Image
                      alt={product.name}
                      className="mobile-cart-item-image"
                      height={68}
                      src={product.imageUrl}
                      unoptimized
                      width={68}
                    />
                  ) : (
                    <span className="mobile-cart-item-image mobile-cart-item-placeholder">
                      <ShoppingCart aria-hidden="true" size={21} />
                    </span>
                  )}
                  <div className="mobile-cart-item-details">
                    <strong>{product?.name ?? "This product is no longer available"}</strong>
                    {variant?.options ? (
                      <small>{Object.entries(variant.options).map(([name, value]) => `${name}: ${value}`).join(" · ")}</small>
                    ) : color || size ? (
                      <small>{[color && `Color: ${color}`, size && `Size: ${size}`].filter(Boolean).join(" · ")}</small>
                    ) : options ? <small>{Object.entries(options).map(([name, value]) => `${name}: ${value}`).join(" · ")}</small> : null}
                    {product ? (
                      <>
                        <span>{formatPrice((variant?.priceKobo ?? product.price_kobo) / 100)}</span>
                        <div aria-label={`Quantity for ${product.name}`} className="mobile-cart-quantity" role="group">
                          <button
                            aria-label={`Decrease quantity of ${product.name}`}
                            disabled={quantity <= 1}
                            onClick={() => setCartQuantity(product.id, quantity - 1, { variantId, options, color, size })}
                            type="button"
                          >
                            <Minus aria-hidden="true" size={14} />
                          </button>
                          <output>{quantity}</output>
                          <button
                            aria-label={`Increase quantity of ${product.name}`}
                            disabled={quantity >= (variant?.stockQuantity ?? product.stock_quantity)}
                            onClick={() => setCartQuantity(product.id, quantity + 1, { variantId, options, color, size })}
                            type="button"
                          >
                            <Plus aria-hidden="true" size={14} />
                          </button>
                        </div>
                      </>
                    ) : (
                      <small>Remove this item to continue.</small>
                    )}
                  </div>
                  <button
                    aria-label={`Remove ${product?.name ?? "unavailable product"} from cart`}
                    className="mobile-cart-remove"
                    onClick={() => removeFromCart(productId, { variantId, options, color, size })}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" size={17} />
                  </button>
                </article>
              ))}
            </div>
            <footer className="mobile-cart-footer">
              <div><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></div>
              <Link href="/mp/cart" onClick={onClose}>Continue to checkout</Link>
            </footer>
          </>
        ) : (
          <div className="mobile-cart-state">
            <span aria-hidden="true" className="market-cart-empty-illustration">
              <ShoppingCart size={42} />
            </span>
            <h3>Your Cart Is Empty</h3>
            <p>Looks like you haven&apos;t added anything to your cart yet!</p>
            <Link className="market-cart-empty-action" href="/mp" onClick={onClose}>Shop Now</Link>
          </div>
        )}
      </section>
    </div>
  );
}
