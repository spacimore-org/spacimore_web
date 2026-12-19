"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Gift, HardHat, Store, Utensils, UsersRound, Warehouse, X } from "lucide-react";

export function MobileHubsSheet({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className="mobile-sheet-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="mobile-hubs-sheet-title"
        aria-modal="true"
        className="mobile-action-sheet mobile-hubs-sheet"
        role="dialog"
      >
        <header className="mobile-sheet-header">
          <div className="mobile-sheet-handle" />
          <h2 id="mobile-hubs-sheet-title">Explore hubs</h2>
          <button aria-label="Close hubs" className="mobile-sheet-close" onClick={onClose} type="button">
            <X aria-hidden="true" size={20} />
          </button>
        </header>
        <nav aria-label="Hubs" className="mobile-hubs-grid">
          <Link href="/mp" onClick={onClose}><Store aria-hidden="true" size={21} /><span>Marketplace</span></Link>
          <Link href="/services" onClick={onClose}><HardHat aria-hidden="true" size={21} /><span>Artisans</span></Link>
          <Link href="/food" onClick={onClose}><Utensils aria-hidden="true" size={21} /><span>Order Food</span></Link>
          <Link href="/storage" onClick={onClose}><Warehouse aria-hidden="true" size={21} /><span>Find Storage</span></Link>
          <Link href="/earn-with-us" onClick={onClose}><UsersRound aria-hidden="true" size={21} /><span>Agents</span></Link>
          <Link href="/earn-with-us" onClick={onClose}><Gift aria-hidden="true" size={21} /><span>Earn Rewards</span></Link>
        </nav>
      </section>
    </div>
  );
}
