"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, ChevronRight, Heart, Minus, PackageCheck, Plus, Share2, ShieldCheck, ShoppingCart, Store, X } from "lucide-react";
import { BrandLink } from "@/components/brand-link";
import type { ProductOptionGroup, ProductAttribute } from "@/lib/vendor-products";
import { addToCart, cartCount } from "@/lib/cart";
import { addToWishlist, isWishlisted, removeFromWishlist } from "@/lib/wishlist";

export type ProductDetailData = {
  id: string;
  name: string;
  description: string | null;
  brand?: string;
  condition?: string;
  priceKobo: number;
  compareAtPriceKobo?: number | null;
  stock: number;
  category: string;
  images: string[];
  colorOptions: string[];
  sizeOptions: string[];
  optionGroups: ProductOptionGroup[];
  attributes: ProductAttribute[];
  seller?: {
    name: string;
    href: string;
    category: string | null;
  };
  variants: {
    id: string;
    options: Record<string, string>;
    priceKobo: number;
    stockQuantity: number;
  }[];
};

const colorSwatches: Record<string, string> = {
  beige: "#d8c3a5",
  black: "#171717",
  blue: "#2763c7",
  burgundy: "#800020",
  brown: "#7b4b2a",
  gold: "#d6ac36",
  gray: "#8c8c8c",
  green: "#34834c",
  grey: "#8c8c8c",
  navy: "#172d5d",
  orange: "#e57925",
  pink: "#df83a8",
  purple: "#7046b8",
  red: "#cf3434",
  silver: "#c5c7cb",
  white: "#fff",
  yellow: "#e1c22f",
};

function getColorSwatch(color: string) {
  const normalized = color.trim().toLowerCase();
  const swatch = colorSwatches[normalized];
  if (typeof swatch === "string") return swatch;
  return /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(normalized) ? normalized : "#dedee3";
}

