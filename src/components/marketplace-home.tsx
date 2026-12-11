"use client";

import Link from "next/link";
import Image from "next/image";
import { BrandLink } from "@/components/brand-link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { signOutAction } from "@/app/actions";
import { addToCart, cartCount as getCartCount } from "@/lib/cart";
import {
  ArrowRight,
  BadgeCheck,
  Bike,
  BriefcaseBusiness,
  ChartNoAxesColumnIncreasing,
  ChevronDown,
  ChevronRight,
  Clock3,
  Coins,
  Gift,
  HardHat,
  Headphones,
  Heart,
  Link2,
  Camera,
  MessageCircle,
  Play,
  Music2,
  Menu,
  MapPin,
  Search,
  ShieldCheck,
  ShoppingCart,
  Store,
  Utensils,
  UserRound,
  UsersRound,
  X,
  Zap,
  Warehouse,
  PackageCheck,
  ReceiptText,
} from "lucide-react";
import {
  marketplaceProducts,
  type MarketplaceProduct,
} from "@/lib/marketplace-products";
import { storageSpaces } from "@/lib/storage-spaces";
import { DiscoveryVerticals } from "@/components/discovery-verticals";

const productCategories = ["All", "Groceries", "Fashion", "Electronics", "Home", "Beauty"];

const nearbyProducts: MarketplaceProduct[] = [
  {
    id: "fresh-market-basket",
    name: "Fresh market produce basket",
    category: "Groceries",
    price: 8500,
    previousPrice: 10000,
    rating: "4.8",
    image: "/market.png",
  },
  marketplaceProducts[0],
  marketplaceProducts[1],
  marketplaceProducts[7],
  marketplaceProducts[11],
];

const serviceListings = [
  "Plumbing call-out",
  "Electrical repairs",
  "Home painting",
  "Carpentry and fittings",
  "Appliance repairs",
  "Deep home cleaning",
];

const riderBenefits = [
  {
    title: "Local Deliveries",
    description: "Help bring orders from nearby stores to customers in your city.",
    icon: Bike,
  },
  {
    title: "Clear Pickup Details",
    description: "Get the information you need before taking on a delivery.",
    icon: Zap,
  },
  {
    title: "Choose Your Availability",
    description: "Tell us when you are available and where you can ride.",
    icon: Clock3,
  },
  {
    title: "People-First Support",
    description: "Talk with our team about delivery opportunities and requirements.",
    icon: ShieldCheck,
  },
];

const trustFeatures = [
  {
    title: "Clear Checkout Totals",
    description: "Review item prices and applicable delivery fees before you pay.",
    icon: ReceiptText,
  },
  {
    title: "Verified Payments",
    description: "Payments are checked before an order is marked as paid.",
    icon: ShieldCheck,
  },
  {
    title: "Order Updates",
    description: "See order and shipment updates in your account as they arrive.",
    icon: Clock3,
  },
  {
    title: "Order Details in One Place",
    description: "Keep your items, order status and delivery information together.",
    icon: PackageCheck,
  },
  {
    title: "Support for Your Order",
    description: "Contact our team if you have a question about a purchase.",
    icon: UsersRound,
  },
  {
    title: "Help When You Need It",
    description: "Reach our support team by email for account or order assistance.",
    icon: Headphones,
  },
];

const homeFaqs = [
  {
    question: "How does SpaciMore work?",
    answer: "Browse products, services and storage listings. For eligible products, checkout shows your order total before you pay, and you can follow order updates from your account.",
  },
  {
    question: "What areas do you deliver to?",
    answer: "Delivery availability depends on the seller, your order and destination. Enter your delivery details at checkout to see the available options before paying.",
  },
  {
    question: "How do I pay for my order?",
    answer: "Pay for eligible orders through the secure Paystack checkout. SpaciMore verifies payment before an order is marked as paid. Never share your password or one-time verification code.",
  },
  {
    question: "What if an item is unavailable?",
    answer: "Availability can change. If a seller cannot fulfill an item in an order you have already placed, contact support with your order number for help.",
  },
  {
    question: "How are delivery fees calculated?",
    answer: "Any delivery fee for your order is shown in the checkout total before payment. The fee can vary depending on the order and delivery destination.",
  },
  {
    question: "How can I ask about delivery or earning opportunities?",
    answer: "Our team can share information about opportunities currently available. Contact support with your city and the kind of opportunity you are interested in.",
  },
];

const searchableProducts = [nearbyProducts[0], ...marketplaceProducts];
const popularSearches = ["Groceries", "Fashion", "Electronics", "Storage", "Plumbing"];

