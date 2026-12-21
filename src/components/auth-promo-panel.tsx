import Image from "next/image";
import { LoginServiceSlider } from "@/components/login-service-slider";

export function AuthPromoPanel() {
  return (
    <aside
      aria-label="SpaciMore services and mobile apps"
      className="login-story auth-promo-panel"
    >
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
  );
}
