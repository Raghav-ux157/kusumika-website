import { Product } from "@/types";
import { PageSeoConfig } from "@/types/seo";
import {
  ImageSeoCheck,
  MediaAsset,
  MediaContext,
  StorefrontImageAuditItem,
  StorefrontImageAuditSummary,
} from "@/types/media";

const GENERIC_FILENAME_PREFIXES = [
  /^img[-_]/i,
  /^dsc[-_]/i,
  /^pxl[-_]/i,
  /^screenshot/i,
  /^whatsapp[-_\s]?image/i,
  /^photo[-_]/i,
  /^untitled/i,
  /^image\d*/i,
  /^[a-f0-9]{16,}/i,
];

const REDUNDANT_ALT_PREFIXES = [
  /^(an?\s+)?(image|photo|picture|graphic|pic)\s+(of|showing)\s+/i,
];

export function slugifyImageFilename(input: string, ext = "webp"): string {
  const cleanExt = ext.replace(/^\./, "").toLowerCase() || "webp";
  const baseWithoutExt = input.replace(/\.[a-z0-9]{2,5}$/i, "");

  let slug = baseWithoutExt
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");

  // Strip common uninformative prefixes if descriptive words follow
  slug = slug.replace(/^(img|dsc|pxl|whatsapp-image|screenshot)-\d*-?/i, "");

  if (!slug || slug.length < 3) {
    slug = `kusumika-artisan-textile-${Date.now().toString(36)}`;
  }

  if (slug.length > 72) {
    slug = slug.slice(0, 72).replace(/-+$/, "");
  }

  return `${slug}.${cleanExt}`;
}

