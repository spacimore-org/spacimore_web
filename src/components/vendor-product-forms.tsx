"use client";

import { useActionState } from "react";
import {
  createProductAction,
  productStatusAction,
  type VendorProductState,
} from "@/app/vendor/products/actions";

const initialState: VendorProductState = {};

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
    <form action={action} className="vendor-product-row-actions">
      <input name="productId" type="hidden" value={productId} />
      <button disabled={pending} name="intent" type="submit" value="submit">Submit</button>
      <button disabled={pending} name="intent" type="submit" value="delete">Delete</button>
      {state.error ? <small role="alert">{state.error}</small> : null}
    </form>
  );
}