const featuredPromotions = [
  {
    title: "Shop",
    subtitle: "Great Local Products",
    href: "/mp",
    image: "https://images.pexels.com/photos/7990381/pexels-photo-7990381.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center",
  },
  {
    title: "Book A Pro",
    subtitle: "Trusted local artisans",
    href: "/services",
    image: "https://images.pexels.com/photos/4625626/pexels-photo-4625626.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center 42%",
  },
  {
    title: "Order Food",
    subtitle: "Restaurants across Nigeria",
    href: "/food",
    image: "https://images.pexels.com/photos/9461790/pexels-photo-9461790.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center",
  },
  {
    title: "Find Storage",
    subtitle: "Space when you need it",
    href: "/storage",
    image: "https://images.pexels.com/photos/4483938/pexels-photo-4483938.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center",
  },
  {
    title: "Agents",
    subtitle: "Products and inspections",
    href: "#earn-with-us",
    image: "https://images.pexels.com/photos/8815820/pexels-photo-8815820.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center 42%",
  },
  {
    title: "Earn Rewards",
    subtitle: "Share & Get Paid",
    href: "#earn-with-us",
    image: "https://images.pexels.com/photos/5486778/pexels-photo-5486778.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center",
  },
  {
    title: "Spacekoins",
    subtitle: "Vouchers and coins",
    href: "#popular",
    image: "https://images.pexels.com/photos/6771899/pexels-photo-6771899.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center",
  },
] as const;

const heroSlides = [
  {
    kicker: "One Marketplace, Every Opportunity",
    title: <>Buy, sell and grow<br /><span>together.</span></>,
    description: "Discover trusted products and services, store goods nearby, and earn from every connection you make",
    primary: "Shop Now",
    secondary: "Be a Vendor",
    primaryHref: "/mp",
    secondaryHref: "/signup?role=seller",
    image: "/shopping 1.svg",
    alt: "People shopping in a busy store",
    KickerIcon: Store,
  },
  {
    kicker: "Local Skills, Trusted Professionals",
    title: <>Book a service<br /><span>near you.</span></>,
    description: "Find reliable artisans for repairs, installations and everyday jobs, or offer the skills you already have",
    primary: "Book a Service",
    secondary: "Be an Artisan",
    primaryHref: "/services",
    secondaryHref: "/services",
    image: "/construction 1.svg",
    alt: "An artisan working on a service",
    KickerIcon: HardHat,
  },
  {
    kicker: "Space When and Where You Need It",
    title: <>Rent storage<br /><span>or earn from space.</span></>,
    description: "Find secure nearby storage for your goods, or list available space and turn unused rooms into income",
    primary: "Find Storage",
    secondary: "List Your Space",
    primaryHref: "/storage",
    secondaryHref: "/signup",
    image: "/storage.png",
    alt: "Secure storage space",
    KickerIcon: Warehouse,
  },
  {
    kicker: "Connect People, Properties and Opportunity",
    title: <>Become a trusted<br /><span>agent.</span></>,
    description: "Help people find landlords, properties and vehicle dealers while earning on every successful connection",
    primary: null,
    secondary: "Become an Agent",
    primaryHref: "/signup",
    secondaryHref: "/signup",
    image: "/agent 1.svg",
    alt: "Agent connecting people to property opportunities",
    KickerIcon: UsersRound,
  },
  {
    kicker: "Share More, Earn Everywhere",
    title: <>Grow with<br /><span>affiliate marketing.</span></>,
    description: "Recommend products and services you trust, share your unique links and earn rewards from every conversion",
    primary: "Start Sharing",
    secondary: "Become an Affiliate",
    primaryHref: "#earn-with-us",
    secondaryHref: "/signup",
    image: "/Affiliate 1.svg",
    alt: "Affiliate marketer earning rewards",
    KickerIcon: Link2,
  },
  {
    kicker: "Every Order Counts",
    title: <>Earn rewards<br /><span>and vouchers.</span></>,
    description: "Shop, refer and complete everyday activities to unlock vouchers, rewards and more value from SpaciMore",
    primary: "Explore Rewards",
    secondary: "Get Started",
    primaryHref: "#popular",
    secondaryHref: "/signup",
    image: "/spacikoin 1.svg",
    alt: "Rewards, vouchers and coins",
    KickerIcon: Coins,
  },
];

