"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  HardHat,
  House,
  LayoutGrid,
  MapPin,
  Search,
  ShoppingCart,
  Store,
  Utensils,
  UserRound,
  UsersRound,
  Warehouse,
} from "lucide-react";
import { signOutAction } from "@/app/actions";
import { BrandLink } from "@/components/brand-link";
import { MarketplaceCartDrawer } from "@/components/marketplace-cart-drawer";
import { MobileHubsSheet } from "@/components/mobile-hubs-sheet";
import { MobileAccountSheet } from "@/components/mobile-account-sheet";
import { MarketplaceNotificationButton } from "@/components/marketplace-notification-button";
import { cartCount as getCartCount } from "@/lib/cart";
import { findNearestDeliveryCity } from "@/lib/delivery-cities";
import type { MarketplaceHeaderUser } from "@/lib/marketplace-header-user";

type MarketplaceSection = "artisans" | "food" | "storage" | "earn";

const sectionLinks = [
  { label: "Marketplace", href: "/mp", Icon: Store, section: null },
  { label: "Artisans", href: "/services", Icon: HardHat, section: "artisans" },
  { label: "Food", href: "/food", Icon: Utensils, section: "food" },
  { label: "Storage", href: "/storage", Icon: Warehouse, section: "storage" },
  { label: "Earn With Us", href: "/earn-with-us", Icon: UsersRound, section: "earn" },
] as const;

export function MarketplaceSectionHeader({
  activeSection,
  searchValue,
  onSearchChange,
  signedInUser,
}: {
  activeSection: MarketplaceSection;
  searchValue: string;
  onSearchChange: (value: string) => void;
  signedInUser?: MarketplaceHeaderUser;
}) {
  const [cartCount, setCartCount] = useState(0);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isHubsOpen, setIsHubsOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [deliveryCity, setDeliveryCity] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");

  useEffect(() => {
    const refresh = () => setCartCount(getCartCount());
    refresh();
    window.addEventListener("spacimore-cart-change", refresh);
    return () => window.removeEventListener("spacimore-cart-change", refresh);
  }, []);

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

  const closeCart = useCallback(() => setIsCartOpen(false), []);
  const closeHubs = useCallback(() => setIsHubsOpen(false), []);

  return (
    <>
      <header className="market-header">
        <div className="market-container market-header-inner">
          <div className="market-header-brand-group">
            <BrandLink className="market-brand" />
          </div>
          <div className="market-location-control">
            <button
              aria-describedby={locationMessage ? "section-location-message" : undefined}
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
                id="section-location-message"
                role="status"
              >
                {locationMessage}
              </span>
            )}
          </div>
          <form
            className="market-header-search vertical-header-search"
            onSubmit={(event) => event.preventDefault()}
            role="search"
          >
            <Search aria-hidden="true" size={19} />
            <input
              aria-label={`Search ${activeSection}`}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search..."
              value={searchValue}
            />
          </form>
          <nav className="market-primary-nav" aria-label="Main navigation">
            {sectionLinks.map(({ label, href, Icon, section }) => (
              <Link
                aria-current={section === activeSection ? "page" : undefined}
                className={section === activeSection ? "is-active" : undefined}
                href={href}
                key={label}
              >
                <Icon aria-hidden="true" size={15} />
                <span>{label}</span>
              </Link>
            ))}
          </nav>
          <nav className="market-account-actions" aria-label="Account">
            <CartButton
              cartCount={cartCount}
              className="market-cart-button market-cart-button-desktop"
              onClick={() => setIsCartOpen(true)}
            />
            <AccountMenu signedInUser={signedInUser} />
          </nav>
          <MarketplaceNotificationButton signedInUser={signedInUser} />
        </div>
      </header>
      <nav aria-label="Mobile navigation" className="mobile-bottom-nav">
        <Link className="mobile-bottom-nav-item" href="/">
          <House aria-hidden="true" size={21} />
          <span>Home</span>
        </Link>
        <button
          aria-expanded={isHubsOpen}
          aria-haspopup="dialog"
          className="mobile-bottom-nav-item"
          onClick={() => setIsHubsOpen(true)}
          type="button"
        >
          <LayoutGrid aria-hidden="true" size={21} />
          <span>Hubs</span>
        </button>
        <button
          aria-label={`Cart, ${cartCount} items`}
          className="mobile-bottom-nav-item mobile-bottom-nav-cart"
          onClick={() => setIsCartOpen(true)}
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
          onClick={() => setIsAccountOpen(true)}
          type="button"
        >
          <span className={`mobile-bottom-nav-avatar${signedInUser ? " is-signed-in" : ""}`}>
            <UserRound aria-hidden="true" size={20} />
          </span>
          <span>{signedInUser?.displayName ?? "Get started"}</span>
        </button>
      </nav>
      {isCartOpen && <MarketplaceCartDrawer onClose={closeCart} />}
      {isHubsOpen && <MobileHubsSheet onClose={closeHubs} />}
      {isAccountOpen && (
        <MobileAccountSheet
          onClose={() => setIsAccountOpen(false)}
          signedInUser={signedInUser}
        />
      )}
    </>
  );
}

function CartButton({
  cartCount,
  className,
  onClick,
}: {
  cartCount: number;
  className: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-label={`Cart, ${cartCount} items`}
      className={className}
      onClick={onClick}
      type="button"
    >
      <ShoppingCart aria-hidden="true" size={20} />
      <span aria-hidden="true" className="market-cart-count">{cartCount}</span>
    </button>
  );
}

function AccountMenu({ signedInUser }: { signedInUser?: MarketplaceHeaderUser }) {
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
        aria-controls="section-account-dropdown"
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
        id="section-account-dropdown"
      >
        {signedInUser ? (
          <>
            <Link href={signedInUser.dashboardHref} onClick={() => setIsOpen(false)}>
              My Dashboard
            </Link>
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
