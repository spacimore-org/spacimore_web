import Link from "next/link";
import { TicketPercent } from "lucide-react";
import { getCustomerAccount } from "@/lib/customer-account";

type VoucherUsage = {
  code: string;
  discount_type: "fixed" | "percentage";
  discount_value: number;
  status: "reserved" | "used" | "cancelled";
  discount_kobo: number;
  created_at: string;
  used_at: string | null;
};

export default async function VouchersPage() {
  const { supabase } = await getCustomerAccount();
  const { data, error } = await supabase.rpc("get_customer_vouchers");
  const vouchers = Array.isArray(data) ? data as VoucherUsage[] : [];
  const usedVouchers = vouchers.filter((voucher) => voucher.status === "used");
  const reservedVouchers = vouchers.filter((voucher) => voucher.status === "reserved");

  function formatBenefit(voucher: VoucherUsage) {
    if (voucher.discount_type === "fixed") {
      return `₦${(Number(voucher.discount_value) / 100).toLocaleString("en-NG")} off`;
    }
    return `${(Number(voucher.discount_value) / 100).toFixed(Number(voucher.discount_value) % 100 ? 2 : 0)}% off`;
  }

  return (
    <div>
      <header className="account-page-heading">
        <div>
          <span className="account-page-eyebrow">SAVINGS</span>
          <h1>Vouchers</h1>
          <p>View voucher redemptions associated with your account.</p>
        </div>
      </header>
      <section className="account-panel">
        <div className="account-panel-heading">
          <h2>Available vouchers</h2>
          <span>{reservedVouchers.length + usedVouchers.length ? vouchers.length : 0} records</span>
        </div>
        {error ? (
          <div className="account-empty-state">
            <h3>Vouchers are temporarily unavailable</h3>
            <p>The voucher migration may not have been applied yet.</p>
          </div>
        ) : vouchers.length === 0 ? (
          <div className="account-empty-state">
            <span className="overview-empty-icon"><TicketPercent aria-hidden="true" size={24} /></span>
            <h3>No vouchers yet</h3>
            <p>Voucher codes will appear here after they are used or reserved for a checkout.</p>
            <Link className="overview-shop-button" href="/dashboard">Explore the marketplace</Link>
          </div>
        ) : (
          <div className="account-list">
            {vouchers.map((voucher) => (
              <article className="account-list-row" key={voucher.code}>
                <span className="overview-order-icon"><TicketPercent aria-hidden="true" size={19} /></span>
                <span className="account-order-main">
                  <strong>{voucher.code}</strong>
                  <small>{formatBenefit(voucher)}</small>
                </span>
                <span className={`overview-order-status status-${voucher.status}`}>
                  {voucher.status === "used" ? "Used" : voucher.status === "reserved" ? "Reserved" : "Cancelled"}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
