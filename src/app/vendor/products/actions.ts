"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  detectImageKind,
  getImageFiles,
  maxProductImages,
  parseProductForm,
} from "@/lib/vendor-products";

export type VendorProductState = { error?: string; done?: string; nonce?: number };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getApprovedVendor() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { error: "Sign in again to manage your products." as const };
  if (data.user.user_metadata.account_role !== "seller") return { error: "Only vendors can manage products." as const };

  const { data: profile, error: profileError } = await supabase
    .from("vendor_profiles")
    .select("verification_status")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (profileError) return { error: "We couldn't confirm your vendor approval. Please try again." as const };
  if (profile?.verification_status !== "approved") {
    return { error: "Your vendor account must be approved before you can list products." as const };
  }
  return { supabase, userId: data.user.id };
}

async function validateProductImages(formData: FormData) {
  const images = getImageFiles(formData);
  if ("error" in images) return { error: images.error } as const;

  const imageUploads: { bytes: Uint8Array; kind: NonNullable<ReturnType<typeof detectImageKind>> }[] = [];
  for (const file of images.files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = detectImageKind(bytes);
    if (!kind) return { error: "Images must be JPG, PNG or WebP files." } as const;
    imageUploads.push({ bytes, kind });
  }
  return { imageUploads } as const;
}

async function uploadProductImages(
  supabase: Awaited<ReturnType<typeof createClient>>,
  vendorId: string,
  productId: string,
  startPosition: number,
  imageUploads: { bytes: Uint8Array; kind: NonNullable<ReturnType<typeof detectImageKind>> }[],
) {
  const errors: string[] = [];
  for (const [index, { bytes, kind }] of imageUploads.entries()) {
    const path = `${vendorId}/${productId}/${crypto.randomUUID()}.${kind.extension}`;
    const { error: uploadError } = await supabase.storage
      .from("product-images")
      .upload(path, bytes, { contentType: kind.mime, upsert: false });
    if (uploadError) {
      errors.push(uploadError.message);
      continue;
    }

    const { error: rowError } = await supabase
      .from("product_images")
      .insert({ product_id: productId, storage_path: path, position: startPosition + index });
    if (rowError) {
      const { error: cleanupError } = await supabase.storage.from("product-images").remove([path]);
      errors.push(cleanupError
        ? `${rowError.message}; image cleanup failed: ${cleanupError.message}`
        : rowError.message);
    }
  }
  return { errors };
}

export async function createProductAction(
  previousState: VendorProductState,
  formData: FormData,
): Promise<VendorProductState> {
  const parsed = parseProductForm(formData);
  if ("error" in parsed) return { error: parsed.error };
  const validatedImages = await validateProductImages(formData);
  if ("error" in validatedImages) return { error: validatedImages.error };

  const vendor = await getApprovedVendor();
  if ("error" in vendor) return { error: vendor.error };

  const { input } = parsed;
  const { data: created, error } = await vendor.supabase.from("products").insert({
    vendor_id: vendor.userId,
    category_id: input.categoryId,
    name: input.name,
    description: input.description,
    price_kobo: input.priceKobo,
    stock_quantity: input.stockQuantity,
    color_options: input.colorOptions,
    size_options: input.sizeOptions,
    unit_weight_kg: input.unitWeightKg,
    unit_length_cm: input.unitLengthCm,
    unit_width_cm: input.unitWidthCm,
    unit_height_cm: input.unitHeightCm,
    status: input.submitForReview ? "pending" : "draft",
  }).select("id").single();

  if (error || !created) return { error: "The product could not be saved. Please try again." };

  const imageResult = await uploadProductImages(
    vendor.supabase,
    vendor.userId,
    created.id,
    0,
    validatedImages.imageUploads,
  );

  revalidatePath("/vendor/products/addproduct");
  revalidatePath("/vendor/products/manage");
  if (imageResult.errors.length > 0) {
    return { error: `The product was saved, but ${imageResult.errors.length} image${imageResult.errors.length === 1 ? "" : "s"} could not be uploaded: ${imageResult.errors.join("; ")}` };
  }
  return {
    done: input.submitForReview ? "Submitted for review." : "Saved as a draft.",
    nonce: (previousState.nonce ?? 0) + 1,
  };
}

