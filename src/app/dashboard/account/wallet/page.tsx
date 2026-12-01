import { Wallet } from "lucide-react";

export default function WalletPage() {
  return (
    <div>
      <header className="account-page-heading">
        <div>
          <span className="account-page-eyebrow">PAYMENTS</span>
          <h1>Wallet</h1>
          <p>Wallet tools and transaction history.</p>
        </div>
      </header>
      <section className="account-panel">
        <div className="account-empty-state">
          <span className="overview-empty-icon"><Wallet aria-hidden="true" size={24} /></span>
          <h3>Customer wallet isn’t available yet</h3>
          <p>There is no customer wallet balance or transaction history to show right now.</p>
        </div>
      </section>
    </div>
  );
}
