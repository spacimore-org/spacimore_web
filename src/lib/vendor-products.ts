export type ProductInput = {
  name: string;
  description: string | null;
  brand: string | null;
  condition: "new" | "used" | "refurbished";
  priceKobo: number;
  compareAtPriceKobo: number | null;
  costPriceKobo: number | null;
  stockQuantity: number;
  lowStockThreshold: number;
  sku: string | null;
  barcode: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  colorOptions: string[];
  sizeOptions: string[];
  optionGroups: ProductOptionGroup[];
  variants: ProductVariantInput[];
  attributes: ProductAttribute[];
  unitWeightKg: number | null;
  unitLengthCm: number | null;
  unitWidthCm: number | null;
  unitHeightCm: number | null;
  submitForReview: boolean;
};

export type ProductDraftInput = Pick<
  ProductInput,
  | "name"
  | "description"
  | "brand"
  | "condition"
  | "priceKobo"
  | "compareAtPriceKobo"
  | "costPriceKobo"
  | "stockQuantity"
  | "lowStockThreshold"
  | "sku"
  | "barcode"
  | "categoryId"
  | "subcategoryId"
>;

export type ProductOptionChoice = { label: string; color?: string };
export type ProductOptionGroup = {
  name: string;
  type: "text" | "color";
  choices: ProductOptionChoice[];
};
export type ProductVariantInput = {
  options: Record<string, string>;
  sku: string | null;
  priceKobo: number;
  stockQuantity: number;
  unitWeightKg: number | null;
  unitLengthCm: number | null;
  unitWidthCm: number | null;
  unitHeightCm: number | null;
};
export type ProductAttribute = { name: string; value: string };
export type ProductCategoryAttributeDefinition = {
  name: string;
  type: "text" | "number" | "boolean" | "select" | "multiselect";
  required: boolean;
  options?: string[];
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nairaPattern = /^\d{1,9}(\.\d{1,2})?$/;
const maxProductOptions = 20;
const maxProductOptionLength = 40;
const maxOptionGroups = 4;
const maxVariants = 100;
const maxProductAttributes = 30;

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

export function filterCategoryAttributeValues(
  values: Record<string, string | string[]>,
  definitions: ProductCategoryAttributeDefinition[],
): Record<string, string | string[]> {
  const availableNames = new Set(definitions.map(({ name }) => name));
  return Object.fromEntries(Object.entries(values).filter(([name]) => availableNames.has(name)));
}

const draftFieldNames = [
  "name",
  "description",
  "brand",
  "condition",
  "categoryId",
  "subcategoryId",
  "price",
  "compareAtPrice",
  "costPrice",
  "stock",
  "lowStockThreshold",
  "sku",
  "barcode",
  "colorOptions",
  "sizeOptions",
  "optionGroups",
  "variants",
  "attributes",
  "categoryAttributes",
  "unit_weight_kg",
  "unit_length_cm",
  "unit_width_cm",
  "unit_height_cm",
  "currentStep",
] as const;

export function collectProductDraftData(
  formData: FormData,
): { data: Record<string, string> } | { error: string } {
  const data: Record<string, string> = {};
  let totalLength = 0;
  for (const name of draftFieldNames) {
    const value = formData.get(name);
    if (value === null) continue;
    if (typeof value !== "string" || value.length > 100_000) {
      return { error: "Product draft data is too large." };
    }
    totalLength += value.length;
    if (totalLength > 250_000) return { error: "Product draft data is too large." };
    data[name] = value;
  }
  return { data };
}

function parseDraftPrice(value: string, label: string): { value: number | null } | { error: string } {
  if (!value.trim()) return { value: null };
  const parsed = nairaToKobo(value);
  return parsed === null ? { error: `Enter a valid ${label} in naira.` } : { value: parsed };
}

function parseDraftStock(value: string, label: string, fallback: number): { value: number } | { error: string } {
  if (!value.trim()) return { value: fallback };
  if (!/^\d{1,6}$/.test(value.trim())) return { error: `${label} must be a whole number between 0 and 999,999.` };
  return { value: Number(value) };
}

function parseProductBaseFields(formData: FormData):
  | { input: ProductDraftInput }
  | { error: string } {
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const brand = String(formData.get("brand") ?? "").trim();
  const condition = String(formData.get("condition") ?? "new");
  const categoryId = String(formData.get("categoryId") ?? "");
  const subcategoryId = String(formData.get("subcategoryId") ?? "");
  const sku = String(formData.get("sku") ?? "").trim();
  const barcode = String(formData.get("barcode") ?? "").trim();
  const price = parseDraftPrice(String(formData.get("price") ?? ""), "selling price");
  const compareAtPrice = parseDraftPrice(String(formData.get("compareAtPrice") ?? ""), "compare-at price");
  const costPriceText = String(formData.get("costPrice") ?? "").trim();
  const costPrice = costPriceText === "" || /^0(?:\.0{1,2})?$/.test(costPriceText)
    ? { value: costPriceText === "" ? null : 0 }
    : parseDraftPrice(costPriceText, "cost price");
  const stock = parseDraftStock(String(formData.get("stock") ?? ""), "Stock", 0);
  const lowStockThreshold = parseDraftStock(String(formData.get("lowStockThreshold") ?? ""), "Low-stock threshold", 5);

  if (name.length < 2 || name.length > 160) return { error: "Enter a product name between 2 and 160 characters to save a draft." };
  if (description.length > 5000) return { error: "Keep the description under 5,000 characters." };
  if (brand.length > 100) return { error: "Keep the brand name under 100 characters." };
  if (!["new", "used", "refurbished"].includes(condition)) return { error: "Choose a valid product condition." };
  if (categoryId && !uuidPattern.test(categoryId)) return { error: "Choose a valid category." };
  if (subcategoryId && !uuidPattern.test(subcategoryId)) return { error: "Choose a valid subcategory." };
  if (sku.length > 80 || barcode.length > 120) return { error: "Check the product SKU and barcode lengths." };
  if ("error" in price) return price;
  if ("error" in compareAtPrice) return compareAtPrice;
  if ("error" in costPrice) return costPrice;
  if ("error" in stock) return stock;
  if ("error" in lowStockThreshold) return lowStockThreshold;
  if (compareAtPrice.value !== null && price.value !== null && compareAtPrice.value <= price.value) {
    return { error: "The original price must be greater than the selling price." };
  }

  return {
    input: {
      name,
      description: description || null,
      brand: brand || null,
      condition: condition as ProductInput["condition"],
      priceKobo: price.value ?? 0,
      compareAtPriceKobo: compareAtPrice.value,
      costPriceKobo: costPrice.value,
      stockQuantity: stock.value,
      lowStockThreshold: lowStockThreshold.value,
      sku: sku || null,
      barcode: barcode || null,
      categoryId: categoryId || null,
      subcategoryId: subcategoryId || null,
    },
  };
}

export function parseProductDraftForm(formData: FormData):
  | { input: ProductDraftInput; wizardData: Record<string, string> }
  | { error: string } {
  const base = parseProductBaseFields(formData);
  if ("error" in base) return base;
  const draftData = collectProductDraftData(formData);
  if ("error" in draftData) return draftData;
  return { input: base.input, wizardData: draftData.data };
}

export function parseCategoryAttributeValues(
  value: FormDataEntryValue | null,
  definitions: ProductCategoryAttributeDefinition[],
): { attributes: ProductAttribute[] } | { error: string } {
  let raw: unknown = {};
  if (value !== null) {
    if (typeof value !== "string" || value.length > 50_000) {
      return { error: "Category-specific details are too large." };
    }
    try {
      raw = JSON.parse(value) as unknown;
    } catch {
      return { error: "Category-specific details could not be read." };
    }
  }
  if (!isRecord(raw)) return { error: "Category-specific details have an invalid format." };
  const allowedNames = new Set(definitions.map(({ name }) => name));
  if (Object.keys(raw).some((name) => !allowedNames.has(name))) {
    return { error: "Remove category-specific fields that are not available for this category." };
  }

  const attributes: ProductAttribute[] = [];
  for (const definition of definitions) {
    const rawValue = raw[definition.name];
    const empty = rawValue === undefined || rawValue === "" || (Array.isArray(rawValue) && rawValue.length === 0);
    if (empty) {
      if (definition.required) return { error: `${definition.name} is required for this category.` };
      continue;
    }

    let normalized: string;
    if (definition.type === "boolean") {
      if (rawValue !== "true" && rawValue !== "false") {
        return { error: `Choose a valid value for ${definition.name}.` };
      }
      normalized = rawValue === "true" ? "Yes" : "No";
    } else if (definition.type === "multiselect") {
      if (!Array.isArray(rawValue) || !rawValue.every((item) => typeof item === "string")) {
        return { error: `Choose valid values for ${definition.name}.` };
      }
      if (rawValue.some((item) => !definition.options?.includes(item))) {
        return { error: `Choose valid values for ${definition.name}.` };
      }
      normalized = rawValue.join(", ");
    } else {
      if (typeof rawValue !== "string" || rawValue.length > 200) {
        return { error: `Enter a valid value for ${definition.name}.` };
      }
      if (definition.type === "number" && !/^\d{1,8}(?:\.\d{1,3})?$/.test(rawValue)) {
        return { error: `Enter a valid number for ${definition.name}.` };
      }
      if (definition.type === "select" && !definition.options?.includes(rawValue)) {
        return { error: `Choose a valid value for ${definition.name}.` };
      }
      normalized = rawValue.trim();
    }
    attributes.push({ name: definition.name, value: normalized });
  }
  return { attributes };
}

function parseOptions(value: string, label: string): { options: string[] } | { error: string } {
  const options = value.split(",").map((option) => option.trim()).filter(Boolean);
  if (options.length > maxProductOptions || options.some((option) => option.length > maxProductOptionLength)) {
    return { error: `Enter up to ${maxProductOptions} ${label.toLowerCase()} options, each ${maxProductOptionLength} characters or fewer.` };
  }
  if (new Set(options.map((option) => option.toLowerCase())).size !== options.length) {
    return { error: `${label} options must be unique.` };
  }
  return { options };
}

function parseJsonField(value: FormDataEntryValue | null, label: string): unknown | { error: string } {
    if (value === null) return [];
    if (typeof value !== "string" || value.length > 100_000) return { error: `${label} data is too large.` };
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return { error: `${label} data is invalid. Review your entries and try again.` };
    }
  }

