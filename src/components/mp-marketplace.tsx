"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Baby,
  Camera,
  CarFront,
  ChevronRight,
  Dumbbell,
  Gamepad2,
  Heart,
  House,
  LayoutGrid,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  Shirt,
  ShoppingCart,
  Smartphone,
  Store,
  UserRound,
  Warehouse,
  X,
} from "lucide-react";
import { BrandLink } from "@/components/brand-link";
import { addToCart, cartCount as getCartCount } from "@/lib/cart";
import { marketplaceProducts, type MarketplaceProduct } from "@/lib/marketplace-products";

const categoryLinks = [
  ["Phones & Tablets", Smartphone],
  ["Appliances", Store],
  ["Health & Beauty", Heart],
  ["Home & Office", House],
  ["Computing", LayoutGrid],
  ["Fashion", ShoppingCart],
  ["Electronics", Camera],
  ["Groceries", ShoppingCart],
  ["Power", Store],
  ["Baby Products", Baby],
  ["Gaming", Gamepad2],
  ["Sporting Goods", Dumbbell],
  ["Automobile", CarFront],
  ["Women's Fashion", Shirt],
  ["Men's Fashion", Shirt],
] as const;

const promoCategories = ["Phones", "Fashion", "Appliances", "Groceries", "Beauty", "Computing"];

