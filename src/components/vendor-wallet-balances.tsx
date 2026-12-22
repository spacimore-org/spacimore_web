import Link from "next/link";
import { ArrowRight, Coins, Wallet } from "lucide-react";
import "./vendor-wallet-balances.css";

type VendorWalletBalancesProps = {
  compact?: boolean;
  walletHref?: string;
};

export function WalletBalances({ compact = false, walletHref }: VendorWalletBalancesProps) {
  return (
    <section
      aria-labelledby="vendor-wallet-balances-title"
      className={`vendor-wallet-balances${compact ? " is-compact" : ""}`}
    >
      <div className="vendor-wallet-balances-heading">
        <div>
          <span className="vendor-wallet-balances-eyebrow">FINANCE &amp; PAYMENTS</span>
          <h2 id="vendor-wallet-balances-title">{compact ? "Wallet snapshot" : "Your balances"}</h2>
          {/* <p>Placeholder balances while wallet services are in development.</p> */}
          <p>Wallet and SpaceKoin Balance</p>
        </div>
        {compact && walletHref ? (
          <Link className="vendor-wallet-balances-link" href={walletHref}>
            View wallet <ArrowRight aria-hidden="true" size={15} />
          </Link>
        ) : null}
      </div>

      <div className="vendor-wallet-balances-grid">
        <article className="vendor-wallet-balance-card is-naira">
          <span className="vendor-wallet-balance-icon"><Wallet aria-hidden="true" size={20} /></span>
          <div>
            <small>Available balance</small>
            <strong>₦0.00</strong>
            <span>Nigerian naira</span>
          </div>
        </article>
        <article className="vendor-wallet-balance-card is-spacekoin">
          <span className="vendor-wallet-balance-icon"><Coins aria-hidden="true" size={20} /></span>
          <div>
            <small>SpaceKoin wallet</small>
            <strong>0.00 <span>coins</span></strong>
            <span>SpaceKoin balance</span>
          </div>
        </article>
      </div>

      {/* <p className="vendor-wallet-balances-note">
        Wallet services are not live yet. These placeholder balances do not represent funds or rewards.
      </p> */}


      <p className="vendor-wallet-balances-note">
        Wallet services are not live yet.
      </p>
    </section>
  );
}

export const VendorWalletBalances = WalletBalances;
