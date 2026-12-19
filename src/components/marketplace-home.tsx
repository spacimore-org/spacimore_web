"use client";

import Link from "next/link";
import Image from "next/image";
import { BrandLink } from "@/components/brand-link";
import { MarketplaceFooter } from "@/components/marketplace-footer";
import { MarketplaceCartDrawer } from "@/components/marketplace-cart-drawer";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { signOutAction } from "@/app/actions";
import {
  addToCart,
  cartCount as getCartCount,
} from "@/lib/cart";
import {
  ArrowRight,
  BadgeCheck,
  Bike,
  BriefcaseBusiness,
  ChartNoAxesColumnIncreasing,
  ChevronDown,
  ChevronRight,
  Clock3,
  Gift,
  HardHat,
  Headphones,
  Heart,
  Home,
  LayoutGrid,
  LogOut,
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
import { findNearestDeliveryCity } from "@/lib/delivery-cities";
import { heroSlides } from "@/lib/marketplace-hero-slides";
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
  marketplaceProducts[4],
];

const serviceListings = [
  "Plumbing call-out",
  "Electrical repairs",
  "Home painting",
  "Carpentry and fittings",
  "Appliance repairs",
  "Deep home cleaning",
];

type MobileSheetName = "hubs" | "cart" | "account";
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
    title: "Order Food",
    subtitle: "Restaurants across Nigeria",
    href: "/food",
    image: "https://images.pexels.com/photos/9461790/pexels-photo-9461790.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center",
  },
  {
    title: "Book a Pro",
    subtitle: "Trusted local artisans",
    href: "/services",
    image: "https://images.pexels.com/photos/4625626/pexels-photo-4625626.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center 42%",
  },
  {
    title: "Storage",
    subtitle: "Space when you need it",
    href: "/storage",
    image: "https://images.pexels.com/photos/4483938/pexels-photo-4483938.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center",
  },
  {
    title: "Agent",
    subtitle: "Products and inspections",
    href: "/earn-with-us",
    image: "https://images.pexels.com/photos/8815820/pexels-photo-8815820.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center 42%",
  },
  {
    title: "Spacekoins",
    subtitle: "Vouchers and coins",
    href: "#popular",
    image: "https://images.pexels.com/photos/6771899/pexels-photo-6771899.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center",
  },
  {
    title: "Earn Rewards",
    subtitle: "Share & Get Paid",
    href: "/earn-with-us",
    image: "https://images.pexels.com/photos/5486778/pexels-photo-5486778.jpeg?auto=compress&cs=tinysrgb&w=600",
    imagePosition: "center",
  },
] as const;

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

function MobileMarketplaceBottomNavigation({
  cartCount,
  onOpenSheet,
  signedInUser,
}: {
  cartCount: number;
  onOpenSheet: (sheet: MobileSheetName) => void;
  signedInUser?: { displayName: string; dashboardHref?: string };
}) {
  return (
    <nav aria-label="Mobile navigation" className="mobile-bottom-nav">
      <Link aria-current="page" className="mobile-bottom-nav-item is-active" href="/">
        <Home aria-hidden="true" size={21} />
        <span>Home</span>
      </Link>
      <button
        className="mobile-bottom-nav-item"
        onClick={() => onOpenSheet("hubs")}
        type="button"
      >
        <LayoutGrid aria-hidden="true" size={21} />
        <span>Hubs</span>
      </button>
      <button
        aria-label={`Cart, ${cartCount} items`}
        className="mobile-bottom-nav-item mobile-bottom-nav-cart"
        onClick={() => onOpenSheet("cart")}
        type="button"
      >
        <span className="mobile-bottom-nav-cart-icon">
          <ShoppingCart aria-hidden="true" size={21} />
          <span aria-hidden="true" className="mobile-bottom-nav-count">{cartCount}</span>
        </span>
        <span>Cart</span>
      </button>
      <button
        className="mobile-bottom-nav-item"
        onClick={() => onOpenSheet("account")}
        type="button"
      >
        <span className={`mobile-bottom-nav-avatar${signedInUser ? " is-signed-in" : ""}`}>
          <UserRound aria-hidden="true" size={20} />
        </span>
        <span>{signedInUser?.displayName ?? "Get started"}</span>
      </button>
    </nav>
  );
}

