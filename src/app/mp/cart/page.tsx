"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Minus, Plus, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { addToCart, readCart, removeFromCart, setCartQuantity, type CartItem } from "@/lib/cart";
import { startCheckoutAction, type CheckoutState } from "./actions";
import "../../marketplace.css";

type CartProduct = {
  id: string;
  name: string;
  price_kobo: number;
  stock_quantity: number;
  product_images: { storage_path: string; position: number }[];
  product_variants: CartProductVariant[];
};
type CartProductVariant = {
  id: string;
  option_values: Record<string, string>;
  price_kobo: number;
  stock_quantity: number;
};

type RecommendedProduct = Omit<CartProduct, "product_images"> & {
  color_options: string[] | null;
  size_options: string[] | null;
  option_groups: { name: string }[] | null;
  imageUrl?: string;
};
type PendingRemoval = Pick<CartItem, "productId" | "variantId" | "options" | "color" | "size"> & { name: string };

export default function CartPage() {
  const [items, setItems] = useState<(CartItem & { product?: CartProduct; variant?: CartProductVariant })[]>([]);
  const [recommendedProducts, setRecommendedProducts] = useState<RecommendedProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [cartError, setCartError] = useState("");
  const [recommendationError, setRecommendationError] = useState("");
  const [deliveryFeeKobo, setDeliveryFeeKobo] = useState<number | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<PendingRemoval | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [voucherCode, setVoucherCode] = useState("");
  const [voucherDiscountKobo, setVoucherDiscountKobo] = useState(0);
  const [voucherError, setVoucherError] = useState("");
  const [voucherPending, setVoucherPending] = useState(false);
  const [signInPromptDismissed, setSignInPromptDismissed] = useState(false);
  const [checkoutState, checkoutAction, checkoutPending] = useActionState<CheckoutState, FormData>(
    startCheckoutAction,
    {},
  );
  const showSignInPrompt = checkoutState.errorCode === "authentication_required" &&
    !signInPromptDismissed &&
    !checkoutPending;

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
          setRecommendationError("");
          setLoading(true);
        }
        const supabase = createClient();
        const { data, error } = await supabase
          .from("products")
          .select("id, name, price_kobo, stock_quantity, color_options, size_options, option_groups, product_images(storage_path, position), product_variants(id, option_values, price_kobo, stock_quantity)")
          .eq("status", "live")
          .gt("stock_quantity", 0)
          .order("created_at", { ascending: false })
          .limit(4);
        if (!active) return;
        if (error) {
          console.error("Unable to load cart recommendations.", error);
          setRecommendationError("We couldn’t load product suggestions right now.");
          setRecommendedProducts([]);
          setLoading(false);
          return;
        }
        setRecommendedProducts((data ?? []).map((product) => {
          const firstImage = [...(product.product_images ?? [])]
            .sort((left, right) => left.position - right.position)[0];
          return {
            id: product.id,
            name: product.name,
            price_kobo: Number(product.price_kobo),
            stock_quantity: product.stock_quantity,
            color_options: product.color_options,
            size_options: product.size_options,
            option_groups: product.option_groups,
            product_variants: product.product_variants ?? [],
            imageUrl: firstImage
              ? supabase.storage.from("product-images").getPublicUrl(firstImage.storage_path).data.publicUrl
              : undefined,
          };
        }));
        setLoading(false);
        return;
      }

      const supabase = createClient();
      const [productsResult, feeResult] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, price_kobo, stock_quantity, product_images(storage_path, position), product_variants(id, option_values, price_kobo, stock_quantity)")
          .eq("status", "live")
          .in("id", cart.map((item) => item.productId)),
        supabase.rpc("get_checkout_delivery_fee_kobo"),
      ]);

      if (!active) return;
      setRecommendedProducts([]);
      if (productsResult.error) {
        setCartError("Your cart could not be refreshed. Checkout is disabled until products can be checked.");
        setLoading(false);
        return;
      }

      setItems(cart.map((item) => {
        const product = (productsResult.data ?? []).find((candidate) => candidate.id === item.productId);
        const variant = product?.product_variants?.find((candidate) => candidate.id === item.variantId);
        return { ...item, product, variant };
      }));

      const feeKobo = Number(feeResult.data);
      if (feeResult.error) {
        console.error("Unable to load checkout delivery pricing. Confirm the checkout delivery migration is applied.", feeResult.error);
        setCartError("Delivery pricing is unavailable. Confirm the checkout delivery migration has been applied to Supabase, then refresh. Checkout remains disabled until pricing is confirmed.");
        setLoading(false);
        return;
      }

      if (feeResult.data === null || !Number.isSafeInteger(feeKobo) || feeKobo < 0) {
        console.error("Checkout delivery pricing returned an invalid fee.", feeResult.data);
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

  useEffect(() => {
    let active = true;

    async function loadDefaultAddress() {
      const supabase = createClient();
      const { data: authData } = await supabase.auth.getUser();
      const user = authData.user;
      if (!active || !user) return;

      const { data, error } = await supabase
        .from("customer_addresses")
        .select("full_name,phone,address_line_1,address_line_2,city,state")
        .eq("user_id", user.id)
        .eq("is_default", true)
        .maybeSingle();

      if (!active) return;
      if (error) {
        console.error("Unable to load the default checkout address.", error);
        return;
      }
      if (!data) return;

      setFullName((current) => current || data.full_name);
      setPhone((current) => current || data.phone);
      setAddressLine1((current) => current || data.address_line_1);
      setAddressLine2((current) => current || (data.address_line_2 ?? ""));
      setCity((current) => current || data.city);
      setState((current) => current || data.state);
    }

    loadDefaultAddress();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignInPromptDismissed(Boolean(session?.user));
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!pendingRemoval) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPendingRemoval(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pendingRemoval]);

  useEffect(() => {
    if (!showSignInPrompt) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSignInPromptDismissed(true);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showSignInPrompt]);

  const subtotal = items.reduce((sum, item) => sum + (
    item.product
      ? Number(item.variant?.price_kobo ?? item.product.price_kobo) / 100 * item.quantity
      : 0
  ), 0);
  const total = deliveryFeeKobo === null
    ? null
    : Math.max(subtotal + deliveryFeeKobo / 100 - voucherDiscountKobo / 100, 0);
  const hasUnavailableItems = items.some((item) =>
    !item.product ||
    (item.variantId && (!item.variant || item.variant.stock_quantity < item.quantity)) ||
    (!item.variantId && item.product.stock_quantity < item.quantity),
  );

  return (
    <main className="cart-page">
      <div className="cart-page-topline">
        <Link className="cart-back" href="/mp"><ArrowLeft aria-hidden="true" size={16} /> Continue shopping</Link>
        <span><ShieldCheck aria-hidden="true" size={15} /> Safe, secure checkout</span>
      </div>
      <header className="cart-page-heading">
        <div>
          <span className="cart-page-eyebrow">YOUR SPACIMORE BAG</span>
          <h1>Shopping cart</h1>
          <p>Take a moment to review your picks before you check out.</p>
        </div>
        {!loading && items.length > 0 ? (
          <span className="cart-item-count">{items.reduce((count, item) => count + item.quantity, 0)} items</span>
        ) : null}
      </header>
      {loading ? (
        <div aria-label="Loading your cart" className="cart-loading-state" role="status">
          <span className="cart-loading-spinner" />
          <p>Gathering your cart and a few lovely finds…</p>
        </div>
      ) : items.length ? (
        <>
          <div className="cart-layout">
            <section className="cart-items" aria-label="Cart items">
              {items.map(({ product, variant, productId, quantity, variantId, options, color, size }) => product && (!variantId || variant) ? (
                <article className="cart-item" key={`${product.id}:${variantId ?? `${color ?? ""}:${size ?? ""}`}`}>
                  {product.product_images?.length ? (
                    <Image alt={product.name} height={120} src={createClient().storage.from("product-images").getPublicUrl([...product.product_images].sort((a, b) => a.position - b.position)[0].storage_path).data.publicUrl} unoptimized width={120} />
                  ) : <div className="cart-item-placeholder">No image</div>}
                  <div className="cart-item-info">
                    <Link href={`/mp/products/${product.id}`}><strong>{product.name}</strong></Link>
                    <span>₦{(Number(variant?.price_kobo ?? product.price_kobo) / 100).toLocaleString("en-NG")}</span>
                    {variant?.option_values ? (
                      <span>{Object.entries(variant.option_values).map(([name, value]) => `${name}: ${value}`).join(" · ")}</span>
                    ) : color || size ? <span>{[color && `Color: ${color}`, size && `Size: ${size}`].filter(Boolean).join(" · ")}</span> : null}
                    <div className="cart-item-quantity">
                      <span>Quantity</span>
                      <div aria-label={`Quantity for ${product.name}`} className="cart-item-quantity-control" role="group">
                        <button
                          aria-label={`Decrease quantity of ${product.name}`}
                          className="cart-item-quantity-button"
                          disabled={quantity <= 1}
                          onClick={() => setCartQuantity(product.id, Math.max(1, quantity - 1), { variantId, options, color, size })}
                          type="button"
                        >
                          <Minus aria-hidden="true" size={16} />
                        </button>
                        <output aria-label={`Quantity: ${quantity}`} className="cart-item-quantity-value">{quantity}</output>
                        <button
                          aria-label={`Increase quantity of ${product.name}`}
                          className="cart-item-quantity-button"
                          disabled={quantity >= (variant?.stock_quantity ?? product.stock_quantity)}
                          onClick={() => setCartQuantity(product.id, Math.min(variant?.stock_quantity ?? product.stock_quantity, quantity + 1), { variantId, options, color, size })}
                          type="button"
                        >
                          <Plus aria-hidden="true" size={16} />
                        </button>
                      </div>
                    </div>
                    <button
                      aria-label={`Delete ${product.name} from cart`}
                      className="cart-item-remove-button"
                      onClick={() => setPendingRemoval({ productId: product.id, name: product.name, variantId, options, color, size })}
                      title="Delete from cart"
                      type="button"
                    >
                      <Trash2 aria-hidden="true" size={18} />
                    </button>
                  </div>
                </article>
              ) : (
                <article className="cart-item cart-item-unavailable" key={`${productId}:${variantId ?? `${color ?? ""}:${size ?? ""}`}`}>
                  <div className="cart-item-placeholder">Unavailable</div>
                  <div className="cart-item-info">
                    <strong>This product is no longer available</strong>
                    {options ? <span>{Object.entries(options).map(([name, value]) => `${name}: ${value}`).join(" · ")}</span> :
                      color || size ? <span>{[color && `Color: ${color}`, size && `Size: ${size}`].filter(Boolean).join(" · ")}</span> : null}
                    <button
                      aria-label="Delete unavailable product from cart"
                      className="cart-item-remove-button"
                      onClick={() => setPendingRemoval({ productId, name: "This unavailable product", variantId, options, color, size })}
                      title="Delete from cart"
                      type="button"
                    >
                      <Trash2 aria-hidden="true" size={18} />
                    </button>
                  </div>
                </article>
              ))}
            </section>
            <aside className="cart-summary">
              <h2>Order summary</h2>
              <div><span>Items subtotal</span><strong>₦{subtotal.toLocaleString("en-NG")}</strong></div>
              <div><span>Flat delivery fee</span><strong>{deliveryFeeKobo === null ? "Not confirmed" : `₦${(deliveryFeeKobo / 100).toLocaleString("en-NG")}`}</strong></div>
              {voucherDiscountKobo > 0 ? (
                <div><span>Voucher {voucherCode.toUpperCase()}</span><strong>-₦{(voucherDiscountKobo / 100).toLocaleString("en-NG")}</strong></div>
              ) : null}
              <div className="cart-total"><span>Total</span><strong>{total === null ? "Not confirmed" : `₦${total.toLocaleString("en-NG")}`}</strong></div>
              <form
                action={checkoutAction}
                className="checkout-form"
                onSubmit={() => setSignInPromptDismissed(false)}
              >
                <h3>Delivery address</h3>
                <input name="items" type="hidden" value={JSON.stringify(items.map(({ productId, quantity, variantId, color, size }) => ({
                  productId,
                  quantity,
                  ...(variantId ? { variant_id: variantId } : {}),
                  ...(color ? { color } : {}),
                  ...(size ? { size } : {}),
                })))} />
                <input name="voucher_code" type="hidden" value={voucherDiscountKobo > 0 ? voucherCode : ""} />
                <div className="cart-voucher">
                  <label htmlFor="cart-voucher-code">Voucher code</label>
                  <div>
                    <input
                      autoCapitalize="characters"
                      id="cart-voucher-code"
                      maxLength={32}
                      onChange={(event) => {
                        setVoucherCode(event.currentTarget.value.toUpperCase());
                        setVoucherDiscountKobo(0);
                        setVoucherError("");
                      }}
                      placeholder="Enter voucher code"
                      value={voucherCode}
                    />
                    <button
                      disabled={voucherPending || !voucherCode.trim() || loading}
                      onClick={async () => {
                        setVoucherPending(true);
                        setVoucherError("");
                        const supabase = createClient();
                        const subtotalKobo = Math.round(subtotal * 100);
                        const { data, error } = await supabase.rpc("validate_customer_voucher", {
                          p_code: voucherCode,
                          p_subtotal_kobo: subtotalKobo,
                        });
                        setVoucherPending(false);
                        if (error) {
                          setVoucherDiscountKobo(0);
                          setVoucherError(error.code === "P0002"
                            ? "This voucher is invalid or inactive."
                            : "This voucher is not eligible for your cart.");
                          return;
                        }
                        const result = data as { code?: string; discount_kobo?: number } | null;
                        if (!result || !Number.isSafeInteger(result.discount_kobo)) {
                          setVoucherError("This voucher could not be validated.");
                          setVoucherDiscountKobo(0);
                          return;
                        }
                        setVoucherCode(String(result.code ?? voucherCode).toUpperCase());
                        setVoucherDiscountKobo(result.discount_kobo ?? 0);
                      }}
                      type="button"
                    >
                      {voucherPending ? "Checking…" : "Apply"}
                    </button>
                  </div>
                  {voucherError ? <p className="checkout-error" role="alert">{voucherError}</p> : null}
                </div>
                <label>Recipient name<input autoComplete="name" maxLength={120} name="full_name" onChange={(event) => setFullName(event.currentTarget.value)} placeholder="e.g. Jane Doe" required value={fullName} /></label>
                <label>Phone
                  <input
                    autoComplete="tel-national"
                    inputMode="numeric"
                    maxLength={11}
                    minLength={11}
                    name="phone"
                    onChange={(event) => setPhone(event.currentTarget.value.replace(/\D/g, "").slice(0, 11))}
                    pattern="[0-9]{11}"
                    placeholder="08122025500"
                    required
                    title="Enter exactly 11 digits, for example 08122025500."
                    type="tel"
                    value={phone}
                  />
                </label>
                <label>Address line 1<input autoComplete="address-line1" maxLength={160} name="address_line_1" onChange={(event) => setAddressLine1(event.currentTarget.value)} placeholder="House number and street" required value={addressLine1} /></label>
                <label>Address line 2 (optional)<input autoComplete="address-line2" maxLength={160} name="address_line_2" onChange={(event) => setAddressLine2(event.currentTarget.value)} placeholder="Apartment, suite, or landmark" value={addressLine2} /></label>
                <label>City<input autoComplete="address-level2" maxLength={100} name="city" onChange={(event) => setCity(event.currentTarget.value)} placeholder="e.g. Lagos" required value={city} /></label>
                <label>State<input autoComplete="address-level1" maxLength={100} name="state" onChange={(event) => setState(event.currentTarget.value)} placeholder="e.g. Lagos" required value={state} /></label>
                <p className="checkout-country">Delivery country: Nigeria</p>
                {cartError ? <p className="checkout-error" role="alert">{cartError}</p> : null}
                {checkoutState.error && checkoutState.errorCode !== "authentication_required" ? (
                  <p className="checkout-error" role="alert">
                    {checkoutState.error}
                    {checkoutState.reference ? <> <Link href={`/mp/checkout/complete?reference=${encodeURIComponent(checkoutState.reference)}`}>Check payment status</Link>.</> : null}
                  </p>
                ) : null}
                <p className="checkout-payment-note">You’ll be redirected to Paystack to pay securely.</p>
                <button disabled={checkoutPending || loading || deliveryFeeKobo === null || Boolean(cartError) || hasUnavailableItems || !items.length} type="submit">
                  {checkoutPending ? "Preparing secure checkout..." : "Continue to secure payment"}
                </button>
              </form>
            </aside>
          </div>
        </>
      ) : (
        <div className="cart-empty-content">
          <section className="cart-empty">
            <div className="cart-empty-art" aria-hidden="true">
              <span className="cart-empty-spark cart-empty-spark-one"><Sparkles size={20} /></span>
              <span className="cart-empty-spark cart-empty-spark-two"><Sparkles size={14} /></span>
              <span className="cart-empty-bag"><ShoppingBag size={54} strokeWidth={1.5} /></span>
            </div>
            <span className="cart-empty-kicker">A LITTLE ROOM FOR SOMETHING GOOD</span>
            <h2>Your cart is waiting for its first find</h2>
            <p>Explore thoughtful finds from local sellers and add something you love.</p>
            {cartError ? <p className="checkout-error" role="alert">{cartError}</p> : null}
            <Link className="cart-empty-shop-button" href="/mp">
              <ShoppingCart aria-hidden="true" size={18} /> Shop all products <ArrowRight aria-hidden="true" size={17} />
            </Link>
            <div className="cart-empty-assurance">
              <span><ShieldCheck aria-hidden="true" size={15} /> Secure checkout</span>
              <span><ShoppingBag aria-hidden="true" size={15} /> Great local finds</span>
            </div>
          </section>
          <section aria-labelledby="cart-recommendations-title" className="cart-recommendations">
            <div className="cart-recommendations-heading">
              <div>
                <span>HANDPICKED FOR YOU</span>
                <h2 id="cart-recommendations-title">A few lovely places to start</h2>
              </div>
              <Link href="/mp">Explore marketplace <ArrowRight aria-hidden="true" size={16} /></Link>
            </div>
            {recommendationError ? <p className="cart-recommendations-message" role="status">{recommendationError}</p> : null}
            {recommendedProducts.length ? (
              <div className="cart-recommendations-grid">
                {recommendedProducts.map((product) => (
                  <article className="cart-recommendation-card" key={product.id}>
                    <Link className="cart-recommendation-image" href={`/mp/products/${product.id}`}>
                      {product.imageUrl ? (
                        <Image alt={product.name} height={220} src={product.imageUrl} unoptimized width={220} />
                      ) : (
                        <span><ShoppingBag aria-hidden="true" size={34} /></span>
                      )}
                    </Link>
                    <div className="cart-recommendation-info">
                      <Link className="cart-recommendation-name" href={`/mp/products/${product.id}`}>{product.name}</Link>
                      <strong>₦{(product.price_kobo / 100).toLocaleString("en-NG")}</strong>
                      {product.color_options?.length || product.size_options?.length || product.option_groups?.length ? (
                        <Link className="cart-recommendation-options" href={`/mp/products/${product.id}`}>
                          Choose options <ArrowRight aria-hidden="true" size={15} />
                        </Link>
                      ) : (
                        <button onClick={() => addToCart(product.id)} type="button">
                          <Plus aria-hidden="true" size={16} /> Add to cart
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : !recommendationError ? (
              <p className="cart-recommendations-message">New finds are on their way. Browse the marketplace to see what’s available.</p>
            ) : null}
          </section>
        </div>
      )}
      {pendingRemoval && (
        <div
          className="cart-delete-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) setPendingRemoval(null);
          }}
        >
          <section
            aria-describedby="cart-delete-description"
            aria-labelledby="cart-delete-title"
            aria-modal="true"
            className="cart-delete-dialog"
            role="alertdialog"
          >
            <h2 id="cart-delete-title">Delete this item?</h2>
            <p id="cart-delete-description">
              Remove <strong>{pendingRemoval.name}</strong> from your cart?
            </p>
            <div className="cart-delete-actions">
              <button autoFocus className="cart-delete-cancel" onClick={() => setPendingRemoval(null)} type="button">
                Keep item
              </button>
              <button
                className="cart-delete-confirm"
                onClick={() => {
                  removeFromCart(pendingRemoval.productId, {
                    variantId: pendingRemoval.variantId,
                    options: pendingRemoval.options,
                    color: pendingRemoval.color,
                    size: pendingRemoval.size,
                  });
                  setPendingRemoval(null);
                }}
                type="button"
              >
                Delete item
              </button>
            </div>
          </section>
        </div>
      )}
      {showSignInPrompt && (
        <div
          className="checkout-auth-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSignInPromptDismissed(true);
          }}
        >
          <section
            aria-describedby="checkout-auth-description"
            aria-labelledby="checkout-auth-title"
            aria-modal="true"
            className="checkout-auth-dialog"
            role="dialog"
          >
            <h2 id="checkout-auth-title">Sign in to check out</h2>
            <p id="checkout-auth-description">
              Sign in with a verified shopper account to continue. Your cart is saved in this browser, so you can come back whenever you’re ready.
            </p>
            <div className="checkout-auth-actions">
              <Link className="checkout-auth-sign-in" href="/login">Sign in</Link>
              <button
                autoFocus
                className="checkout-auth-later"
                onClick={() => setSignInPromptDismissed(true)}
                type="button"
              >
                Continue later
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
