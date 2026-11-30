"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { addToCart } from "@/lib/cart";

export type ProductDetailData = {
  id: string;
  name: string;
  description: string | null;
  priceKobo: number;
  stock: number;
  category: string;
  images: string[];
};

export function ProductDetail({ product }: { product: ProductDetailData }) {
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  return (
    <main className="product-detail">
      <Link className="product-detail-back" href="/">← Back to marketplace</Link>
      <div className="product-detail-layout">
        <section className="product-detail-gallery" aria-label="Product images">
          {product.images.length ? product.images.map((image, index) => (
            <Image alt={index === 0 ? product.name : `${product.name} view ${index + 1}`} height={600} key={image} src={image} unoptimized width={600} />
          )) : <div className="product-detail-placeholder">No image</div>}
        </section>
        <section className="product-detail-info">
          <span className="product-detail-category">{product.category}</span>
          <h1>{product.name}</h1>
          <strong className="product-detail-price">₦{(product.priceKobo / 100).toLocaleString("en-NG")}</strong>
          <p className={product.stock > 0 ? "product-detail-stock" : "product-detail-out"}>
            {product.stock > 0 ? `${product.stock} available` : "Out of stock"}
          </p>
          <p className="product-detail-description">{product.description || "No description provided."}</p>
          {product.stock > 0 && (
            <div className="product-detail-buy">
              <label>
                Quantity
                <input max={product.stock} min={1} onChange={(event) => setQuantity(Math.max(1, Math.min(product.stock, Number(event.target.value) || 1)))} type="number" value={quantity} />
              </label>
              <button onClick={() => { addToCart(product.id, quantity); setAdded(true); }} type="button">Add to cart</button>
              {added && <p role="status">Added to cart.</p>}
              <Link href="/cart">View cart</Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
