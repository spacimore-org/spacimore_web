"use client";

import { ChevronLeft, Image as ImageIcon, Info, Trash2 } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { VendorStoreProgress } from "./vendor-store-information";
import "./vendor-store-information.css";

type VendorStoreMediaKey = "storeLogo" | "storeBanner";

export type VendorStoreMedia = {
  storeLogo: File | null;
  storeBanner: File | null;
  previewUrls: Record<VendorStoreMediaKey, string>;
};
const maxBytes = 4 * 1024 * 1024;
const fields = [
  { key: "storeLogo", label: "Store Logo", dimensions: "200 x 200px" },
  { key: "storeBanner", label: "Store Banner", dimensions: "1200 x 400px" },
] as const;

export function VendorStoreMediaForm({ value, onChange, onContinue, onSkip, onBack }: {
  value: VendorStoreMedia;
  onChange: (value: VendorStoreMedia) => void;
  onContinue: () => void;
  onSkip: () => void;
  onBack: () => void;
}) {
  const [error, setError] = useState("");
  const previewUrls = value.previewUrls ?? { storeLogo: "", storeBanner: "" };

  function chooseFile(key: VendorStoreMediaKey, files: FileList | null) {
    if (!files || files.length === 0) return;
    if (files.length !== 1) {
      setError("Choose one image for each upload.");
      return;
    }
    const file = files[0];
    if (!["image/png", "image/jpeg"].includes(file.type) || file.size === 0 || file.size > maxBytes) {
      setError("Choose a PNG or JPG image no larger than 4 MB.");
      return;
    }
    onChange({
      ...value,
      [key]: file,
      previewUrls: { ...previewUrls, [key]: URL.createObjectURL(file) },
    });
    setError("");
  }

  function submit() {
    if (!value.storeLogo || !value.storeBanner) {
      setError("Upload both a store logo and banner, or skip this step.");
      return;
    }
    if (value.storeLogo.size + value.storeBanner.size > maxBytes) {
      setError("The combined size of all uploads must be no more than 4 MB.");
      return;
    }
    setError("");
    onContinue();
  }

  return (
    <div className="vendor-business-container vendor-store-container">
      <button aria-label="Back to personal information" className="vendor-business-back" onClick={onBack} type="button"><ChevronLeft aria-hidden="true" size={24} /></button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        <VendorStoreProgress current={3} />
        <Image alt="" className="vendor-business-hero" height={410} src="/ind3icon.svg" width={800} priority />
        <h1 className="vendor-business-title" id="signup-title">Store <span>Media</span></h1>
        <p className="vendor-business-subtitle">Upload your store logo and banner so<br />customers can connect easily</p>
        <form className="vendor-business-form vendor-store-form" onSubmit={(event) => { event.preventDefault(); submit(); }}>
          {fields.map(({ key, label, dimensions }) => {
            const previewUrl = previewUrls[key];
            return (
              <div className="vendor-store-media-card" key={key}>
                <div><label className="vendor-document-label" htmlFor={`vendor-${key}`}>{label} *</label><small>Recommended: {dimensions}<br />(PNG, JPG)</small></div>
                <div>
                  <label className="vendor-store-media-upload" htmlFor={`vendor-${key}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); chooseFile(key, event.dataTransfer.files); }}>
                    {previewUrl ? (
                      <Image alt={`${label} preview`} className="vendor-store-media-preview" height={88} src={previewUrl} unoptimized width={240} />
                    ) : (
                      <ImageIcon aria-hidden="true" size={30} />
                    )}
                    <span>{value[key] ? "Change image" : "Tap to upload"}</span>
                    <small>{value[key]?.name || "Or drag and drop"}</small>
                  </label>
                  <input accept="image/png,image/jpeg" className="vendor-document-input" id={`vendor-${key}`} onChange={(event) => { chooseFile(key, event.currentTarget.files); event.currentTarget.value = ""; }} type="file" />
                  {value[key] && (
                    <button
                      aria-label={`Remove ${label}`}
                      className="vendor-store-media-remove"
                      onClick={() => {
                        onChange({
                          ...value,
                          [key]: null,
                          previewUrls: { ...previewUrls, [key]: "" },
                        });
                        setError("");
                      }}
                      type="button"
                    >
                      <Trash2 aria-hidden="true" size={18} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          <div className="vendor-store-media-guidelines"><Info aria-hidden="true" size={25} /><div><strong>Upload Guidelines</strong><small>Use clear, high-quality PNG or JPG images. All uploads combined: maximum 4 MB.</small></div></div>
          {error && <p className="vendor-document-error" role="alert">{error}</p>}
          <button className="vendor-business-next" type="submit">Continue</button>
          <button className="vendor-business-back-link vendor-store-skip" onClick={onSkip} type="button">Skip for now</button>
        </form>
      </div>
    </div>
  );
}