export async function addLiveProductImageAction(
  previousState: VendorProductState,
  formData: FormData,
): Promise<VendorProductState> {
  const productId = formData.get("productId");
  if (typeof productId !== "string" || !uuidPattern.test(productId)) {
    return { error: "This product could not be identified." };
  }

  const images = getImageFiles(formData);
  if ("error" in images) return { error: images.error };
  if (images.files.length !== 1) return { error: "Choose one image to add." };

  const vendor = await getApprovedVendor();
  if ("error" in vendor) return { error: vendor.error };

  const { data: product, error: productError } = await vendor.supabase
    .from("products")
    .select("id, status")
    .eq("id", productId)
    .eq("vendor_id", vendor.userId)
    .maybeSingle();
  if (productError) return { error: "The product could not be loaded. Please try again." };
  if (!product || product.status !== "live") {
    return { error: "Images can only be added to your live products." };
  }

  const { data: existingImages, error: imagesError } = await vendor.supabase
    .from("product_images")
    .select("position")
    .eq("product_id", productId);
  if (imagesError) return { error: "The product images could not be loaded. Please try again." };
  if ((existingImages?.length ?? 0) >= maxProductImages) {
    return { error: `A product can have at most ${maxProductImages} images.` };
  }

  const bytes = new Uint8Array(await images.files[0].arrayBuffer());
  const kind = detectImageKind(bytes);
  if (!kind) return { error: "Images must be JPG, PNG or WebP files." };

  const result = await uploadProductImages(vendor.supabase, vendor.userId, productId, existingImages?.length ?? 0, [
    { bytes, kind },
  ]);
  if (result.errors.length > 0) {
    return { error: `The image could not be added: ${result.errors.join("; ")}` };
  }

  revalidatePath("/vendor/products/addproduct");
  revalidatePath("/vendor/products/manage");
  revalidatePath(`/mp/products/${productId}`);
  return { done: "Product image added.", nonce: (previousState.nonce ?? 0) + 1 };
}

export async function updateProductAction(
  previousState: VendorProductState,
  formData: FormData,
): Promise<VendorProductState> {
  const productId = formData.get("productId");
  if (typeof productId !== "string" || !uuidPattern.test(productId)) {
    return { error: "This product could not be identified." };
  }

  const parsed = parseProductForm(formData);
  if ("error" in parsed) return { error: parsed.error };
  const validatedImages = await validateProductImages(formData);
  if ("error" in validatedImages) return { error: validatedImages.error };
  const requestedRemovalIds = formData.getAll("removeImageIds");
  const removeImageIds: string[] = [];
  for (const id of requestedRemovalIds) {
    if (typeof id !== "string" || !uuidPattern.test(id)) {
      return { error: "One of the selected product images could not be identified." };
    }
    removeImageIds.push(id);
  }
  const uniqueRemoveImageIds = [...new Set(removeImageIds)];

  const vendor = await getApprovedVendor();
  if ("error" in vendor) return { error: vendor.error };

  const { data: product, error: productError } = await vendor.supabase
    .from("products")
    .select("id, status")
    .eq("id", productId)
    .eq("vendor_id", vendor.userId)
    .maybeSingle();
  if (productError) return { error: "The product could not be loaded. Please try again." };
  if (!product || !["draft", "rejected", "live"].includes(product.status)) {
    return { error: "Only draft, rejected, or live products can be edited." };
  }

  const { data: existingImages, error: imagesError } = await vendor.supabase
    .from("product_images")
    .select("id, storage_path, position")
    .eq("product_id", productId);
  if (imagesError) return { error: "The product images could not be loaded. Please try again." };
  const imagesToRemove = (existingImages ?? []).filter(({ id }) => uniqueRemoveImageIds.includes(id));
  if (imagesToRemove.length !== uniqueRemoveImageIds.length) {
    return { error: "One of the selected images does not belong to this product." };
  }
  const remainingImageCount = (existingImages?.length ?? 0) - imagesToRemove.length;
  if (remainingImageCount + validatedImages.imageUploads.length > maxProductImages) {
    return { error: `A product can have at most ${maxProductImages} images. Remove an existing image or select fewer new images.` };
  }

  const { input } = parsed;
  const { data: updated, error: updateError } = await vendor.supabase
    .from("products")
    .update({
      category_id: input.categoryId,
      name: input.name,
      description: input.description,
      price_kobo: input.priceKobo,
      stock_quantity: input.stockQuantity,
      color_options: input.colorOptions,
      size_options: input.sizeOptions,
      unit_weight_kg: input.unitWeightKg,
      unit_length_cm: input.unitLengthCm,
      unit_width_cm: input.unitWidthCm,
      unit_height_cm: input.unitHeightCm,
      status: product.status === "live" || input.submitForReview ? "pending" : "draft",
      review_note: null,
      reviewed_by: null,
      reviewed_at: null,
    })
    .eq("id", productId)
    .eq("vendor_id", vendor.userId)
    .in("status", ["draft", "rejected", "live"])
    .select("id")
    .maybeSingle();
  if (updateError || !updated) {
    return { error: "The product could not be updated. It may have changed status; refresh and try again." };
  }

  if (imagesToRemove.length > 0) {
    const { data: deletedImages, error: deleteRowsError } = await vendor.supabase
      .from("product_images")
      .delete()
      .eq("product_id", productId)
      .in("id", uniqueRemoveImageIds)
      .select("id");
    if (deleteRowsError || deletedImages?.length !== uniqueRemoveImageIds.length) {
      revalidatePath("/vendor/products/addproduct");
      revalidatePath("/vendor/products/manage");
      return { error: "Product details were saved, but selected images could not be removed." };
    }
    const { error: storageDeleteError } = await vendor.supabase.storage
      .from("product-images")
      .remove(imagesToRemove.map(({ storage_path }) => storage_path));
    if (storageDeleteError) {
      revalidatePath("/vendor/products/addproduct");
      revalidatePath("/vendor/products/manage");
      revalidatePath(`/vendor/products/${productId}/edit`);
      return { error: `The image records were removed, but image cleanup failed: ${storageDeleteError.message}` };
    }
  }

  const imageResult = await uploadProductImages(
    vendor.supabase,
    vendor.userId,
    productId,
    existingImages?.length ?? 0,
    validatedImages.imageUploads,
  );
  revalidatePath("/vendor/products/addproduct");
  revalidatePath("/vendor/products/manage");
  revalidatePath(`/vendor/products/${productId}/edit`);
  if (imageResult.errors.length > 0) {
    return { error: `Product details were saved, but ${imageResult.errors.length} image${imageResult.errors.length === 1 ? "" : "s"} could not be uploaded: ${imageResult.errors.join("; ")}` };
  }
  return {
    done: product.status === "live"
      ? "Updated and submitted for review. The live listing is temporarily unavailable until approval."
      : input.submitForReview ? "Updated and submitted for review." : "Product updated.",
    nonce: (previousState.nonce ?? 0) + 1,
  };
}

