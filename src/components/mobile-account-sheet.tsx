"use client";

import Link from "next/link";
import { LogOut, UserRound, X } from "lucide-react";
import { signOutAction } from "@/app/actions";
import { useEffect } from "react";

type MobileAccountUser = {
  displayName: string;
  dashboardHref?: string;
};

export function MobileAccountSheet({
  onClose,
  signedInUser,
}: {
  onClose: () => void;
  signedInUser?: MobileAccountUser;
}) {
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

  const title = signedInUser ? `Welcome, ${signedInUser.displayName}` : "Get started";
  const dashboardHref = signedInUser?.dashboardHref ?? "/dashboard";

  return (
    <div
      className="mobile-sheet-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="mobile-account-sheet-title"
        aria-modal="true"
        className="mobile-action-sheet mobile-account-sheet"
        role="dialog"
      >
        <header className="mobile-sheet-header">
          <div className="mobile-sheet-handle" />
          <h2 id="mobile-account-sheet-title">{title}</h2>
          <button aria-label="Close menu" className="mobile-sheet-close" onClick={onClose} type="button">
            <X aria-hidden="true" size={20} />
          </button>
        </header>
        {signedInUser ? (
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
