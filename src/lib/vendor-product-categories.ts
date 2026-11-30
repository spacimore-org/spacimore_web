export const vendorProductCategories = [
  { category: "Groceries", types: ["Food & Beverages", "Other"] },
  { category: "Fashion", types: ["Fashion & Apparel", "Other"] },
  { category: "Electronics", types: ["Electronics", "Phones & Accessories", "Computers & Accessories", "Other"] },
  { category: "Home", types: ["Home & Living", "Other"] },
  { category: "Beauty", types: ["Health & Beauty", "Other"] },
  { category: "Other", types: ["Other"] },
] as const;

export function isVendorProductType(category: string, type: string) {
  const entry = vendorProductCategories.find((item) => item.category === category);
  return entry ? entry.types.some((item) => item === type) : false;
}
