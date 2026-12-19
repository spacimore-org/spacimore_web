"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronDown, FileText, ImagePlus, LayoutGrid, Package, Tag } from "lucide-react";
import { useActionState, useState } from "react";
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

function ImageDropzone() {
  const [fileNames, setFileNames] = useState<string[]>([]);

  return (
    <div className="vendor-dropzone">
      <input
        accept="image/jpeg,image/png,image/webp"
        aria-label="Upload product images"
        multiple
        name="images"
        onChange={(event) => setFileNames(Array.from(event.currentTarget.files ?? [], (file) => file.name))}
        type="file"
      />
      <span aria-hidden="true" className="vendor-dropzone-icon"><ImagePlus size={44} strokeWidth={1.8} /></span>
      <strong>{fileNames.length ? `${fileNames.length} image${fileNames.length === 1 ? "" : "s"} selected` : "Upload Product Images"}</strong>
      <span className="vendor-dropzone-hint">
        {fileNames.length ? fileNames.join(", ") : "Tap to upload or choose from gallery"}
      </span>
      <small>(Max 3 images, JPG/PNG/WebP, up to 1.3 MB each)</small>
    </div>
  );
}

function DescriptionField() {
  const [length, setLength] = useState(0);

  return (
    <div className="vendor-field-control vendor-field-textarea">
      <FileText aria-hidden="true" size={22} />
      <textarea
        id="product-description"
        maxLength={5000}
        name="description"
        onChange={(event) => setLength(event.currentTarget.value.length)}
        placeholder="Describe your product..."
        rows={4}
      />
      <span className="vendor-char-count">{length}/5000</span>
    </div>
  );
}

