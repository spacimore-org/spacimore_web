import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ShoppingBag, Store } from "lucide-react";
import { notFound, permanentRedirect } from "next/navigation";
import { BrandLink } from "@/components/brand-link";
import { createClient } from "@/lib/supabase/server";
import "../../marketplace.css";

export const instant = false;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const usernamePattern = /^[a-z0-9_]{3,24}$/;
const storeSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{12}$/;

export default async function PublicSellerPage({ params }: { params: Promise<{ slug: string }> }) {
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
  if (slug !== seller.store_slug) permanentRedirect(`/seller/${seller.store_slug}`);

  const { data: products, error: productsError } = await supabase
    .from("products")
    .select("id, name, price_kobo, compare_at_price_kobo, categories!products_category_id_fkey(name), product_images(storage_path, position)")
    .eq("vendor_id", seller.user_id)
    .eq("status", "live")
    .gt("stock_quantity", 0)
    .order("created_at", { ascending: false });
  if (productsError) throw productsError;

  const memberSince = new Intl.DateTimeFormat("en-NG", { month: "long", year: "numeric" })
    .format(new Date(seller.created_at));
  const initials = seller.display_name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0])
    .join("")
    .toUpperCase();

  return (
    <main className="seller-storefront">
      <header className="seller-storefront-header">
        <BrandLink className="product-detail-brand" />
        <nav aria-label="Seller navigation">
          <Link aria-current="page" href={`/seller/${seller.store_slug}`}>Store</Link>
          <Link href={`/seller/${seller.store_slug}/profile`}>Seller profile</Link>
          <Link href="/mp">Shop all products</Link>
        </nav>
      </header>
      <div className="seller-storefront-content">
        <Link className="seller-storefront-back" href="/mp">
          <ArrowLeft aria-hidden="true" size={17} />
          Back to marketplace
        </Link>
        <section aria-labelledby="seller-storefront-title" className="seller-storefront-profile">
          <div aria-hidden="true" className="seller-storefront-banner">
            <Store size={48} strokeWidth={1.4} />
          </div>
          <div className="seller-storefront-identity">
            <span aria-hidden="true" className="seller-storefront-avatar">{initials || <Store size={25} />}</span>
            <div className="seller-storefront-name">
              <p>Verified SpaciMore seller</p>
              <h1 id="seller-storefront-title">{seller.display_name}</h1>
              {seller.username ? <span>@{seller.username}</span> : null}
            </div>
            <span className="seller-storefront-since">Selling on SpaciMore since {memberSince}</span>
          </div>
          {seller.store_category || seller.store_description ? (
            <div className="seller-storefront-about">
              {seller.store_category ? <span className="seller-storefront-category">{seller.store_category}</span> : null}
              {seller.store_description ? <p>{seller.store_description}</p> : null}
            </div>
          ) : null}
        </section>

        <section aria-labelledby="seller-products-title" className="seller-storefront-products">
          <div className="seller-storefront-section-heading">
            <div>
              <p>Shop this seller</p>
              <h2 id="seller-products-title">Available products</h2>
            </div>
            <span>{products.length} {products.length === 1 ? "product" : "products"}</span>
          </div>
          {products.length ? (
            <div className="seller-storefront-grid">
              {products.map((product) => {
                const image = [...(product.product_images ?? [])]
                  .sort((a, b) => a.position - b.position)[0];
                const category = Array.isArray(product.categories) ? product.categories[0] : product.categories;
                const imageUrl = image
                  ? supabase.storage.from("product-images").getPublicUrl(image.storage_path).data.publicUrl
                  : null;

                return (
                  <Link className="seller-product-card" href={`/mp/products/${product.id}`} key={product.id}>
                    <span className="seller-product-image">
                      {imageUrl
                        ? <Image alt={product.name} fill sizes="(max-width: 640px) 46vw, (max-width: 1000px) 30vw, 230px" src={imageUrl} unoptimized />
                        : <ShoppingBag aria-hidden="true" size={34} />}
                    </span>
                    <span className="seller-product-category">{category?.name ?? "Other"}</span>
                    <strong>{product.name}</strong>
                    <span className="seller-product-price">₦{(Number(product.price_kobo) / 100).toLocaleString("en-NG")}</span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="seller-storefront-empty">
              <ShoppingBag aria-hidden="true" size={30} />
              <p>This seller has no available products right now.</p>
              <Link href="/mp">Explore the marketplace</Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
