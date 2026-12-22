import Link from "next/link";
import { ArrowRight, Coins, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import "./vendor-wallet-balances.css";

type VendorWalletBalancesProps = {
  compact?: boolean;
  walletHref?: string;
};

export async function WalletBalances({ compact = false, walletHref }: VendorWalletBalancesProps) {
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Sign in to view your SpaceKoin wallet.");

  const { data: wallet, error: walletError } = await supabase
    .from("spacekoin_wallets")
    .select("balance_coins")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (walletError) throw walletError;
  if (!wallet) throw new Error("Your SpaceKoin wallet could not be found.");

  const spaceKoinBalance = new Intl.NumberFormat("en-NG", {
    maximumFractionDigits: 0,
  }).format(Number(wallet.balance_coins));

  return (
    <section
      aria-labelledby="vendor-wallet-balances-title"
      className={`vendor-wallet-balances${compact ? " is-compact" : ""}`}
    >
      <div className="vendor-wallet-balances-heading">
        <div>
          <span className="vendor-wallet-balances-eyebrow">FINANCE &amp; PAYMENTS</span>
          <h2 id="vendor-wallet-balances-title">{compact ? "Wallet snapshot" : "Your balances"}</h2>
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
            <strong>{spaceKoinBalance} <span>coins</span></strong>
            <span>SpaceKoin balance</span>
          </div>
        </article>
      </div>

      <p className="vendor-wallet-balances-note">
        Cash wallet and SpaceKoin spending are not available yet. Your SpaceKoin welcome credit is recorded in your account.
      </p>
    </section>
  );
}

export const VendorWalletBalances = WalletBalances;
