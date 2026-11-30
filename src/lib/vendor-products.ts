export type ProductInput = {
  name: string;
  description: string | null;
  priceKobo: number;
  stockQuantity: number;
  categoryId: string | null;
  submitForReview: boolean;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nairaPattern = /^\d{1,9}(\.\d{1,2})?$/;

export const maxProductImages = 3;
export const maxProductImageBytes = 1_363_148;

export type ImageKind = { mime: "image/jpeg" | "image/png" | "image/webp"; extension: "jpg" | "png" | "webp" };

// Identify the format from the file's own signature rather than trusting the browser's claim.
export function detectImageKind(bytes: Uint8Array): ImageKind | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", extension: "jpg" };
  }
  if (bytes.length > 7 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value)) {
    return { mime: "image/png", extension: "png" };
  }
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  if (bytes.length > 11 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
    return { mime: "image/webp", extension: "webp" };
  }
  return null;
}

export function getImageFiles(formData: FormData): { files: File[] } | { error: string } {
  const files = formData.getAll("images").filter((value): value is File => value instanceof File && value.size > 0);
  if (files.length > maxProductImages) return { error: `Add at most ${maxProductImages} images.` };
  if (files.some((file) => file.size > maxProductImageBytes)) return { error: "Each image must be 1.3 MB or smaller." };
  return { files };
}

export function nairaToKobo(value: string) {
  const cleaned = value.trim().replace(/,/g, "");
  if (!nairaPattern.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  const kobo = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return kobo > 0 ? kobo : null;
}

export function parseProductForm(formData: FormData): { input: ProductInput } | { error: string } {
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const priceKobo = nairaToKobo(String(formData.get("price") ?? ""));
  const stockText = String(formData.get("stock") ?? "").trim();
  const categoryId = String(formData.get("categoryId") ?? "");

  if (name.length < 2 || name.length > 160) return { error: "Enter a product name between 2 and 160 characters." };
  if (description.length > 5000) return { error: "Keep the description under 5,000 characters." };
  if (priceKobo === null) return { error: "Enter a valid price in naira, for example 18500 or 18500.50." };
  if (!/^\d{1,6}$/.test(stockText)) return { error: "Enter the stock quantity as a whole number." };
  if (categoryId && !uuidPattern.test(categoryId)) return { error: "Choose a valid category." };

  return {
    input: {
      name,
      description: description || null,
      priceKobo,
      stockQuantity: Number(stockText),
      categoryId: categoryId || null,
      submitForReview: formData.get("intent") === "submit",
    },
  };
}
