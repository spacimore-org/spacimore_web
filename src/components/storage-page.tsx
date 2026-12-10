"use client";

import Link from "next/link";
import { ChevronRight, MapPin, Search, Warehouse } from "lucide-react";
import { BrandLink } from "@/components/brand-link";
import { storageSpaces } from "@/lib/storage-spaces";
import { useMemo, useState } from "react";

export function StoragePage() {
  const [query, setQuery] = useState("");

  const filteredSpaces = useMemo(() => {
    const term = query.trim().toLowerCase();
    return storageSpaces.filter((space) =>
      `${space.name} ${space.location} ${space.detail}`.toLowerCase().includes(term),
    );
  }, [query]);

  return (
    <div className="vertical-page">
      <header className="market-header">
        <div className="market-container market-header-inner">
          <BrandLink className="market-brand" />
          <nav className="market-primary-nav" aria-label="Main navigation">
            <Link href="/mp">Marketplace</Link>
            <Link href="/services">Services</Link>
            <Link href="/food">Food</Link>
            <Link className="is-active" href="/storage">Storage</Link>
            <Link href="/#earn-with-us">Earn With Us</Link>
          </nav>
          <nav className="market-account-actions" aria-label="Account">
            <Link className="market-login-link" href="/login">Log In</Link>
            <Link className="market-join-button" href="/signup">Get Started</Link>
          </nav>
        </div>
      </header>

      <main className="vertical-main market-container">
        <section className="vertical-hero storage-hero">
          <span>SPACE FOR YOUR INVENTORY</span>
          <h1>Find storage<br />close to your customers.</h1>
          <form onSubmit={(event) => event.preventDefault()} role="search">
            <Search aria-hidden="true" size={20} />
            <input
              aria-label="Search storage spaces"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by space or location"
              value={query}
            />
            <button type="submit">Search</button>
          </form>
        </section>

        <section aria-labelledby="storage-list-title" className="vertical-content">
          <div className="vertical-heading">
            <div>
              <span>STORE CLOSER. DELIVER FASTER.</span>
              <h2 id="storage-list-title">{query ? `Results for “${query}”` : "Storage spaces to explore"}</h2>
            </div>
            <strong>{filteredSpaces.length} {filteredSpaces.length === 1 ? "space" : "spaces"}</strong>
          </div>

          <div aria-live="polite" className="discovery-card-grid vertical-card-grid storage-space-grid">
            {filteredSpaces.map((space) => (
              <article className="storage-space-card" key={space.name}>
                <div aria-hidden="true" className="storage-space-art">
                  <Warehouse size={34} strokeWidth={1.5} />
                  <span>STORAGE SPACE</span>
                </div>
                <div className="storage-space-copy">
                  <small>FOR INVENTORY AND GOODS</small>
                  <h3>{space.name}</h3>
                  <p><MapPin aria-hidden="true" size={13} /> {space.location}</p>
                  <div className="storage-space-details">
                    <span>{space.detail}</span>
                    <strong>₦{space.price.toLocaleString("en-NG")}<small> / day</small></strong>
                  </div>
                  <Link href="/contact">Enquire about this space <ChevronRight aria-hidden="true" size={15} /></Link>
                </div>
              </article>
            ))}
          </div>

          {filteredSpaces.length === 0 && (
            <p className="storage-space-empty" role="status">No storage spaces match that search. Try another location or space name.</p>
          )}
          <p className="storage-space-note">Please confirm current availability and pricing before making arrangements.</p>
        </section>
      </main>
    </div>
  );
}
