"use client";

import Link from "next/link";
import { ChevronRight, MapPin, Warehouse } from "lucide-react";
import { MarketplaceFooter } from "@/components/marketplace-footer";
import { MarketplaceHeroSlider } from "@/components/marketplace-hero-slider";
import { MarketplaceSectionHeader } from "@/components/marketplace-section-header";
import type { MarketplaceHeaderUser } from "@/lib/marketplace-header-user";
import { storageSpaces } from "@/lib/storage-spaces";
import { storageHeroSlides } from "@/lib/hub-hero-slides";
import { useMemo, useState } from "react";

export function StoragePage({
  signedInUser,
}: {
  signedInUser?: MarketplaceHeaderUser;
}) {
  const [query, setQuery] = useState("");

  const filteredSpaces = useMemo(() => {
    const term = query.trim().toLowerCase();
    return storageSpaces.filter((space) =>
      `${space.name} ${space.location} ${space.detail}`.toLowerCase().includes(term),
    );
  }, [query]);

  return (
    <div className="vertical-page">
      <MarketplaceSectionHeader
        activeSection="storage"
        onSearchChange={setQuery}
        searchValue={query}
        signedInUser={signedInUser}
      />

      <main className="vertical-main market-container">
        <MarketplaceHeroSlider ariaLabel="Featured storage spaces" slides={storageHeroSlides} />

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
      <MarketplaceFooter />
    </div>
  );
}
