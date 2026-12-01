import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight } from "lucide-react";

type CustomerFeaturePageProps = {
  title: string;
  eyebrow: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  Icon: LucideIcon;
  available?: boolean;
  actionLabel?: string;
};

export function CustomerFeaturePage({
  title,
  eyebrow,
  description,
  emptyTitle,
  emptyDescription,
  Icon,
  available = false,
  actionLabel,
}: CustomerFeaturePageProps) {
  return (
    <div>
      <header className="account-page-heading">
        <div>
          <span className="account-page-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {actionLabel && (
          <Link className="overview-shop-button" href="/dashboard">
            {actionLabel}
            <ArrowRight aria-hidden="true" size={16} />
          </Link>
        )}
      </header>
      <section className="account-panel">
        <div className="account-empty-state">
          <span className="overview-empty-icon"><Icon aria-hidden="true" size={24} /></span>
          <h3>{emptyTitle}</h3>
          <p>{emptyDescription}</p>
          {available && (
            <Link className="overview-shop-button" href="/dashboard">Explore the marketplace</Link>
          )}
        </div>
      </section>
    </div>
  );
}
