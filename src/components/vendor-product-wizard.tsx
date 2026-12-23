"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ImagePlus, Trash2 } from "lucide-react";
import {
  createProductAction,
  updateProductAction,
  type VendorProductImage,
  type VendorProductState,
} from "@/app/vendor/products/actions";
import { ProductDetail, type ProductDetailData } from "@/components/product-detail";
import { VendorProductVariantsEditor } from "@/components/vendor-product-variants-editor";
import {
  maxProductImageBytes,
  maxProductImages,
  filterCategoryAttributeValues,
  type ProductAttribute,
  type ProductCategoryAttributeDefinition,
  type ProductOptionGroup,
  type ProductVariantInput,
} from "@/lib/vendor-products";

const steps = [
  { title: "Basic information", description: "Name, category and details" },
  { title: "Images", description: "Photos and primary image" },
  { title: "Pricing", description: "Selling price and costs" },
  { title: "Variations", description: "Options and combinations" },
  { title: "Inventory", description: "Stock, SKU and barcode" },
  { title: "Shipping", description: "Package measurements" },
  { title: "Review", description: "Preview and submit" },
];
const emptyDraftData: ProductWizardDraft = {};

export type ProductWizardCategory = {
  id: string;
  name: string;
  parentId: string | null;
  attributeSchema: ProductCategoryAttributeDefinition[];
};

export type ProductWizardDraft = Record<string, string>;

export type ProductWizardProduct = {
  id: string;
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
  draftData: ProductWizardDraft;
  requiresReview: boolean;
};

function draftValue(draft: ProductWizardDraft, key: string, fallback: string) {
  return Object.prototype.hasOwnProperty.call(draft, key) ? draft[key] : fallback;
}

function getInitialCategoryValues(
  categories: ProductWizardCategory[],
  categoryId: string,
  product: ProductWizardProduct | undefined,
  draftData: ProductWizardDraft,
): Record<string, string | string[]> {
  const definitions = categories.find(({ id }) => id === categoryId)?.attributeSchema ?? [];
  const saved = readDraftRecord<Record<string, string | string[]>>(draftData, "categoryAttributes");
  if (Object.keys(saved).length || draftData.categoryAttributes) {
    return filterCategoryAttributeValues(saved, definitions);
  }
  const productValues = Object.fromEntries(
    (product?.attributes ?? [])
      .filter(({ name }) => definitions.some((definition) => definition.name === name))
      .map(({ name, value }) => {
        const definition = definitions.find((item) => item.name === name);
        if (definition?.type === "multiselect") return [name, value.split(",").map((item) => item.trim()).filter(Boolean)];
        if (definition?.type === "boolean") return [name, value === "Yes" ? "true" : "false"];
        return [name, value];
      }),
  );
  return filterCategoryAttributeValues(productValues, definitions);
}

function readDraftArray<T>(draft: ProductWizardDraft, key: string): T[] {
  const raw = draft[key];
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed as T[] : [];
  } catch {
    return [];
  }
}

function readDraftRecord<T extends Record<string, unknown>>(draft: ProductWizardDraft, key: string): T {
  const raw = draft[key];
  if (!raw) return {} as T;
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed as T : {} as T;
  } catch {
    return {} as T;
  }
}

function getPriceKobo(value: string) {
  const cleaned = value.trim().replace(/,/g, "");
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(cleaned)) return 0;
  const [whole, fraction = ""] = cleaned.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

function normalizeDraftGroups(draft: ProductWizardDraft, fallback: ProductOptionGroup[]): ProductOptionGroup[] {
  const parsed = readDraftArray<unknown>(draft, "optionGroups");
  if (!parsed.length) return fallback;
  return parsed.flatMap((item) => {
    if (
      typeof item !== "object" ||
      item === null ||
      Array.isArray(item) ||
      !("name" in item) ||
      typeof item.name !== "string" ||
      !("type" in item) ||
      (item.type !== "text" && item.type !== "color") ||
      !("choices" in item) ||
      !Array.isArray(item.choices)
    ) return [];
    const choices: ProductOptionGroup["choices"] = item.choices.flatMap((choice) => {
      if (typeof choice !== "object" || choice === null || Array.isArray(choice) || !("label" in choice) || typeof choice.label !== "string") {
        return [];
      }
      if (item.type === "color" && (!("color" in choice) || typeof choice.color !== "string")) return [];
      return [{ label: choice.label, ...(item.type === "color" && "color" in choice && typeof choice.color === "string" ? { color: choice.color } : {}) }];
    });
    const type: ProductOptionGroup["type"] = item.type;
    return [{ name: item.name, type, choices }];
  });
}

