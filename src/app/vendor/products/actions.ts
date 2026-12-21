"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  detectImageKind,
  getImageFiles,
  maxProductImages,
  parseCategoryAttributeValues,
  parseProductDraftForm,
  parseProductForm,
  type ProductAttribute,
  type ProductCategoryAttributeDefinition,
} from "@/lib/vendor-products";

export type VendorProductImage = { id: string; url: string; position: number };
export type VendorProductState = {
  error?: string;
  done?: string;
  nonce?: number;
  productId?: string;
  continueToStep?: number;
  savedImages?: VendorProductImage[];
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCategoryAttributeDefinition(value: unknown): value is ProductCategoryAttributeDefinition {
  if (
    !isRecord(value) ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    typeof value.required !== "boolean" ||
    !["text", "number", "boolean", "select", "multiselect"].includes(String(value.type))
  ) return false;
  return (value.type !== "select" && value.type !== "multiselect") ||
    (Array.isArray(value.options) && value.options.every((option) => typeof option === "string"));
}

function mergeProductAttributes(
  productAttributes: ProductAttribute[],
  categoryAttributes: ProductAttribute[],
): { attributes: ProductAttribute[] } | { error: string } {
  const names = new Set(productAttributes.map(({ name }) => name.toLocaleLowerCase()));
  if (categoryAttributes.some(({ name }) => names.has(name.toLocaleLowerCase()))) {
    return { error: "A product specification duplicates a category detail. Keep each detail name unique." };
  }
  return { attributes: [...productAttributes, ...categoryAttributes] };
}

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

async function validateCategorySelection(
  supabase: Awaited<ReturnType<typeof createClient>>,
  categoryId: string | null,
  subcategoryId: string | null,
): Promise<{ attributeSchema: ProductCategoryAttributeDefinition[] } | { error: string }> {
  if (!categoryId) {
    return subcategoryId
      ? { error: "Choose a main category before selecting a subcategory." }
      : { attributeSchema: [] };
  }
  const { data: category, error: categoryError } = await supabase
    .from("categories")
    .select("id, parent_id, is_active, attribute_schema")
    .eq("id", categoryId)
    .maybeSingle();
  if (categoryError) {
    console.error("Unable to validate product category.", categoryError);
    return { error: "The selected category could not be verified. Please try again." };
  }
  if (!category?.is_active || category.parent_id !== null) {
    return { error: "Choose an active main category." };
  }
  const rawSchema: unknown = category.attribute_schema;
  if (!Array.isArray(rawSchema) || rawSchema.length > 40) {
    console.error("The selected category has an invalid attribute schema.", categoryId);
    return { error: "Category details are not configured correctly. Contact support." };
  }
  const attributeSchema: ProductCategoryAttributeDefinition[] = [];
  for (const rawDefinition of rawSchema) {
    if (!isCategoryAttributeDefinition(rawDefinition)) {
      console.error("The selected category has an invalid attribute definition.", categoryId);
      return { error: "Category details are not configured correctly. Contact support." };
    }
    attributeSchema.push(rawDefinition);
  }
  if (subcategoryId) {
    const { data: subcategory, error: subcategoryError } = await supabase
      .from("categories")
      .select("id")
      .eq("id", subcategoryId)
      .eq("parent_id", categoryId)
      .eq("is_active", true)
      .maybeSingle();
    if (subcategoryError) {
      console.error("Unable to validate product subcategory.", subcategoryError);
      return { error: "The selected subcategory could not be verified. Please try again." };
    }
    if (!subcategory) return { error: "Choose an active subcategory under the selected category." };
  }
  return { attributeSchema };
}

async function getSavedProductImages(
  supabase: Awaited<ReturnType<typeof createClient>>,
  productId: string,
): Promise<{ images: VendorProductImage[] } | { error: string }> {
  const { data, error } = await supabase
    .from("product_images")
    .select("id, storage_path, position")
    .eq("product_id", productId)
    .order("position");
  if (error) {
    console.error("Unable to load saved product images.", error);
    return { error: "The product was saved, but its images could not be refreshed." };
  }
  return {
    images: (data ?? []).map(({ id, storage_path, position }) => ({
      id,
      url: supabase.storage.from("product-images").getPublicUrl(storage_path).data.publicUrl,
      position,
    })),
  };
}

function parseImageOrder(formData: FormData): { order: string[] | null } | { error: string } {
  const value = formData.get("imageOrder");
  if (value === null) return { order: null };
  if (typeof value !== "string" || value.length > 2000) return { error: "Product image order is invalid." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(value) as unknown;
  } catch {
    return { error: "Product image order is invalid." };
  }
  if (!Array.isArray(parsed) || parsed.length > maxProductImages || !parsed.every((item) => typeof item === "string")) {
    return { error: "Product image order is invalid." };
  }
  const tokens = parsed as string[];
  if (
    new Set(tokens).size !== tokens.length ||
    tokens.some((token) => !/^saved:[0-9a-f-]{36}$/i.test(token) && !/^new:\d{1,2}$/.test(token))
  ) return { error: "Product image order is invalid." };
  return { order: tokens };
}

async function writeProductImagePositions(
  supabase: Awaited<ReturnType<typeof createClient>>,
  productId: string,
  rows: { id: string; position: number }[],
  orderedIds: string[],
) {
  if (!rows.length) return {};
  const offset = Math.max(...rows.map(({ position }) => position)) + rows.length + 1;
  for (const row of rows) {
    const { error } = await supabase
      .from("product_images")
      .update({ position: row.position + offset })
      .eq("product_id", productId)
      .eq("id", row.id);
    if (error) {
      console.error("Unable to stage product image positions.", error);
      return { error: "Product image order could not be saved." };
    }
  }
  for (const [position, id] of orderedIds.entries()) {
    const { data, error } = await supabase
      .from("product_images")
      .update({ position })
      .eq("product_id", productId)
      .eq("id", id)
      .select("id");
    if (error || data?.length !== 1) {
      console.error("Unable to update product image order.", error);
      return { error: "Product image order could not be saved." };
    }
  }
  return {};
}

async function normalizeProductImagePositions(
  supabase: Awaited<ReturnType<typeof createClient>>,
  productId: string,
) {
  const { data, error } = await supabase
    .from("product_images")
    .select("id, position")
    .eq("product_id", productId)
    .order("position");
  if (error) {
    console.error("Unable to load image positions for normalization.", error);
    return { error: "Product image order could not be saved." };
  }
  const rows = data ?? [];
  return writeProductImagePositions(supabase, productId, rows, rows.map(({ id }) => id));
}

async function applyProductImageOrder(
  supabase: Awaited<ReturnType<typeof createClient>>,
  productId: string,
  order: string[] | null,
  firstNewPosition: number,
) {
  const { data, error } = await supabase
    .from("product_images")
    .select("id, position")
    .eq("product_id", productId)
    .order("position");
  if (error) {
    console.error("Unable to load images before applying their order.", error);
    return { error: "Product image order could not be saved." };
  }
  const rows = data ?? [];
  if (!order) return writeProductImagePositions(supabase, productId, rows, rows.map(({ id }) => id));

  const orderedIds: string[] = [];
  for (const token of order) {
    let row: typeof rows[number] | undefined;
    if (token.startsWith("saved:")) {
      row = rows.find(({ id }) => id === token.slice(6));
    } else {
      const newIndex = Number(token.slice(4));
      row = rows.find(({ position }) => position === firstNewPosition + newIndex);
    }
    if (row && !orderedIds.includes(row.id)) orderedIds.push(row.id);
  }
  rows
    .filter(({ id }) => !orderedIds.includes(id))
    .forEach(({ id }) => orderedIds.push(id));
  return writeProductImagePositions(supabase, productId, rows, orderedIds);
}

async function saveDraftImages(
  supabase: Awaited<ReturnType<typeof createClient>>,
  vendorId: string,
  productId: string,
  formData: FormData,
  imageUploads: { bytes: Uint8Array; kind: NonNullable<ReturnType<typeof detectImageKind>> }[],
) {
  const requestedOrder = parseImageOrder(formData);
  if ("error" in requestedOrder) return requestedOrder;
  const { data: existingImages, error: imagesError } = await supabase
    .from("product_images")
    .select("id, storage_path, position")
    .eq("product_id", productId)
    .order("position");
  if (imagesError) {
    console.error("Unable to load existing product images.", imagesError);
    return { error: "The product images could not be loaded. Please try again." };
  }

  const requestedRemovalIds = formData.getAll("removeImageIds");
  if (requestedRemovalIds.some((id) => typeof id !== "string" || !uuidPattern.test(id))) {
    return { error: "One of the selected product images could not be identified." };
  }
  const removeIds = [...new Set(requestedRemovalIds as string[])];
  const imagesToRemove = (existingImages ?? []).filter(({ id }) => removeIds.includes(id));
  if (imagesToRemove.length !== removeIds.length) {
    return { error: "One of the selected images does not belong to this product." };
  }
  const remainingCount = (existingImages?.length ?? 0) - imagesToRemove.length;
  if (remainingCount + imageUploads.length > maxProductImages) {
    return { error: `A product can have at most ${maxProductImages} images.` };
  }
  if (requestedOrder.order?.some((token) =>
    token.startsWith("new:") && Number(token.slice(4)) >= imageUploads.length ||
    token.startsWith("saved:") && (!existingImages?.some(({ id }) => id === token.slice(6)) || removeIds.includes(token.slice(6))),
  )) return { error: "Product image order does not match the selected images." };

  if (imagesToRemove.length) {
    const { error: deleteError } = await supabase
      .from("product_images")
      .delete()
      .eq("product_id", productId)
      .in("id", removeIds);
    if (deleteError) {
      console.error("Unable to remove product image records.", deleteError);
      return { error: "The selected images could not be removed." };
    }
    const { error: storageError } = await supabase.storage
      .from("product-images")
      .remove(imagesToRemove.map(({ storage_path }) => storage_path));
    if (storageError) {
      console.error("Unable to remove product image files.", storageError);
      return { error: `Image records were removed, but storage cleanup failed: ${storageError.message}` };
    }
  }

  const normalized = await normalizeProductImagePositions(supabase, productId);
  if ("error" in normalized) return normalized;
  const uploadResult = await uploadProductImages(supabase, vendorId, productId, remainingCount, imageUploads);
  const orderResult = await applyProductImageOrder(supabase, productId, requestedOrder.order, remainingCount);
  const saved = await getSavedProductImages(supabase, productId);
  if ("error" in saved) return saved;
  if ("error" in orderResult) return { error: orderResult.error, images: saved.images };
  if (uploadResult.errors.length) {
    return {
      error: `Some images could not be uploaded: ${uploadResult.errors.join("; ")}`,
      images: saved.images,
    };
  }
  return { images: saved.images };
}

async function saveProductDraft(
  previousState: VendorProductState,
  formData: FormData,
): Promise<VendorProductState> {
  const parsed = parseProductDraftForm(formData);
  if ("error" in parsed) return { error: parsed.error };
  const validatedImages = await validateProductImages(formData);
  if ("error" in validatedImages) return { error: validatedImages.error };

  const vendor = await getApprovedVendor();
  if ("error" in vendor) return { error: vendor.error };
  const { input, wizardData } = parsed;
  const categoryError = await validateCategorySelection(vendor.supabase, input.categoryId, input.subcategoryId);
  if ("error" in categoryError) return categoryError;

  const submittedId = formData.get("productId");
  let productId: string;
  if (submittedId !== null) {
    if (typeof submittedId !== "string" || !uuidPattern.test(submittedId)) {
      return { error: "This product could not be identified." };
    }
    const { data: existing, error: existingError } = await vendor.supabase
      .from("products")
      .select("id, status")
      .eq("id", submittedId)
      .eq("vendor_id", vendor.userId)
      .maybeSingle();
    if (existingError) {
      console.error("Unable to load product draft.", existingError);
      return { error: "The product draft could not be loaded. Please try again." };
    }
    if (!existing || !["draft", "rejected"].includes(existing.status)) {
      return { error: "Only draft or rejected products can be saved before submission." };
    }
    const { data: updated, error: updateError } = await vendor.supabase
      .from("products")
      .update({
        category_id: input.categoryId,
        subcategory_id: input.subcategoryId,
        name: input.name,
        description: input.description,
        brand: input.brand,
        product_condition: input.condition,
        price_kobo: input.priceKobo,
        compare_at_price_kobo: input.compareAtPriceKobo,
        stock_quantity: input.stockQuantity,
        low_stock_threshold: input.lowStockThreshold,
        sku: input.sku,
        barcode: input.barcode,
        wizard_data: wizardData,
        status: "draft",
        review_note: null,
        reviewed_by: null,
        reviewed_at: null,
      })
      .eq("id", submittedId)
      .eq("vendor_id", vendor.userId)
      .in("status", ["draft", "rejected"])
      .select("id")
      .maybeSingle();
    if (updateError || !updated) {
      console.error("Unable to save product draft.", updateError);
      return { error: "The product draft could not be saved. Refresh and try again." };
    }
    productId = updated.id;
  } else {
    const { data: created, error: createError } = await vendor.supabase
      .from("products")
      .insert({
        vendor_id: vendor.userId,
        category_id: input.categoryId,
        subcategory_id: input.subcategoryId,
        name: input.name,
        description: input.description,
        brand: input.brand,
        product_condition: input.condition,
        price_kobo: input.priceKobo,
        compare_at_price_kobo: input.compareAtPriceKobo,
        stock_quantity: input.stockQuantity,
        low_stock_threshold: input.lowStockThreshold,
        sku: input.sku,
        barcode: input.barcode,
        wizard_data: wizardData,
        status: "draft",
      })
      .select("id")
      .single();
    if (createError || !created) {
      console.error("Unable to create product draft.", createError);
      return { error: "The product draft could not be created. Please try again." };
    }
    productId = created.id;
  }

  const { error: financialError } = await vendor.supabase
    .from("vendor_product_financials")
    .upsert({
      product_id: productId,
      vendor_id: vendor.userId,
      cost_price_kobo: input.costPriceKobo,
      updated_at: new Date().toISOString(),
    }, { onConflict: "product_id" });
  if (financialError) {
    console.error("Unable to save private product cost.", financialError);
    revalidatePath("/vendor/products/manage");
    return { error: "The draft was created, but its private cost could not be saved. Please try again.", productId };
  }

  const imageResult = await saveDraftImages(
    vendor.supabase,
    vendor.userId,
    productId,
    formData,
    validatedImages.imageUploads,
  );
  revalidatePath("/vendor/products/manage");
  revalidatePath(`/vendor/products/${productId}/edit`);
  const nonce = (previousState.nonce ?? 0) + 1;
  if ("error" in imageResult) {
    return {
      error: imageResult.error,
      productId,
      savedImages: "images" in imageResult ? imageResult.images : undefined,
      nonce,
    };
  }
  if (!("images" in imageResult)) {
    console.error("Product draft images were not returned after saving.");
    return { error: "The draft was saved, but its images could not be refreshed.", productId, nonce };
  }

  const currentStep = Number(formData.get("currentStep"));
  const continueToStep = formData.get("intent") === "continue" &&
    Number.isInteger(currentStep) && currentStep >= 0 && currentStep < 6
    ? currentStep + 1
    : undefined;
  return {
    done: "Draft saved.",
    productId,
    savedImages: imageResult.images,
    continueToStep,
    nonce,
  };
}

export async function createProductAction(
  previousState: VendorProductState,
  formData: FormData,
): Promise<VendorProductState> {
  const intent = formData.get("intent");
  if (intent === "draft" || intent === "continue") return saveProductDraft(previousState, formData);
  if (formData.get("productId") !== null) return updateProductAction(previousState, formData);

  const parsed = parseProductForm(formData);
  if ("error" in parsed) return { error: parsed.error };
  const validatedImages = await validateProductImages(formData);
  if ("error" in validatedImages) return { error: validatedImages.error };
  if (!validatedImages.imageUploads.length) return { error: "Add at least one product image before submitting for approval." };
  const requestedOrder = parseImageOrder(formData);
  if ("error" in requestedOrder) return requestedOrder;
  if (requestedOrder.order?.some((token) =>
    token.startsWith("saved:") || Number(token.slice(4)) >= validatedImages.imageUploads.length,
  )) return { error: "Product image order does not match the selected images." };

  const vendor = await getApprovedVendor();
  if ("error" in vendor) return { error: vendor.error };

  const categoryValidation = await validateCategorySelection(vendor.supabase, parsed.input.categoryId, parsed.input.subcategoryId);
  if ("error" in categoryValidation) return categoryValidation;
  const categoryAttributes = parseCategoryAttributeValues(
    formData.get("categoryAttributes"),
    categoryValidation.attributeSchema,
  );
  if ("error" in categoryAttributes) return categoryAttributes;
  const mergedAttributes = mergeProductAttributes(parsed.input.attributes, categoryAttributes.attributes);
  if ("error" in mergedAttributes) return mergedAttributes;
  const input = {
    ...parsed.input,
    attributes: mergedAttributes.attributes,
  };
  const { data: created, error } = await vendor.supabase.from("products").insert({
    vendor_id: vendor.userId,
    category_id: input.categoryId,
    subcategory_id: input.subcategoryId,
    name: input.name,
    description: input.description,
    brand: input.brand,
    product_condition: input.condition,
    price_kobo: input.priceKobo,
    compare_at_price_kobo: input.compareAtPriceKobo,
    stock_quantity: input.stockQuantity,
    low_stock_threshold: input.lowStockThreshold,
    sku: input.sku,
    barcode: input.barcode,
    color_options: input.colorOptions,
    size_options: input.sizeOptions,
    unit_weight_kg: input.unitWeightKg,
    unit_length_cm: input.unitLengthCm,
    unit_width_cm: input.unitWidthCm,
    unit_height_cm: input.unitHeightCm,
    status: "draft",
  }).select("id").single();

  if (error || !created) return { error: "The product could not be saved. Please try again." };

  const { error: optionsError } = await vendor.supabase.rpc("save_vendor_product_options", {
    p_product_id: created.id,
    p_option_groups: input.optionGroups,
    p_attributes: input.attributes,
    p_variants: input.variants.map((variant) => ({
      option_values: variant.options,
      sku: variant.sku,
      price_kobo: variant.priceKobo,
      stock_quantity: variant.stockQuantity,
      unit_weight_kg: variant.unitWeightKg,
      unit_length_cm: variant.unitLengthCm,
      unit_width_cm: variant.unitWidthCm,
      unit_height_cm: variant.unitHeightCm,
    })),
  });
  if (optionsError) {
    console.error("Unable to save product options and variants.", optionsError);
    revalidatePath("/vendor/products/manage");
    return { error: "The product was created, but its options could not be saved. Open the draft and try again.", productId: created.id };
  }

  const imageResult = await uploadProductImages(
    vendor.supabase,
    vendor.userId,
    created.id,
    0,
    validatedImages.imageUploads,
  );
  const orderResult = await applyProductImageOrder(vendor.supabase, created.id, requestedOrder.order, 0);
  const savedImages = await getSavedProductImages(vendor.supabase, created.id);
  revalidatePath("/vendor/products/addproduct");
  revalidatePath("/vendor/products/manage");
  if ("error" in savedImages) return { error: savedImages.error, productId: created.id };
  if ("error" in orderResult) return { error: orderResult.error, productId: created.id, savedImages: savedImages.images };
  if (imageResult.errors.length > 0) {
    return { error: `The product was saved, but ${imageResult.errors.length} image${imageResult.errors.length === 1 ? "" : "s"} could not be uploaded: ${imageResult.errors.join("; ")}`, productId: created.id, savedImages: savedImages.images };
  }
  const { error: financialError } = await vendor.supabase
    .from("vendor_product_financials")
    .upsert({
      product_id: created.id,
      vendor_id: vendor.userId,
      cost_price_kobo: input.costPriceKobo,
      updated_at: new Date().toISOString(),
    }, { onConflict: "product_id" });
  if (financialError) {
    console.error("Unable to save private product cost.", financialError);
    return { error: "The product was saved as a draft, but its private cost could not be saved. Try again from Edit Product.", productId: created.id, savedImages: savedImages.images };
  }
  if (input.submitForReview) {
    const { error: submitError } = await vendor.supabase
      .from("products")
      .update({ status: "pending" })
      .eq("id", created.id)
      .eq("vendor_id", vendor.userId);
    if (submitError) {
      console.error("Unable to submit the new product for review.", submitError);
      return { error: "The product was saved as a draft, but could not be submitted for review. Try again from Manage Products.", productId: created.id, savedImages: savedImages.images };
    }
  }
  return {
    done: input.submitForReview ? "Submitted for review." : "Saved as a draft.",
    productId: created.id,
    savedImages: savedImages.images,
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
  const intent = formData.get("intent");
  if (intent === "draft" || intent === "continue") return saveProductDraft(previousState, formData);

  const productId = formData.get("productId");
  if (typeof productId !== "string" || !uuidPattern.test(productId)) {
    return { error: "This product could not be identified." };
  }

  const parsed = parseProductForm(formData);
  if ("error" in parsed) return { error: parsed.error };
  const validatedImages = await validateProductImages(formData);
  if ("error" in validatedImages) return { error: validatedImages.error };
  const requestedOrder = parseImageOrder(formData);
  if ("error" in requestedOrder) return requestedOrder;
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
  const categoryValidation = await validateCategorySelection(vendor.supabase, parsed.input.categoryId, parsed.input.subcategoryId);
  if ("error" in categoryValidation) return categoryValidation;
  const categoryAttributes = parseCategoryAttributeValues(
    formData.get("categoryAttributes"),
    categoryValidation.attributeSchema,
  );
  if ("error" in categoryAttributes) return categoryAttributes;
  const mergedAttributes = mergeProductAttributes(parsed.input.attributes, categoryAttributes.attributes);
  if ("error" in mergedAttributes) return mergedAttributes;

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
  if (remainingImageCount + validatedImages.imageUploads.length < 1) {
    return { error: "Keep at least one product image before submitting for approval." };
  }
  if (requestedOrder.order?.some((token) =>
    token.startsWith("new:")
      ? Number(token.slice(4)) >= validatedImages.imageUploads.length
      : !existingImages?.some(({ id }) => id === token.slice(6)) || uniqueRemoveImageIds.includes(token.slice(6)),
  )) return { error: "Product image order does not match the selected images." };

  const input = {
    ...parsed.input,
    attributes: mergedAttributes.attributes,
  };
  const { data: updated, error: updateError } = await vendor.supabase
    .from("products")
    .update({
      category_id: input.categoryId,
      subcategory_id: input.subcategoryId,
      name: input.name,
      description: input.description,
      brand: input.brand,
      product_condition: input.condition,
      price_kobo: input.priceKobo,
      compare_at_price_kobo: input.compareAtPriceKobo,
      stock_quantity: input.stockQuantity,
      low_stock_threshold: input.lowStockThreshold,
      sku: input.sku,
      barcode: input.barcode,
      color_options: input.colorOptions,
      size_options: input.sizeOptions,
      unit_weight_kg: input.unitWeightKg,
      unit_length_cm: input.unitLengthCm,
      unit_width_cm: input.unitWidthCm,
      unit_height_cm: input.unitHeightCm,
      status: product.status === "live"
        ? "pending"
        : input.submitForReview ? product.status : "draft",
      review_note: null,
      reviewed_by: null,
      reviewed_at: null,
      wizard_data: {},
    })
    .eq("id", productId)
    .eq("vendor_id", vendor.userId)
    .in("status", ["draft", "rejected", "live"])
    .select("id")
    .maybeSingle();
  if (updateError || !updated) {
    return { error: "The product could not be updated. It may have changed status; refresh and try again." };
  }

  const { error: optionsError } = await vendor.supabase.rpc("save_vendor_product_options", {
    p_product_id: productId,
    p_option_groups: input.optionGroups,
    p_attributes: input.attributes,
    p_variants: input.variants.map((variant) => ({
      option_values: variant.options,
      sku: variant.sku,
      price_kobo: variant.priceKobo,
      stock_quantity: variant.stockQuantity,
      unit_weight_kg: variant.unitWeightKg,
      unit_length_cm: variant.unitLengthCm,
      unit_width_cm: variant.unitWidthCm,
      unit_height_cm: variant.unitHeightCm,
    })),
  });
  if (optionsError) {
    console.error("Unable to save product options and variants.", optionsError);
    revalidatePath("/vendor/products/manage");
    revalidatePath(`/vendor/products/${productId}/edit`);
    return { error: "Product details were updated, but its options could not be saved. Refresh and try again." };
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

  const normalized = await normalizeProductImagePositions(vendor.supabase, productId);
  if ("error" in normalized) return { error: normalized.error, productId };
  const imageResult = await uploadProductImages(
    vendor.supabase,
    vendor.userId,
    productId,
    remainingImageCount,
    validatedImages.imageUploads,
  );
  const orderResult = await applyProductImageOrder(
    vendor.supabase,
    productId,
    requestedOrder.order,
    remainingImageCount,
  );
  const savedImages = await getSavedProductImages(vendor.supabase, productId);
  revalidatePath("/vendor/products/addproduct");
  revalidatePath("/vendor/products/manage");
  revalidatePath(`/vendor/products/${productId}/edit`);
  if ("error" in savedImages) return { error: savedImages.error, productId };
  if ("error" in orderResult) return { error: orderResult.error, productId, savedImages: savedImages.images };
  if (imageResult.errors.length > 0) {
    return { error: `Product details were saved, but ${imageResult.errors.length} image${imageResult.errors.length === 1 ? "" : "s"} could not be uploaded: ${imageResult.errors.join("; ")}`, productId, savedImages: savedImages.images };
  }
  const { error: financialError } = await vendor.supabase
    .from("vendor_product_financials")
    .upsert({
      product_id: productId,
      vendor_id: vendor.userId,
      cost_price_kobo: input.costPriceKobo,
      updated_at: new Date().toISOString(),
    }, { onConflict: "product_id" });
  if (financialError) {
    console.error("Unable to save private product cost.", financialError);
    return { error: "Product details were saved, but the private cost could not be updated.", productId, savedImages: savedImages.images };
  }
  if (input.submitForReview && product.status !== "live") {
    const { data: submitted, error: submissionError } = await vendor.supabase
      .from("products")
      .update({ status: "pending", review_note: null, reviewed_by: null, reviewed_at: null })
      .eq("id", productId)
      .eq("vendor_id", vendor.userId)
      .eq("status", product.status)
      .select("id")
      .maybeSingle();
    if (submissionError || !submitted) {
      console.error("Unable to submit the updated product for review.", submissionError);
      revalidatePath("/vendor/products/manage");
      revalidatePath(`/vendor/products/${productId}/edit`);
      return { error: "Product details were updated, but it could not be submitted for review. Refresh and try again.", productId, savedImages: savedImages.images };
    }
  }
  return {
    done: product.status === "live"
      ? "Updated and submitted for review. The live listing is temporarily unavailable until approval."
      : input.submitForReview ? "Updated and submitted for review." : "Product updated.",
    productId,
    savedImages: savedImages.images,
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