function parseVariantConfiguration(formData: FormData):
    | { optionGroups: ProductOptionGroup[]; variants: ProductVariantInput[]; attributes: ProductAttribute[] }
    | { error: string } {
    const rawGroups = parseJsonField(formData.get("optionGroups"), "Option");
    if (isError(rawGroups)) return rawGroups;
    const rawVariants = parseJsonField(formData.get("variants"), "Variant");
    if (isError(rawVariants)) return rawVariants;
    const rawAttributes = parseJsonField(formData.get("attributes"), "Product specification");
    if (isError(rawAttributes)) return rawAttributes;
    if (!Array.isArray(rawGroups) || !Array.isArray(rawVariants) || !Array.isArray(rawAttributes)) {
      return { error: "Product options, variants, or specifications have an invalid format." };
    }
    if (rawGroups.length > maxOptionGroups) return { error: `Add no more than ${maxOptionGroups} option groups.` };

    const optionGroups: ProductOptionGroup[] = [];
    const groupNames = new Set<string>();
    let combinationCount = 1;
    for (const rawGroup of rawGroups) {
      if (!isRecord(rawGroup) || typeof rawGroup.name !== "string" || !Array.isArray(rawGroup.choices)) {
        return { error: "One of the product option groups is invalid." };
      }
      const name = rawGroup.name.trim();
      const normalizedName = name.toLocaleLowerCase();
      if (!name || name.length > 40 || groupNames.has(normalizedName)) {
        return { error: "Option names must be unique and 1–40 characters long." };
      }
      if (rawGroup.type !== "text" && rawGroup.type !== "color") {
        return { error: `Choose a valid display style for ${name}.` };
      }
      if (rawGroup.choices.length < 1 || rawGroup.choices.length > maxProductOptions) {
        return { error: `${name} must have between 1 and ${maxProductOptions} choices.` };
      }
      const choiceLabels = new Set<string>();
      const choices: ProductOptionChoice[] = [];
      for (const rawChoice of rawGroup.choices) {
        if (!isRecord(rawChoice) || typeof rawChoice.label !== "string") {
          return { error: `One of the ${name} choices is invalid.` };
        }
        const label = rawChoice.label.trim();
        const normalizedLabel = label.toLocaleLowerCase();
        if (!label || label.length > maxProductOptionLength || choiceLabels.has(normalizedLabel)) {
          return { error: `${name} choices must be unique and 1–${maxProductOptionLength} characters long.` };
        }
        if (rawGroup.type === "color") {
          if (typeof rawChoice.color !== "string" || !/^#[0-9a-f]{6}$/i.test(rawChoice.color)) {
            return { error: `Choose a valid color swatch for ${label}.` };
          }
          choices.push({ label, color: rawChoice.color.toLowerCase() });
        } else {
          choices.push({ label });
        }
        choiceLabels.add(normalizedLabel);
      }
      combinationCount *= choices.length;
      if (combinationCount > maxVariants) {
        return { error: `These options create more than ${maxVariants} combinations. Reduce the choices or split this into separate products.` };
      }
      optionGroups.push({ name, type: rawGroup.type, choices });
      groupNames.add(normalizedName);
    }

    if (optionGroups.length === 0 && rawVariants.length > 0) {
      return { error: "Add at least one option group before adding variants." };
    }
    if (optionGroups.length > 0 && (rawVariants.length < 1 || rawVariants.length > maxVariants)) {
      return { error: "Add at least one available variant, with no more than 100 variants per product." };
    }

    const variantKeys = new Set<string>();
    const skus = new Set<string>();
    const variants: ProductVariantInput[] = [];
    const allowedChoices = new Map(optionGroups.map((group) => [
      group.name,
      new Set(group.choices.map(({ label }) => label)),
    ]));
    for (const rawVariant of rawVariants) {
      if (!isRecord(rawVariant)) {
        return { error: "One of the product variants is invalid." };
      }
      const rawOptions = rawVariant.options;
      if (!isRecord(rawOptions) || typeof rawVariant.stockQuantity !== "string") {
        return { error: "One of the product variants is invalid." };
      }
      const keys = Object.keys(rawOptions);
      if (keys.length !== optionGroups.length || optionGroups.some(({ name }) => typeof rawOptions[name] !== "string")) {
        return { error: "Each variant must include one choice from every option group." };
      }
      const options: Record<string, string> = {};
      for (const group of optionGroups) {
        const value = rawOptions[group.name];
        if (typeof value !== "string") return { error: "Each variant must include one choice from every option group." };
        if (!allowedChoices.get(group.name)?.has(value)) return { error: `A variant contains an unavailable ${group.name} choice.` };
        options[group.name] = value;
      }
      const variantKey = JSON.stringify(optionGroups.map(({ name }) => options[name]));
      if (variantKeys.has(variantKey)) return { error: "Each option combination can only be listed once." };
      variantKeys.add(variantKey);
      const sku = typeof rawVariant.sku === "string" ? rawVariant.sku.trim() : "";
      if (sku.length > 80 || (sku && skus.has(sku.toLocaleLowerCase()))) {
        return { error: "Variant SKUs must be unique and no longer than 80 characters." };
      }
      if (sku) skus.add(sku.toLocaleLowerCase());
      const priceKobo = typeof rawVariant.price === "string" ? nairaToKobo(rawVariant.price) : null;
      const stockText = rawVariant.stockQuantity;
      if (priceKobo === null) return { error: "Enter a valid price for every variant." };
      if (!/^\d{1,6}$/.test(stockText)) return { error: "Enter a whole-number stock quantity for every variant." };
      const measurements = [
        rawVariant.unitWeightKg,
        rawVariant.unitLengthCm,
        rawVariant.unitWidthCm,
        rawVariant.unitHeightCm,
      ];
      const measurementValues = measurements.map((value) => value === "" || value === null ? null : Number(value));
      if (measurementValues.every((value) => value === null)) {
        variants.push({
          options, sku: sku || null, priceKobo, stockQuantity: Number(stockText),
          unitWeightKg: null, unitLengthCm: null, unitWidthCm: null, unitHeightCm: null,
        });
        continue;
      }
      if (
        measurementValues.some((value) => value === null || !Number.isFinite(value) || value <= 0 || value > 100000)
      ) {
        return { error: "For variant shipping measurements, enter a positive weight and all three positive dimensions, or leave all four blank." };
      }
      variants.push({
        options, sku: sku || null, priceKobo, stockQuantity: Number(stockText),
        unitWeightKg: measurementValues[0], unitLengthCm: measurementValues[1],
        unitWidthCm: measurementValues[2], unitHeightCm: measurementValues[3],
      });
    }

    if (optionGroups.length > 0 && variants.length === 0) return { error: "Add at least one available variant." };

    const attributes: ProductAttribute[] = [];
    const attributeNames = new Set<string>();
    if (rawAttributes.length > maxProductAttributes) {
      return { error: `Add no more than ${maxProductAttributes} product specifications.` };
    }
    for (const rawAttribute of rawAttributes) {
      if (!isRecord(rawAttribute) || typeof rawAttribute.name !== "string" || typeof rawAttribute.value !== "string") {
        return { error: "One of the product specifications is invalid." };
      }
      const name = rawAttribute.name.trim();
      const value = rawAttribute.value.trim();
      if (!name && !value) continue;
      if (!name || !value || name.length > 50 || value.length > 200 || attributeNames.has(name.toLocaleLowerCase())) {
        return { error: "Specifications need a unique name (up to 50 characters) and value (up to 200 characters)." };
      }
      attributes.push({ name, value });
      attributeNames.add(name.toLocaleLowerCase());
    }

    return { optionGroups, variants, attributes };
  }

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

