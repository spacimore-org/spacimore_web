"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Baby,
  Camera,
  CarFront,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Gamepad2,
  Heart,
  House,
  HardHat,
  LayoutGrid,
  MapPin,
  Search,
  ShieldCheck,
  Shirt,
  ShoppingCart,
  Smartphone,
  Store,
  Utensils,
  UserRound,
  UsersRound,
  Warehouse,
  X,
} from "lucide-react";
import { BrandLink } from "@/components/brand-link";
import { signOutAction } from "@/app/actions";
import { addToCart, cartCount as getCartCount } from "@/lib/cart";
import { findNearestDeliveryCity } from "@/lib/delivery-cities";
import { heroSlides } from "@/lib/marketplace-hero-slides";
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
  const [deliveryCity, setDeliveryCity] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");
  const [activeHeroSlide, setActiveHeroSlide] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveHeroSlide((current) => (current + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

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

  const findMyLocation = () => {
    setLocationMessage("");
    if (!navigator.geolocation) {
      setLocationMessage("Location isn't available in this browser.");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const nearestCity = findNearestDeliveryCity(coords.latitude, coords.longitude);
        setIsLocating(false);
        if (!nearestCity) {
          setDeliveryCity(null);
          setLocationMessage("No supported city was found near your location.");
          return;
        }

        setDeliveryCity(nearestCity);
      },
      (error) => {
        setIsLocating(false);
        if (error.code === error.PERMISSION_DENIED) {
          setLocationMessage("Allow location access in your browser and try again.");
        } else if (error.code === error.TIMEOUT) {
          setLocationMessage("Location timed out. Please try again.");
        } else {
          setLocationMessage("Couldn't determine your location. Please try again.");
        }
      },
      { enableHighAccuracy: false, maximumAge: 300000, timeout: 10000 },
    );
  };

  const showHeroSlide = (offset: number) => {
    setActiveHeroSlide((current) => (current + offset + heroSlides.length) % heroSlides.length);
  };

  const activeSlide = heroSlides[activeHeroSlide];
  const HeroKickerIcon = activeSlide.KickerIcon;

  return (
    <div className="mp-page">
      <header className="market-header">
        <div className="market-container market-header-inner">
          <div className="market-header-brand-group">
            <BrandLink className="market-brand" />
          </div>
          <div className="market-location-control">
            <button
              aria-describedby={locationMessage ? "mp-location-message" : undefined}
              aria-label={deliveryCity
                ? `Delivery location, approximately ${deliveryCity}. Click to update.`
                : "Use your device location to find your nearest city"}
              aria-busy={isLocating}
              className="market-location-button"
              disabled={isLocating}
              onClick={findMyLocation}
              type="button"
            >
              <MapPin aria-hidden="true" size={19} />
              <span className="market-location-copy">
                <small>{deliveryCity ? "Approximate location" : "Deliver to"}</small>
                <strong>{isLocating ? "Finding city..." : deliveryCity ?? "Use my location"}</strong>
              </span>
              <ChevronDown aria-hidden="true" size={14} />
            </button>
            {locationMessage && (
              <span className="market-location-message" id="mp-location-message" role="status">
                {locationMessage}
              </span>
            )}
          </div>
          <form
            className="market-header-search mp-header-search"
            onSubmit={(event) => event.preventDefault()}
          >
            <Search aria-hidden="true" size={19} />
            <input
              aria-label="Search products and categories"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search products..."
              value={query}
            />
          </form>
          <nav className="market-primary-nav" aria-label="Main navigation">
            <Link aria-current="page" className="is-active" href="/mp"><Store aria-hidden="true" size={15} /><span>Marketplace</span></Link>
            <Link href="/services"><HardHat aria-hidden="true" size={15} /><span>Artisans</span></Link>
            <Link href="/food"><Utensils aria-hidden="true" size={15} /><span>Food</span></Link>
            <Link href="/storage"><Warehouse aria-hidden="true" size={15} /><span>Storage</span></Link>
            <Link href="/#earn-with-us"><UsersRound aria-hidden="true" size={15} /><span>Earn With Us</span></Link>
          </nav>
          <nav className="market-account-actions" aria-label="Account">
            <Link
              aria-label={`Cart, ${cartCount} items`}
              className="market-cart-button market-cart-button-desktop"
              href="/mp/cart"
            >
              <ShoppingCart aria-hidden="true" size={20} />
              <span aria-hidden="true" className="market-cart-count">{cartCount}</span>
            </Link>
            <MpAccountMenu signedInUser={signedInUser} />
          </nav>
          <Link
            aria-label={`Cart, ${cartCount} items`}
            className="market-cart-button market-cart-button-mobile"
            href="/mp/cart"
          >
            <ShoppingCart aria-hidden="true" size={20} />
            <span aria-hidden="true" className="market-cart-count">{cartCount}</span>
          </Link>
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
          <nav className="mp-desktop-category-row" aria-label="Marketplace categories">
            {categoryLinks.map(([label, Icon]) => (
              <button key={label} type="button" onClick={() => setQuery(label.split(" & ")[0])}><Icon size={18} /><span>{label}</span></button>
            ))}
          </nav>
        </div>

        <section
          aria-label="Featured marketplace offers"
          aria-roledescription="carousel"
          className="mp-top-grid"
        >
          <div className="mp-promo">
            <Image
              alt={activeSlide.alt}
              fill
              key={activeSlide.image}
              priority={activeHeroSlide === 0}
              sizes="100vw"
              src={activeSlide.image}
            />
            <div
              aria-label={`Slide ${activeHeroSlide + 1} of ${heroSlides.length}`}
              className="mp-promo-copy"
              key={activeSlide.kicker}
            >
              <div className="mp-promo-kicker">
                <HeroKickerIcon aria-hidden="true" size={15} />
                <span>{activeSlide.kicker}</span>
              </div>
              <h1>{activeSlide.title}</h1>
              <p>{activeSlide.description}</p>
              <div className="mp-promo-actions">
                {activeSlide.primary && (
                  <Link className="mp-promo-primary" href={activeSlide.primaryHref}>
                    {activeSlide.primary}
                  </Link>
                )}
                <Link
                  className={activeSlide.primary ? "mp-promo-secondary" : "mp-promo-primary"}
                  href={activeSlide.secondaryHref}
                >
                  {activeSlide.secondary}
                </Link>
              </div>
            </div>
            <div className="mp-promo-controls" aria-label="Featured offer controls">
              <button aria-label="Previous featured offer" onClick={() => showHeroSlide(-1)} type="button">
                <ChevronLeft aria-hidden="true" size={18} />
              </button>
              <div className="mp-promo-dots" role="group" aria-label="Choose a featured offer">
                {heroSlides.map((slide, index) => (
                  <button
                    aria-label={`Show offer ${index + 1}: ${slide.kicker}`}
                    aria-pressed={index === activeHeroSlide}
                    className={index === activeHeroSlide ? "is-active" : ""}
                    key={slide.kicker}
                    onClick={() => setActiveHeroSlide(index)}
                    type="button"
                  />
                ))}
              </div>
              <button aria-label="Next featured offer" onClick={() => showHeroSlide(1)} type="button">
                <ChevronRight aria-hidden="true" size={18} />
              </button>
            </div>
          </div>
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

      <nav aria-label="Mobile navigation" className="mobile-bottom-nav">
        <Link className="mobile-bottom-nav-item" href="/">
          <House aria-hidden="true" size={21} />
          <span>Home</span>
        </Link>
        <button
          aria-current="page"
          aria-expanded={showMobileMenu}
          className="mobile-bottom-nav-item is-active"
          onClick={() => setShowMobileMenu(true)}
          type="button"
        >
          <LayoutGrid aria-hidden="true" size={21} />
          <span>Hubs</span>
        </button>
        <Link aria-label={`Cart, ${cartCount} items`} className="mobile-bottom-nav-item mobile-bottom-nav-cart" href="/mp/cart">
          <span className="mobile-bottom-nav-cart-icon">
            <ShoppingCart aria-hidden="true" size={21} />
            <span aria-hidden="true" className="mobile-bottom-nav-count">{cartCount}</span>
          </span>
          <span>Cart</span>
        </Link>
        <Link
          className="mobile-bottom-nav-item"
          href={signedInUser ? signedInUser.dashboardHref ?? "/dashboard" : "/login"}
        >
          <span className={`mobile-bottom-nav-avatar${signedInUser ? " is-signed-in" : ""}`}>
            <UserRound aria-hidden="true" size={20} />
          </span>
          <span>{signedInUser?.displayName ?? "Get started"}</span>
        </Link>
      </nav>
    </div>
  );
}

