import { MerchantStudio } from "@/components/merchant-studio";
import { getMerchantStudioWorkspace } from "@/lib/merchant-studio";

export const instant = false;

export default async function MerchantStudioSubscriptionPage() {
  const { subscription } = await getMerchantStudioWorkspace();

  return (
    <main className="merchant-studio-page">
      <section aria-label="Subscription overview" className="merchant-studio-page-heading">
        <span>MERCHANT ACCOUNT</span>
        <h1>My Subscription</h1>
        <p>Review your current plan or choose a subscription for your business.</p>
      </section>
      <MerchantStudio subscription={subscription} />
    </main>
  );
}
