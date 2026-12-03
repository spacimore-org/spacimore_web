"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState } from "react";
import {
  addLiveProductImageAction,
  createProductAction,
  productStatusAction,
  updateProductStockAction,
  updateProductAction,
  type VendorProductState,
} from "@/app/vendor/products/actions";

const initialState: VendorProductState = {};

export function LiveProductImageForm({ productId }: { productId: string }) {
  const [state, action, pending] = useActionState(addLiveProductImageAction, initialState);

  return (
    <form action={action} className="vendor-live-image-form">
      <input name="productId" type="hidden" value={productId} />
      <label>
        Add image
        <input accept="image/jpeg,image/png,image/webp" name="images" required type="file" />
      </label>
      <button disabled={pending} type="submit">{pending ? "Uploading…" : "Upload image"}</button>
      {state.error ? <small role="alert">{state.error}</small> : null}
      {state.done ? <small role="status">{state.done}</small> : null}
    </form>
  );
}

export function ProductForm({ categories }: { categories: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createProductAction, initialState);

  return (
    <form action={action} className="vendor-product-form" key={state.nonce ?? "form"}>
      <label>Product name<input maxLength={160} name="name" required /></label>
      <label>Description<textarea maxLength={5000} name="description" rows={4} /></label>
      <div className="vendor-product-row">
        <label>Price (₦)<input inputMode="decimal" name="price" placeholder="18500" required /></label>
        <label>Stock<input inputMode="numeric" name="stock" placeholder="10" required /></label>
        <label>Category
          <select defaultValue="" name="categoryId">
            <option value="">Uncategorised</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
      </div>
      <label>Images (up to 3, JPG/PNG/WebP, 1.3 MB each)<input accept="image/jpeg,image/png,image/webp" multiple name="images" type="file" /></label>
      {state.error ? <p className="vendor-product-error" role="alert">{state.error}</p> : null}
      {state.done ? <p className="vendor-product-done" role="status">{state.done}</p> : null}
      <div className="vendor-product-actions">
        <button disabled={pending} name="intent" type="submit" value="draft">Save draft</button>
        <button className="primary" disabled={pending} name="intent" type="submit" value="submit">Submit for review</button>
      </div>
    </form>
  );
}

export function ProductRowActions({ productId, status }: { productId: string; status: string }) {
  const [state, action, pending] = useActionState(productStatusAction, initialState);
  if (status !== "draft" && status !== "rejected") return null;

  return (
    <div className="vendor-product-row-actions">
      <Link href={`/vendor/products/${productId}/edit`}>Edit</Link>
      <form action={action}>
        <input name="productId" type="hidden" value={productId} />
        <button disabled={pending} name="intent" type="submit" value="submit">Submit</button>
        <button disabled={pending} name="intent" type="submit" value="delete">Delete</button>
        {state.error ? <small role="alert">{state.error}</small> : null}
      </form>
    </div>
  );
}

export function ProductStockForm({ productId, stock }: { productId: string; stock: number }) {
  const [state, action, pending] = useActionState(updateProductStockAction, initialState);

  return (
    <form action={action} className="vendor-stock-form">
      <input name="productId" type="hidden" value={productId} />
      <label>
        Stock
        <input aria-label="Stock quantity" defaultValue={stock} inputMode="numeric" max="999999" min="0" name="stock" required type="number" />
      </label>
      <button disabled={pending} type="submit">{pending ? "Saving…" : "Update stock"}</button>
      {state.error ? <small role="alert">{state.error}</small> : null}
      {state.done ? <small role="status">{state.done}</small> : null}
    </form>
  );
}

type EditableProduct = {
  id: string;
  name: string;
  description: string | null;
  priceKobo: number;
  stockQuantity: number;
  categoryId: string | null;
};

type EditableProductImage = { id: string; url: string };

export function ProductEditForm({
  product,
  categories,
  images,
}: {
  product: EditableProduct;
  categories: { id: string; name: string }[];
  images: EditableProductImage[];
}) {
  const [state, action, pending] = useActionState(updateProductAction, initialState);

  return (
    <form action={action} className="vendor-product-form">
      <input name="productId" type="hidden" value={product.id} />
      <label>Product name<input defaultValue={product.name} maxLength={160} name="name" required /></label>
      <label>Description<textarea defaultValue={product.description ?? ""} maxLength={5000} name="description" rows={4} /></label>
      <div className="vendor-product-row">
        <label>Price (₦)<input defaultValue={(product.priceKobo / 100).toFixed(2)} inputMode="decimal" name="price" required /></label>
        <label>Stock<input defaultValue={product.stockQuantity} inputMode="numeric" name="stock" required /></label>
        <label>Category
          <select defaultValue={product.categoryId ?? ""} name="categoryId">
            <option value="">Uncategorised</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
      </div>
      {images.length > 0 ? (
        <fieldset className="vendor-product-existing-images">
          <legend>Current images — check any to remove</legend>
          <div>
            {images.map((image, index) => (
              <label key={image.id}>
                <Image alt={`Current product image ${index + 1}`} height={100} src={image.url} unoptimized width={100} />
                <span><input name="removeImageIds" type="checkbox" value={image.id} /> Remove image</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <label>Additional images (up to 3 total; JPG/PNG/WebP, 1.3 MB each)<input accept="image/jpeg,image/png,image/webp" multiple name="images" type="file" /></label>
      {state.error ? <p className="vendor-product-error" role="alert">{state.error}</p> : null}
      {state.done ? <p className="vendor-product-done" role="status">{state.done}</p> : null}
      <div className="vendor-product-actions">
        <button disabled={pending} name="intent" type="submit" value="draft">Save changes</button>
        <button className="primary" disabled={pending} name="intent" type="submit" value="submit">Update and submit for review</button>
      </div>
    </form>
  );
}
