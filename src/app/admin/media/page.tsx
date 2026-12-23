"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useAdmin } from "@/context/AdminContext";
import { ImageSeoUploader } from "@/components/admin/ImageSeoUploader";
import { MediaAsset, MediaContext } from "@/types/media";
import { auditStorefrontImages, formatBytes } from "@/lib/seo/imageSeo";
import { MOCK_CATALOG } from "@/lib/mockCatalog";
import { DEFAULT_PAGE_SEO_CONFIGS } from "@/lib/seo/defaultSeoData";
import { cn } from "@/lib/utils";

type MediaTab = "upload" | "library" | "audit";

export default function AdminMediaSeoPage() {
  const { showToast } = useAdmin();
  const [activeTab, setActiveTab] = useState<MediaTab>("upload");
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [contextFilter, setContextFilter] = useState<string>("all");
  const [editingAsset, setEditingAsset] = useState<MediaAsset | null>(null);
  const [editAlt, setEditAlt] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editKeywords, setEditKeywords] = useState("");
  const [editLcp, setEditLcp] = useState(false);

  const loadAssets = async () => {
    try {
      const res = await fetch("/api/admin/media");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.assets)) {
          setAssets(data.assets);
        }
      }
    } catch (err) {
      console.warn("Failed to load media library:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAssets();
  }, []);

  const auditSummary = useMemo(() => {
    return auditStorefrontImages(assets, MOCK_CATALOG, DEFAULT_PAGE_SEO_CONFIGS);
  }, [assets]);

  const filteredAssets = useMemo(() => {
    return assets.filter((a) => {
      if (contextFilter !== "all" && a.context !== contextFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          a.filename.toLowerCase().includes(q) ||
          a.altText.toLowerCase().includes(q) ||
          a.keywords.some((k) => k.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [assets, contextFilter, searchQuery]);

  const handleUploaded = (newAsset: MediaAsset) => {
    setAssets((prev) => [newAsset, ...prev.filter((a) => a.id !== newAsset.id)]);
    showToast(`Uploaded ${newAsset.filename} (Image SEO Score: ${newAsset.seoScore}/100)`);
    setActiveTab("library");
  };

  const openEditModal = (asset: MediaAsset) => {
    setEditingAsset(asset);
    setEditAlt(asset.altText);
    setEditTitle(asset.titleAttr);
    setEditCaption(asset.caption);
    setEditKeywords(asset.keywords.join(", "));
    setEditLcp(asset.isLcpCandidate);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    try {
      const res = await fetch("/api/admin/media", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingAsset.id,
          altText: editAlt,
          titleAttr: editTitle,
          caption: editCaption,
          keywords: editKeywords
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean),
          isLcpCandidate: editLcp,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Update failed.");
      }
      setAssets((prev) => prev.map((a) => (a.id === editingAsset.id ? data.asset : a)));
      setEditingAsset(null);
      showToast(`Updated Image SEO metadata (Score: ${data.asset.seoScore}/100)`);
    } catch (err: any) {
      showToast(err.message || "Failed to update Image SEO.");
    }
  };

  const handleDeleteAsset = async (asset: MediaAsset) => {
    if (!confirm(`Delete ${asset.filename} from Media SEO Library?`)) return;
    try {
      const res = await fetch(`/api/admin/media?id=${encodeURIComponent(asset.id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setAssets((prev) => prev.filter((a) => a.id !== asset.id));
        showToast(`Deleted ${asset.filename}`);
      }
    } catch {
      showToast("Failed to delete asset.");
    }
  };

  const copyText = (value: string, label: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(value);
      showToast(`Copied ${label} to clipboard.`);
    }
  };

  return (
    <div className="px-4 sm:px-8 py-6 space-y-6 max-w-[1440px] mx-auto">
      {/* Top Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline-variant/30 text-xs">
        <div className="flex items-center gap-2 uppercase tracking-widest text-on-surface-variant font-semibold">
          <span>Organic Search & Assets</span>
          <span className="text-outline">/</span>
          <span className="text-primary font-bold">Image Upload & Image SEO Studio</span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/seo"
            className="px-3 py-1.5 rounded-lg bg-surface border border-outline-variant/50 text-primary font-semibold hover:bg-surface-container transition-colors flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">travel_explore</span>
            <span>SEO Command Center</span>
          </Link>
          <Link
            href="/image-sitemap.xml"
            target="_blank"
            className="px-3 py-1.5 rounded-lg bg-surface border border-outline-variant/50 text-secondary font-semibold hover:bg-surface-container transition-colors flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">map</span>
            <span>Image Sitemap</span>
          </Link>
        </div>
      </div>

      {/* Hero Header + KPI Summary */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary text-[28px]">
              add_photo_alternate
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl text-primary font-normal tracking-tight">
              Image Upload & Image SEO Optimizer
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant max-w-2xl">
            Compress uploads to WebP, enforce keyword-rich filenames &amp; accessible alt attributes, generate Schema.org <code className="text-primary font-semibold">ImageObject</code> metadata, and audit storefront LCP image health.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 bg-surface-container-lowest p-3.5 rounded-xl border border-outline-variant/40 shadow-sm shrink-0 text-center">
          <div className="px-2">
            <span className="text-[10px] uppercase font-bold text-outline block">Avg Image SEO</span>
            <span className="font-serif text-2xl font-bold text-primary">
              {auditSummary.averageScore}%
            </span>
          </div>
          <div className="px-2 border-l border-outline-variant/30">
            <span className="text-[10px] uppercase font-bold text-outline block">Uploaded Assets</span>
            <span className="font-serif text-2xl font-bold text-secondary">{assets.length}</span>
          </div>
          <div className="px-2 border-l border-outline-variant/30">
            <span className="text-[10px] uppercase font-bold text-outline block">Image Sitemap</span>
            <span className="font-serif text-2xl font-bold text-tertiary">
              {auditSummary.sitemapIndexedCount}
            </span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-outline-variant/40 overflow-x-auto no-scrollbar font-sans text-xs">
        <button
          type="button"
          onClick={() => setActiveTab("upload")}
          className={cn(
            "px-4 py-3 font-bold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5",
            activeTab === "upload"
              ? "border-primary text-primary bg-surface-container-low"
              : "border-transparent text-outline hover:text-on-surface"
          )}
        >
          <span className="material-symbols-outlined text-[18px]">cloud_upload</span>
          <span>Upload & Optimize</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("library")}
          className={cn(
            "px-4 py-3 font-bold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5",
            activeTab === "library"
              ? "border-primary text-primary bg-surface-container-low"
              : "border-transparent text-outline hover:text-on-surface"
          )}
        >
          <span className="material-symbols-outlined text-[18px]">photo_library</span>
          <span>Media SEO Library</span>
          <span className="px-1.5 py-0.2 rounded-full bg-surface-container-highest text-[10px] text-primary">
            {assets.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("audit")}
          className={cn(
            "px-4 py-3 font-bold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5",
            activeTab === "audit"
              ? "border-primary text-primary bg-surface-container-low"
              : "border-transparent text-outline hover:text-on-surface"
          )}
        >
          <span className="material-symbols-outlined text-[18px]">speed</span>
          <span>Storefront Image SEO Audit</span>
          {auditSummary.criticalIssuesCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[10px]">
              {auditSummary.criticalIssuesCount} tips
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: UPLOAD & OPTIMIZE */}
      {activeTab === "upload" && <ImageSeoUploader onUploaded={handleUploaded} />}

      {/* TAB 2: MEDIA SEO LIBRARY */}
      {activeTab === "library" && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by SEO filename, alt text, or keyword..."
                className="w-full bg-surface-container-low text-xs pl-9 pr-3 py-2 rounded-lg border border-outline-variant/40 focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={contextFilter}
                onChange={(e) => setContextFilter(e.target.value)}
                className="bg-surface-container-low text-xs font-semibold px-3 py-2 rounded-lg border border-outline-variant/40"
              >
                <option value="all">All Contexts ({assets.length})</option>
                <option value="product">Product Showcase</option>
                <option value="hero">Hero (LCP)</option>
                <option value="og">OpenGraph / Social</option>
                <option value="collection">Collections</option>
                <option value="editorial">Editorial</option>
                <option value="swatch">Swatches</option>
              </select>

              <button
                type="button"
                onClick={() => setActiveTab("upload")}
                className="px-3.5 py-2 rounded-lg bg-primary text-on-primary text-xs font-bold uppercase tracking-wider hover:bg-primary-container"
              >
                + Upload New
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className="p-12 text-center text-xs text-outline">
              Loading Image SEO library...
            </div>
          ) : filteredAssets.length === 0 ? (
            <div className="bg-surface-container-lowest p-12 rounded-2xl border border-outline-variant/40 text-center space-y-3">
              <span className="material-symbols-outlined text-[40px] text-outline">
                imagesmode
              </span>
              <h3 className="font-serif text-xl text-primary">No SEO-Optimized Images Yet</h3>
              <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                Upload product photography, hero visuals, or OpenGraph banners to automatically convert them to WebP, strip metadata bloat, and index them in your sitemap.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("upload")}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-bold uppercase tracking-wider"
              >
                Upload First Image
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredAssets.map((asset) => {
                const savings =
                  asset.originalSizeBytes > 0
                    ? Math.max(
                        0,
                        Math.round(
                          ((asset.originalSizeBytes - asset.fileSizeBytes) /
                            asset.originalSizeBytes) *
                            100
                        )
                      )
                    : 0;

                return (
                  <article
                    key={asset.id}
                    className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-sm overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative aspect-[16/10] bg-surface-dim overflow-hidden">
                        <img
                          src={asset.url}
                          alt={asset.altText}
                          width={asset.width || 800}
                          height={asset.height || 500}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-surface/90 backdrop-blur text-[10px] font-bold uppercase text-primary border border-outline-variant/30">
                            {asset.context}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-surface/90 backdrop-blur text-[10px] font-mono font-bold uppercase text-secondary border border-outline-variant/30">
                            {asset.format}
                          </span>
                        </div>
                        <div className="absolute top-2.5 right-2.5">
                          <span
                            className={cn(
                              "px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold shadow-sm",
                              asset.seoScore >= 85
                                ? "bg-emerald-600 text-white"
                                : asset.seoScore >= 60
                                ? "bg-amber-500 text-white"
                                : "bg-red-600 text-white"
                            )}
                          >
                            SEO {asset.seoScore}%
                          </span>
                        </div>
                      </div>

                      <div className="p-4 space-y-2 text-xs">
                        <div className="font-mono text-[11px] font-bold text-primary truncate" title={asset.filename}>
                          {asset.filename}
                        </div>
                        <p className="text-on-surface-variant text-[11px] line-clamp-2">
                          <strong className="text-on-surface">Alt:</strong> {asset.altText || "Missing"}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-outline">
                          <span>{asset.width}×{asset.height}px</span>
                          <span>•</span>
                          <span className="text-tertiary font-bold">
                            {formatBytes(asset.fileSizeBytes)}
                            {savings > 0 ? ` (-${savings}%)` : ""}
                          </span>
                          {asset.isLcpCandidate && (
                            <>
                              <span>•</span>
                              <span className="text-secondary font-bold">LCP High</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="px-4 py-3 bg-surface-container-low border-t border-outline-variant/30 flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyText(asset.url, "Image URL")}
                          className="px-2.5 py-1 rounded bg-surface border border-outline-variant/40 hover:bg-surface-container font-semibold text-primary"
                        >
                          Copy URL
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              `<Image src="${asset.url}" alt="${asset.altText.replace(/"/g, "&quot;")}" width={${asset.width || 1200}} height={${asset.height || 800}} ${asset.isLcpCandidate ? "priority fetchPriority=\"high\"" : 'loading="lazy"'} />`,
                              "<Image> snippet"
                            )
                          }
                          className="px-2.5 py-1 rounded bg-surface border border-outline-variant/40 hover:bg-surface-container font-semibold text-secondary"
                        >
                          Copy &lt;Image&gt;
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(asset)}
                          title="Edit Image SEO"
                          className="p-1.5 rounded hover:bg-surface text-primary"
                        >
                          <span className="material-symbols-outlined text-[16px]">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAsset(asset)}
                          title="Delete Asset"
                          className="p-1.5 rounded hover:bg-error-container/40 text-outline hover:text-error"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STOREFRONT IMAGE SEO AUDIT */}
      {activeTab === "audit" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 space-y-1">
              <span className="uppercase font-bold text-outline">Total Audited Images</span>
              <div className="font-serif text-2xl font-bold text-primary">
                {auditSummary.totalImages}
              </div>
              <p className="text-[11px] text-on-surface-variant">
                Catalog, OG tags &amp; Media Library
              </p>
            </div>
            <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 space-y-1">
              <span className="uppercase font-bold text-outline">Next-Gen Delivery</span>
              <div className="font-serif text-2xl font-bold text-tertiary">
                {auditSummary.nextGenReadyCount} / {auditSummary.totalImages}
              </div>
              <p className="text-[11px] text-tertiary font-semibold">
                AVIF / WebP negotiated via Next/Image
              </p>
            </div>
            <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 space-y-1">
              <span className="uppercase font-bold text-outline">SEO Filename Coverage</span>
              <div className="font-serif text-2xl font-bold text-secondary">
                {auditSummary.seoFilenameCount} / {auditSummary.totalImages}
              </div>
              <p className="text-[11px] text-on-surface-variant">
                Descriptive keyword slugs
              </p>
            </div>
            <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 space-y-1">
              <span className="uppercase font-bold text-outline">Image Sitemap Indexed</span>
              <div className="font-serif text-2xl font-bold text-primary">
                {auditSummary.sitemapIndexedCount} URLs
              </div>
              <p className="text-[11px] text-tertiary font-semibold">
                Served in /sitemap.xml
              </p>
            </div>
          </div>

          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 overflow-hidden">
            <div className="p-4 border-b border-outline-variant/30 flex items-center justify-between">
              <h3 className="font-serif text-lg text-primary font-medium">
                Website Image SEO Audit Breakdown
              </h3>
              <span className="text-[11px] text-outline">
                LCP fetchpriority=&quot;high&quot; &amp; Schema ImageObject active
              </span>
            </div>

            <div className="divide-y divide-outline-variant/25">
              {auditSummary.items.map((item) => (
                <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-surface-dim border border-outline-variant/30 shrink-0">
                      <img
                        src={item.imageUrl}
                        alt={item.altText}
                        width={56}
                        height={56}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-primary truncate">{item.label}</span>
                        <span className="px-2 py-0.5 rounded bg-surface-container text-[10px] font-mono text-secondary">
                          {item.pagePath}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-surface-container-high text-[10px] font-mono text-outline">
                          {item.format}
                        </span>
                      </div>
                      <p className="text-[11px] text-on-surface-variant line-clamp-1">
                        <strong>Alt:</strong> {item.altText}
                      </p>
                      {item.recommendations.length > 0 && (
                        <p className="text-[11px] text-amber-800">
                          <strong>Optimize:</strong> {item.recommendations[0]}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={cn(
                        "px-2.5 py-1 rounded-full font-mono font-bold text-xs",
                        item.seoScore >= 85
                          ? "bg-tertiary/15 text-tertiary"
                          : item.seoScore >= 70
                          ? "bg-amber-100 text-amber-800"
                          : "bg-red-100 text-red-700"
                      )}
                    >
                      {item.seoScore}/100
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* EDIT IMAGE SEO MODAL */}
      {editingAsset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-image-seo-title"
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-surface p-6 rounded-2xl max-w-lg w-full border border-outline-variant/60 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/30">
              <h3 id="edit-image-seo-title" className="font-serif text-lg font-bold text-primary">
                Edit Image SEO Metadata
              </h3>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="text-outline hover:text-on-surface p-1"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="edit-alt" className="font-semibold text-on-surface block">
                  Alt Text
                </label>
                <textarea
                  id="edit-alt"
                  rows={2}
                  required
                  value={editAlt}
                  onChange={(e) => setEditAlt(e.target.value)}
                  className="w-full bg-surface-container-low p-2.5 rounded-lg border border-outline-variant/40"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-title" className="font-semibold text-on-surface block">
                  Title Attribute
                </label>
                <input
                  id="edit-title"
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full bg-surface-container-low p-2.5 rounded-lg border border-outline-variant/40"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-caption" className="font-semibold text-on-surface block">
                  Schema ImageObject Caption
                </label>
                <input
                  id="edit-caption"
                  type="text"
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="w-full bg-surface-container-low p-2.5 rounded-lg border border-outline-variant/40"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-kw" className="font-semibold text-on-surface block">
                  Keywords (comma separated)
                </label>
                <input
                  id="edit-kw"
                  type="text"
                  value={editKeywords}
                  onChange={(e) => setEditKeywords(e.target.value)}
                  className="w-full bg-surface-container-low p-2.5 rounded-lg border border-outline-variant/40"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editLcp}
                  onChange={(e) => setEditLcp(e.target.checked)}
                  className="accent-primary w-4 h-4 rounded"
                />
                <span>LCP Hero Priority (fetchpriority=&quot;high&quot;)</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant/30">
                <button
                  type="button"
                  onClick={() => setEditingAsset(null)}
                  className="px-4 py-2 rounded-lg border border-outline-variant/50 text-on-surface font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary text-on-primary font-bold"
                >
                  Save Image SEO
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