export function ProductForm({
  categories,
  cancelHref = "/",
}: {
  categories: { id: string; name: string }[];
  cancelHref?: string;
}) {
  const [state, action, pending] = useActionState(createProductAction, initialState);

  return (
    <form action={action} className="vendor-product-form vendor-add-form" key={state.nonce ?? "form"}>
      <ImageDropzone />

      <div className="vendor-add-field">
        <label htmlFor="product-name">Product Name <b>*</b></label>
        <div className="vendor-field-control">
          <Tag aria-hidden="true" size={22} />
          <input id="product-name" maxLength={160} name="name" placeholder="Enter product name" required />
        </div>
      </div>

      <div className="vendor-add-field">
        <label htmlFor="product-category">Category</label>
        <div className="vendor-field-control vendor-field-select">
          <LayoutGrid aria-hidden="true" size={22} />
          <select defaultValue="" id="product-category" name="categoryId">
            <option value="">Select category</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
          <ChevronDown aria-hidden="true" className="vendor-select-chevron" size={22} />
        </div>
      </div>

      <div className="vendor-add-row">
        <div className="vendor-add-field">
          <label htmlFor="product-price">Price (₦) <b>*</b></label>
          <div className="vendor-field-control">
            <span aria-hidden="true" className="vendor-naira">₦</span>
            <input id="product-price" inputMode="decimal" name="price" placeholder="Enter price" required />
          </div>
        </div>
        <div className="vendor-add-field">
          <label htmlFor="product-stock">Stock Quantity <b>*</b></label>
          <div className="vendor-field-control">
            <Package aria-hidden="true" size={22} />
            <input id="product-stock" inputMode="numeric" name="stock" placeholder="Enter quantity" required />
          </div>
        </div>
      </div>

      <div className="vendor-add-row">
        <div className="vendor-add-field">
          <label htmlFor="product-colors">Colors (optional)</label>
          <div className="vendor-field-control">
            <input id="product-colors" name="colorOptions" placeholder="Black, White, Navy" />
          </div>
        </div>
        <div className="vendor-add-field">
          <label htmlFor="product-sizes">Sizes (optional)</label>
          <div className="vendor-field-control">
            <input id="product-sizes" name="sizeOptions" placeholder="S, M, L, XL" />
          </div>
        </div>
        <p className="vendor-add-note">Separate options with commas. All choices share this product’s price and stock.</p>
      </div>

      <fieldset className="vendor-product-shipping-fields">
        <legend>Shipping measurements (optional)</legend>
        <p className="vendor-add-note">Enter the packed unit measurements. Shipbubble booking requires all four values.</p>
        <div className="vendor-product-row">
          <label>Unit weight (kg)<input inputMode="decimal" min="0.001" name="unit_weight_kg" placeholder="e.g. 0.5" step="0.001" type="number" /></label>
          <label>Unit length (cm)<input inputMode="decimal" min="0.001" name="unit_length_cm" placeholder="e.g. 20" step="0.001" type="number" /></label>
          <label>Unit width (cm)<input inputMode="decimal" min="0.001" name="unit_width_cm" placeholder="e.g. 15" step="0.001" type="number" /></label>
          <label>Unit height (cm)<input inputMode="decimal" min="0.001" name="unit_height_cm" placeholder="e.g. 5" step="0.001" type="number" /></label>
        </div>
      </fieldset>

      <div className="vendor-add-field">
        <label htmlFor="product-description">Product Description</label>
        <DescriptionField />
      </div>

      {state.error ? <p className="vendor-product-error" role="alert">{state.error}</p> : null}
      {state.done ? <p className="vendor-product-done" role="status">{state.done}</p> : null}

      <div className="vendor-add-actions">
        <button className="vendor-add-submit" disabled={pending} name="intent" type="submit" value="submit">
          {pending ? "Adding..." : "Add Product"}
        </button>
        <button className="vendor-add-secondary" disabled={pending} name="intent" type="submit" value="draft">Save as draft</button>
        <Link className="vendor-add-secondary" href={cancelHref}>Cancel</Link>
        <p className="vendor-add-note">New products are reviewed by our team before they appear in the marketplace.</p>
      </div>
    </form>
  );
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

type EditableProduct = {
  id: string;
  name: string;
  description: string | null;
  priceKobo: number;
  stockQuantity: number;
  categoryId: string | null;
  colorOptions: string[];
  sizeOptions: string[];
  unitWeightKg: number | null;
  unitLengthCm: number | null;
  unitWidthCm: number | null;
  unitHeightCm: number | null;
  requiresReview: boolean;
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
      <div className="vendor-product-row">
        <label>Colors (comma-separated)<input defaultValue={product.colorOptions.join(", ")} maxLength={819} name="colorOptions" placeholder="Black, White, Navy" /></label>
        <label>Sizes (comma-separated)<input defaultValue={product.sizeOptions.join(", ")} maxLength={819} name="sizeOptions" placeholder="S, M, L, XL" /></label>
      </div>
      <fieldset className="vendor-product-shipping-fields">
        <legend>Shipping measurements (optional)</legend>
        <p className="vendor-products-note">Enter the packed unit measurements. Shipbubble booking requires all four values.</p>
        <div className="vendor-product-row">
          <label>Unit weight (kg)<input defaultValue={product.unitWeightKg ?? ""} inputMode="decimal" min="0.001" name="unit_weight_kg" placeholder="e.g. 0.5" step="0.001" type="number" /></label>
          <label>Unit length (cm)<input defaultValue={product.unitLengthCm ?? ""} inputMode="decimal" min="0.001" name="unit_length_cm" placeholder="e.g. 20" step="0.001" type="number" /></label>
          <label>Unit width (cm)<input defaultValue={product.unitWidthCm ?? ""} inputMode="decimal" min="0.001" name="unit_width_cm" placeholder="e.g. 15" step="0.001" type="number" /></label>
          <label>Unit height (cm)<input defaultValue={product.unitHeightCm ?? ""} inputMode="decimal" min="0.001" name="unit_height_cm" placeholder="e.g. 5" step="0.001" type="number" /></label>
        </div>
      </fieldset>
      <p className="vendor-products-note">All choices share this product’s price and stock.</p>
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
        {product.requiresReview ? (
          <button className="primary" disabled={pending} name="intent" type="submit" value="submit">
            {pending ? "Submitting…" : "Save and submit for review"}
          </button>
        ) : (
          <>
            <button disabled={pending} name="intent" type="submit" value="draft">Save changes</button>
            <button className="primary" disabled={pending} name="intent" type="submit" value="submit">Update and submit for review</button>
          </>
        )}
      </div>
    </form>
  );
}
