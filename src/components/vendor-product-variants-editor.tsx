"use client";

import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  ProductAttribute,
  ProductOptionChoice,
  ProductOptionGroup,
  ProductVariantInput,
} from "@/lib/vendor-products";

type DraftVariant = {
  options: Record<string, string>;
  sku: string;
  price: string;
  stockQuantity: string;
  unitWeightKg: string;
  unitLengthCm: string;
  unitWidthCm: string;
  unitHeightCm: string;
  enabled: boolean;
};

export type InitialDraftVariant = Omit<DraftVariant, "enabled">;

const popularColors: ProductOptionChoice[] = [
  { label: "Black", color: "#111827" },
  { label: "White", color: "#ffffff" },
  { label: "Gray", color: "#808080" },
  { label: "Silver", color: "#c0c0c0" },
  { label: "Red", color: "#d32f2f" },
  { label: "Maroon", color: "#800000" },
  { label: "Pink", color: "#ec4899" },
  { label: "Orange", color: "#f97316" },
  { label: "Yellow", color: "#facc15" },
  { label: "Gold", color: "#d4af37" },
  { label: "Green", color: "#15803d" },
  { label: "Teal", color: "#0f766e" },
  { label: "Blue", color: "#2563eb" },
  { label: "Navy", color: "#1e3a8a" },
  { label: "Purple", color: "#7e22ce" },
  { label: "Brown", color: "#8b4513" },
  { label: "Beige", color: "#d6c3a1" },
  { label: "Cream", color: "#fffdd0" },
];
const euShoeSizes = Array.from({ length: 10 }, (_, index) => String(index + 38));

function combinations(groups: ProductOptionGroup[]) {
  if (!groups.length || groups.some((group) => !group.name.trim() || !group.choices.some(({ label }) => label.trim()))) return [];
  return groups.reduce<Record<string, string>[]>((rows, group) => rows.flatMap((row) =>
    group.choices
      .filter(({ label }) => label.trim())
      .map(({ label }) => ({ ...row, [group.name]: label.trim() })),
  ), [{}]).slice(0, 101);
}

function variantKey(options: Record<string, string>, groups: ProductOptionGroup[]) {
  return JSON.stringify(groups.map(({ name }) => options[name]));
}

function priceFromKobo(priceKobo: number) {
  return (priceKobo / 100).toFixed(2);
}

function toDraftVariant(variant: ProductVariantInput): DraftVariant {
  return {
    options: variant.options,
    sku: variant.sku ?? "",
    price: priceFromKobo(variant.priceKobo),
    stockQuantity: String(variant.stockQuantity),
    unitWeightKg: variant.unitWeightKg === null ? "" : String(variant.unitWeightKg),
    unitLengthCm: variant.unitLengthCm === null ? "" : String(variant.unitLengthCm),
    unitWidthCm: variant.unitWidthCm === null ? "" : String(variant.unitWidthCm),
    unitHeightCm: variant.unitHeightCm === null ? "" : String(variant.unitHeightCm),
    enabled: true,
  };
}