function matchesSearchTerms(value: string, searchTerm: string) {
  const normalizedValue = value.toLowerCase();
  return searchTerm.split(/\s+/).every((term) => normalizedValue.includes(term));
}

function formatPrice(price: number) {
  return `₦${price.toLocaleString("en-NG")}`;
}

function NearbyProductCard({
  product,
  onAdd,
  isSaved,
  onToggleSaved,
}: {
  product: MarketplaceProduct;
  onAdd: () => void;
  isSaved: boolean;
  onToggleSaved: () => void;
}) {
  const discount = Math.round(
    (1 - product.price / product.previousPrice) * 100,
  );

  return (
    <article className="nearby-product">
      <div className="nearby-product-media">
        <div
          aria-label={product.name}
          className="nearby-product-image"
          role="img"
          style={{
            backgroundImage: product.image.startsWith("/") || product.image.startsWith("http")
              ? `url(${product.image})`
              : `url(https://images.unsplash.com/${product.image}?auto=format&fit=crop&w=440&q=80)`,
          }}
        />
        <span aria-hidden="true" className="nearby-product-category">{product.category}</span>
        <button
          aria-label={isSaved ? `Remove ${product.name} from saved items` : `Save ${product.name}`}
          aria-pressed={isSaved}
          className={`nearby-save-product${isSaved ? " is-saved" : ""}`}
          onClick={onToggleSaved}
          type="button"
        >
          <Heart aria-hidden="true" fill={isSaved ? "currentColor" : "none"} size={16} />
        </button>
      </div>
      <div className="nearby-product-info">
        <div className="nearby-product-location">
          {product.live ? <span /> : <span><MapPin aria-hidden="true" size={12} /> Benin City, Edo</span>}
          <span className="nearby-verified">Verified</span>
        </div>
        <p className="nearby-product-name">
          {product.live ? <Link href={`/mp/products/${product.id}`}>{product.name}</Link> : product.name}
        </p>
        <div className="nearby-product-bottom">
          <div>
            <strong>{formatPrice(product.price)}</strong>
            {discount > 0 && <del>{formatPrice(product.previousPrice)}</del>}
          </div>
          <button aria-label={`Add ${product.name} to cart`} onClick={onAdd} type="button">
            <ShoppingCart aria-hidden="true" size={15} />
          </button>
        </div>
      </div>
    </article>
  );
}

