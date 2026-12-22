import { ArrowLeft, BadgeCheck, Store } from "lucide-react";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { BrandLink } from "@/components/brand-link";
import { createClient } from "@/lib/supabase/server";
import "../../../marketplace.css";

export const instant = false;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const usernamePattern = /^[a-z0-9_]{3,24}$/;
const storeSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{12}$/;

export default async function PublicSellerProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const isUserId = uuidPattern.test(slug);
  if (!isUserId && !usernamePattern.test(slug) && !storeSlugPattern.test(slug)) notFound();

  const supabase = await createClient();
  const { data: sellerProfiles, error: sellerError } = await supabase.rpc("get_public_seller_profile", {
    p_user_id: isUserId ? slug : null,
    p_username: !isUserId && usernamePattern.test(slug) ? slug : null,
    p_store_slug: !isUserId ? slug : null,
  });
  if (sellerError) throw sellerError;
  const seller = sellerProfiles?.[0];
  if (!seller) notFound();
  if (slug !== seller.store_slug) permanentRedirect(`/seller/${seller.store_slug}/profile`);

  const memberSince = new Intl.DateTimeFormat("en-NG", { month: "long", year: "numeric" })
    .format(new Date(seller.created_at));

  return (
    <main className="seller-storefront">
      <header className="seller-storefront-header">
        <BrandLink className="product-detail-brand" />
        <nav aria-label="Seller navigation">
          <Link href={`/seller/${seller.store_slug}`}>Store</Link>
          <Link aria-current="page" href={`/seller/${seller.store_slug}/profile`}>Seller profile</Link>
          <Link href="/mp">Shop all products</Link>
        </nav>
      </header>
      <div className="seller-storefront-content">
        <Link className="seller-storefront-back" href={`/seller/${seller.store_slug}`}>
          <ArrowLeft aria-hidden="true" size={17} />
          Back to store
        </Link>
        <section aria-labelledby="seller-profile-title" className="seller-public-profile">
          <div className="seller-public-profile-heading">
            <span aria-hidden="true" className="seller-public-profile-icon"><Store size={23} /></span>
            <div>
              <p>Seller profile</p>
              <h1 id="seller-profile-title">{seller.display_name}</h1>
              {seller.username ? <span>@{seller.username}</span> : null}
            </div>
            <span className="seller-public-verified"><BadgeCheck aria-hidden="true" size={17} /> Verified seller</span>
          </div>
          <div className="seller-public-profile-details">
            <h2>Seller information</h2>
            <dl>
              <div><dt>Store name</dt><dd>{seller.display_name}</dd></div>
              <div><dt>Selling on SpaciMore</dt><dd>Since {memberSince}</dd></div>
              {seller.store_category ? <div><dt>Store category</dt><dd>{seller.store_category}</dd></div> : null}
            </dl>
            <div className="seller-public-about">
              <h3>About this seller</h3>
              <p>{seller.store_description || "This seller has not added a store description yet."}</p>
            </div>
          </div>
          <div className="seller-public-profile-footer">
            <p>Browse products available from {seller.display_name}.</p>
            <Link href={`/seller/${seller.store_slug}`}>Visit store</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