function MobileMarketplaceSheet({
  sheet,
  onClose,
  signedInUser,
}: {
  sheet: MobileSheetName;
  onClose: () => void;
  signedInUser?: { displayName: string; dashboardHref?: string };
}) {
  if (sheet === "cart") return <MarketplaceCartDrawer onClose={onClose} />;

  const isHubs = sheet === "hubs";
  const title = isHubs
    ? "Explore hubs"
    : signedInUser
      ? `Welcome, ${signedInUser.displayName}`
      : "Get started";
  const dashboardHref = signedInUser?.dashboardHref ?? "/dashboard/account/overview";

  return (
    <div
      className="mobile-sheet-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="mobile-sheet-title"
        aria-modal="true"
        className={`mobile-action-sheet${isHubs ? " mobile-hubs-sheet" : " mobile-account-sheet"}`}
        role="dialog"
      >
        <header className="mobile-sheet-header">
          <div className="mobile-sheet-handle" />
          <h2 id="mobile-sheet-title">{title}</h2>
          <button aria-label="Close menu" className="mobile-sheet-close" onClick={onClose} type="button">
            <X aria-hidden="true" size={20} />
          </button>
        </header>
        {isHubs ? (
          <nav aria-label="Hubs" className="mobile-hubs-grid">
            <Link href="/mp" onClick={onClose}><Store aria-hidden="true" size={21} /><span>Marketplace</span></Link>
            <Link href="/services" onClick={onClose}><HardHat aria-hidden="true" size={21} /><span>Artisans</span></Link>
            <Link href="/food" onClick={onClose}><Utensils aria-hidden="true" size={21} /><span>Order Food</span></Link>
            <Link href="/storage" onClick={onClose}><Warehouse aria-hidden="true" size={21} /><span>Find Storage</span></Link>
            <Link href="/earn-with-us" onClick={onClose}><UsersRound aria-hidden="true" size={21} /><span>Agents</span></Link>
            <Link href="/earn-with-us" onClick={onClose}><Gift aria-hidden="true" size={21} /><span>Earn Rewards</span></Link>
          </nav>
        ) : signedInUser ? (
          <div className="mobile-account-sheet-actions">
            <Link href={dashboardHref} onClick={onClose}>
              <UserRound aria-hidden="true" size={19} />
              My Account
            </Link>
            <form action={signOutAction}>
              <button type="submit">
                <LogOut aria-hidden="true" size={19} />
                Sign Out
              </button>
            </form>
          </div>
        ) : (
          <div className="mobile-account-sheet-actions">
            <Link href="/login" onClick={onClose}>
              <UserRound aria-hidden="true" size={19} />
              Sign In
            </Link>
            <Link href="/signup" onClick={onClose}>
              <UserRound aria-hidden="true" size={19} />
              Sign Up
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}

function MarketplaceAccountMenu({
  signedInUser,
}: {
  signedInUser: { displayName: string; dashboardHref?: string };
}) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const dashboardHref = signedInUser.dashboardHref ?? "/dashboard/account/overview";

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
        menuRef.current?.querySelector<HTMLButtonElement>(".market-user-button")?.focus();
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
        aria-controls="market-account-dropdown"
        aria-expanded={isOpen}
        className="market-join-button market-user-button"
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        <UserRound aria-hidden="true" size={18} />
        <span>Hi, {signedInUser.displayName}</span>
        <ChevronDown aria-hidden="true" className="market-account-chevron" size={16} />
      </button>
      <div
        className="market-account-dropdown"
        hidden={!isOpen}
        id="market-account-dropdown"
      >
        <Link href={dashboardHref} onClick={() => setIsOpen(false)}>
          My Dashboard
        </Link>
        <form action={signOutAction}>
          <button type="submit">Sign out</button>
        </form>
      </div>
    </div>
  );
}

function MarketplaceAuthMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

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
        aria-controls="market-auth-dropdown"
        aria-expanded={isOpen}
        className="market-join-button market-get-started-button market-auth-menu-trigger"
        onClick={() => setIsOpen((open) => !open)}
        ref={triggerRef}
        type="button"
      >
        <UserRound aria-hidden="true" size={17} />
        <span>Get Started</span>
      </button>
      <div
        className="market-account-dropdown market-auth-dropdown"
        hidden={!isOpen}
        id="market-auth-dropdown"
      >
        <Link
          className="market-auth-sign-in"
          href="/login"
          onClick={() => setIsOpen(false)}
        >
          <UserRound aria-hidden="true" size={16} />
          Sign In
        </Link>
        <Link
          className="market-auth-sign-up"
          href="/signup"
          onClick={() => setIsOpen(false)}
        >
          <UserRound aria-hidden="true" size={16} />
          Sign Up
        </Link>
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
  const [mobileSheet, setMobileSheet] = useState<MobileSheetName | null>(null);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [activeHeroSlide, setActiveHeroSlide] = useState(0);
  const [deliveryCity, setDeliveryCity] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");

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

  useEffect(() => {
    if (!mobileSheet || mobileSheet === "cart") return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileSheet(null);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileSheet]);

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
  const closeMobileSheet = useCallback(() => setMobileSheet(null), []);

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
          </div>
          <div className="market-location-control">
            <button
              aria-describedby={locationMessage ? "market-location-message" : undefined}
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
              <span
                className="market-location-message"
                id="market-location-message"
                role="status"
              >
                {locationMessage}
              </span>
            )}
          </div>
          <button
            aria-label="Search SpaciMore"
            className="market-header-search"
            onClick={() => setShowSearch(true)}
            type="button"
          >
            <Search aria-hidden="true" size={19} />
            <span className="market-header-search-prompt">Search...</span>
          </button>
          <nav className="market-primary-nav" aria-label="Main navigation">
            <Link href="/mp"><Store aria-hidden="true" size={15} /><span>Marketplace</span></Link>
            <Link href="/services"><HardHat aria-hidden="true" size={15} /><span>Artisans</span></Link>
            <Link href="/food"><Utensils aria-hidden="true" size={15} /><span>Food</span></Link>
            <Link href="/storage"><Warehouse aria-hidden="true" size={15} /><span>Storage</span></Link>
            <Link href="/earn-with-us"><UsersRound aria-hidden="true" size={15} /><span>Earn With Us</span></Link>
          </nav>
          <nav className="market-account-actions" aria-label="Account">
            <button
              aria-label={`Cart, ${cartCount} items`}
              className="market-cart-button market-cart-button-desktop"
              onClick={() => setMobileSheet("cart")}
              type="button"
            >
              <ShoppingCart aria-hidden="true" size={20} />
              <span aria-hidden="true" className="market-cart-count">{cartCount}</span>
            </button>
            {signedInUser ? (
              <MarketplaceAccountMenu signedInUser={signedInUser} />
            ) : (
              <MarketplaceAuthMenu />
            )}
          </nav>
          <button
            aria-label={`Cart, ${cartCount} items`}
            className="market-cart-button market-cart-button-mobile"
            onClick={() => setMobileSheet("cart")}
            type="button"
          >
            <ShoppingCart aria-hidden="true" size={20} />
            <span aria-hidden="true" className="market-cart-count">{cartCount}</span>
          </button>
        </div>
      </header>

      <MobileMarketplaceBottomNavigation
        cartCount={cartCount}
        onOpenSheet={(sheet) => setMobileSheet(sheet)}
        signedInUser={signedInUser}
      />
      {mobileSheet && (
        <MobileMarketplaceSheet
          onClose={closeMobileSheet}
          sheet={mobileSheet}
          signedInUser={signedInUser}
        />
      )}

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
              <span>TOP RATED PRODUCTS</span>
              <h2 id="curated-title">Top rated products near you</h2>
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
              {filteredProducts.slice(0, 6).map((product) => (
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

      <MarketplaceFooter />

    </div>
  );
}