export function MpMarketplace({
  liveProducts,
  signedInUser,
}: {
  liveProducts?: MarketplaceProduct[];
  signedInUser?: { displayName: string; dashboardHref?: string };
}) {
  const products = liveProducts?.length ? liveProducts : marketplaceProducts;
  const [query, setQuery] = useState("");
  const [cartCount, setCartCount] = useState(0);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  useEffect(() => {
    if (!showMobileMenu) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowMobileMenu(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showMobileMenu]);

  useEffect(() => {
    const refresh = () => setCartCount(getCartCount());
    refresh();
    window.addEventListener("spacimore-cart-change", refresh);
    return () => window.removeEventListener("spacimore-cart-change", refresh);
  }, []);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return products;
    return products.filter((product) => `${product.name} ${product.category}`.toLowerCase().includes(term));
  }, [products, query]);

  const toggleSaved = (id: string) => {
    setSaved((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="mp-page">
      <header className="mp-header">
        <div className="mp-header-inner">
          <BrandLink className="mp-brand" />
          <nav className="mp-nav" aria-label="Main navigation">
            <Link className="is-active" href="/mp">Marketplace</Link>
            <Link href="/#services">Services</Link>
            <Link href="/#popular">Food</Link>
            <Link href="/#storage">Storage</Link>
            <Link href="/#earn-with-us">Earn With Us</Link>
          </nav>
          <div className="mp-actions">
            {signedInUser ? (
              <Link href={signedInUser.dashboardHref ?? "/dashboard"}><UserRound size={18} />Hi, {signedInUser.displayName}</Link>
            ) : (
              <><Link href="/login">Log In</Link><Link className="mp-get-started" href="/signup">Get Started</Link></>
            )}
            <Link className="mp-cart" href="/mp/cart" aria-label={`Cart with ${cartCount} items`}>
              <ShoppingCart size={20} /><span>{cartCount}</span>
            </Link>
          </div>
          <button className="mp-mobile-menu" type="button" aria-label="Open menu" aria-expanded={showMobileMenu} onClick={() => setShowMobileMenu(true)}><Menu size={22} /></button>
        </div>
      </header>

      <div className={`mp-mobile-drawer-backdrop${showMobileMenu ? " is-open" : ""}`} aria-hidden={!showMobileMenu} onClick={() => setShowMobileMenu(false)} />
      <aside className={`mp-mobile-drawer${showMobileMenu ? " is-open" : ""}`} aria-label="Marketplace menu">
        <div className="mp-mobile-drawer-header">
          <BrandLink className="mp-drawer-brand" />
          <button type="button" aria-label="Close menu" onClick={() => setShowMobileMenu(false)}><X size={24} /></button>
        </div>
        <nav className="mp-drawer-links" aria-label="Quick links">
          <a href="/support">NEED HELP? <ChevronRight size={18} /></a>
          <button type="button">COOKIE PREFERENCES <ChevronRight size={18} /></button>
          <a href={signedInUser ? signedInUser.dashboardHref ?? "/dashboard" : "/login"}>MY SPACIMORE ACCOUNT <ChevronRight size={18} /></a>
        </nav>
        <nav className="mp-drawer-account-links" aria-label="Account links">
          <Link href="/mp/cart"><ShoppingCart size={20} />Orders</Link>
          <Link href="/dashboard/account/wishlist"><Heart size={20} />Wishlist</Link>
          <Link href="/signup"><Store size={20} />Sell on SpaciMore</Link>
        </nav>
        <div className="mp-drawer-section">
          <div className="mp-drawer-section-heading"><strong>OUR CATEGORIES</strong><button type="button" onClick={() => setShowMobileMenu(false)}>See All</button></div>
          {categoryLinks.map(([label, Icon]) => (
            <button key={label} type="button" onClick={() => { setQuery(label.split(" & ")[0]); setShowMobileMenu(false); }}><Icon size={21} /><span>{label}</span></button>
          ))}
        </div>
        <div className="mp-drawer-section mp-drawer-services">
          <div className="mp-drawer-section-heading"><strong>OUR SERVICES</strong><Link href="/#services" onClick={() => setShowMobileMenu(false)}>See All</Link></div>
          <Link href="/#services" onClick={() => setShowMobileMenu(false)}><ShieldCheck size={21} /><span>Book a Service</span></Link>
          <Link href="/#storage" onClick={() => setShowMobileMenu(false)}><Warehouse size={21} /><span>Find Storage</span></Link>
          <Link href="/#earn-with-us" onClick={() => setShowMobileMenu(false)}><UserRound size={21} /><span>Become an Agent</span></Link>
        </div>
        <nav className="mp-drawer-footer-links">
          <Link href="/signup" onClick={() => setShowMobileMenu(false)}>Sell on SpaciMore</Link>
          <Link href="/support" onClick={() => setShowMobileMenu(false)}>Service Center</Link>
          <Link href="/support" onClick={() => setShowMobileMenu(false)}>Contact Us</Link>
        </nav>
      </aside>

      <main className="mp-main">
        <div className="mp-search-wrap">
          <form className="mp-search" onSubmit={(event) => event.preventDefault()}>
            <Search aria-hidden="true" size={20} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products and categories" aria-label="Search products" />
            <button type="submit">Search</button>
          </form>
          <nav className="mp-desktop-category-row" aria-label="Marketplace categories">
            {categoryLinks.map(([label, Icon]) => (
              <button key={label} type="button" onClick={() => setQuery(label.split(" & ")[0])}><Icon size={18} /><span>{label}</span></button>
            ))}
          </nav>
        </div>

        <section className="mp-top-grid">
          <aside className="mp-category-menu">
            {categoryLinks.map(([label, Icon]) => (
              <button key={label} type="button" onClick={() => setQuery(label.split(" & ")[0])}>
                <Icon aria-hidden="true" size={17} /><span>{label}</span><ChevronRight aria-hidden="true" size={14} />
              </button>
            ))}
          </aside>

          <div className="mp-promo">
            <Image src="/marketplace.png" alt="Marketplace shopping promotion" fill priority sizes="(max-width: 650px) 100vw, 70vw" />
            <div className="mp-promo-copy">
              <span>MEGA DEALS</span>
              <h1>Everything you need,<br /><strong>one easy order.</strong></h1>
              <Link href="#products">Shop Deals</Link>
            </div>
          </div>

          <aside className="mp-side-promos">
            <Link href="/signup"><ShieldCheck size={22} /><div><strong>Official Stores</strong><span>Shop verified brands</span></div></Link>
            <Link href="/signup"><Warehouse size={22} /><div><strong>Sell on SpaciMore</strong><span>Grow your business</span></div></Link>
            <Link href="#popular"><MapPin size={22} /><div><strong>Find Nearby</strong><span>Local fast delivery</span></div></Link>
          </aside>
        </section>

        <nav className="mp-category-pills" aria-label="Popular categories">
          {promoCategories.map((category) => (
            <button key={category} type="button" onClick={() => setQuery(category)}>{category}</button>
          ))}
        </nav>

        <section className="mp-section" id="popular">
          <div className="mp-section-heading"><div><span>TODAY&apos;S TOP PICKS</span><h2>Popular Deals</h2></div><Link href="#products">See All <ChevronRight size={15} /></Link></div>
          <div className="mp-product-grid">
            {filtered.slice(0, 6).map((product) => (
              <article className="mp-product" key={product.id}>
                <button className={`mp-save${saved.has(product.id) ? " is-saved" : ""}`} type="button" onClick={() => toggleSaved(product.id)} aria-label={`Save ${product.name}`}>
                  <Heart size={16} fill={saved.has(product.id) ? "currentColor" : "none"} />
                </button>
                {product.badge && <span className="mp-badge">{product.badge}</span>}
                <div className="mp-product-image" style={{ backgroundImage: `url(${product.image.startsWith("/") || product.image.startsWith("http") ? product.image : `https://images.unsplash.com/${product.image}?auto=format&fit=crop&w=600&q=80`})` }} />
                <div className="mp-product-copy"><small>{product.category}</small><h3>{product.live ? <Link href={`/mp/products/${product.id}`}>{product.name}</Link> : product.name}</h3><strong>₦{product.price.toLocaleString("en-NG")}</strong><del>₦{product.previousPrice.toLocaleString("en-NG")}</del><button type="button" onClick={() => addToCart(product.id)}>Add to cart</button></div>
              </article>
            ))}
          </div>
        </section>

        <section className="mp-section mp-category-section">
          <div className="mp-section-heading"><div><span>EXPLORE</span><h2>Shop by Category</h2></div></div>
          <div className="mp-category-grid">
            {categoryLinks.slice(0, 8).map(([label, Icon]) => (
              <button key={label} type="button" onClick={() => setQuery(label.split(" & ")[0])}><span><Icon size={28} /></span><strong>{label}</strong></button>
            ))}
          </div>
        </section>

        <section className="mp-section" id="products">
          <div className="mp-section-heading"><div><span>CURATED FOR YOU</span><h2>{query ? `Results for “${query}”` : "More to Love"}</h2></div></div>
          <div className="mp-product-grid mp-product-grid-wide">
            {filtered.slice(0, 12).map((product) => (
              <article className="mp-product" key={product.id}>
                <button className={`mp-save${saved.has(product.id) ? " is-saved" : ""}`} type="button" onClick={() => toggleSaved(product.id)} aria-label={`Save ${product.name}`}><Heart size={16} fill={saved.has(product.id) ? "currentColor" : "none"} /></button>
                <div className="mp-product-image" style={{ backgroundImage: `url(${product.image.startsWith("/") || product.image.startsWith("http") ? product.image : `https://images.unsplash.com/${product.image}?auto=format&fit=crop&w=600&q=80`})` }} />
                <div className="mp-product-copy"><small>{product.category}</small><h3>{product.live ? <Link href={`/mp/products/${product.id}`}>{product.name}</Link> : product.name}</h3><strong>₦{product.price.toLocaleString("en-NG")}</strong><del>₦{product.previousPrice.toLocaleString("en-NG")}</del><button type="button" onClick={() => addToCart(product.id)}>Add to cart</button></div>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="market-footer">
        <div className="market-container footer-main">
          <div className="footer-brand-column"><BrandLink className="footer-brand" /><p className="footer-tagline">Smart Shopping. Delivered.</p><p className="footer-description">Shop from trusted markets and stores across Nigeria without leaving home.</p><p className="footer-address"><MapPin size={15} /><span>23 Golden Valley Estate,<br />Port Harcourt, Rivers State, Nigeria</span></p></div>
          <nav className="footer-link-column" aria-label="Company"><b>Company</b><Link href="/about">About Us</Link><Link href="/signup">Careers</Link><Link href="/signup">Press</Link></nav>
          <nav className="footer-link-column" aria-label="Resources"><b>Resources</b><Link href="#popular">How It Works</Link><Link href="/signup">Become an Agent</Link><Link href="/signup">Sell on SpaciMore</Link></nav>
          <nav className="footer-link-column" aria-label="Support"><b>Support</b><Link href="/support">Help Center</Link><Link href="/support">Contact Us</Link><Link href="/support">FAQs</Link></nav>
          <nav className="footer-link-column" aria-label="Legal"><b>Legal</b><Link href="/support">Terms of Service</Link><Link href="/support">Privacy Policy</Link><Link href="/support">Refund Policy</Link></nav>
        </div>
        <div className="footer-info-band"><div className="market-container footer-bottom"><span>© 2026 SpaciMore. All rights reserved.</span><span>Built for Nigerian communities</span></div></div>
      </footer>

      <nav className="mobile-market-nav" aria-label="Mobile navigation">
        <Link href="/"><House size={19} />Home</Link><Link href="/mp" className="mobile-nav-active"><LayoutGrid size={19} />Categories</Link><Link href="/mp/cart"><ShoppingCart size={19} />Cart</Link><Link href="/dashboard/account/wishlist"><Heart size={19} />Wishlist</Link><Link href={signedInUser ? signedInUser.dashboardHref ?? "/dashboard" : "/login"}><UserRound size={19} />Account</Link>
      </nav>
    </div>
  );
}