export function VendorProductVariantsEditor({
  initialGroups = [],
  initialVariants = [],
  initialAttributes = [],
  initialDraftVariants = [],
}: {
  initialGroups?: ProductOptionGroup[];
  initialVariants?: ProductVariantInput[];
  initialAttributes?: ProductAttribute[];
  initialDraftVariants?: InitialDraftVariant[];
}) {
  const [groups, setGroups] = useState(initialGroups);
  const [attributes, setAttributes] = useState(initialAttributes);
  const [drafts, setDrafts] = useState<Record<string, DraftVariant>>(() => Object.fromEntries([
    ...initialVariants.map((variant) => [variantKey(variant.options, initialGroups), toDraftVariant(variant)] as const),
    ...initialDraftVariants.map((variant) => [
      variantKey(variant.options, initialGroups),
      { ...variant, enabled: true },
    ] as const),
  ]));
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupType, setNewGroupType] = useState<"text" | "color">("text");
  const [newChoiceLabels, setNewChoiceLabels] = useState("");
  const [newColorChoices, setNewColorChoices] = useState<ProductOptionChoice[]>([]);
  const [pendingColorChoices, setPendingColorChoices] = useState<ProductOptionChoice[]>([]);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [customColorName, setCustomColorName] = useState("");
  const [customColorValue, setCustomColorValue] = useState("#777777");
  const [colorPickerError, setColorPickerError] = useState("");
  const [newShoeSizes, setNewShoeSizes] = useState<string[]>([]);
  const [editorError, setEditorError] = useState("");
  const colorPickerRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = colorPickerRef.current;
    if (!dialog) return;
    if (colorPickerOpen && !dialog.open) dialog.showModal();
    if (!colorPickerOpen && dialog.open) dialog.close();
  }, [colorPickerOpen]);

  const variantCombinations = useMemo(() => combinations(groups), [groups]);
  const isNewSizeOption = newGroupType === "text" && /size/i.test(newGroupName);
  const visibleVariants = variantCombinations.map((options) => {
    const key = variantKey(options, groups);
    return {
      key,
      options,
      draft: drafts[key] ?? {
        options,
        sku: "",
        price: "",
        stockQuantity: "",
        unitWeightKg: "",
        unitLengthCm: "",
        unitWidthCm: "",
        unitHeightCm: "",
        enabled: true,
      },
    };
  });

  function updateDraft(key: string, patch: Partial<DraftVariant>, options: Record<string, string>) {
    setDrafts((current) => ({
      ...current,
      [key]: { ...(current[key] ?? {
        options,
        sku: "",
        price: "",
        stockQuantity: "",
        unitWeightKg: "",
        unitLengthCm: "",
        unitWidthCm: "",
        unitHeightCm: "",
        enabled: true,
      }), ...patch },
    }));
  }

  function addGroup() {
    const name = newGroupName.trim();
    const enteredChoices = newChoiceLabels.split(",").map((label) => label.trim()).filter(Boolean);
    const choices = [...(isNewSizeOption ? newShoeSizes : []), ...enteredChoices];
    if (!name || !choices.length) {
      setEditorError("Give the option a name and add at least one choice.");
      return;
    }
    if (groups.some((group) => group.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setEditorError("Option names must be unique.");
      return;
    }
    if (groups.length >= 4) {
      setEditorError("A product can have up to four option groups.");
      return;
    }
    if (choices.length > 20 || new Set(choices.map((choice) => choice.toLocaleLowerCase())).size !== choices.length) {
      setEditorError("Add up to 20 unique choices for this option.");
      return;
    }
    const nextGroups = [...groups, {
      name,
      type: newGroupType,
      choices: choices.map((label) => ({
        label,
        ...(newGroupType === "color" ? {
          color: newColorChoices.find((choice) => choice.label.toLocaleLowerCase() === label.toLocaleLowerCase())?.color ?? "#777777",
        } : {}),
      })),
    }];
    if (combinations(nextGroups).length > 100) {
      setEditorError("These choices create more than 100 combinations. Reduce the choices or split the product.");
      return;
    }
    setGroups(nextGroups);
    setNewGroupName("");
    setNewChoiceLabels("");
    setNewColorChoices([]);
    setNewShoeSizes([]);
    setEditorError("");
  }

  function openColorPicker() {
    setPendingColorChoices(newColorChoices);
    setColorPickerError("");
    setColorPickerOpen(true);
  }

  function togglePendingColor(choice: ProductOptionChoice) {
    setPendingColorChoices((current) => current.some(({ label }) => label === choice.label)
      ? current.filter(({ label }) => label !== choice.label)
      : [...current, choice]);
  }

  function addCustomColor() {
    const label = customColorName.trim();
    if (!label) {
      setColorPickerError("Enter a name for the custom color.");
      return;
    }
    if (pendingColorChoices.some((choice) => choice.label.toLocaleLowerCase() === label.toLocaleLowerCase())) {
      setColorPickerError("That color is already selected.");
      return;
    }
    if (pendingColorChoices.length >= 20) {
      setColorPickerError("A product can have up to 20 choices for this option.");
      return;
    }
    setPendingColorChoices((current) => [...current, { label, color: customColorValue }]);
    setCustomColorName("");
    setColorPickerError("");
  }

  function applyColorChoices() {
    if (!pendingColorChoices.length) {
      setColorPickerError("Choose at least one color.");
      return;
    }
    setNewColorChoices(pendingColorChoices);
    setNewChoiceLabels(pendingColorChoices.map(({ label }) => label).join(", "));
    setColorPickerOpen(false);
  }

  function updateGroup(index: number, patch: Partial<ProductOptionGroup>) {
    setGroups((current) => current.map((group, groupIndex) => groupIndex === index
      ? { ...group, ...patch }
      : group));
  }

  function addAttribute() {
    setAttributes((current) => [...current, { name: "", value: "" }]);
  }

  const serializedVariants = visibleVariants
    .filter(({ draft }) => draft.enabled)
    .map(({ options, draft }) => ({
      options,
      sku: draft.sku,
      price: draft.price,
      stockQuantity: draft.stockQuantity,
      unitWeightKg: draft.unitWeightKg,
      unitLengthCm: draft.unitLengthCm,
      unitWidthCm: draft.unitWidthCm,
      unitHeightCm: draft.unitHeightCm,
    }));

  return (
    <section aria-labelledby="product-options-heading" className="vendor-product-configurator">
      <input name="optionGroups" type="hidden" value={JSON.stringify(groups)} />
      <input name="variants" type="hidden" value={JSON.stringify(serializedVariants)} />
      <input name="attributes" type="hidden" value={JSON.stringify(attributes)} />

      <div className="vendor-configurator-heading">
        <div>
          <span className="vendor-configurator-kicker">FLEXIBLE PRODUCT DETAILS</span>
          <h2 id="product-options-heading">Options &amp; specifications</h2>
          <p>For option-based products, define each available combination below with its own price and stock. Base price and stock are only used when there are no options.</p>
        </div>
      </div>

      <div className="vendor-configurator-section">
        <div className="vendor-configurator-section-heading">
          <div><h3>Shopper-selectable options</h3><p>Examples: color, size, material, capacity, or pack size.</p></div>
          <span>{groups.length}/4 groups</span>
        </div>
        {groups.length ? (
          <div className="vendor-option-groups">
            {groups.map((group, groupIndex) => (
              <fieldset className="vendor-option-group" key={`${group.name}-${groupIndex}`}>
                <div className="vendor-option-group-heading">
                  <label>
                    Option name
                    <input
                      aria-label={`Option ${groupIndex + 1} name`}
                      maxLength={40}
                      onChange={(event) => updateGroup(groupIndex, { name: event.currentTarget.value })}
                      value={group.name}
                    />
                  </label>
                  <label>
                    Shopper display
                    <select
                      aria-label={`Option ${groupIndex + 1} display`}
                      onChange={(event) => updateGroup(groupIndex, {
                        type: event.currentTarget.value as ProductOptionGroup["type"],
                        choices: group.choices.map(({ label, color }) => ({
                          label,
                          ...(event.currentTarget.value === "color" ? { color: color ?? "#777777" } : {}),
                        })),
                      })}
                      value={group.type}
                    >
                      <option value="text">Choice buttons</option>
                      <option value="color">Color swatches</option>
                    </select>
                  </label>
                  <button
                    aria-label={`Remove ${group.name || "option"} option`}
                    className="vendor-configurator-remove"
                    onClick={() => setGroups((current) => current.filter((_, index) => index !== groupIndex))}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" size={16} /> Remove
                  </button>
                </div>
                <div className="vendor-option-choices">
                  {group.choices.map((choice, choiceIndex) => (
                    <div className="vendor-option-choice" key={`${choice.label}-${choiceIndex}`}>
                      {group.type === "color" ? (
                        <input
                          aria-label={`${choice.label || "Color"} swatch`}
                          onChange={(event) => updateGroup(groupIndex, {
                            choices: group.choices.map((item, index) => index === choiceIndex
                              ? { ...item, color: event.currentTarget.value }
                              : item),
                          })}
                          type="color"
                          value={choice.color ?? "#777777"}
                        />
                      ) : null}
                      <input
                        aria-label={`${group.name || "Option"} choice ${choiceIndex + 1}`}
                        maxLength={40}
                        onChange={(event) => updateGroup(groupIndex, {
                          choices: group.choices.map((item, index) => index === choiceIndex
                            ? { ...item, label: event.currentTarget.value }
                            : item),
                        })}
                        placeholder={group.type === "color" ? "Color name" : "Choice name"}
                        value={choice.label}
                      />
                      <button
                        aria-label={`Remove ${choice.label || "choice"}`}
                        className="vendor-configurator-icon-button"
                        disabled={group.choices.length <= 1}
                        onClick={() => updateGroup(groupIndex, {
                          choices: group.choices.filter((_, index) => index !== choiceIndex),
                        })}
                        type="button"
                      >
                        <Trash2 aria-hidden="true" size={15} />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  className="vendor-configurator-add-choice"
                  disabled={group.choices.length >= 20}
                  onClick={() => updateGroup(groupIndex, {
                    choices: [...group.choices, {
                      label: "",
                      ...(group.type === "color" ? { color: "#777777" } : {}),
                    }],
                  })}
                  type="button"
                >
                  <Plus aria-hidden="true" size={15} /> Add choice
                </button>
              </fieldset>
            ))}
          </div>
        ) : (
          <p className="vendor-configurator-empty">No selectable options yet. Add options for products with different versions.</p>
        )}

        <div className="vendor-option-new-group">
          <label>
            Option name
            <input maxLength={40} onChange={(event) => setNewGroupName(event.currentTarget.value)} placeholder="e.g. Shoe size, Material, Capacity" value={newGroupName} />
          </label>
          <label>
            Display style
            <select
              onChange={(event) => {
                const type = event.currentTarget.value as "text" | "color";
                setNewGroupType(type);
                if (type === "color") openColorPicker();
              }}
              value={newGroupType}
            >
              <option value="text">Choice buttons</option>
              <option value="color">Color swatches</option>
            </select>
          </label>
          <label className="vendor-option-new-values">
            {newGroupType === "color" ? "Colors" : isNewSizeOption ? "Custom sizes" : "Choices, separated by commas"}
            {newGroupType === "color" ? (
              <div className="vendor-option-color-input">
                <input aria-label="Selected colors" placeholder="Choose colors" readOnly value={newChoiceLabels} />
                <button className="vendor-configurator-add-choice" onClick={openColorPicker} type="button">
                  Choose colors
                </button>
              </div>
            ) : (
              <input
                onChange={(event) => setNewChoiceLabels(event.currentTarget.value)}
                placeholder={isNewSizeOption ? "Other sizes, e.g. UK 7, UK 8" : "e.g. 500 ml, 1 L"}
                value={newChoiceLabels}
              />
            )}
          </label>
          {isNewSizeOption ? (
            <details className="vendor-size-picker">
              <summary>EU shoe sizes (38-47): {newShoeSizes.length} selected</summary>
              <p>Select the sizes you have in stock. Add other sizing systems in Custom sizes.</p>
              <div className="vendor-size-picker-options">
                {euShoeSizes.map((size) => (
                  <label className="vendor-size-picker-option" key={size}>
                    <input
                      checked={newShoeSizes.includes(size)}
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        setNewShoeSizes((current) => checked
                          ? [...current, size]
                          : current.filter((value) => value !== size));
                      }}
                      type="checkbox"
                    />
                    {size}
                  </label>
                ))}
              </div>
            </details>
          ) : null}
          <button className="vendor-configurator-add-button" disabled={groups.length >= 4} onClick={addGroup} type="button">
            <Plus aria-hidden="true" size={16} /> Add option
          </button>
        </div>
        {editorError ? <p className="vendor-product-error" role="alert">{editorError}</p> : null}
      </div>

      {groups.length > 0 ? (
        <div className="vendor-configurator-section">
          <div className="vendor-configurator-section-heading">
            <div><h3>Variant inventory</h3><p>Each available combination needs its own price and stock. Uncheck combinations you do not sell.</p></div>
            <span>{serializedVariants.length} available</span>
          </div>
          {variantCombinations.length > 100 ? (
            <p className="vendor-product-error" role="alert">This creates more than 100 combinations. Reduce the option choices.</p>
          ) : (
            <div className="vendor-variant-table-scroll">
              <table className="vendor-variant-table">
                <thead>
                  <tr><th>Available</th><th>Variant</th><th>SKU (optional)</th><th>Price (₦)</th><th>Stock</th></tr>
                </thead>
                <tbody>
                  {visibleVariants.map(({ key, options, draft }) => (
                    <tr key={key}>
                      <td><input
                        aria-label={`Available: ${Object.values(options).join(", ")}`}
                        checked={draft.enabled}
                        onChange={(event) => updateDraft(key, { enabled: event.currentTarget.checked }, options)}
                        type="checkbox"
                      /></td>
                      <td>{Object.entries(options).map(([name, value]) => `${name}: ${value}`).join(" · ")}</td>
                      <td><input aria-label={`SKU for ${Object.values(options).join(", ")}`} maxLength={80} onChange={(event) => updateDraft(key, { sku: event.currentTarget.value }, options)} placeholder="Optional" value={draft.sku} /></td>
                      <td><input aria-label={`Price for ${Object.values(options).join(", ")}`} inputMode="decimal" onChange={(event) => updateDraft(key, { price: event.currentTarget.value }, options)} placeholder="e.g. 18500" value={draft.price} /></td>
                      <td><input aria-label={`Stock for ${Object.values(options).join(", ")}`} inputMode="numeric" onChange={(event) => updateDraft(key, { stockQuantity: event.currentTarget.value }, options)} placeholder="0" value={draft.stockQuantity} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {variantCombinations.length <= 100 ? (
            <details className="vendor-variant-shipping-details">
              <summary>Set shipping measurements per variant (optional)</summary>
              <div className="vendor-variant-shipping-list">
                {visibleVariants.filter(({ draft }) => draft.enabled).map(({ key, options, draft }) => (
                  <fieldset key={key}>
                    <legend>{Object.values(options).join(" · ")}</legend>
                    <div>
                      {([
                        ["unitWeightKg", "Weight (kg)"],
                        ["unitLengthCm", "Length (cm)"],
                        ["unitWidthCm", "Width (cm)"],
                        ["unitHeightCm", "Height (cm)"],
                      ] as const).map(([field, label]) => (
                        <label key={field}>{label}<input
                          aria-label={`${label} for ${Object.values(options).join(", ")}`}
                          inputMode="decimal"
                          onChange={(event) => updateDraft(key, { [field]: event.currentTarget.value }, options)}
                          placeholder="Use product measurements"
                          value={draft[field]}
                        /></label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            </details>
          ) : null}
        </div>
      ) : null}

      <div className="vendor-configurator-section">
        <div className="vendor-configurator-section-heading">
          <div><h3>Product specifications</h3><p>Inform shoppers with details that do not need to be selected, like material, care, or dimensions.</p></div>
          <span>{attributes.length} details</span>
        </div>
        {attributes.length ? (
          <div className="vendor-product-attributes">
            {attributes.map((attribute, index) => (
              <div className="vendor-product-attribute" key={index}>
                <label>Specification<input
                  aria-label={`Specification ${index + 1} name`}
                  maxLength={50}
                  onChange={(event) => {
                    const name = event.currentTarget.value;
                    setAttributes((current) => current.map((item, itemIndex) => itemIndex === index
                      ? { ...item, name }
                      : item));
                  }}
                  placeholder="e.g. Material"
                  value={attribute.name}
                /></label>
                <label>Details<input
                  aria-label={`Specification ${index + 1} value`}
                  maxLength={200}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    setAttributes((current) => current.map((item, itemIndex) => itemIndex === index
                      ? { ...item, value }
                      : item));
                  }}
                  placeholder="e.g. 100% cotton"
                  value={attribute.value}
                /></label>
                <button aria-label={`Remove specification ${index + 1}`} className="vendor-configurator-icon-button" onClick={() => setAttributes((current) => current.filter((_, itemIndex) => itemIndex !== index))} type="button">
                  <Trash2 aria-hidden="true" size={15} />
                </button>
              </div>
            ))}
          </div>
        ) : null}
        <button className="vendor-configurator-add-choice" disabled={attributes.length >= 30} onClick={addAttribute} type="button">
          <Plus aria-hidden="true" size={15} /> Add specification
        </button>
      </div>
      <p className="vendor-configurator-footnote">Shipping measurements here can vary by variant; the product-level measurements below are used as a fallback.</p>
      <dialog
        aria-labelledby="vendor-color-picker-title"
        className="vendor-color-picker-dialog"
        onCancel={(event) => {
          event.preventDefault();
          setColorPickerOpen(false);
        }}
        onClose={() => setColorPickerOpen(false)}
        ref={colorPickerRef}
      >
        <div className="vendor-color-picker-content">
          <div className="vendor-color-picker-heading">
            <div>
              <h3 id="vendor-color-picker-title">Choose product colors</h3>
              <p>Select all colors you sell. Add a custom color if it is not listed.</p>
            </div>
            <button aria-label="Close color picker" className="vendor-configurator-remove" onClick={() => setColorPickerOpen(false)} type="button">
              Close
            </button>
          </div>
          <div className="vendor-color-picker-grid">
            {popularColors.map((choice) => {
              const selected = pendingColorChoices.some(({ label }) => label === choice.label);
              return (
                <button
                  aria-pressed={selected}
                  className="vendor-color-picker-choice"
                  key={choice.label}
                  onClick={() => togglePendingColor(choice)}
                  type="button"
                >
                  <span aria-hidden="true" style={{ backgroundColor: choice.color }} />
                  {choice.label}
                </button>
              );
            })}
          </div>
          <div className="vendor-color-picker-custom">
            <label>
              Custom color name
              <input maxLength={40} onChange={(event) => setCustomColorName(event.currentTarget.value)} placeholder="e.g. Rose gold" value={customColorName} />
            </label>
            <label>
              Color
              <input aria-label="Custom color swatch" onChange={(event) => setCustomColorValue(event.currentTarget.value)} type="color" value={customColorValue} />
            </label>
            <button className="vendor-configurator-add-choice" onClick={addCustomColor} type="button">Add custom color</button>
          </div>
          {pendingColorChoices.length ? (
            <p className="vendor-color-picker-selected">{pendingColorChoices.length} color{pendingColorChoices.length === 1 ? "" : "s"} selected</p>
          ) : null}
          {colorPickerError ? <p className="vendor-product-error" role="alert">{colorPickerError}</p> : null}
          <div className="vendor-color-picker-actions">
            <button className="vendor-configurator-add-choice" onClick={() => setColorPickerOpen(false)} type="button">Cancel</button>
            <button className="vendor-configurator-add-button" disabled={!pendingColorChoices.length} onClick={applyColorChoices} type="button">
              Use selected colors
            </button>
          </div>
        </div>
      </dialog>
    </section>
  );
}
