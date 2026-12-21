"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  addLiveProductImageAction,
  productStatusAction,
  updateProductStockAction,
  type VendorProductImage,
  type VendorProductState,
} from "@/app/vendor/products/actions";
import { VendorProductWizard, type ProductWizardCategory, type ProductWizardProduct } from "@/components/vendor-product-wizard";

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

export function ProductForm({
  categories,
  cancelHref = "/vendor/products/manage",
}: {
  categories: ProductWizardCategory[];
  cancelHref?: string;
}) {
  return <VendorProductWizard cancelHref={cancelHref} categories={categories} />;
}

export function ProductRowActions({ productId, status }: { productId: string; status: string }) {
  const [state, action, pending] = useActionState(productStatusAction, initialState);
  if (status !== "draft" && status !== "rejected" && status !== "live") return null;

  return (
    <div className="vendor-product-row-actions">
      <Link href={`/vendor/products/${productId}/edit`}>Edit</Link>
      {status !== "live" ? (
        <form action={action}>
          <input name="productId" type="hidden" value={productId} />
          <button disabled={pending} name="intent" type="submit" value="submit">Submit</button>
          <button disabled={pending} name="intent" type="submit" value="delete">Delete</button>
          {state.error ? <small role="alert">{state.error}</small> : null}
        </form>
      ) : null}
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

export function ProductEditForm({
  product,
  categories,
  images,
}: {
  product: ProductWizardProduct;
  categories: ProductWizardCategory[];
  images: VendorProductImage[];
}) {
  return <VendorProductWizard cancelHref="/vendor/products/manage" categories={categories} images={images} product={product} />;
}
