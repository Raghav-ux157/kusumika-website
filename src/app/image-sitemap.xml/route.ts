import { NextResponse } from "next/server";
import { MOCK_CATALOG } from "@/lib/mockCatalog";
import { getMediaLibrary } from "@/lib/media/mediaStore";

export const dynamic = "force-dynamic";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toAbsoluteUrl(url: string, baseUrl: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `${baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function GET() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://kusumika.com";
  const mediaLibrary = await getMediaLibrary().catch(() => []);

  const urlEntries: Array<{
    loc: string;
    images: Array<{ loc: string; title: string; caption: string }>;
  }> = [];

  // 1. Homepage Hero & Uploaded Editorial Images
  const homeUploaded = mediaLibrary
    .filter((m) => m.context === "hero" || m.linkedPageId === "home")
    .map((m) => ({
      loc: toAbsoluteUrl(m.url, baseUrl),
      title: m.titleAttr || m.filename,
      caption: m.caption || m.altText,
    }));

  if (homeUploaded.length > 0 || MOCK_CATALOG[0]?.images[0]) {
    urlEntries.push({
      loc: `${baseUrl}/`,
      images:
        homeUploaded.length > 0
          ? homeUploaded
          : [
              {
                loc: toAbsoluteUrl(MOCK_CATALOG[0].images[0], baseUrl),
                title: "Kusumika Handcrafted Indian Luxury Bedding",
                caption:
                  "Soft like Silk, Feels like a Hug — Pure 400TC organic cotton and mulberry silk weaves crafted in Jaipur.",
              },
            ],
    });
  }

  // 2. Product Pages with Catalog + Linked Media SEO Library Images
  for (const product of MOCK_CATALOG) {
    const linkedMedia = mediaLibrary
      .filter((m) => m.linkedProductSlug === product.slug)
      .map((m) => ({
        loc: toAbsoluteUrl(m.url, baseUrl),
        title: m.titleAttr || product.title,
        caption: m.caption || m.altText,
      }));

    const catalogImgs = product.images.map((imgUrl, idx) => ({
      loc: toAbsoluteUrl(imgUrl, baseUrl),
      title: `${product.title} — View ${idx + 1}`,
      caption:
        product.imageAlts?.[idx] ||
        `${product.title} crafted with ${product.craftTechnique} in ${product.material}`,
    }));

    const seen = new Set<string>();
    const combined = [...linkedMedia, ...catalogImgs].filter((img) => {
      if (!img.loc || seen.has(img.loc)) return false;
      seen.add(img.loc);
      return true;
    });

    if (combined.length > 0) {
      urlEntries.push({
        loc: `${baseUrl}/products/${product.slug}`,
        images: combined,
      });
    }
  }

  // 3. Standalone uploaded Media SEO assets attached to collections/other pages
  const standaloneMedia = mediaLibrary.filter(
    (m) => !m.linkedProductSlug && m.linkedPageId !== "home" && m.context !== "hero"
  );
  if (standaloneMedia.length > 0) {
    urlEntries.push({
      loc: `${baseUrl}/collections`,
      images: standaloneMedia.map((m) => ({
        loc: toAbsoluteUrl(m.url, baseUrl),
        title: m.titleAttr || m.filename,
        caption: m.caption || m.altText,
      })),
    });
  }

  const xmlBody = urlEntries
    .map((entry) => {
      const imagesXml = entry.images
        .map(
          (img) => `    <image:image>
      <image:loc>${escapeXml(img.loc)}</image:loc>
      <image:title>${escapeXml(img.title)}</image:title>
      <image:caption>${escapeXml(img.caption)}</image:caption>
      <image:geo_location>Jaipur, Rajasthan, India</image:geo_location>
    </image:image>`
        )
        .join("\n");

      return `  <url>
    <loc>${escapeXml(entry.loc)}</loc>
${imagesXml}
  </url>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${xmlBody}
</urlset>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
