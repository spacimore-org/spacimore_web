import { WalletBalances } from "@/components/vendor-wallet-balances";

export default function WalletPage() {
  return (
    <div>
      <header className="account-page-heading">
        <div>
          <span className="account-page-eyebrow">PAYMENTS</span>
          <h1>Wallet</h1>
          <p>Your balances at a glance. Wallet services are still in development.</p>
        </div>
      </header>
      <WalletBalances />
    </div>
  );
}