function MpAccountMenu({
  signedInUser,
}: {
  signedInUser?: { displayName: string; dashboardHref?: string };
}) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dashboardHref = signedInUser?.dashboardHref ?? "/dashboard";

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="market-account-menu" ref={menuRef}>
      <button
        aria-controls="mp-account-dropdown"
        aria-expanded={isOpen}
        className={`market-join-button ${signedInUser
          ? "market-user-button"
          : "market-get-started-button market-auth-menu-trigger"}`}
        onClick={() => setIsOpen((open) => !open)}
        ref={triggerRef}
        type="button"
      >
        <UserRound aria-hidden="true" size={17} />
        <span>{signedInUser ? `Hi, ${signedInUser.displayName}` : "Get Started"}</span>
        {signedInUser && <ChevronDown aria-hidden="true" className="market-account-chevron" size={16} />}
      </button>
      <div
        className={`market-account-dropdown${signedInUser ? "" : " market-auth-dropdown"}`}
        hidden={!isOpen}
        id="mp-account-dropdown"
      >
        {signedInUser ? (
          <>
            <Link href={dashboardHref} onClick={() => setIsOpen(false)}>My Dashboard</Link>
            <form action={signOutAction}>
              <button type="submit">Sign out</button>
            </form>
          </>
        ) : (
          <>
            <Link className="market-auth-sign-in" href="/login" onClick={() => setIsOpen(false)}>
              <UserRound aria-hidden="true" size={16} />
              Sign In
            </Link>
            <Link className="market-auth-sign-up" href="/signup" onClick={() => setIsOpen(false)}>
              <UserRound aria-hidden="true" size={16} />
              Sign Up
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
