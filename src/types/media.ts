export type MediaContext =
  | "product"
  | "hero"
  | "collection"
  | "og"
  | "editorial"
  | "swatch";

export interface ImageSeoCheck {
  id: string;
  label: string;
  passed: boolean;
  points: number;
  maxPoints: number;
  tip: string;
}

export interface MediaAsset {
  id: string;
  url: string;
  filename: string;
  originalFilename: string;
  altText: string;
  titleAttr: string;
  caption: string;
  keywords: string[];
  context: MediaContext;
  linkedProductSlug?: string;
  linkedPageId?: string;
  width: number;
  height: number;
  fileSizeBytes: number;
  originalSizeBytes: number;
  mimeType: string;
  format: string;
  aspectRatio: string;
  isLcpCandidate: boolean;
  seoScore: number;
  seoChecks: ImageSeoCheck[];
  storageProvider: "supabase" | "local";
  createdAt: string;
  updatedAt: string;
}

export interface StorefrontImageAuditItem {
  id: string;
  source: "catalog" | "seo-og" | "storefront" | "media-library";
  label: string;
  imageUrl: string;
  altText: string;
  pagePath: string;
  format: string;
  hasExplicitAlt: boolean;
  hasSeoFilename: boolean;
  hasNextGenFormat: boolean;
  hasResponsiveSizing: boolean;
  inImageSitemap: boolean;
  seoScore: number;
  issues: string[];
  recommendations: string[];
}

export interface StorefrontImageAuditSummary {
  totalImages: number;
  averageScore: number;
  nextGenReadyCount: number;
  seoFilenameCount: number;
  sitemapIndexedCount: number;
  criticalIssuesCount: number;
  items: StorefrontImageAuditItem[];
}