function isError(value: unknown): value is { error: string } {
    return isRecord(value) && typeof value.error === "string";
  }

function parseShippingMeasurements(
  formData: FormData,
):
  | { measurements: readonly [number | null, number | null, number | null, number | null] }
  | { error: string } {
  const fields = [
    ["unit_weight_kg", "weight"],
    ["unit_length_cm", "length"],
    ["unit_width_cm", "width"],
    ["unit_height_cm", "height"],
  ] as const;
  const values = fields.map(([key]) => String(formData.get(key) ?? "").trim());
  if (values.every((value) => value === "")) {
    return { measurements: [null, null, null, null] as const };
  }
  if (values.some((value) => value === "")) {
    return { error: "Enter the product weight and all three dimensions, or leave all four blank." };
  }

  const measurements = values.map((value) => (
    /^\d{1,6}(?:\.\d{1,3})?$/.test(value) ? Number(value) : NaN
  ));
  if (measurements.some((value) => !Number.isFinite(value) || value <= 0 || value > 100000)) {
    return { error: "Shipping measurements must be positive values with at most three decimal places." };
  }

  return { measurements: measurements as [number, number, number, number] };
}

export function parseProductForm(formData: FormData): { input: ProductInput } | { error: string } {
  const base = parseProductBaseFields(formData);
  if ("error" in base) return base;
  const priceKobo = base.input.priceKobo || null;
  const stockText = String(formData.get("stock") ?? "").trim();
  const colorOptions = parseOptions(String(formData.get("colorOptions") ?? ""), "Color");
  const sizeOptions = parseOptions(String(formData.get("sizeOptions") ?? ""), "Size");
  const variantConfiguration = parseVariantConfiguration(formData);
  const shipping = parseShippingMeasurements(formData);

  if ("error" in colorOptions) return { error: colorOptions.error };
  if ("error" in sizeOptions) return { error: sizeOptions.error };
  if ("error" in variantConfiguration) return { error: variantConfiguration.error };
  if ("error" in shipping) return { error: shipping.error };
  if (variantConfiguration.optionGroups.length > 0 && (colorOptions.options.length || sizeOptions.options.length)) {
    return { error: "Use either the new option groups or legacy color/size fields, not both." };
  }
  if (!variantConfiguration.variants.length && priceKobo === null) {
    return { error: "Enter a valid price in naira, for example 18500 or 18500.50." };
  }
  if (!variantConfiguration.variants.length && !/^\d{1,6}$/.test(stockText)) {
    return { error: "Enter the stock quantity as a whole number." };
  }

  const variantTotalStock = variantConfiguration.variants.reduce((total, variant) => total + variant.stockQuantity, 0);
  if (variantTotalStock > 999999) return { error: "The total variant stock cannot exceed 999,999 units." };
  const basePriceKobo = variantConfiguration.variants.length
    ? Math.min(...variantConfiguration.variants.map(({ priceKobo: price }) => price))
    : priceKobo;
  if (basePriceKobo === null) return { error: "Enter a valid price in naira, for example 18500 or 18500.50." };
  if (base.input.compareAtPriceKobo !== null && base.input.compareAtPriceKobo <= basePriceKobo) {
    return { error: "The original price must be greater than the selling price." };
  }
  const baseStockQuantity = variantConfiguration.variants.length
    ? variantTotalStock
    : Number(stockText);

  return {
    input: {
      ...base.input,
      priceKobo: basePriceKobo,
      stockQuantity: baseStockQuantity,
      colorOptions: colorOptions.options,
      sizeOptions: sizeOptions.options,
      ...variantConfiguration,
      unitWeightKg: shipping.measurements[0],
      unitLengthCm: shipping.measurements[1],
      unitWidthCm: shipping.measurements[2],
      unitHeightCm: shipping.measurements[3],
      submitForReview: formData.get("intent") === "submit",
    },
  };
}