export function ProductDetail({ product, previewMode = false }: { product: ProductDetailData; previewMode?: boolean }) {
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [cartItemCount, setCartItemCount] = useState(0);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [selectedColor, setSelectedColor] = useState("");
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [wishlistSaved, setWishlistSaved] = useState(false);
  const [wishlistStatus, setWishlistStatus] = useState("");
  const [shareStatus, setShareStatus] = useState("");
  const activeImage = product.images[activeImageIndex];
  const selectedVariant = product.variants.find((variant) =>
    product.optionGroups.length > 0 &&
    product.optionGroups.every((group) => selectedOptions[group.name] === variant.options[group.name]),
  );
  const hasRequiredOptions = product.optionGroups.length > 0
    ? Boolean(selectedVariant?.stockQuantity)
    : (!product.colorOptions.length || Boolean(selectedColor)) &&
      (!product.sizeOptions.length || Boolean(selectedSize));
  const currentPrice = selectedVariant?.priceKobo ?? product.priceKobo;
  const currentStock = selectedVariant?.stockQuantity ?? product.stock;
  const PageContainer = previewMode ? "div" : "main";

  useEffect(() => {
    if (previewMode) return;
    const refreshWishlistState = () => setWishlistSaved(isWishlisted(product.id));
    refreshWishlistState();
    window.addEventListener("spacimore-wishlist-change", refreshWishlistState);
    return () => window.removeEventListener("spacimore-wishlist-change", refreshWishlistState);
  }, [previewMode, product.id]);

  useEffect(() => {
    if (previewMode) return;
    const refreshCartCount = () => setCartItemCount(cartCount());
    refreshCartCount();
    window.addEventListener("spacimore-cart-change", refreshCartCount);
    window.addEventListener("storage", refreshCartCount);
    return () => {
      window.removeEventListener("spacimore-cart-change", refreshCartCount);
      window.removeEventListener("storage", refreshCartCount);
    };
  }, [previewMode]);

  function toggleWishlist() {
    setWishlistStatus("");
    try {
      if (wishlistSaved) {
        removeFromWishlist(product.id);
        setWishlistSaved(false);
        setWishlistStatus("Removed from wishlist.");
      } else {
        const saved = addToWishlist(product.id);
        setWishlistSaved(saved);
        setWishlistStatus(saved ? "Saved to wishlist." : "Your wishlist is full.");
      }
    } catch (error) {
      console.error("Unable to update the wishlist.", error);
      setWishlistStatus("Wishlist could not be updated in this browser.");
    }
  }

  async function shareProduct() {
    setShareStatus("");
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, text: `Check out ${product.name} on SpaciMore.`, url });
        setShareStatus("Product shared.");
        return;
      }
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable.");
      await navigator.clipboard.writeText(url);
      setShareStatus("Product link copied.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setShareStatus("The product link could not be shared. Please copy the page URL.");
    }
  }

  return (
    <PageContainer className="product-detail">
      {!previewMode ? <header className="product-detail-header">
        <BrandLink className="product-detail-brand" />
        <nav aria-label="Marketplace navigation" className="product-detail-nav">
          <Link href="/mp">Shop</Link>
          <Link href="/mp#products">Categories</Link>
          <Link href="/mp#popular">Deals</Link>
          <Link href="/about">About us</Link>
        </nav>
        <Link
          aria-label={`Open shopping cart${cartItemCount > 0 ? `, ${cartItemCount} ${cartItemCount === 1 ? "item" : "items"}` : ""}`}
          className="product-detail-cart-link"
          href="/mp/cart"
        >
          <ShoppingCart aria-hidden="true" size={20} />
          {cartItemCount > 0 && (
            <span aria-hidden="true" className="product-detail-cart-count">
              {cartItemCount > 99 ? "99+" : cartItemCount}
            </span>
          )}
        </Link>
      </header> : null}

      <div className="product-detail-content">
        {!previewMode ? <nav aria-label="Breadcrumb" className="product-detail-breadcrumbs">
          <Link href="/">Home</Link>
          <ChevronRight aria-hidden="true" size={16} />
          <Link href="/mp">Marketplace</Link>
          <ChevronRight aria-hidden="true" size={16} />
          <span>{product.category}</span>
          <ChevronRight aria-hidden="true" size={16} />
          <span aria-current="page">{product.name}</span>
        </nav> : null}

        <div className="product-detail-layout">
          <section aria-label="Product images" className="product-detail-gallery">
            <div className="product-detail-image-stage">
              {activeImage ? (
                <Image
                  alt={product.name}
                  className="product-detail-main-image"
                  fill
                  priority
                  sizes="(max-width: 760px) 100vw, 58vw"
                  style={{ objectFit: "contain" }}
                  src={activeImage}
                  unoptimized
                />
              ) : (
                <div className="product-detail-placeholder">No image available</div>
              )}
            </div>
            {product.images.length > 1 && (
              <div aria-label="Choose product image" className="product-detail-thumbnails">
                {product.images.map((image, index) => (
                  <button
                    aria-label={`View image ${index + 1}`}
                    aria-pressed={index === activeImageIndex}
                    className={index === activeImageIndex ? "is-active" : ""}
                    key={image}
                    onClick={() => setActiveImageIndex(index)}
                    type="button"
                  >
                    <Image
                      alt=""
                      fill
                      sizes="88px"
                      src={image}
                      unoptimized
                    />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="product-detail-title" className="product-detail-info">
            <div className="product-detail-meta">
              <span className="product-detail-category">{product.category}</span>
              {product.condition ? <span className="product-detail-condition">{product.condition}</span> : null}
              <span className={currentStock > 0 ? "product-detail-stock" : "product-detail-out"}>
                {product.optionGroups.length && !selectedVariant
                  ? `${product.stock} in stock across options`
                  : currentStock > 0 ? `${currentStock} in stock` : "Out of stock"}
              </span>
            </div>
            <h1 id="product-detail-title">{product.name}</h1>
            {product.brand ? <p className="product-detail-brand-name">{product.brand}</p> : null}
            <div className="product-detail-price-line">
              <strong className="product-detail-price">₦{(currentPrice / 100).toLocaleString("en-NG")}</strong>
              {product.compareAtPriceKobo && product.compareAtPriceKobo > currentPrice
                ? <del className="product-detail-original-price">₦{(product.compareAtPriceKobo / 100).toLocaleString("en-NG")}</del>
                : null}
            </div>
            <p className="product-detail-description">{product.description || "No description provided."}</p>
            {!previewMode && product.seller ? (
              <section aria-label="Seller information" className="product-detail-seller">
                <Link className="product-detail-seller-link" href={product.seller.href}>
                  <span aria-hidden="true" className="product-detail-seller-icon">
                    <Store size={21} />
                  </span>
                  <span className="product-detail-seller-copy">
                    <small>Sold by</small>
                    <strong>{product.seller.name}</strong>
                    <span>{product.seller.category || "Verified SpaciMore seller"} · View seller profile</span>
                  </span>
                  <ChevronRight aria-hidden="true" className="product-detail-seller-arrow" size={20} />
                </Link>
              </section>
            ) : null}

            {product.attributes.length > 0 ? (
              <dl className="product-detail-specifications">
                {product.attributes.map(({ name, value }) => (
                  <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            ) : null}

            {product.optionGroups.map((group) => (
              <fieldset className="product-detail-options" key={group.name}>
                <legend>{group.name}{selectedOptions[group.name] ? `: ${selectedOptions[group.name]}` : ""}</legend>
                <div className={group.type === "color" ? "product-detail-color-options" : "product-detail-size-options"}>
                  {group.choices.map((choice) => {
                    const hasStockForChoice = product.variants.some((variant) =>
                      variant.stockQuantity > 0 &&
                      variant.options[group.name] === choice.label &&
                      product.optionGroups.every((otherGroup) =>
                        otherGroup.name === group.name ||
                        !selectedOptions[otherGroup.name] ||
                        selectedOptions[otherGroup.name] === variant.options[otherGroup.name],
                      ),
                    );
                    return (
                      <button
                        aria-label={`${group.name}: ${choice.label}${hasStockForChoice ? "" : ", unavailable"}`}
                        aria-pressed={selectedOptions[group.name] === choice.label}
                        className={selectedOptions[group.name] === choice.label ? "is-selected" : ""}
                        disabled={!hasStockForChoice}
                        key={choice.label}
                        onClick={() => {
                          setSelectedOptions((current) => ({ ...current, [group.name]: choice.label }));
                          setAdded(false);
                        }}
                        title={choice.label}
                        type="button"
                      >
                        {group.type === "color" ? (
                          <span aria-hidden="true" style={{ backgroundColor: choice.color ?? "#dedee3" }} />
                        ) : null}
                        <span className="product-detail-color-label">{choice.label}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            {!product.optionGroups.length && product.colorOptions.length > 0 && (
              <fieldset className="product-detail-options">
                <legend>Color{selectedColor ? `: ${selectedColor}` : ""}</legend>
                <div className="product-detail-color-options">
                  {product.colorOptions.map((color) => (
                    <button
                      aria-label={`Color: ${color}`}
                      aria-pressed={selectedColor === color}
                      className={selectedColor === color ? "is-selected" : ""}
                      key={color}
                      onClick={() => { setSelectedColor(color); setAdded(false); }}
                      title={color}
                      type="button"
                    >
                      <span aria-hidden="true" style={{ backgroundColor: getColorSwatch(color) }} />
                      <span className="product-detail-color-label">{color}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            {!product.optionGroups.length && product.sizeOptions.length > 0 && (
              <fieldset className="product-detail-options">
                <legend>Size{selectedSize ? `: ${selectedSize}` : ""}</legend>
                <div className="product-detail-size-options">
                  {product.sizeOptions.map((size) => (
                    <button
                      aria-pressed={selectedSize === size}
                      className={selectedSize === size ? "is-selected" : ""}
                      key={size}
                      onClick={() => { setSelectedSize(size); setAdded(false); }}
                      type="button"
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            {!previewMode ? <div aria-label="Product details" className="product-detail-assurance">
              <div>
                <PackageCheck aria-hidden="true" size={21} />
                <span><strong>Availability</strong><small>{product.stock > 0 ? `${product.stock} ready to order` : "Currently unavailable"}</small></span>
              </div>
              <div>
                <ShieldCheck aria-hidden="true" size={21} />
                <span><strong>Secure payment</strong><small>Checkout with Paystack</small></span>
              </div>
            </div> : null}

            {!previewMode && product.stock > 0 && (
              <div className="product-detail-buy">
                <label htmlFor="product-quantity">Quantity</label>
                <div className="product-quantity-control">
                  <button
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1}
                    onClick={() => { setQuantity((current) => Math.max(1, current - 1)); setAdded(false); }}
                    type="button"
                  >
                    <Minus aria-hidden="true" size={16} />
                  </button>
                  <input
                    id="product-quantity"
                    max={currentStock || product.stock}
                    min={1}
                    onChange={(event) => {
                      setQuantity(Math.max(1, Math.min(currentStock || product.stock, Number(event.target.value) || 1)));
                      setAdded(false);
                    }}
                    type="number"
                    value={quantity}
                  />
                  <button
                    aria-label="Increase quantity"
                    disabled={quantity >= (currentStock || product.stock)}
                    onClick={() => { setQuantity((current) => Math.min(currentStock || product.stock, current + 1)); setAdded(false); }}
                    type="button"
                  >
                    <Plus aria-hidden="true" size={16} />
                  </button>
                </div>
                <div className="product-detail-actions">
                  <button
                    disabled={!hasRequiredOptions}
                    onClick={() => {
                      addToCart(product.id, quantity, {
                        ...(selectedVariant ? {
                          variantId: selectedVariant.id,
                          options: selectedVariant.options,
                        } : {
                          ...(selectedColor ? { color: selectedColor } : {}),
                          ...(selectedSize ? { size: selectedSize } : {}),
                        }),
                      });
                      setAdded(true);
                    }}
                    type="button"
                  >
                    <ShoppingCart aria-hidden="true" size={19} />
                    Add to cart
                  </button>
                  <Link href="/mp/cart">View cart</Link>
                </div>
                {!hasRequiredOptions && <p className="product-detail-option-hint" role="status">Choose the available options before adding to cart.</p>}
              </div>
            )}

            {!previewMode ? <div className="product-detail-utility-actions">
              <button
                aria-pressed={wishlistSaved}
                onClick={toggleWishlist}
                type="button"
              >
                <Heart aria-hidden="true" fill={wishlistSaved ? "currentColor" : "none"} size={18} />
                {wishlistSaved ? "Saved to wishlist" : "Add to wishlist"}
              </button>
              <button onClick={shareProduct} type="button">
                <Share2 aria-hidden="true" size={18} />
                Share product
              </button>
            </div> : null}
            {!previewMode && wishlistStatus && <p className="product-detail-action-status" role="status">{wishlistStatus}</p>}
            {!previewMode && shareStatus && <p className="product-detail-share-status" role="status">{shareStatus}</p>}
          </section>
        </div>

        {!previewMode ? <section aria-labelledby="product-reviews-title" className="product-detail-reviews">
          <h2 id="product-reviews-title">Customer reviews</h2>
          <p>Product reviews aren’t available yet.</p>
        </section> : null}
      </div>
      {!previewMode && added && (
        <div aria-atomic="true" aria-live="polite" className="product-detail-cart-alert" role="status">
          <span aria-hidden="true" className="product-detail-cart-alert-icon">
            <Check size={20} />
          </span>
          <div className="product-detail-cart-alert-copy">
            <strong>Added to cart</strong>
            <span>{product.name}</span>
            <small>Quantity: {quantity}</small>
          </div>
          <Link className="product-detail-cart-alert-link" href="/mp/cart">View cart</Link>
          <button
            aria-label="Dismiss added to cart message"
            className="product-detail-cart-alert-close"
            onClick={() => setAdded(false)}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>
      )}
    </PageContainer>
  );
}
