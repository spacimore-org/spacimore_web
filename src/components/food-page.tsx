"use client";

import Link from "next/link";
import { Clock3, MapPin, Search, Star, Utensils } from "lucide-react";
import { BrandLink } from "@/components/brand-link";
import { useMemo, useState } from "react";

const restaurants = [
  ["buka24", "Buka 24", "African", "Sapele Road, Benin City", "4.8", "25-35 min", "₦800", "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=700&q=80"],
  ["grill-house", "The Grill House", "Grills", "Lekki, Lagos", "4.7", "30-40 min", "₦1,000", "https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?auto=format&fit=crop&w=700&q=80"],
  ["golden-fork", "Golden Fork", "Fast Food", "Wuse, Abuja", "4.6", "20-30 min", "₦600", "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=700&q=80"],
  ["sweetcrumb", "Sweetcrumb Bakery", "Pastries", "Bodija, Ibadan", "4.9", "15-25 min", "Free", "https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=700&q=80"],
  ["benin-soup-pot", "Benin Soup Pot", "Swallows", "Ring Road, Benin City", "4.7", "35-45 min", "₦900", "https://images.unsplash.com/photo-1604329760661-e71dc83f8f26?auto=format&fit=crop&w=700&q=80"],
  ["green-leaf", "Green Leaf Kitchen", "African", "GRA, Port Harcourt", "4.5", "25-35 min", "₦750", "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=700&q=80"],
] as const;

export function FoodPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const categories = ["All", "Fast Food", "African", "Grills", "Swallows", "Pastries"];

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return restaurants.filter(([ , name, cuisine, location]) =>
      (category === "All" || cuisine === category) &&
      (!term || `${name} ${cuisine} ${location}`.toLowerCase().includes(term)),
    );
  }, [category, query]);

  return (
    <div className="vertical-page">
      <header className="market-header">
        <div className="market-container market-header-inner">
          <BrandLink className="market-brand" />
          <nav className="market-primary-nav" aria-label="Main navigation">
            <Link href="/mp">Marketplace</Link>
            <Link href="/services">Services</Link>
            <Link className="is-active" href="/food">Food</Link>
            <Link href="/storage">Storage</Link>
            <Link href="/#earn-with-us">Earn With Us</Link>
          </nav>
          <nav className="market-account-actions" aria-label="Account">
            <Link className="market-login-link" href="/login">Log In</Link>
            <Link className="market-join-button" href="/signup">Get Started</Link>
          </nav>
        </div>
      </header>

      <main className="vertical-main market-container">
        <section className="vertical-hero food-hero">
          <span>FROM LOCAL KITCHENS TO YOUR DOOR</span>
          <h1>What are you<br />craving today?</h1>
          <form onSubmit={(event) => event.preventDefault()} role="search">
            <Search size={20} />
            <input
              aria-label="Search restaurants"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search restaurants or cuisines"
              value={query}
            />
            <button type="submit">Search</button>
          </form>
        </section>

        <section className="vertical-content" aria-labelledby="restaurant-list-title">
          <div className="vertical-heading">
            <div><span>DELIVERING ACROSS NIGERIA</span><h2 id="restaurant-list-title">{query ? `Results for “${query}”` : "Popular near you"}</h2></div>
            <strong>{filtered.length} restaurants</strong>
          </div>
          <div className="discovery-filters">
            {categories.map((item) => (
              <button
                aria-pressed={category === item}
                className={category === item ? "is-selected" : ""}
                key={item}
                onClick={() => setCategory(item)}
                type="button"
              >
                {item}
              </button>
            ))}
          </div>
          <div className="discovery-card-grid vertical-card-grid">
            {filtered.map(([id, name, cuisine, location, rating, time, fee, image]) => (
              <article className="discovery-food-card" key={id}>
                <div className="discovery-card-image" style={{ backgroundImage: `url(${image})` }}>
                  <span className="discovery-open"><Utensils size={11} /> Open</span>
                </div>
                <div className="discovery-food-copy">
                  <small>{cuisine}</small>
                  <h3>{name}</h3>
                  <p><MapPin size={12} /> {location}</p>
                  <div className="discovery-food-meta">
                    <span><Star size={13} fill="currentColor" /> {rating}</span>
                    <span><Clock3 size={13} /> {time}</span>
                    <strong>{fee}</strong>
                  </div>
                  <Link href={`/food/restaurants/${id}`}>View menu</Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