export async function productStatusAction(
  _previousState: VendorProductState,
  formData: FormData,
): Promise<VendorProductState> {
  const productId = formData.get("productId");
  const intent = formData.get("intent");
  if (typeof productId !== "string" || !uuidPattern.test(productId)) return { error: "This product could not be identified." };

  const vendor = await getApprovedVendor();
  if ("error" in vendor) return { error: vendor.error };

  // Row-level security limits these changes to the vendor's own unpublished products.
  if (intent === "submit") {
    const { data, error } = await vendor.supabase
      .from("products")
      .update({ status: "pending" })
      .eq("id", productId)
      .in("status", ["draft", "rejected"])
      .select("id");
    if (error || !data?.length) return { error: "This product could not be submitted for review." };
  } else if (intent === "delete") {
    const { data, error } = await vendor.supabase
      .from("products")
      .delete()
      .eq("id", productId)
      .in("status", ["draft", "rejected"])
      .select("id");
    if (error || !data?.length) return { error: "Only drafts and rejected products can be deleted." };
  } else {
    return { error: "Choose a valid action." };
  }

  revalidatePath("/vendor/products/addproduct");
  revalidatePath("/vendor/products/manage");
  revalidatePath(`/vendor/products/${productId}/edit`);
  return { done: intent === "submit" ? "Submitted for review." : "Deleted." };
}

export async function updateProductStockAction(
  _previousState: VendorProductState,
  formData: FormData,
): Promise<VendorProductState> {
  const productId = formData.get("productId");
  const stockText = String(formData.get("stock") ?? "").trim();

  if (typeof productId !== "string" || !uuidPattern.test(productId)) {
    return { error: "This product could not be identified." };
  }
  if (!/^\d{1,6}$/.test(stockText)) {
    return { error: "Enter the stock quantity as a whole number." };
  }

  const vendor = await getApprovedVendor();
  if ("error" in vendor) return { error: vendor.error };

  const stock = Number(stockText);
  const { error } = await vendor.supabase.rpc("update_vendor_product_stock", {
    p_product_id: productId,
    p_stock_quantity: stock,
  });

  if (error) {
    console.error("Unable to update vendor product stock.", error);
    return { error: "The stock could not be updated. Please try again." };
  }

  revalidatePath("/vendor/products/addproduct");
  revalidatePath("/vendor/products/manage");
  revalidatePath(`/vendor/products/${productId}/edit`);
  return { done: "Stock updated." };
}
