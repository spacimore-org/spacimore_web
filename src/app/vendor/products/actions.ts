"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { detectImageKind, getImageFiles, parseProductForm } from "@/lib/vendor-products";

export type VendorProductState = { error?: string; done?: string; nonce?: number };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getApprovedVendor() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { error: "Sign in again to manage your products." as const };
  if (data.user.user_metadata.account_role !== "seller") return { error: "Only vendors can manage products." as const };

  const { data: profile } = await supabase
    .from("vendor_profiles")
    .select("verification_status")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (profile?.verification_status !== "approved") {
    return { error: "Your vendor account must be approved before you can list products." as const };
  }
  return { supabase, userId: data.user.id };
}

export async function createProductAction(
  _previousState: VendorProductState,
  formData: FormData,
): Promise<VendorProductState> {
  const parsed = parseProductForm(formData);
  if ("error" in parsed) return { error: parsed.error };
  const images = getImageFiles(formData);
  if ("error" in images) return { error: images.error };

  const imageUploads: { file: File; bytes: Uint8Array; kind: NonNullable<ReturnType<typeof detectImageKind>> }[] = [];
  for (const file of images.files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = detectImageKind(bytes);
    if (!kind) return { error: "Images must be JPG, PNG or WebP files." };
    imageUploads.push({ file, bytes, kind });
  }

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
    status: input.submitForReview ? "pending" : "draft",
  }).select("id").single();

  if (error || !created) return { error: "The product could not be saved. Please try again." };

  let failedImages = 0;
  for (const [position, { bytes, kind }] of imageUploads.entries()) {
    const path = `${vendor.userId}/${created.id}/${crypto.randomUUID()}.${kind.extension}`;
    const { error: uploadError } = await vendor.supabase.storage
      .from("product-images")
      .upload(path, bytes, { contentType: kind.mime, upsert: false });
    if (uploadError) { failedImages += 1; continue; }

    const { error: rowError } = await vendor.supabase
      .from("product_images")
      .insert({ product_id: created.id, storage_path: path, position });
    if (rowError) {
      failedImages += 1;
      await vendor.supabase.storage.from("product-images").remove([path]);
    }
  }

  revalidatePath("/vendor/products");
  if (failedImages > 0) {
    return { error: `The product was saved, but ${failedImages} image${failedImages === 1 ? "" : "s"} could not be uploaded.` };
  }
  return { done: input.submitForReview ? "Submitted for review." : "Saved as a draft.", nonce: Date.now() };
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

  revalidatePath("/vendor/products");
  return { done: intent === "submit" ? "Submitted for review." : "Deleted." };
}
