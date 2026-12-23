"use client";

import React, { useState, useEffect, useId, useMemo } from "react";
import { MediaAsset, MediaContext } from "@/types/media";
import {
  optimizeImageInBrowser,
  OptimizedImageResult,
  TargetImageFormat,
  getPresetDimensions,
} from "@/lib/media/clientImageOptimizer";
import {
  draftImageSeoMetadata,
  evaluateImageSeo,
  formatBytes,
  slugifyImageFilename,
} from "@/lib/seo/imageSeo";
import { MOCK_CATALOG } from "@/lib/mockCatalog";
import { DEFAULT_PAGE_SEO_CONFIGS } from "@/lib/seo/defaultSeoData";
import { cn } from "@/lib/utils";

export interface ImageSeoUploaderProps {
  defaultContext?: MediaContext;
  defaultLinkedPageId?: string;
  defaultLinkedProductSlug?: string;
  onUploaded: (asset: MediaAsset) => void;
  compact?: boolean;
}

const CONTEXT_OPTIONS: Array<{ value: MediaContext; label: string; hint: string }> = [
  { value: "product", label: "Product Showcase", hint: "Max 1600px • WebP • High detail" },
  { value: "hero", label: "Homepage Hero (LCP)", hint: "Max 1920px • Priority fetch" },
  { value: "og", label: "OpenGraph / WhatsApp Share", hint: "Smart 1200×630 (1.91:1) crop" },
  { value: "collection", label: "Collection Banner", hint: "Max 1200px • 4:5 or 1:1" },
  { value: "editorial", label: "Editorial / Heritage Story", hint: "Max 1600px • Balanced" },
  { value: "swatch", label: "Pigment / Dye Swatch", hint: "Max 400px • Ultra-light < 60KB" },
];

