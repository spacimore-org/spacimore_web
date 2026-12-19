"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  CircleDollarSign,
  Gift,
  Store,
  UsersRound,
} from "lucide-react";
import { MarketplaceFooter } from "@/components/marketplace-footer";
import { MarketplaceHeroSlider } from "@/components/marketplace-hero-slider";
import { MarketplaceSectionHeader } from "@/components/marketplace-section-header";
import type { MarketplaceHeaderUser } from "@/lib/marketplace-header-user";
import { earnHeroSlides } from "@/lib/hub-hero-slides";

const opportunities = [
  {
    title: "Become a sales agent",
    category: "Agents",
    description: "Help people discover products and local opportunities, and learn about participating in SpaciMore's agent program.",
    href: "/signup",
    action: "Get started",
    Icon: UsersRound,
  },
  {
    title: "Grow as a seller",
    category: "Businesses",
    description: "Create a seller account, set up your store and bring your products to shoppers across the marketplace.",
    href: "/sell-on-spacimore",
    action: "Explore seller info",
    Icon: Store,
  },
  {
    title: "Offer your skills",
    category: "Professionals",
    description: "Connect with customers looking for local expertise, repairs and services in their community.",
    href: "/contact",
    action: "Contact SpaciMore",
    Icon: BriefcaseBusiness,
  },
  {
    title: "Discover rewards",
    category: "Community",
    description: "Explore ways to take part in the SpaciMore community and find current rewards and participation details.",
    href: "/signup",
    action: "Join SpaciMore",
    Icon: Gift,
  },
];

export function EarnWithUsPage({
  signedInUser,
}: {
  signedInUser?: MarketplaceHeaderUser;
}) {
  const [query, setQuery] = useState("");

  const filteredOpportunities = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return opportunities;
    return opportunities.filter(({ title, category, description }) =>
      `${title} ${category} ${description}`.toLowerCase().includes(term),
    );
  }, [query]);

  return (
    <div className="vertical-page">
      <MarketplaceSectionHeader
        activeSection="earn"
        onSearchChange={setQuery}
        searchValue={query}
        signedInUser={signedInUser}
      />

      <main className="vertical-main market-container">
        <MarketplaceHeroSlider ariaLabel="Ways to grow and earn with SpaciMore" slides={earnHeroSlides} />

        <section aria-labelledby="earning-opportunities-title" className="vertical-content">
          <div className="vertical-heading">
            <div>
              <span>FIND YOUR NEXT OPPORTUNITY</span>
              <h2 id="earning-opportunities-title">Ways to grow with SpaciMore</h2>
            </div>
            <strong>{filteredOpportunities.length} opportunities</strong>
          </div>
          <div className="earn-opportunity-grid" id="earning-opportunities">
            {filteredOpportunities.map(({ title, category, description, href, action, Icon }) => (
              <article className="earn-opportunity-card" key={title}>
                <span className="earn-opportunity-icon"><Icon aria-hidden="true" size={23} /></span>
                <span className="earn-opportunity-category">{category}</span>
                <h3>{title}</h3>
                <p>{description}</p>
                <Link href={href}>{action}<ArrowRight aria-hidden="true" size={16} /></Link>
              </article>
            ))}
          </div>
          {filteredOpportunities.length === 0 && (
            <p className="storage-space-empty" role="status">No opportunities match that search. Try another term.</p>
          )}
        </section>

        <section aria-label="Important participation information" className="earn-opportunity-note">
          <BadgeCheck aria-hidden="true" size={20} />
          <p>
            Opportunities, eligibility and any applicable rewards or earnings depend on current program terms.
            Review the details before signing up or making business decisions.
          </p>
          <CircleDollarSign aria-hidden="true" size={20} />
        </section>
      </main>
      <MarketplaceFooter />
    </div>
  );
}
