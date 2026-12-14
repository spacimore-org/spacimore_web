import Image from "next/image";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { SignInForm } from "@/components/auth-forms";
import { BrandLink } from "@/components/brand-link";
import { LoginServiceSlider } from "@/components/login-service-slider";
import "./login.css";

type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export const instant = false;

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error } = await searchParams;

  return (
    <main className="login-page sign-in-page">
      <aside className="login-story" aria-label="SpaciMore services and mobile apps">
        <LoginServiceSlider />
        <div className="login-story-downloads">
          <p>Get the SpaciMore app</p>
          <div className="login-download-badges">
            <span className="login-download-badge">
              <Image
                alt="Get it on Google Play"
                height={447}
                src="/google-play-badge.png"
                width={447}
              />
            </span>
            <span className="login-download-badge">
              <Image
                alt="Download on the App Store"
                height={400}
                src="/app-store-badge.png"
                width={400}
              />
            </span>
          </div>
          <Image
            alt="Scan the QR code to access SpaciMore"
            className="login-download-qr"
            height={2048}
            src="/spacimore-app-qr.png"
            width={2048}
          />
        </div>
      </aside>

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