export function ImageSeoUploader({
  defaultContext = "product",
  defaultLinkedPageId = "",
  defaultLinkedProductSlug = "",
  onUploaded,
  compact = false,
}: ImageSeoUploaderProps) {
  const uid = useId();
  const [rawFile, setRawFile] = useState<File | null>(null);
  const [context, setContext] = useState<MediaContext>(defaultContext);
  const [targetFormat, setTargetFormat] = useState<TargetImageFormat>("image/webp");
  const [quality, setQuality] = useState<number>(86);
  const [optimized, setOptimized] = useState<OptimizedImageResult | null>(null);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Image SEO fields
  const [seoFilename, setSeoFilename] = useState("");
  const [altText, setAltText] = useState("");
  const [titleAttr, setTitleAttr] = useState("");
  const [caption, setCaption] = useState("");
  const [keywords, setKeywords] = useState<string[]>(["kusumika", "jaipur hand block print"]);
  const [keywordInput, setKeywordInput] = useState("");
  const [linkedProductSlug, setLinkedProductSlug] = useState(defaultLinkedProductSlug);
  const [linkedPageId, setLinkedPageId] = useState(defaultLinkedPageId);
  const [isLcpCandidate, setIsLcpCandidate] = useState(defaultContext === "hero");

  // Re-run client optimization when file, context, format, or quality changes
  useEffect(() => {
    if (!rawFile) return;
    let cancelled = false;
    let prevPreviewUrl = "";

    async function runOptimize() {
      if (!rawFile) return;
      setIsOptimizing(true);
      setErrorMsg(null);
      try {
        const preset = getPresetDimensions(context);
        const res = await optimizeImageInBrowser(rawFile, {
          context,
          targetFormat,
          quality: quality / 100,
          maxWidth: preset.maxWidth,
          maxHeight: preset.maxHeight,
          seoFilenameBase: seoFilename || rawFile.name,
        });
        if (cancelled) {
          URL.revokeObjectURL(res.previewUrl);
          return;
        }
        prevPreviewUrl = res.previewUrl;
        setOptimized(res);
      } catch (err: any) {
        if (!cancelled) {
          setErrorMsg(err.message || "Unable to optimize selected image.");
        }
      } finally {
        if (!cancelled) setIsOptimizing(false);
      }
    }

    runOptimize();

    return () => {
      cancelled = true;
      if (prevPreviewUrl) URL.revokeObjectURL(prevPreviewUrl);
    };
  }, [rawFile, context, targetFormat, quality]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectFile = (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorMsg("Please select a valid image file (JPEG, PNG, WebP, or AVIF).");
      return;
    }
    setErrorMsg(null);
    setRawFile(file);

    const linkedProd = MOCK_CATALOG.find((p) => p.slug === linkedProductSlug);
    const drafted = draftImageSeoMetadata({
      rawName: file.name,
      productTitle: linkedProd?.title,
      craft: linkedProd?.craftTechnique,
      context,
    });

    if (!seoFilename) setSeoFilename(drafted.filename);
    if (!altText) setAltText(drafted.altText);
    if (!titleAttr) setTitleAttr(drafted.titleAttr);
    if (!caption) setCaption(drafted.caption);
    if (keywords.length <= 2) setKeywords(drafted.keywords);
  };

  const handleAutoDraft = () => {
    const linkedProd = MOCK_CATALOG.find((p) => p.slug === linkedProductSlug);
    const linkedPage = DEFAULT_PAGE_SEO_CONFIGS.find((p) => p.id === linkedPageId);
    const drafted = draftImageSeoMetadata({
      rawName: rawFile?.name,
      productTitle: linkedProd?.title || linkedPage?.name,
      craft: linkedProd?.craftTechnique,
      context,
      keywords: linkedPage?.focusKeywords,
    });
    const ext = targetFormat === "image/webp" ? "webp" : targetFormat === "image/png" ? "png" : "jpg";
    setSeoFilename(slugifyImageFilename(drafted.filename, ext));
    setAltText(drafted.altText);
    setTitleAttr(drafted.titleAttr);
    setCaption(drafted.caption);
    setKeywords(drafted.keywords);
  };

  const handleAddKeyword = () => {
    const kw = keywordInput.trim().toLowerCase();
    if (!kw) return;
    if (!keywords.includes(kw)) {
      setKeywords([...keywords, kw]);
    }
    setKeywordInput("");
  };

  const liveSeoEvaluation = useMemo(() => {
    const ext = targetFormat === "image/webp" ? "webp" : targetFormat === "image/png" ? "png" : "jpg";
    return evaluateImageSeo({
      filename: slugifyImageFilename(seoFilename || rawFile?.name || "kusumika-textile", ext),
      altText,
      titleAttr,
      caption,
      keywords,
      mimeType: optimized?.mimeType || targetFormat,
      fileSizeBytes: optimized?.optimizedSizeBytes || rawFile?.size || 0,
      width: optimized?.width || 0,
      height: optimized?.height || 0,
      context,
    });
  }, [seoFilename, rawFile, altText, titleAttr, caption, keywords, targetFormat, optimized, context]);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawFile || !optimized) {
      setErrorMsg("Please select an image file first.");
      return;
    }
    if (altText.trim().length < 5) {
      setErrorMsg("Please enter descriptive Alt Text (at least 5 characters) for Image SEO.");
      return;
    }

    setIsUploading(true);
    setErrorMsg(null);

    try {
      const ext = targetFormat === "image/webp" ? "webp" : targetFormat === "image/png" ? "png" : "jpg";
      const cleanFilename = slugifyImageFilename(seoFilename || rawFile.name, ext);
      const renamedFile = new File([optimized.optimizedFile], cleanFilename, {
        type: optimized.mimeType,
      });

      const formData = new FormData();
      formData.append("file", renamedFile);
      formData.append("seoFilename", cleanFilename);
      formData.append("altText", altText.trim());
      formData.append("titleAttr", titleAttr.trim());
      formData.append("caption", caption.trim());
      formData.append("keywords", JSON.stringify(keywords));
      formData.append("context", context);
      formData.append("linkedProductSlug", linkedProductSlug);
      formData.append("linkedPageId", linkedPageId);
      formData.append("width", String(optimized.width));
      formData.append("height", String(optimized.height));
      formData.append("originalSizeBytes", String(optimized.originalSizeBytes));
      formData.append("isLcpCandidate", String(isLcpCandidate));

      const res = await fetch("/api/admin/media", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Upload failed.");
      }

      onUploaded(data.asset);

      // Reset upload state
      setRawFile(null);
      setOptimized(null);
      setSeoFilename("");
      setAltText("");
      setTitleAttr("");
      setCaption("");
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to upload optimized image.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <form
      onSubmit={handleUploadSubmit}
      className={cn(
        "grid grid-cols-1 gap-6 font-sans text-xs",
        compact ? "lg:grid-cols-1" : "lg:grid-cols-12"
      )}
    >
      {/* LEFT: DROPZONE + OPTIMIZATION CONTROLS */}
      <div className={cn("space-y-4", !compact && "lg:col-span-5")}>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleSelectFile(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "relative rounded-2xl border-2 border-dashed p-5 text-center transition-all bg-surface-container-low",
            dragActive
              ? "border-primary bg-surface-container"
              : "border-outline-variant/60 hover:border-primary/60"
          )}
        >
          <input
            id={`${uid}-file`}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            onChange={(e) => handleSelectFile(e.target.files?.[0])}
          />

          {optimized ? (
            <div className="space-y-3">
              <div className="relative mx-auto w-full max-h-64 aspect-[16/10] rounded-xl overflow-hidden bg-surface-dim border border-outline-variant/40">
                <img
                  src={optimized.previewUrl}
                  alt={altText || "Optimized preview"}
                  className="w-full h-full object-contain"
                />
                {isOptimizing && (
                  <div className="absolute inset-0 bg-surface/70 backdrop-blur-xs flex items-center justify-center font-bold text-primary">
                    Compressing...
                  </div>
                )}
              </div>

              {/* Optimization Savings Telemetry */}
              <div className="grid grid-cols-3 gap-2 text-left bg-surface p-2.5 rounded-xl border border-outline-variant/40">
                <div>
                  <span className="text-[10px] uppercase text-outline block">Original</span>
                  <span className="font-mono font-bold text-on-surface-variant">
                    {formatBytes(optimized.originalSizeBytes)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-outline block">Optimized</span>
                  <span className="font-mono font-bold text-tertiary">
                    {formatBytes(optimized.optimizedSizeBytes)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-outline block">Savings</span>
                  <span className="font-mono font-bold text-secondary">
                    -{optimized.savingsPercent}% ({optimized.width}×{optimized.height})
                  </span>
                </div>
              </div>

              <label
                htmlFor={`${uid}-file`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant/60 bg-surface hover:bg-surface-container text-primary font-semibold cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">swap_horiz</span>
                <span>Replace Image</span>
              </label>
            </div>
          ) : (
            <label
              htmlFor={`${uid}-file`}
              className="flex flex-col items-center justify-center py-8 cursor-pointer space-y-2"
            >
              <div className="w-12 h-12 rounded-xl bg-surface-container flex items-center justify-center text-primary border border-outline-variant/40">
                <span className="material-symbols-outlined text-[26px]">cloud_upload</span>
              </div>
              <p className="font-serif text-base text-primary font-medium">
                Drop textile photography here or click to browse
              </p>
              <p className="text-[11px] text-outline max-w-xs">
                Auto-converts PNG/JPG into compressed WebP, strips bloat, records intrinsic dimensions (0 CLS), and optimizes SEO filenames.
              </p>
            </label>
          )}
        </div>

        {/* Compression & Placement Preset Controls */}
        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold uppercase tracking-wider text-primary">
              Optimization Profile
            </span>
            <span className="text-[10px] font-mono text-secondary font-bold">
              {targetFormat === "image/webp" ? "WebP Next-Gen" : targetFormat === "image/jpeg" ? "JPEG" : "PNG"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${uid}-ctx`} className="font-semibold text-on-surface block">
                Placement Context
              </label>
              <select
                id={`${uid}-ctx`}
                value={context}
                onChange={(e) => {
                  const next = e.target.value as MediaContext;
                  setContext(next);
                  if (next === "hero") setIsLcpCandidate(true);
                }}
                className="w-full bg-surface-container-low px-2.5 py-2 rounded-lg border border-outline-variant/40 text-xs"
              >
                {CONTEXT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <span className="text-[10px] text-outline block">
                {CONTEXT_OPTIONS.find((o) => o.value === context)?.hint}
              </span>
            </div>

            <div className="space-y-1">
              <label htmlFor={`${uid}-fmt`} className="font-semibold text-on-surface block">
                Output Format
              </label>
              <select
                id={`${uid}-fmt`}
                value={targetFormat}
                onChange={(e) => setTargetFormat(e.target.value as TargetImageFormat)}
                className="w-full bg-surface-container-low px-2.5 py-2 rounded-lg border border-outline-variant/40 text-xs"
              >
                <option value="image/webp">WebP (Recommended • Best SEO/LCP)</option>
                <option value="image/jpeg">JPEG (Universal Social OG Fallback)</option>
                <option value="image/png">PNG (Lossless Transparency)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor={`${uid}-q`} className="font-semibold text-on-surface">
                Compression Quality
              </label>
              <span className="font-mono font-bold text-primary">{quality}%</span>
            </div>
            <input
              id={`${uid}-q`}
              type="range"
              min={60}
              max={95}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="w-full accent-primary"
            />
          </div>

          <label className="flex items-center gap-2 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={isLcpCandidate}
              onChange={(e) => setIsLcpCandidate(e.target.checked)}
              className="accent-primary w-4 h-4 rounded"
            />
            <span className="font-medium text-on-surface">
              Mark as LCP Hero Priority (<code className="text-primary">fetchpriority=&quot;high&quot;</code>)
            </span>
          </label>
        </div>

        {/* Live Image SEO Score Meter */}
        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold uppercase tracking-wider text-primary">
              Live Image SEO Score
            </span>
            <span
              className={cn(
                "px-2 py-0.5 rounded-full font-mono font-bold text-xs",
                liveSeoEvaluation.score >= 85
                  ? "bg-tertiary/15 text-tertiary"
                  : liveSeoEvaluation.score >= 60
                  ? "bg-amber-100 text-amber-800"
                  : "bg-red-100 text-red-700"
              )}
            >
              {liveSeoEvaluation.score} / 100
            </span>
          </div>

          <div className="space-y-1.5">
            {liveSeoEvaluation.checks.map((chk) => (
              <div key={chk.id} className="flex items-start gap-2 text-[11px]">
                <span
                  className={cn(
                    "material-symbols-outlined text-[15px] shrink-0 mt-0.5",
                    chk.passed ? "text-tertiary" : "text-amber-600"
                  )}
                >
                  {chk.passed ? "check_circle" : "radio_button_unchecked"}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn("font-semibold", chk.passed ? "text-on-surface" : "text-on-surface-variant")}>
                      {chk.label}
                    </span>
                    <span className="font-mono text-[10px] text-outline">
                      {chk.points}/{chk.maxPoints}
                    </span>
                  </div>
                  {!chk.passed && <p className="text-[10px] text-outline">{chk.tip}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* RIGHT: IMAGE SEO METADATA FORM */}
      <div className={cn("bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant/40 space-y-4", !compact && "lg:col-span-7")}>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant/30">
          <div>
            <h3 className="font-serif text-lg text-primary font-medium">
              Image SEO Metadata & Attribution
            </h3>
            <p className="text-[11px] text-outline">
              Optimize filename slug, accessibility alt text, and Schema.org ImageObject captions.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAutoDraft}
            className="px-3 py-1.5 rounded-lg bg-secondary/10 hover:bg-secondary/20 text-secondary border border-secondary/30 font-bold text-[11px] flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">auto_awesome</span>
            <span>Auto-Draft Image SEO</span>
          </button>
        </div>

        {errorMsg && (
          <div role="alert" className="p-3 rounded-xl bg-error-container text-on-error-container border border-error/30 text-xs flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-error">error</span>
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Link to Product or SEO Page */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor={`${uid}-prod`} className="font-semibold text-on-surface block">
              Link to Product (Optional)
            </label>
            <select
              id={`${uid}-prod`}
              value={linkedProductSlug}
              onChange={(e) => setLinkedProductSlug(e.target.value)}
              className="w-full bg-surface-container-low px-3 py-2 rounded-lg border border-outline-variant/40 text-xs"
            >
              <option value="">-- Standalone / General Media --</option>
              {MOCK_CATALOG.map((p) => (
                <option key={p.id} value={p.slug}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor={`${uid}-page`} className="font-semibold text-on-surface block">
              Link to Storefront Page (Optional)
            </label>
            <select
              id={`${uid}-page`}
              value={linkedPageId}
              onChange={(e) => setLinkedPageId(e.target.value)}
              className="w-full bg-surface-container-low px-3 py-2 rounded-lg border border-outline-variant/40 text-xs"
            >
              <option value="">-- Not Linked to Specific Route --</option>
              {DEFAULT_PAGE_SEO_CONFIGS.map((pg) => (
                <option key={pg.id} value={pg.id}>
                  {pg.name} ({pg.path})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* SEO Filename Slug */}
        <div className="space-y-1">
          <label htmlFor={`${uid}-slug`} className="font-semibold text-on-surface block">
            SEO Filename Slug <span className="text-secondary">*</span>
          </label>
          <input
            id={`${uid}-slug`}
            type="text"
            value={seoFilename}
            onChange={(e) => setSeoFilename(e.target.value)}
            placeholder="sanganer-lotus-400tc-cotton-bedsheet-jaipur.webp"
            className="w-full bg-surface-container-low px-3 py-2 rounded-lg border border-outline-variant/40 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <span className="text-[10px] text-outline block">
            Normalized URL slug:{" "}
            <code className="text-primary font-semibold">
              {slugifyImageFilename(
                seoFilename || rawFile?.name || "kusumika-textile",
                targetFormat === "image/webp" ? "webp" : targetFormat === "image/png" ? "png" : "jpg"
              )}
            </code>
          </span>
        </div>

        {/* Alt Text */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor={`${uid}-alt`} className="font-semibold text-on-surface">
              Alt Text (Accessibility & Google Image Ranking) <span className="text-secondary">*</span>
            </label>
            <span
              className={cn(
                "font-mono text-[11px] font-bold",
                altText.length >= 20 && altText.length <= 125 ? "text-tertiary" : "text-amber-700"
              )}
            >
              {altText.length} / 125 chars
            </span>
          </div>
          <textarea
            id={`${uid}-alt`}
            rows={2}
            required
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder="Marwar Lotus 400TC pure organic cotton double bedsheet in terracotta block print on teak bed in sunlit Jaipur bedroom"
            className="w-full bg-surface-container-low px-3 py-2 rounded-lg border border-outline-variant/40 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {/* Title & Caption */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor={`${uid}-title`} className="font-semibold text-on-surface block">
              Image Title Attribute
            </label>
            <input
              id={`${uid}-title`}
              type="text"
              value={titleAttr}
              onChange={(e) => setTitleAttr(e.target.value)}
              placeholder="Marwar Lotus 400TC Bedsheet | Kusumika"
              className="w-full bg-surface-container-low px-3 py-2 rounded-lg border border-outline-variant/40 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${uid}-caption`} className="font-semibold text-on-surface block">
              Schema.org ImageObject Caption
            </label>
            <input
              id={`${uid}-caption`}
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Hand-block printed in Sanganer using GOTS organic cotton."
              className="w-full bg-surface-container-low px-3 py-2 rounded-lg border border-outline-variant/40 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>

        {/* Target Keywords */}
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-kw`} className="font-semibold text-on-surface block">
            Image Search Keywords
          </label>
          <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg bg-surface-container-low border border-outline-variant/40">
            {keywords.map((kw) => (
              <span
                key={kw}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface border border-outline-variant/40 text-primary text-[11px] font-medium"
              >
                <span>{kw}</span>
                <button
                  type="button"
                  onClick={() => setKeywords(keywords.filter((k) => k !== kw))}
                  aria-label={`Remove keyword ${kw}`}
                  className="text-outline hover:text-error font-bold"
                >
                  ×
                </button>
              </span>
            ))}
            <div className="flex items-center gap-1 flex-1 min-w-[140px]">
              <input
                id={`${uid}-kw`}
                type="text"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddKeyword();
                  }
                }}
                placeholder="+ Add image keyword & press Enter..."
                className="bg-transparent text-xs focus:outline-none w-full"
              />
              <button
                type="button"
                onClick={handleAddKeyword}
                className="px-2 py-0.5 rounded bg-surface-container text-primary font-semibold text-[10px] hover:bg-surface-container-high"
              >
                Add
              </button>
            </div>
          </div>
        </div>

        {/* Submit */}
        <div className="pt-2 flex items-center justify-end gap-3 border-t border-outline-variant/30">
          <button
            type="submit"
            disabled={isUploading || isOptimizing || !rawFile}
            className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-container disabled:opacity-50 text-on-primary font-bold uppercase tracking-wider text-xs shadow-sm flex items-center gap-2 transition-colors"
          >
            {isUploading ? (
              <>
                <span className="inline-block w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Uploading Optimized Asset...</span>
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[18px]">publish</span>
                <span>Optimize & Upload Image</span>
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
