import { TicketPercent } from "lucide-react";
import { CustomerFeaturePage } from "../customer-feature-page";

export default function VouchersPage() {
  return (
    <CustomerFeaturePage
      title="Voucher"
      eyebrow="SAVINGS"
      description="View discounts and offers available to your account."
      emptyTitle="Vouchers aren’t available yet"
      emptyDescription="There are no customer vouchers to display because voucher support is not enabled yet."
      Icon={TicketPercent}
    />
  );
}
