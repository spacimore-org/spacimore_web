"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { readWishlist, removeFromWishlist } from "@/lib/wishlist";

type WishlistProduct = {
  id: string;
  name: string;
  price_kobo: number;
  imageUrl: string | null;
};

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });

export function WishlistContent() {
  const [products, setProducts] = useState<WishlistProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadWishlist() {
      setLoading(true);
      setError("");
      const productIds = readWishlist();
      if (!productIds.length) {
        if (active) {
          setProducts([]);
          setLoading(false);
        }
        return;
      }

      try {
        const supabase = createClient();
        const { data, error: queryError } = await supabase
          .from("products")
          .select("id, name, price_kobo, stock_quantity, product_images(storage_path, position)")
          .eq("status", "live")
          .gt("stock_quantity", 0)
          .in("id", productIds);
        if (queryError) {
          console.error("Unable to load wishlist products.", queryError);
          if (active) {
            setError("Saved products could not be loaded. Please try again.");
            setLoading(false);
          }
          return;
        }
        if (!active) return;

        const rows = data ?? [];
        setProducts(productIds.flatMap((id) => {
          const product = rows.find((row) => row.id === id);
          if (!product) return [];
          const image = [...(product.product_images ?? [])].sort((a, b) => a.position - b.position)[0];
          return [{
            id: product.id,
            name: product.name,
            price_kobo: Number(product.price_kobo),
            imageUrl: image
              ? supabase.storage.from("product-images").getPublicUrl(image.storage_path).data.publicUrl
              : null,
          }];
        }));
        setLoading(false);
      } catch (loadError) {
        console.error("Unable to load wishlist products.", loadError);
        if (active) {
          setError("Saved products could not be loaded. Please try again.");
          setLoading(false);
        }
        return;
      }
    }

    void loadWishlist();
    window.addEventListener("spacimore-wishlist-change", loadWishlist);
    window.addEventListener("storage", loadWishlist);
    return () => {
      active = false;
      window.removeEventListener("spacimore-wishlist-change", loadWishlist);
      window.removeEventListener("storage", loadWishlist);
    };
  }, []);

  if (loading) return <p className="wishlist-message" role="status">Loading saved products…</p>;
  if (error) return <p className="wishlist-message wishlist-error" role="alert">{error}</p>;
  if (!products.length) {
    return (
      <div className="wishlist-empty">
        <p>You haven’t saved any products yet.</p>
        <Link className="overview-shop-button" href="/mp">Browse products</Link>
      </div>
    );
  }

  return (
    <div className="wishlist-grid">
      {products.map((product) => (
        <article className="wishlist-card" key={product.id}>
          <Link className="wishlist-card-image" href={`/mp/products/${product.id}`}>
            {product.imageUrl ? (
              <Image alt={product.name} height={180} src={product.imageUrl} unoptimized width={180} />
            ) : <span>No image</span>}
          </Link>
          <div className="wishlist-card-info">
            <Link href={`/mp/products/${product.id}`}><strong>{product.name}</strong></Link>
            <span>{naira.format(product.price_kobo / 100)}</span>
            <button onClick={() => removeFromWishlist(product.id)} type="button">Remove from wishlist</button>
          </div>
        </article>
      ))}
    </div>
  );
}