export function computeAspectRatioLabel(width: number, height: number): string {
  if (!width || !height) return "auto";
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(Math.round(width), Math.round(height));
  const w = Math.round(width) / divisor;
  const h = Math.round(height) / divisor;
  if (w <= 25 && h <= 25) return `${w}:${h}`;
  const ratio = width / height;
  if (Math.abs(ratio - 1) < 0.05) return "1:1";
  if (Math.abs(ratio - 4 / 5) < 0.06) return "4:5";
  if (Math.abs(ratio - 4 / 3) < 0.06) return "4:3";
  if (Math.abs(ratio - 16 / 9) < 0.08) return "16:9";
  if (Math.abs(ratio - 1.91) < 0.08) return "1.91:1";
  return `${ratio.toFixed(2)}:1`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function evaluateImageSeo(params: {
  filename: string;
  altText: string;
  titleAttr?: string;
  caption?: string;
  keywords?: string[];
  mimeType: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  context: MediaContext;
}): { score: number; checks: ImageSeoCheck[] } {
  const {
    filename,
    altText,
    titleAttr = "",
    caption = "",
    keywords = [],
    mimeType,
    fileSizeBytes,
    width,
    height,
    context,
  } = params;

  const cleanName = filename.replace(/\.[a-z0-9]+$/i, "");
  const nameWords = cleanName.split("-").filter((w) => w.length >= 2);
  const hasGenericPrefix = GENERIC_FILENAME_PREFIXES.some((rx) => rx.test(cleanName));
  const isCleanSlug = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(cleanName);
  const filenamePassed = isCleanSlug && !hasGenericPrefix && nameWords.length >= 3;

  const trimmedAlt = altText.trim();
  const hasRedundantAltPrefix = REDUNDANT_ALT_PREFIXES.some((rx) => rx.test(trimmedAlt));
  const altPassed =
    trimmedAlt.length >= 20 && trimmedAlt.length <= 140 && !hasRedundantAltPrefix;

  const isNextGen =
    mimeType === "image/webp" || mimeType === "image/avif" || /\.(webp|avif)$/i.test(filename);

  const maxWeight = context === "swatch" ? 80 * 1024 : 260 * 1024;
  const weightPassed = fileSizeBytes > 0 && fileSizeBytes <= maxWeight;

  const dimensionsPassed = width > 0 && height > 0;

  const minRecommendedWidth =
    context === "og" || context === "hero" ? 1200 : context === "swatch" ? 200 : 800;
  const resolutionOk = width >= minRecommendedWidth || width === 0;
  const richMetaPassed =
    (caption.trim().length >= 12 || titleAttr.trim().length >= 10) &&
    keywords.length >= 2 &&
    resolutionOk;

  const checks: ImageSeoCheck[] = [
    {
      id: "seo-filename",
      label: "Descriptive Hyphenated SEO Filename",
      passed: filenamePassed,
      points: filenamePassed ? 20 : isCleanSlug && nameWords.length >= 2 ? 10 : 0,
      maxPoints: 20,
      tip: filenamePassed
        ? "Clean kebab-case slug with descriptive keywords."
        : "Use 3+ lowercase hyphenated keywords (e.g. sanganer-400tc-cotton-bedsheet.webp), avoiding IMG_ or random hashes.",
    },
    {
      id: "alt-text-quality",
      label: "Accessible & Descriptive Alt Text",
      passed: altPassed,
      points: altPassed
        ? 25
        : trimmedAlt.length >= 10
        ? 12
        : 0,
      maxPoints: 25,
      tip: altPassed
        ? `Optimal alt length (${trimmedAlt.length} chars) with clear textile context.`
        : hasRedundantAltPrefix
        ? 'Avoid starting alt text with "image of" or "photo of"; describe the textile directly.'
        : "Aim for 20–125 descriptive characters detailing material, motif, and color.",
    },
    {
      id: "next-gen-format",
      label: "Next-Gen Format (WebP / AVIF)",
      passed: isNextGen,
      points: isNextGen ? 15 : 0,
      maxPoints: 15,
      tip: isNextGen
        ? "Served in next-generation compressed format for faster LCP."
        : "Convert JPEG/PNG uploads to WebP or AVIF to cut payload by 30–70%.",
    },
    {
      id: "file-weight",
      label: "Compressed Payload Weight",
      passed: weightPassed,
      points: weightPassed ? 15 : fileSizeBytes <= 500 * 1024 ? 8 : 0,
      maxPoints: 15,
      tip: weightPassed
        ? `Lightweight ${formatBytes(fileSizeBytes)} payload preserves Core Web Vitals.`
        : `Target under ${formatBytes(maxWeight)} to optimize Largest Contentful Paint (LCP).`,
    },
    {
      id: "explicit-dimensions",
      label: "Intrinsic Width & Height (Zero CLS)",
      passed: dimensionsPassed,
      points: dimensionsPassed ? 10 : 0,
      maxPoints: 10,
      tip: dimensionsPassed
        ? `Explicit ${width}×${height}px dimensions prevent Cumulative Layout Shift.`
        : "Record intrinsic image dimensions so the browser reserves layout space.",
    },
    {
      id: "rich-context-metadata",
      label: "Schema Caption, Keywords & Resolution",
      passed: richMetaPassed,
      points: richMetaPassed ? 15 : caption || keywords.length > 0 ? 7 : 0,
      maxPoints: 15,
      tip: richMetaPassed
        ? "Ready for Google ImageObject rich snippets and OpenGraph sharing."
        : `Include a caption/title, 2+ keywords, and >= ${minRecommendedWidth}px width for ${context} placement.`,
    },
  ];

  const score = Math.min(
    100,
    checks.reduce((sum, c) => sum + c.points, 0)
  );

  return { score, checks };
}

export function draftImageSeoMetadata(params: {
  rawName?: string;
  productTitle?: string;
  context?: MediaContext;
  craft?: string;
  keywords?: string[];
}): {
  filename: string;
  altText: string;
  titleAttr: string;
  caption: string;
  keywords: string[];
} {
  const context = params.context || "product";
  const subject = (
    params.productTitle ||
    params.rawName?.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ") ||
    "Hand-Block Printed 400TC Organic Cotton Bedding"
  )
    .replace(/^(img|dsc|pxl|screenshot|whatsapp\s*image)\s*\d*/i, "")
    .trim();

  const craftText = params.craft || "Sanganeri & Bagru Hand-Block Craft";
  const baseKeywords =
    params.keywords && params.keywords.length > 0
      ? params.keywords
      : [
          "kusumika",
          "jaipur hand block print",
          "400tc organic cotton",
          context === "og" ? "luxury indian bedding" : "rajasthani home textiles",
        ];

  const contextSuffix =
    context === "hero"
      ? "in warm sunlight bedroom sanctuary"
      : context === "og"
      ? "luxury heritage bedroom preview"
      : context === "swatch"
      ? "natural vegetable dye fabric swatch detail"
      : context === "collection"
      ? "curated artisan textile collection"
      : "handcrafted in Jaipur by Kusumika";

  const altText = `${subject} crafted with ${craftText} ${contextSuffix}`.slice(0, 125);
  const titleAttr = `${subject} | Kusumika Atelier`;
  const caption = `${subject} — ${craftText}, 100% GOTS organic cotton luxury textiles from Jaipur.`;
  const filename = slugifyImageFilename(`${subject} kusumika jaipur`, "webp");

  return {
    filename,
    altText,
    titleAttr,
    caption,
    keywords: Array.from(new Set(baseKeywords.map((k) => k.toLowerCase()))),
  };
}

export function auditStorefrontImages(
  mediaAssets: MediaAsset[],
  catalogProducts: Product[],
  seoPages: PageSeoConfig[]
): StorefrontImageAuditSummary {
  const items: StorefrontImageAuditItem[] = [];

  // 1. Uploaded Media Library assets
  mediaAssets.forEach((asset) => {
    const issues: string[] = [];
    const recommendations: string[] = [];
    asset.seoChecks.forEach((c) => {
      if (!c.passed) {
        issues.push(c.label);
        recommendations.push(c.tip);
      }
    });

    items.push({
      id: `media-${asset.id}`,
      source: "media-library",
      label: asset.titleAttr || asset.filename,
      imageUrl: asset.url,
      altText: asset.altText,
      pagePath: asset.linkedProductSlug
        ? `/products/${asset.linkedProductSlug}`
        : asset.linkedPageId || "/collections",
      format: asset.format.toUpperCase(),
      hasExplicitAlt: asset.altText.trim().length >= 15,
      hasSeoFilename: asset.seoChecks.find((c) => c.id === "seo-filename")?.passed ?? false,
      hasNextGenFormat: asset.seoChecks.find((c) => c.id === "next-gen-format")?.passed ?? false,
      hasResponsiveSizing: asset.width > 0 && asset.height > 0,
      inImageSitemap: Boolean(asset.linkedProductSlug || asset.context === "hero" || asset.context === "collection"),
      seoScore: asset.seoScore,
      issues,
      recommendations,
    });
  });

  // 2. Catalog Product Primary Images
  catalogProducts.forEach((product) => {
    const primaryUrl = product.images[0] || "";
    const alt = product.imageAlts?.[0] || `${product.title} — ${product.craftTechnique} (${product.material})`;
    const isNextGenOrOptimized =
      /\.(webp|avif)(\?|$)/i.test(primaryUrl) ||
      primaryUrl.includes("fm=webp") ||
      primaryUrl.startsWith("/media-assets/") ||
      primaryUrl.startsWith("/uploads/");
    const isSeoFilename =
      primaryUrl.startsWith("/media-assets/") ||
      primaryUrl.startsWith("/uploads/") ||
      !/aida-public\/AB6AXu/i.test(primaryUrl);

    const issues: string[] = [];
    const recommendations: string[] = [];
    if (!isSeoFilename) {
      issues.push("Opaque CDN URL filename without product keywords");
      recommendations.push(
        `Upload a keyword-named WebP asset (e.g. ${slugifyImageFilename(product.slug)}) in Media Studio and link it to ${product.slug}.`
      );
    }
    if (!isNextGenOrOptimized) {
      issues.push("Source image URL lacks explicit WebP/AVIF format hint");
      recommendations.push("Serve via Next.js <Image> AVIF/WebP optimizer or upload pre-converted WebP.");
    }

    const score =
      45 +
      (alt.length >= 20 ? 20 : 10) +
      (isSeoFilename ? 20 : 5) +
      (isNextGenOrOptimized ? 15 : 8);

    items.push({
      id: `cat-${product.id}`,
      source: "catalog",
      label: product.title,
      imageUrl: primaryUrl,
      altText: alt,
      pagePath: `/products/${product.slug}`,
      format: /\.(webp|avif)/i.test(primaryUrl) ? "WEBP" : "NEXT/IMG",
      hasExplicitAlt: alt.length >= 20,
      hasSeoFilename: isSeoFilename,
      hasNextGenFormat: isNextGenOrOptimized,
      hasResponsiveSizing: true,
      inImageSitemap: true,
      seoScore: Math.min(100, score),
      issues,
      recommendations,
    });
  });

  // 3. SEO OpenGraph Images
  seoPages.forEach((page) => {
    const ogUrl = page.ogImage || "";
    const isUnsplash = ogUrl.includes("images.unsplash.com");
    const isLocalSeo =
      ogUrl.startsWith("/media-assets/") ||
      ogUrl.startsWith("/uploads/") ||
      ogUrl.includes("product-images");
    const hasAutoWebp = isLocalSeo || ogUrl.includes("fm=webp") || ogUrl.includes("auto=format");

    const issues: string[] = [];
    const recommendations: string[] = [];
    if (isUnsplash && !ogUrl.includes("auto=format")) {
      issues.push("OG image missing auto=format / WebP optimization parameter");
      recommendations.push("Upload a custom 1200×630 Kusumika photography asset in Media & Image SEO Studio.");
    }

    const score = 60 + (isLocalSeo ? 25 : 10) + (hasAutoWebp ? 15 : 5);

    items.push({
      id: `og-${page.id}`,
      source: "seo-og",
      label: `OG Image: ${page.name}`,
      imageUrl: ogUrl,
      altText: page.title,
      pagePath: page.path,
      format: isLocalSeo ? "WEBP" : "HTTPS/OG",
      hasExplicitAlt: page.title.length >= 20,
      hasSeoFilename: isLocalSeo,
      hasNextGenFormat: hasAutoWebp,
      hasResponsiveSizing: true,
      inImageSitemap: page.robotsIndex,
      seoScore: Math.min(100, score),
      issues,
      recommendations,
    });
  });

  const totalImages = items.length;
  const averageScore = totalImages
    ? Math.round(items.reduce((sum, item) => sum + item.seoScore, 0) / totalImages)
    : 100;

  return {
    totalImages,
    averageScore,
    nextGenReadyCount: items.filter((i) => i.hasNextGenFormat).length,
    seoFilenameCount: items.filter((i) => i.hasSeoFilename).length,
    sitemapIndexedCount: items.filter((i) => i.inImageSitemap).length,
    criticalIssuesCount: items.filter((i) => i.seoScore < 75).length,
    items,
  };
}