function CategoryAttributeFields({
  definitions,
  values,
  onChange,
}: {
  definitions: ProductCategoryAttributeDefinition[];
  values: Record<string, string | string[]>;
  onChange: (name: string, value: string | string[]) => void;
}) {
  if (!definitions.length) return null;

  return (
    <fieldset className="vendor-category-attributes">
      <legend>Details for this category</legend>
      <p>These fields are suggested for the selected category. Add any other specifications in the variations step.</p>
      {definitions.map((definition) => {
        const value = values[definition.name] ?? (definition.type === "multiselect" ? [] : "");
        if (definition.type === "boolean") {
          return (
            <label className="vendor-category-attribute-checkbox" key={definition.name}>
              <input
                checked={value === "true"}
                onChange={(event) => onChange(definition.name, event.currentTarget.checked ? "true" : "false")}
                type="checkbox"
              />
              {definition.name}
              {definition.required ? " *" : ""}
            </label>
          );
        }
        if (definition.type === "select" || definition.type === "multiselect") {
          return (
            <label key={definition.name}>
              {definition.name}{definition.required ? " *" : ""}
              <select
                multiple={definition.type === "multiselect"}
                onChange={(event) => onChange(
                  definition.name,
                  definition.type === "multiselect"
                    ? Array.from(event.currentTarget.selectedOptions, (option) => option.value)
                    : event.currentTarget.value,
                )}
                value={value}
              >
                {definition.type === "select" ? <option value="">Choose one</option> : null}
                {(definition.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
          );
        }
        return (
          <label key={definition.name}>
            {definition.name}{definition.required ? " *" : ""}
            <input
              inputMode={definition.type === "number" ? "decimal" : undefined}
              onChange={(event) => onChange(definition.name, event.currentTarget.value)}
              type="text"
              value={typeof value === "string" ? value : value.join(", ")}
            />
          </label>
        );
      })}
    </fieldset>
  );
}

function ProductMediaEditor({
  images,
  files,
  setFiles,
  removedImageIds,
  setRemovedImageIds,
  inputRef,
}: {
  images: VendorProductImage[];
  files: File[];
  setFiles: (files: File[]) => void;
  removedImageIds: string[];
  setRemovedImageIds: (ids: string[]) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const [order, setOrder] = useState<string[]>(() => [
    ...images.map(({ id }) => `saved:${id}`),
    ...files.map((_, index) => `new:${index}`),
  ]);
  const [mediaError, setMediaError] = useState("");
  const usableImages = images.filter((image) => !removedImageIds.includes(image.id));
  const fileUrls = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  const visibleOrder = order.filter((token) =>
    token.startsWith("saved:") ? usableImages.some(({ id }) => token === `saved:${id}`) :
      token.startsWith("new:") && Number(token.slice(4)) < files.length,
  );
  const completeOrder = [
    ...visibleOrder,
    ...usableImages.map(({ id }) => `saved:${id}`).filter((token) => !visibleOrder.includes(token)),
    ...files.map((_, index) => `new:${index}`).filter((token) => !visibleOrder.includes(token)),
  ];

  useEffect(() => () => fileUrls.forEach((url) => URL.revokeObjectURL(url)), [fileUrls]);

  function setFileList(nextFiles: File[]) {
    setFiles(nextFiles);
    if (inputRef.current) {
      const transfer = new DataTransfer();
      nextFiles.forEach((file) => transfer.items.add(file));
      inputRef.current.files = transfer.files;
    }
  }

  function appendFiles(list: FileList | File[]) {
    const chosen = Array.from(list);
    const invalid = chosen.find((file) =>
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > maxProductImageBytes,
    );
    if (invalid) {
      setMediaError(`${invalid.name} is not a supported image or exceeds the 1.3 MB limit.`);
      setFileList(files);
      return;
    }
    if (usableImages.length + files.length + chosen.length > maxProductImages) {
      setMediaError(`A product can have at most ${maxProductImages} images.`);
      setFileList(files);
      return;
    }
    setMediaError("");
    setFileList([...files, ...chosen]);
    setOrder((current) => [...current, ...chosen.map((_, index) => `new:${files.length + index}`)]);
  }

  function removeSaved(id: string) {
    setRemovedImageIds([...removedImageIds, id]);
    setOrder((current) => current.filter((token) => token !== `saved:${id}`));
  }

  function removeNew(index: number) {
    setFileList(files.filter((_, fileIndex) => fileIndex !== index));
    setOrder((current) => current.flatMap((token) => {
      if (token === `new:${index}`) return [];
      if (!token.startsWith("new:")) return [token];
      const oldIndex = Number(token.slice(4));
      return [oldIndex > index ? `new:${oldIndex - 1}` : token];
    }));
  }

  function moveItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= completeOrder.length) return;
    setOrder((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  }

  return (
    <div
      className="vendor-media-manager"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        appendFiles(event.dataTransfer.files);
      }}
    >
      <input
        accept="image/jpeg,image/png,image/webp"
        aria-label="Upload product images"
        multiple
        name="images"
        onChange={(event) => appendFiles(event.currentTarget.files ?? [])}
        ref={inputRef}
        type="file"
      />
      <div className="vendor-media-dropzone">
        <ImagePlus aria-hidden="true" size={30} />
        <strong>Drop product photos here or browse</strong>
        <span>JPG, PNG or WebP · up to 1.3 MB each · maximum {maxProductImages} photos</span>
        <button onClick={() => inputRef.current?.click()} type="button">Choose images</button>
      </div>
      {mediaError ? <p className="vendor-product-error" role="alert">{mediaError}</p> : null}
      {removedImageIds.map((id) => <input key={id} name="removeImageIds" type="hidden" value={id} />)}
      <input name="imageOrder" type="hidden" value={JSON.stringify(completeOrder)} />
      <div className="vendor-media-grid">
        {completeOrder.map((token, index) => {
          const savedId = token.startsWith("saved:") ? token.slice(6) : null;
          const saved = savedId ? usableImages.find(({ id }) => id === savedId) : null;
          const newIndex = token.startsWith("new:") ? Number(token.slice(4)) : -1;
          const file = newIndex >= 0 ? files[newIndex] : null;
          const imageUrl = saved?.url ?? (newIndex >= 0 ? fileUrls[newIndex] : "");
          if (!imageUrl) return null;
          return (
            <article className="vendor-media-card" key={token}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt={saved ? `Product image ${index + 1}` : file?.name ?? ""} src={imageUrl} />
              <span className="vendor-media-primary">{index === 0 ? "Primary image" : `Image ${index + 1}`}</span>
              <div>
                <button aria-label={`Move image ${index + 1} earlier`} disabled={index === 0} onClick={() => moveItem(index, -1)} type="button">←</button>
                <button aria-label={`Move image ${index + 1} later`} disabled={index === completeOrder.length - 1} onClick={() => moveItem(index, 1)} type="button">→</button>
                <button aria-label={`Remove image ${index + 1}`} onClick={() => saved ? removeSaved(saved.id) : removeNew(newIndex)} type="button">
                  <Trash2 aria-hidden="true" size={15} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function VendorProductWizard({
  categories,
  cancelHref = "/vendor/products/manage",
  product,
  images: initialImages = [],
}: {
  categories: ProductWizardCategory[];
  cancelHref?: string;
  product?: ProductWizardProduct;
  images?: VendorProductImage[];
}) {
  const [currentStep, setCurrentStep] = useState(0);
  const [productId, setProductId] = useState(product?.id ?? "");
  const [isSubmittedForReview, setIsSubmittedForReview] = useState(false);
  const [savedImages, setSavedImages] = useState(initialImages);
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const draftData = product?.draftData ?? emptyDraftData;
  const initialCategoryId = product?.categoryId || draftValue(draftData, "categoryId", "");
  const initialSubcategoryId = product?.subcategoryId || draftValue(draftData, "subcategoryId", "");
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [subcategoryId, setSubcategoryId] = useState(initialSubcategoryId);
  const [categoryValues, setCategoryValues] = useState<Record<string, string | string[]>>(
    () => getInitialCategoryValues(categories, initialCategoryId, product, draftData),
  );
  const [name, setName] = useState(product?.name ?? "");
  const [brand, setBrand] = useState(draftValue(draftData, "brand", product?.brand ?? ""));
  const [condition, setCondition] = useState(draftValue(draftData, "condition", product?.condition ?? "new"));
  const [description, setDescription] = useState(draftValue(draftData, "description", product?.description ?? ""));
  const [price, setPrice] = useState(draftValue(draftData, "price", product?.priceKobo ? (product.priceKobo / 100).toFixed(2) : ""));
  const [compareAtPrice, setCompareAtPrice] = useState(draftValue(draftData, "compareAtPrice", product?.compareAtPriceKobo ? (product.compareAtPriceKobo / 100).toFixed(2) : ""));
  const [costPrice, setCostPrice] = useState(draftValue(draftData, "costPrice", product?.costPriceKobo === null || product?.costPriceKobo === undefined ? "" : (product.costPriceKobo / 100).toFixed(2)));
  const [colorOptions, setColorOptions] = useState(draftValue(draftData, "colorOptions", product?.colorOptions.join(", ") ?? ""));
  const [sizeOptions, setSizeOptions] = useState(draftValue(draftData, "sizeOptions", product?.sizeOptions.join(", ") ?? ""));
  const [stock, setStock] = useState(draftValue(draftData, "stock", String(product?.stockQuantity ?? "")));
  const [lowStockThreshold, setLowStockThreshold] = useState(draftValue(draftData, "lowStockThreshold", String(product?.lowStockThreshold ?? 5)));
  const [sku, setSku] = useState(draftValue(draftData, "sku", product?.sku ?? ""));
  const [barcode, setBarcode] = useState(draftValue(draftData, "barcode", product?.barcode ?? ""));
  const [unitWeightKg, setUnitWeightKg] = useState(draftValue(draftData, "unit_weight_kg", product?.unitWeightKg === null || product?.unitWeightKg === undefined ? "" : String(product.unitWeightKg)));
  const [unitLengthCm, setUnitLengthCm] = useState(draftValue(draftData, "unit_length_cm", product?.unitLengthCm === null || product?.unitLengthCm === undefined ? "" : String(product.unitLengthCm)));
  const [unitWidthCm, setUnitWidthCm] = useState(draftValue(draftData, "unit_width_cm", product?.unitWidthCm === null || product?.unitWidthCm === undefined ? "" : String(product.unitWidthCm)));
  const [unitHeightCm, setUnitHeightCm] = useState(draftValue(draftData, "unit_height_cm", product?.unitHeightCm === null || product?.unitHeightCm === undefined ? "" : String(product.unitHeightCm)));
  const [previewData, setPreviewData] = useState<ProductDetailData | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const submitProduct = product ? updateProductAction : createProductAction;
  const [state, action, pending] = useActionState(async (previousState: VendorProductState, formData: FormData) => {
    const result = await submitProduct(previousState, formData);
    if (result.productId) setProductId(result.productId);
    if (result.done?.toLowerCase().includes("submitted for review")) setIsSubmittedForReview(true);
    if (result.savedImages) {
      setSavedImages(result.savedImages);
      setRemovedImageIds([]);
    }
    if (result.nonce) {
      setFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
    if (result.continueToStep !== undefined) {
      if (result.continueToStep === 6) updatePreview(result.savedImages);
      setCurrentStep(result.continueToStep);
    }
    return result;
  }, {} as VendorProductState);
  const categoriesById = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);
  const rootCategories = categories.filter(({ parentId }) => parentId === null);
  const subcategories = categories.filter(({ parentId }) => parentId === categoryId);
  const currentCategory = categoriesById.get(categoryId);
  const categoryAttributeNames = new Set(currentCategory?.attributeSchema.map(({ name: key }) => key) ?? []);
  const previewFileUrls = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  const selectedGroups = useMemo(
    () => normalizeDraftGroups(draftData, product?.optionGroups ?? []),
    [draftData, product?.optionGroups],
  );
  const initialAttributes = (draftData.attributes
    ? readDraftArray<ProductAttribute>(draftData, "attributes")
    : product?.attributes ?? [])
    .filter(({ name: key }) => !categoryAttributeNames.has(key));
  const initialVariants = readDraftArray<{
    options: Record<string, string>;
    sku: string;
    price: string;
    stockQuantity: string;
    unitWeightKg: string;
    unitLengthCm: string;
    unitWidthCm: string;
    unitHeightCm: string;
  }>(draftData, "variants");

  useEffect(() => () => previewFileUrls.forEach((url) => URL.revokeObjectURL(url)), [previewFileUrls]);

  function updatePreview(savedImageOverride?: VendorProductImage[]) {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    const rawString = (key: string) => String(data.get(key) ?? "");
    const parseArray = <T,>(key: string): T[] => {
      try {
        const value: unknown = JSON.parse(rawString(key));
        return Array.isArray(value) ? value as T[] : [];
      } catch {
        return [];
      }
    };
    const optionGroups = parseArray<ProductOptionGroup>("optionGroups");
    const variants = parseArray<{
      options: Record<string, string>;
      price: string;
      stockQuantity: string;
      sku?: string;
    }>("variants").flatMap((variant, index) => {
      const priceKobo = getPriceKobo(variant.price);
      const stockQuantity = Number(variant.stockQuantity);
      if (!variant.options || !priceKobo || !Number.isInteger(stockQuantity)) return [];
      return [{ id: `preview-${index}`, options: variant.options, priceKobo, stockQuantity }];
    });
    const categoryAttributes = (() => {
      try {
        const raw: unknown = JSON.parse(rawString("categoryAttributes"));
        if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return [];
        return Object.entries(raw).flatMap(([attributeName, value]) => {
          const definition = currentCategory?.attributeSchema.find(({ name: key }) => key === attributeName);
          const display = definition?.type === "boolean"
            ? value === "true" ? "Yes" : "No"
            : Array.isArray(value) ? value.join(", ") : String(value ?? "");
          return display ? [{ name: attributeName, value: display }] : [];
        });
      } catch {
        return [];
      }
    })();
    const genericAttributes = parseArray<ProductAttribute>("attributes").filter(({ name: key, value }) => key && value);
    const imageRecords = savedImageOverride ?? savedImages;
    const images = savedImageOverride
      ? imageRecords.map(({ url }) => url)
      : (() => {
        const order = parseArray<string>("imageOrder");
        const ordered = order.flatMap((token) => {
          if (token.startsWith("saved:")) {
            const image = imageRecords.find(({ id }) => id === token.slice(6) && !removedImageIds.includes(id));
            return image ? [image.url] : [];
          }
          const fileUrl = previewFileUrls[Number(token.slice(4))];
          return fileUrl ? [fileUrl] : [];
        });
        const remaining = [
          ...imageRecords.filter(({ id }) => !removedImageIds.includes(id)).map(({ url }) => url),
          ...previewFileUrls,
        ].filter((url) => !ordered.includes(url));
        return [...ordered, ...remaining];
      })();
    const variantPrice = variants.length ? Math.min(...variants.map(({ priceKobo }) => priceKobo)) : getPriceKobo(rawString("price"));
    const variantStock = variants.length ? variants.reduce((total, { stockQuantity }) => total + stockQuantity, 0) : Number(rawString("stock")) || 0;
    const selectedCategory = categoriesById.get(rawString("categoryId"));
    const selectedSubcategory = categoriesById.get(rawString("subcategoryId"));
    setPreviewData({
      id: productId || "preview-product",
      name: rawString("name") || "Your product name",
      description: rawString("description") || null,
      brand: rawString("brand") || undefined,
      condition: rawString("condition") || "new",
      priceKobo: variantPrice,
      compareAtPriceKobo: getPriceKobo(rawString("compareAtPrice")) || null,
      stock: variantStock,
      category: [selectedCategory?.name, selectedSubcategory?.name].filter(Boolean).join(" / ") || "Product category",
      images,
      colorOptions: rawString("colorOptions").split(",").map((value) => value.trim()).filter(Boolean),
      sizeOptions: rawString("sizeOptions").split(",").map((value) => value.trim()).filter(Boolean),
      optionGroups,
      attributes: [...categoryAttributes, ...genericAttributes],
      variants,
    });
  }

  useEffect(() => {
    if (currentStep === 6) updatePreview();
  }, [currentStep]);

  const currentPrice = getPriceKobo(price);
  const requiresReview = product?.requiresReview || isSubmittedForReview;
  const originalPrice = getPriceKobo(compareAtPrice);
  const discount = originalPrice > currentPrice && currentPrice > 0
    ? Math.round((1 - currentPrice / originalPrice) * 100)
    : null;

  return (
    <form
      action={action}
      className="vendor-product-form vendor-product-wizard"
      ref={formRef}
    >
      {productId ? <input name="productId" type="hidden" value={productId} /> : null}
      <input name="currentStep" type="hidden" value={currentStep} />
      <div className="vendor-wizard-progress">
        <div>
          <span>Product listing</span>
          <strong>Step {currentStep + 1} of {steps.length}</strong>
        </div>
        <div aria-label={`${Math.round(((currentStep + 1) / steps.length) * 100)}% complete`} className="vendor-wizard-progress-track" role="progressbar" aria-valuemax={steps.length} aria-valuemin={1} aria-valuenow={currentStep + 1}>
          <span style={{ width: `${((currentStep + 1) / steps.length) * 100}%` }} />
        </div>
      </div>
      <div className="vendor-wizard-layout">
        <nav aria-label="Product listing steps" className="vendor-wizard-step-nav">
          {steps.map((step, index) => (
            <button
              aria-current={index === currentStep ? "step" : undefined}
              className={index === currentStep ? "is-current" : index < currentStep ? "is-complete" : ""}
              disabled={index > currentStep}
              key={step.title}
              onClick={() => {
                if (index <= currentStep) setCurrentStep(index);
              }}
              type="button"
            >
              <span>{index < currentStep ? <Check aria-hidden="true" size={15} /> : index + 1}</span>
              <span><strong>{step.title}</strong><small>{step.description}</small></span>
            </button>
          ))}
          <div className="vendor-wizard-checklist">
            <strong>Listing checklist</strong>
            <span className={name.trim().length >= 2 ? "is-done" : ""}>Product name</span>
            <span className={categoryId ? "is-done" : ""}>Category</span>
            <span className={savedImages.length - removedImageIds.length + files.length > 0 ? "is-done" : ""}>At least one image</span>
            <span className={currentPrice > 0 || Boolean(product?.optionGroups.length) ? "is-done" : ""}>Price</span>
          </div>
        </nav>

        <div className="vendor-wizard-main">
          <section aria-labelledby="wizard-basic-heading" hidden={currentStep !== 0}>
            <h2 id="wizard-basic-heading">Basic product information</h2>
            <p>Start with the details customers use to find and understand your product.</p>
            <label>Product name *
              <input maxLength={160} name="name" onChange={(event) => setName(event.currentTarget.value)} required value={name} />
            </label>
            <div className="vendor-product-row">
              <label>Category *
                <select
                  name="categoryId"
                              onChange={(event) => {
                                const nextCategoryId = event.currentTarget.value;
                                setCategoryId(nextCategoryId);
                                setSubcategoryId("");
                                const definitions = categories.find(({ id }) => id === nextCategoryId)?.attributeSchema ?? [];
                                setCategoryValues((current) => filterCategoryAttributeValues(current, definitions));
                              }}
                  value={categoryId}
                >
                  <option value="">Select a category</option>
                  {rootCategories.map(({ id, name: categoryName }) => <option key={id} value={id}>{categoryName}</option>)}
                </select>
              </label>
              <label>Subcategory
                <select name="subcategoryId" onChange={(event) => setSubcategoryId(event.currentTarget.value)} value={subcategoryId}>
                  <option value="">Choose a subcategory (optional)</option>
                  {subcategories.map(({ id, name: subcategoryName }) => <option key={id} value={id}>{subcategoryName}</option>)}
                </select>
              </label>
            </div>
            <div className="vendor-product-row">
              <label>Brand (optional)
                <input maxLength={100} name="brand" onChange={(event) => setBrand(event.currentTarget.value)} value={brand} />
              </label>
              <label>Condition
                <select name="condition" onChange={(event) => setCondition(event.currentTarget.value)} value={condition}>
                  <option value="new">New</option>
                  <option value="used">Used</option>
                  <option value="refurbished">Refurbished</option>
                </select>
              </label>
            </div>
            <label>Description
              <textarea maxLength={5000} name="description" onChange={(event) => setDescription(event.currentTarget.value)} rows={5} value={description} />
            </label>
            <input name="categoryAttributes" type="hidden" value={JSON.stringify(categoryValues)} />
            <CategoryAttributeFields
              definitions={currentCategory?.attributeSchema ?? []}
              onChange={(key, value) => setCategoryValues((current) => ({ ...current, [key]: value }))}
              values={categoryValues}
            />
          </section>

          <section aria-labelledby="wizard-images-heading" hidden={currentStep !== 1}>
            <h2 id="wizard-images-heading">Product images</h2>
            <p>Choose clear photos and move your preferred cover image to the first position.</p>
            <ProductMediaEditor
              files={files}
              images={savedImages}
              inputRef={fileInputRef}
              key={state.nonce ?? 0}
              removedImageIds={removedImageIds}
              setFiles={setFiles}
              setRemovedImageIds={setRemovedImageIds}
            />
          </section>

          <section aria-labelledby="wizard-pricing-heading" hidden={currentStep !== 2}>
            <h2 id="wizard-pricing-heading">Product pricing</h2>
            <p>Enter a fair current price. Compare-at pricing must be higher than the selling price.</p>
            <div className="vendor-product-row">
              <label>Selling price (₦) *
                <input inputMode="decimal" name="price" onChange={(event) => setPrice(event.currentTarget.value)} placeholder="e.g. 18500" value={price} />
              </label>
              <label>Original price (₦), optional
                <input inputMode="decimal" name="compareAtPrice" onChange={(event) => setCompareAtPrice(event.currentTarget.value)} placeholder="e.g. 22000" value={compareAtPrice} />
              </label>
            </div>
            {discount ? <p className="vendor-pricing-discount">Customer discount: {discount}%</p> : null}
            <label>Cost price (₦), private to your store
              <input inputMode="decimal" name="costPrice" onChange={(event) => setCostPrice(event.currentTarget.value)} placeholder="Optional" value={costPrice} />
            </label>
          </section>

          <section aria-labelledby="wizard-variants-heading" hidden={currentStep !== 3}>
            <h2 id="wizard-variants-heading">Product variations</h2>
            <p>Set up options customers can choose and the price and stock for each available combination.</p>
            {product?.colorOptions.length || product?.sizeOptions.length ? (
              <div className="vendor-legacy-options">
                <p>These existing options share one stock count. To use per-combination inventory, clear them and add option groups below.</p>
                <label>Existing color options (comma-separated)
                  <input maxLength={819} name="colorOptions" onChange={(event) => setColorOptions(event.currentTarget.value)} value={colorOptions} />
                </label>
                <label>Existing size options (comma-separated)
                  <input maxLength={819} name="sizeOptions" onChange={(event) => setSizeOptions(event.currentTarget.value)} value={sizeOptions} />
                </label>
              </div>
            ) : (
              <>
                <input name="colorOptions" type="hidden" value={colorOptions} />
                <input name="sizeOptions" type="hidden" value={sizeOptions} />
              </>
            )}
            <VendorProductVariantsEditor
              initialAttributes={initialAttributes}
              initialDraftVariants={initialVariants}
              initialGroups={selectedGroups}
              initialVariants={product?.variants}
            />
          </section>

          <section aria-labelledby="wizard-inventory-heading" hidden={currentStep !== 4}>
            <h2 id="wizard-inventory-heading">Inventory management</h2>
            <p>Track stock and help your team identify products that need replenishment.</p>
            <div className="vendor-product-row">
              <label>Available stock
                <input inputMode="numeric" name="stock" onChange={(event) => setStock(event.currentTarget.value)} placeholder="Set stock in each variation if applicable" value={stock} />
              </label>
              <label>Low-stock alert threshold
                <input inputMode="numeric" name="lowStockThreshold" onChange={(event) => setLowStockThreshold(event.currentTarget.value)} value={lowStockThreshold} />
              </label>
            </div>
            <div className="vendor-product-row">
              <label>Product SKU (optional)
                <input maxLength={80} name="sku" onChange={(event) => setSku(event.currentTarget.value)} value={sku} />
              </label>
              <label>Barcode (optional)
                <input maxLength={120} name="barcode" onChange={(event) => setBarcode(event.currentTarget.value)} value={barcode} />
              </label>
            </div>
          </section>

          <section aria-labelledby="wizard-shipping-heading" hidden={currentStep !== 5}>
            <h2 id="wizard-shipping-heading">Shipping and delivery</h2>
            <p>Package measurements are used by SpaciMore’s existing Shipbubble fulfilment flow.</p>
            <div className="vendor-product-row">
              {([
                ["unit_weight_kg", "Unit weight (kg)", unitWeightKg, setUnitWeightKg],
                ["unit_length_cm", "Package length (cm)", unitLengthCm, setUnitLengthCm],
                ["unit_width_cm", "Package width (cm)", unitWidthCm, setUnitWidthCm],
                ["unit_height_cm", "Package height (cm)", unitHeightCm, setUnitHeightCm],
              ] as const).map(([field, label, fieldValue, setFieldValue]) => (
                <label key={field}>{label}
                  <input inputMode="decimal" name={field} onChange={(event) => setFieldValue(event.currentTarget.value)} placeholder="Optional" type="text" value={fieldValue} />
                </label>
              ))}
            </div>
            <p className="vendor-products-note">Delivery fees are calculated by the existing shipping workflow and are not set here.</p>
          </section>

          <section aria-labelledby="wizard-review-heading" hidden={currentStep !== 6}>
            <h2 id="wizard-review-heading">Review your product</h2>
            <p>Check how your listing will appear to shoppers before sending it for approval.</p>
            {previewData ? (
              <div className="vendor-product-preview">
                <span>Customer preview</span>
                <ProductDetail product={previewData} previewMode />
              </div>
            ) : null}
            <ul className="vendor-review-summary">
              <li><strong>Category:</strong> {[categoriesById.get(categoryId)?.name, categoriesById.get(subcategoryId)?.name].filter(Boolean).join(" / ") || "Not selected"}</li>
              <li><strong>Images:</strong> {savedImages.length - removedImageIds.length + files.length} / 3</li>
              <li><strong>Selling price:</strong> {currentPrice > 0 ? `₦${(currentPrice / 100).toLocaleString("en-NG")}` : "Not set"}</li>
              {discount ? <li><strong>Discount:</strong> {discount}%</li> : null}
            </ul>
          </section>

          {state.error ? <p className="vendor-product-error" role="alert">{state.error}</p> : null}
          {state.done ? <p className="vendor-product-done" role="status">{state.done}</p> : null}
          <div className="vendor-wizard-actions">
            <button disabled={pending || currentStep === 0} onClick={() => setCurrentStep((step) => Math.max(0, step - 1))} type="button">
              <ArrowLeft aria-hidden="true" size={16} /> Previous
            </button>
            <div>
              {!requiresReview ? (
                <button disabled={pending} name="intent" type="submit" value="draft">{pending ? "Saving…" : "Save Draft"}</button>
              ) : null}
              {currentStep < steps.length - 1 ? (
                <button
                  className="primary"
                  disabled={pending}
                  name={requiresReview ? undefined : "intent"}
                  onClick={requiresReview ? () => {
                    updatePreview();
                    setCurrentStep((step) => Math.min(steps.length - 1, step + 1));
                  } : undefined}
                  type={requiresReview ? "button" : "submit"}
                  value={requiresReview ? undefined : "continue"}
                >
                  {requiresReview ? "Continue" : "Save & Continue"} <ArrowRight aria-hidden="true" size={16} />
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={pending || isSubmittedForReview}
                  name={isSubmittedForReview ? undefined : "intent"}
                  type={isSubmittedForReview ? "button" : "submit"}
                  value={isSubmittedForReview ? undefined : "submit"}
                >
                  {pending ? "Submitting…" : isSubmittedForReview ? "Submitted for Approval" : "Submit for Approval"}
                </button>
              )}
              <a className="vendor-wizard-cancel" href={cancelHref}>Cancel</a>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
