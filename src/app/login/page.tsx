import Image from "next/image";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { SignInForm } from "@/components/auth-forms";
import { AuthPromoPanel } from "@/components/auth-promo-panel";
import { BrandLink } from "@/components/brand-link";
import "./login.css";

type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export const instant = false;

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error } = await searchParams;

  return (
    <main className="login-page sign-in-page">
      <AuthPromoPanel />

      <section className="login-panel" aria-labelledby="login-title">
        <BrandLink className="login-brand" />
        <header className="signin-header">
          <Link aria-label="Back to home" className="signin-back" href="/">
            <ChevronLeft aria-hidden="true" size={23} />
          </Link>
        </header>

        <div className="login-content">
          <picture className="signin-marketplace-picture">
            <source media="(min-width: 761px)" srcSet="/header%201.png" />
            <Image
              alt="MarketPlace: Shop, Sell, Grow"
              className="signin-marketplace-logo"
              height={363}
              loading="eager"
              src="/mpicon.png"
              width={480}
            />
          </picture>
          <h1 id="login-title"><span>Welcome</span> Back</h1>
          <SignInForm callbackError={error === "callback"} />
        </div>
      </section>
    </main>
  );
}