function MarketplaceSearchOverlay({
  query,
  onQueryChange,
  onClose,
  onSelectResult,
  products,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  onClose: () => void;
  onSelectResult: (destination: "products" | "services" | "storage", query?: string) => void;
  products: MarketplaceProduct[];
}) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchTerm = query.trim().toLowerCase();
  const matchingProducts = useMemo(
    () =>
      searchTerm
        ? products.filter((product) =>
            matchesSearchTerms(`${product.name} ${product.category}`, searchTerm),
          )
        : [],
    [products, searchTerm],
  );
  const matchingServices = useMemo(
    () =>
      searchTerm
        ? serviceListings.filter((service) => matchesSearchTerms(service, searchTerm))
        : [],
    [searchTerm],
  );
  const matchingStorage = useMemo(
    () => {
      if (!searchTerm) return [];
      const locationSearch = searchTerm.replace(/\bstorage\b/g, "").trim();
      return storageSpaces.filter(
        (space) =>
          !locationSearch ||
          matchesSearchTerms(`${space.name} ${space.location} ${space.detail}`, locationSearch),
      );
    },
    [searchTerm],
  );

  useEffect(() => {
    searchInputRef.current?.focus();
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return (
    <div className="market-search-overlay">
      <section
        aria-label="Search the SpaciMore marketplace"
        aria-modal="true"
        className="market-search-dialog"
        role="dialog"
      >
        <form
          className="market-search-overlay-form"
          onSubmit={(event) => {
            event.preventDefault();
            onSelectResult("products", query);
          }}
          role="search"
        >
          <Search aria-hidden="true" size={22} />
          <input
            aria-label="Search products, services, and storage"
            autoComplete="off"
            onChange={(event) => onQueryChange(event.currentTarget.value)}
            placeholder="Search anything on SpaciMore"
            ref={searchInputRef}
            type="search"
            value={query}
          />
          {query && (
            <button
              aria-label="Clear search"
              className="market-search-clear"
              onClick={() => onQueryChange("")}
              type="button"
            >
              <X aria-hidden="true" size={18} />
            </button>
          )}
          <button aria-label="Close search" className="market-search-close" onClick={onClose} type="button">
            <X aria-hidden="true" size={21} />
          </button>
        </form>

        <div className="market-search-results" aria-live="polite">
          {!searchTerm ? (
            <section className="popular-searches">
              <h2>Popular searches</h2>
              <div>
                {popularSearches.map((search) => (
                  <button key={search} onClick={() => onQueryChange(search)} type="button">
                    <Search aria-hidden="true" size={14} />
                    {search}
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <>
              {matchingProducts.length > 0 && (
                <section className="search-result-group">
                  <h2>Products <span>{matchingProducts.length}</span></h2>
                  {matchingProducts.map((product) => (
                    <button
                      className="market-search-result"
                      key={product.id}
                      onClick={() => onSelectResult("products", product.name)}
                      type="button"
                    >
                      <span className="search-result-icon"><ShoppingCart aria-hidden="true" size={17} /></span>
                      <span><strong>{product.name}</strong><small>{product.category} · {formatPrice(product.price)}</small></span>
                      <ChevronRight aria-hidden="true" size={17} />
                    </button>
                  ))}
                </section>
              )}
              {matchingServices.length > 0 && (
                <section className="search-result-group">
                  <h2>Services <span>{matchingServices.length}</span></h2>
                  {matchingServices.map((service) => (
                    <button
                      className="market-search-result"
                      key={service}
                      onClick={() => onSelectResult("services")}
                      type="button"
                    >
                      <span className="search-result-icon"><BriefcaseBusiness aria-hidden="true" size={17} /></span>
                      <span><strong>{service}</strong><small>Book a trusted professional</small></span>
                      <ChevronRight aria-hidden="true" size={17} />
                    </button>
                  ))}
                </section>
              )}
              {matchingStorage.length > 0 && (
                <section className="search-result-group">
                  <h2>Storage spaces <span>{matchingStorage.length}</span></h2>
                  {matchingStorage.map((space) => (
                    <button
                      className="market-search-result"
                      key={space.name}
                      onClick={() => onSelectResult("storage")}
                      type="button"
                    >
                      <span className="search-result-icon"><Warehouse aria-hidden="true" size={17} /></span>
                      <span><strong>{space.name}</strong><small>{space.location} · {formatPrice(space.price)}/day</small></span>
                      <ChevronRight aria-hidden="true" size={17} />
                    </button>
                  ))}
                </section>
              )}
              {!matchingProducts.length && !matchingServices.length && !matchingStorage.length && (
                <p className="market-search-empty">No matches found. Try a product, service, category, or location.</p>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function MobileMarketplaceMenu({
  isOpen,
  onClose,
  signedInUser,
}: {
  isOpen: boolean;
  onClose: () => void;
  signedInUser?: { displayName: string; dashboardHref?: string };
}) {
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  return (
    <div
      aria-hidden={!isOpen}
      className={`mobile-market-menu${isOpen ? " is-open" : ""}`}
    >
      <nav aria-label="Mobile main navigation" className="mobile-market-menu-links">
        <Link href="/mp" onClick={onClose}><Store aria-hidden="true" size={20} /><span>MarketPlace</span></Link>
        <Link href="/services" onClick={onClose}><HardHat aria-hidden="true" size={20} /><span>Services</span></Link>
        <Link href="/food" onClick={onClose}><Utensils aria-hidden="true" size={20} /><span>Order Food</span></Link>
        <Link href="/storage" onClick={onClose}><Warehouse aria-hidden="true" size={20} /><span>Find Storage</span></Link>
        <a href="#earn-with-us" onClick={onClose}><UsersRound aria-hidden="true" size={20} /><span>Agents</span></a>
        <a href="#earn-with-us" onClick={onClose}><Gift aria-hidden="true" size={20} /><span>Earn Rewards</span></a>
      </nav>
      <div className="mobile-market-menu-actions">
        {signedInUser ? (
          <>
            <Link className="mobile-market-login" href={signedInUser.dashboardHref ?? "/dashboard"} onClick={onClose}>My Account</Link>
            <form action={signOutAction}>
              <button className="mobile-market-get-started" type="submit">Sign Out</button>
            </form>
          </>
        ) : (
          <>
            <Link className="mobile-market-login" href="/login" onClick={onClose}>Log In</Link>
            <Link className="mobile-market-get-started" href="/signup" onClick={onClose}>Get Started</Link>
          </>
        )}
      </div>
    </div>
  );
}

export function MarketplaceHome({
  signedInUser,
  liveProducts,
}: {
  signedInUser?: { displayName: string; dashboardHref?: string };
  liveProducts?: MarketplaceProduct[];
}) {
  const [query, setQuery] = useState("");
  const [cartCount, setCartCount] = useState(0);
  const [savedItems, setSavedItems] = useState<Set<string>>(new Set());
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [activeHeroSlide, setActiveHeroSlide] = useState(0);

  useEffect(() => {
    const slideTimer = window.setInterval(() => {
      setActiveHeroSlide((current) => (current + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(slideTimer);
  }, []);

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => setCartCount(getCartCount()), 0);
    const refreshCart = () => setCartCount(getCartCount());
    window.addEventListener("spacimore-cart-change", refreshCart);
    return () => {
      window.clearTimeout(initialRefresh);
      window.removeEventListener("spacimore-cart-change", refreshCart);
    };
  }, []);

  // Real catalog products replace the sample listings as soon as any are live.
  const hasLiveProducts = Boolean(liveProducts?.length);
  const browseProducts = hasLiveProducts ? liveProducts! : nearbyProducts;
  const searchProducts = hasLiveProducts ? liveProducts! : searchableProducts;
  const categoryFilters = useMemo(
    () => hasLiveProducts
      ? ["All", ...Array.from(new Set(liveProducts!.map((product) => product.category))).sort()]
      : productCategories,
    [hasLiveProducts, liveProducts],
  );

  const filteredProducts = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();
    const products = searchTerm ? searchProducts : browseProducts;
    return products.filter(
      (product) =>
        (selectedCategory === "All" || product.category === selectedCategory) &&
        (!searchTerm ||
          `${product.name} ${product.category}`.toLowerCase().includes(searchTerm)),
    );
  }, [query, selectedCategory, browseProducts, searchProducts]);

  const toggleSaved = (productId: string) => {
    setSavedItems((current) => {
      const next = new Set(current);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const closeSearch = useCallback(() => setShowSearch(false), []);
  const closeMobileMenu = useCallback(() => setShowMobileMenu(false), []);

  const selectSearchResult = useCallback(
    (destination: "products" | "services" | "storage", selectedQuery?: string) => {
      if (destination === "products") {
        setSelectedCategory("All");
        setQuery(selectedQuery ?? searchQuery);
      }

      closeSearch();
      window.setTimeout(() => {
        const target = destination === "products" ? "#popular" : `#${destination}`;
        document.querySelector(target)?.scrollIntoView({ behavior: "smooth" });
      }, 0);
    },
    [closeSearch, searchQuery],
  );

  return (
    <div className="marketplace-page">
      <span className="visually-hidden" aria-live="polite">
        {cartCount > 0 ? `${cartCount} items in cart` : ""}
      </span>

      <header className="market-header">
        <div className="market-container market-header-inner">
          <div className="market-header-brand-group">
            <BrandLink className="market-brand" />
            <button
              aria-expanded={showMobileMenu}
              aria-label={showMobileMenu ? "Close menu" : "Open menu"}
              className="mobile-menu-toggle"
              onClick={() => setShowMobileMenu((isOpen) => !isOpen)}
              type="button"
            >
              <span className="mobile-menu-icon" aria-hidden="true">
                <Menu size={23} />
                <X size={23} />
              </span>
            </button>
          </div>
          <nav className="market-primary-nav" aria-label="Main navigation">
            <Link href="/mp">Marketplace</Link>
            <Link href="/services">Services</Link>
            <Link href="/food">Food</Link>
            <Link href="/storage">Storage</Link>
            <a href="#earn-with-us">Earn With Us</a>
          </nav>
          <nav className="market-account-actions" aria-label="Account">
            <button
              aria-label="Search SpaciMore"
              className="market-header-search"
              onClick={() => setShowSearch(true)}
              type="button"
            >
              <Search aria-hidden="true" size={19} />
            </button>
            {signedInUser && (
              <Link aria-label={`Cart, ${cartCount} items`} className="market-cart-button" href="/mp/cart">
                <ShoppingCart aria-hidden="true" size={20} />
                <span className="market-cart-count">{cartCount}</span>
              </Link>
            )}
            {signedInUser ? (
              <>
                <Link className="market-join-button market-dashboard-button" href={signedInUser.dashboardHref ?? "/dashboard/account/overview"}>
                  My Dashboard
                </Link>
                <Link className="market-join-button market-user-button" href={signedInUser.dashboardHref ?? "/dashboard"}>
                  <UserRound aria-hidden="true" size={18} />
                  <span>Hi, {signedInUser.displayName}</span>
                </Link>
                <form action={signOutAction} className="market-signout-form">
                  <button className="market-signout-button" type="submit">Sign out</button>
                </form>
              </>
            ) : (
              <>
                <Link className="market-login-link" href="/login">Log In</Link>
                <Link className="market-join-button market-get-started-button" href="/signup">
                  Get Started
                </Link>
              </>
            )}
          </nav>
        </div>
        <MobileMarketplaceMenu
          isOpen={showMobileMenu}
          onClose={closeMobileMenu}
          signedInUser={signedInUser}
        />
      </header>

      {showSearch && (
        <MarketplaceSearchOverlay
          onClose={closeSearch}
          onQueryChange={setSearchQuery}
          onSelectResult={selectSearchResult}
          products={searchProducts}
          query={searchQuery}
        />
      )}
      <main className="market-container market-main">
        <section className="market-hero-layout" aria-label="Featured offers">
          {heroSlides.map((slide, index) => {
            const KickerIcon = slide.KickerIcon;
            return (
              <div
                aria-hidden={index !== activeHeroSlide}
                className={`market-promo${index === activeHeroSlide ? " is-active" : ""}`}
                key={slide.kicker}
              >
                <div className="promo-copy">
                  <div className="promo-kicker">
                    <span className="promo-kicker-icon" aria-hidden="true"><KickerIcon size={14} /></span>
                    <span>{slide.kicker}</span>
                  </div>
                  <h1>{slide.title}</h1>
                  <h3>{slide.description}</h3>
                  <div className="promo-actions">
                    {slide.primary && (
                      <Link className="promo-primary-action" href={slide.primaryHref}>
                        {slide.primary}
                      </Link>
                    )}
                    <Link className="promo-secondary-action" href={slide.secondaryHref}>{slide.secondary}</Link>
                  </div>
                  <ul className="promo-highlights" aria-label="Marketplace benefits">
                    <li><BadgeCheck aria-hidden="true" size={17} />Verified Sellers</li>
                    <li><MapPin aria-hidden="true" size={17} />Local Fulfilment</li>
                    <li><Gift aria-hidden="true" size={17} />Rewards on every order</li>
                    <li><BadgeCheck aria-hidden="true" size={17} />Secure Payments</li>
                  </ul>
                </div>
                <div className="promo-image">
                  <Image
                    alt={slide.alt}
                    fill
                    loading={index === activeHeroSlide ? "eager" : "lazy"}
                    sizes="(max-width: 1020px) 100vw, 48vw"
                    src={slide.image}
                  />
                </div>
              </div>
            );
          })}
          <div className="promo-slide-dots" aria-label="Choose hero slide">
            {heroSlides.map((slide, index) => (
              <button
                aria-label={`Show slide ${index + 1}: ${slide.kicker}`}
                aria-current={index === activeHeroSlide ? "true" : undefined}
                className={index === activeHeroSlide ? "is-active" : ""}
                key={slide.kicker}
                onClick={() => setActiveHeroSlide(index)}
                type="button"
              />
            ))}
          </div>
        </section>

        <div className="market-start-heading">
          <span>START HERE</span>
          <h2>What would you like to do?</h2>
        </div>

        <nav className="market-quick-links" aria-label="Featured promotions">
          {featuredPromotions.map((promotion) => (
            <Link className="deal-tile deal-tile-shop" href={promotion.href} key={promotion.title}>
              <span
                aria-hidden="true"
                className="deal-tile-icon"
                style={{
                  backgroundImage: `url("${promotion.image}")`,
                  backgroundPosition: promotion.imagePosition,
                }}
              />
              <span className="deal-tile-copy">
                <strong>{promotion.title}</strong>
                <small>{promotion.subtitle}</small>
              </span>
            </Link>
          ))}
        </nav>

        <section className="curated-section" id="popular" aria-labelledby="curated-title">
          <div className="curated-heading">
            <div>
              <span>CURATED FOR YOU</span>
              <h2 id="curated-title">Popular Near you</h2>
            </div>
            <Link href="/mp">See all products</Link>
          </div>
          <div className="product-category-filters" aria-label="Filter products by category" role="group">
            {categoryFilters.map((category) => (
              <button
                aria-pressed={selectedCategory === category}
                className={selectedCategory === category ? "is-selected" : ""}
                key={category}
                onClick={() => setSelectedCategory(category)}
                type="button"
              >
                {category}
              </button>
            ))}
          </div>
          {query && (
            <p className="nearby-search-label">
              Showing results for <strong>“{query}”</strong>
            </p>
          )}
          {filteredProducts.length ? (
            <div aria-live="polite" className="nearby-product-grid">
              {filteredProducts.slice(0, 4).map((product) => (
                <NearbyProductCard
                  isSaved={savedItems.has(product.id)}
                  key={product.id}
                  onAdd={() => addToCart(product.id)}
                  onToggleSaved={() => toggleSaved(product.id)}
                  product={product}
                />
              ))}
            </div>
          ) : (
            <p className="nearby-empty-state">No nearby products match this selection yet.</p>
          )}
        </section>

        <DiscoveryVerticals />

        <section className="rider-invitation" aria-labelledby="rider-invitation-title">
          <div className="rider-benefits">
            {riderBenefits.map(({ title, description, icon: Icon }) => (
              <article className="rider-benefit" key={title}>
                <Icon aria-hidden="true" size={33} strokeWidth={2.2} />
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
          <div className="rider-invitation-copy">
            <span className="rider-invitation-label">DELIVERY PARTNER OPPORTUNITIES</span>
            <h2 id="rider-invitation-title">Deliver With <span>SpaciMore</span></h2>
            <p>Own a bike, keke or car? Contact our team to learn about delivery opportunities and rider requirements in your city.</p>
            <Link href="mailto:support@spacimore.com?subject=Delivery%20partner%20interest">
              <Bike aria-hidden="true" size={20} />
              Ask About Rider Roles
              <ChevronRight aria-hidden="true" size={18} />
            </Link>
          </div>
        </section>

        <section className="nearby-storage" id="storage" aria-labelledby="storage-title">
          <div className="nearby-storage-copy">
            <span className="storage-label"><Warehouse aria-hidden="true" size={14} /> NEIGHBORHOOD STORAGE</span>
            <h2 id="storage-title">Store Closer<br />Deliver Faster</h2>
            <p>Verified spaces near your customers help vendors reduce delivery time and keep inventory secure.</p>
            <Link href="/storage">Explore Storage <ChevronRight aria-hidden="true" size={15} /></Link>
          </div>
          <div className="storage-listings">
            {storageSpaces.map((space) => (
              <article className="storage-listing" key={space.name}>
                <div className="storage-listing-top">
                  <span className="storage-listing-icon"><Warehouse aria-hidden="true" size={17} /></span>
                  <span className="storage-verified"><BadgeCheck aria-hidden="true" size={11} /> VERIFIED</span>
                </div>
                <h3>{space.name}</h3>
                <p className="storage-listing-location"><MapPin aria-hidden="true" size={12} /> {space.location}</p>
                <div className="storage-listing-bottom">
                  <span>{space.detail}<strong>{formatPrice(space.price)}<small> /day</small></strong></span>
                  <ChevronRight aria-hidden="true" size={15} />
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="trust-section" aria-labelledby="trust-title">
          <div className="trust-heading">
            <span>WHY SPACIMORE</span>
            <h2 id="trust-title">Built on <strong>Trust &amp; Transparency</strong></h2>
            <p>More clarity at every step, from discovering a product to receiving your order.</p>
          </div>
          <div className="trust-feature-grid">
            {trustFeatures.map(({ title, description, icon: Icon }) => (
              <article className="trust-feature" key={title}>
                <span className="trust-feature-icon"><Icon aria-hidden="true" size={23} /></span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="agent-earnings" id="earn-with-us" aria-labelledby="agent-earnings-title">
          <div className="agent-earnings-copy">
            <span className="agent-earnings-icon"><ChartNoAxesColumnIncreasing aria-hidden="true" size={24} /></span>
            <h2 id="agent-earnings-title">Turn your network into income</h2>
            <p>Share products you love, help local businesses reach new buyers, and earn commission when your links convert.</p>
            <strong>Up to 12% commission <span>·</span> Weekly payouts</strong>
            <Link href="/signup">Become a sales agent <ChevronRight aria-hidden="true" size={16} /></Link>
          </div>
          <div className="agent-rewards-art" aria-label="Weekly earnings and reward points">
            <div className="weekly-earnings"><span>THIS WEEK</span><strong>₦48,500</strong></div>
            <div className="reward-rings"><Gift aria-hidden="true" size={35} /></div>
            <div className="reward-points"><span>REWARD POINTS</span><strong>2,840 pts</strong></div>
          </div>
        </section>

        <section className="home-faq" aria-labelledby="home-faq-title">
          <div className="home-faq-heading">
            <span>FAQS</span>
            <h2 id="home-faq-title">Got Questions?</h2>
            <p>
              Find answers to common questions about SpaciMore.{" "}
              <Link href="/support#support-faq-title">View all FAQs <ArrowRight aria-hidden="true" size={16} /></Link>
            </p>
          </div>
          <div className="home-faq-list">
            {homeFaqs.map(({ question, answer }) => (
              <details className="home-faq-item" key={question}>
                <summary>
                  {question}
                  <ChevronDown aria-hidden="true" size={19} />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="market-footer">
        <div className="market-container footer-main">
          <div className="footer-brand-column">
            <BrandLink className="footer-brand" />
            <p className="footer-tagline">Smart Shopping. Delivered.</p>
            <p className="footer-description">Shop from trusted markets and stores across Nigeria without leaving home.</p>
            <p className="footer-address"><MapPin aria-hidden="true" size={15} /><span>23 Golden Valley Estate,<br />Port Harcourt, Rivers State, Nigeria</span></p>
            <div className="footer-app-title">Get the app</div>
            <div className="footer-app-badges">
              <a href="#" aria-label="Download on the App Store"><span className="footer-app-icon">●</span><span><small>Download on the</small><strong>App Store</strong></span></a>
              <a href="#" aria-label="Get it on Google Play"><span className="footer-app-icon footer-play-icon">▶</span><span><small>GET IT ON</small><strong>Google Play</strong></span></a>
            </div>
            <div className="footer-socials" aria-label="Social links">
              <a href="#" aria-label="Facebook"><MessageCircle size={16} /></a>
              <a href="#" aria-label="Instagram"><Camera size={16} /></a>
              <a href="#" aria-label="YouTube"><Play size={16} /></a>
              <a href="#" aria-label="TikTok"><Music2 size={16} /></a>
            </div>
          </div>

          <nav className="footer-link-column" aria-label="Company">
            <b>Company</b>
            <Link href="/about">About Us</Link>
            <Link href="/signup">Careers</Link>
            <Link href="/signup">Press</Link>
            <Link href="/signup">Blog</Link>
          </nav>
          <nav className="footer-link-column" aria-label="Resources">
            <b>Resources</b>
            <Link href="/about">How It Works</Link>
            <Link href="/signup">Become an Agent</Link>
            <Link href="/sell-on-spacimore">Sell on SpaciMore</Link>
            <Link href="#storage">Locations</Link>
          </nav>
          <nav className="footer-link-column" aria-label="Support">
            <b>Support</b>
            <Link href="/service-center">Help Center</Link>
            <Link href="/contact">Contact Us</Link>
            <Link href="/service-center">Safety</Link>
            <Link href="/service-center">FAQs</Link>
          </nav>
          <nav className="footer-link-column" aria-label="Legal">
            <b>Legal</b>
            <Link href="/terms">Terms of Service</Link>
            <Link href="/privacy-policy">Privacy Policy</Link>
            <Link href="/privacy-policy#cookies-and-security">Cookie Policy</Link>
            <Link href="/return-policy">Refund Policy</Link>
            <Link href="/dashboard/account/close-account">Delete Account</Link>
          </nav>
        </div>

        <div className="footer-info-band">
          <div className="market-container footer-info-grid">
            <nav aria-label="Help and useful links">
              <b>NEED HELP?</b>
              <Link href="/contact">Chat with us</Link>
              <Link href="/service-center">Help Center</Link>
              <Link href="/contact">Contact Us</Link>
            </nav>
            <nav aria-label="Useful links">
              <b>USEFUL LINKS</b>
              <Link href="/service-center">Service Center</Link>
              <Link href="/sell-on-spacimore">Sell on SpaciMore</Link>
              <Link href="/sell-on-spacimore">Vendor Hub</Link>
              <Link href="/return-policy">Return Policy</Link>
            </nav>
            <nav aria-label="About SpaciMore">
              <b>ABOUT SPACIMORE</b>
              <Link href="/about">About us</Link>
              <Link href="/signup">Careers</Link>
              <Link href="/terms">Terms and Conditions</Link>
              <Link href="/privacy-policy">Privacy Notice</Link>
            </nav>
            <nav aria-label="Payment methods">
              <b>PAYMENT METHODS</b>
              <div className="footer-payment-methods"><span>Paystack</span><span>Visa</span><span>Mastercard</span></div>
            </nav>
          </div>
          <div className="market-container footer-bottom"><span>© 2026 SpaciMore. All rights reserved.</span><span>Built for Nigerian communities</span></div>
        </div>
      </footer>

    </div>
  );
}
