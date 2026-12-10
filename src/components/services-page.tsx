"use client";

import Link from "next/link";
import { BadgeCheck, MapPin, Search, Star } from "lucide-react";
import { BrandLink } from "@/components/brand-link";
import { useMemo, useState } from "react";

const services = [
  ["osaro-plumbing", "Osaro Plumbing Works", "Plumbing", "GRA, Benin City", "4.9", "186", 12000, "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=700&q=80"],
  ["ada-cleaning", "Ada Sparkle Cleaning", "Cleaning", "Lekki, Lagos", "4.8", "142", 8000, "https://images.unsplash.com/photo-1527515637462-cff94eecc1ac?auto=format&fit=crop&w=700&q=80"],
  ["bright-electrical", "Bright Electrical Services", "Electrical", "Wuse, Abuja", "4.9", "98", 15000, "https://images.unsplash.com/photo-1621905252507-b35492cc74b4?auto=format&fit=crop&w=700&q=80"],
  ["lina-beauty", "Lina Beauty Studio", "Beauty", "GRA, Port Harcourt", "4.7", "211", 6000, "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=700&q=80"],
  ["ben-carpentry", "Ben Elite Carpentry", "Carpentry", "Bodija, Ibadan", "4.8", "76", 18000, "https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=700&q=80"],
  ["royal-tailoring", "Royal Stitch Tailoring", "Tailoring", "Yaba, Lagos", "4.6", "64", 5000, "https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&w=700&q=80"],
] as const;

export function ServicesPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const categories = ["All", "Plumbing", "Electrical", "Cleaning", "Beauty", "Carpentry", "Tailoring"];

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return services.filter(([ , name, serviceCategory, location]) =>
      (category === "All" || serviceCategory === category) &&
      (!term || `${name} ${serviceCategory} ${location}`.toLowerCase().includes(term)),
    );
  }, [category, query]);

  return (
    <div className="vertical-page">
      <header className="market-header">
        <div className="market-container market-header-inner">
          <BrandLink className="market-brand" />
          <nav className="market-primary-nav" aria-label="Main navigation">
            <Link href="/mp">Marketplace</Link>
            <Link className="is-active" href="/services">Services</Link>
            <Link href="/food">Food</Link>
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
        <section className="vertical-hero services-hero">
          <span>LOCAL SKILLS. TRUSTED PROFESSIONALS.</span>
          <h1>Find the right pro<br />for every job.</h1>
          <form onSubmit={(event) => event.preventDefault()} role="search">
            <Search size={20} />
            <input
              aria-label="Search services"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="What service do you need?"
              value={query}
            />
            <button type="submit">Search</button>
          </form>
        </section>

        <section className="vertical-content" aria-labelledby="service-list-title">
          <div className="vertical-heading">
            <div><span>AVAILABLE ACROSS NIGERIA</span><h2 id="service-list-title">{query ? `Results for “${query}”` : "Popular professionals"}</h2></div>
            <strong>{filtered.length} professionals</strong>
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
            {filtered.map(([id, name, serviceCategory, location, rating, jobs, price, image]) => (
              <article className="discovery-service-card" key={id}>
                <div className="discovery-card-image" style={{ backgroundImage: `url(${image})` }}>
                  <span className="discovery-verified"><BadgeCheck size={12} /> Verified</span>
                </div>
                <div className="discovery-service-copy">
                  <small>{serviceCategory}</small>
                  <h3>{name}</h3>
                  <p><MapPin size={12} /> {location}</p>
                  <div className="discovery-service-meta">
                    <span><Star size={13} fill="currentColor" /> {rating} ({jobs})</span>
                    <strong>From ₦{price.toLocaleString("en-NG")}</strong>
                  </div>
                  <Link href={`/services/${id}`}>View &amp; Book</Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
