import { NextRequest, NextResponse } from "next/server";
import {
  deleteImageBinary,
  getMediaLibrary,
  saveMediaLibrary,
  syncLinkedProductImage,
  uploadImageBinary,
} from "@/lib/media/mediaStore";
import {
  computeAspectRatioLabel,
  evaluateImageSeo,
  slugifyImageFilename,
} from "@/lib/seo/imageSeo";
import { MediaAsset, MediaContext } from "@/types/media";

const ALLOWED_MIME_TYPES = new Set([
  "image/webp",
  "image/avif",
  "image/jpeg",
  "image/jpg",
  "image/png",
]);

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export async function GET() {
  try {
    const assets = await getMediaLibrary();
    return NextResponse.json({ success: true, assets });
  } catch (error: any) {
    console.error("[Admin Media GET Error]:", error);
    return NextResponse.json(
      { error: error.message || "Failed to load media library." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Image file is required." },
        { status: 400 }
      );
    }

    const mimeType = file.type || "image/webp";
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        {
          error: `Unsupported image format '${mimeType}'. Upload WebP, AVIF, JPEG, or PNG.`,
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "Image exceeds maximum 10MB upload limit." },
        { status: 400 }
      );
    }

    const ext =
      mimeType === "image/webp"
        ? "webp"
        : mimeType === "image/avif"
        ? "avif"
        : mimeType === "image/png"
        ? "png"
        : "jpg";

    const rawSeoFilename = String(formData.get("seoFilename") || file.name);
    const filename = slugifyImageFilename(rawSeoFilename, ext);
    const altText = String(formData.get("altText") || "").trim();
    const titleAttr = String(formData.get("titleAttr") || "").trim();
    const caption = String(formData.get("caption") || "").trim();
    const context = (String(formData.get("context") || "product") as MediaContext) || "product";
    const linkedProductSlug = String(formData.get("linkedProductSlug") || "").trim() || undefined;
    const linkedPageId = String(formData.get("linkedPageId") || "").trim() || undefined;
    const isLcpCandidate = String(formData.get("isLcpCandidate") || "false") === "true";

    const width = Number(formData.get("width") || 0);
    const height = Number(formData.get("height") || 0);
    const originalSizeBytes = Number(formData.get("originalSizeBytes") || file.size);

    let keywords: string[] = [];
    const keywordsRaw = formData.get("keywords");
    if (typeof keywordsRaw === "string" && keywordsRaw.trim()) {
      try {
        const parsed = JSON.parse(keywordsRaw);
        if (Array.isArray(parsed)) {
          keywords = parsed.map((k) => String(k).trim().toLowerCase()).filter(Boolean);
        }
      } catch {
        keywords = keywordsRaw
          .split(",")
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean);
      }
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { url, storageProvider } = await uploadImageBinary(buffer, filename, mimeType);

    const { score, checks } = evaluateImageSeo({
      filename,
      altText,
      titleAttr,
      caption,
      keywords,
      mimeType,
      fileSizeBytes: buffer.byteLength,
      width,
      height,
      context,
    });

    const now = new Date().toISOString();
    const asset: MediaAsset = {
      id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      url,
      filename,
      originalFilename: file.name,
      altText,
      titleAttr,
      caption,
      keywords,
      context,
      linkedProductSlug,
      linkedPageId,
      width,
      height,
      fileSizeBytes: buffer.byteLength,
      originalSizeBytes,
      mimeType,
      format: ext,
      aspectRatio: computeAspectRatioLabel(width, height),
      isLcpCandidate,
      seoScore: score,
      seoChecks: checks,
      storageProvider,
      createdAt: now,
      updatedAt: now,
    };

    const existing = await getMediaLibrary();
    const updated = [asset, ...existing.filter((a) => a.filename !== asset.filename)];
    await saveMediaLibrary(updated);
    await syncLinkedProductImage(asset);

    return NextResponse.json({ success: true, asset });
  } catch (error: any) {
    console.error("[Admin Media POST Error]:", error);
    return NextResponse.json(
      { error: error.message || "Failed to upload and optimize image." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      id,
      altText,
      titleAttr,
      caption,
      keywords,
      context,
      linkedProductSlug,
      linkedPageId,
      isLcpCandidate,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "Media asset ID is required." }, { status: 400 });
    }

    const existing = await getMediaLibrary();
    const target = existing.find((a) => a.id === id);

    if (!target) {
      return NextResponse.json({ error: "Media asset not found." }, { status: 404 });
    }

    const nextAlt = altText !== undefined ? String(altText).trim() : target.altText;
    const nextTitle = titleAttr !== undefined ? String(titleAttr).trim() : target.titleAttr;
    const nextCaption = caption !== undefined ? String(caption).trim() : target.caption;
    const nextContext = (context as MediaContext) || target.context;
    const nextKeywords = Array.isArray(keywords)
      ? keywords.map((k: string) => String(k).trim().toLowerCase()).filter(Boolean)
      : target.keywords;

    const { score, checks } = evaluateImageSeo({
      filename: target.filename,
      altText: nextAlt,
      titleAttr: nextTitle,
      caption: nextCaption,
      keywords: nextKeywords,
      mimeType: target.mimeType,
      fileSizeBytes: target.fileSizeBytes,
      width: target.width,
      height: target.height,
      context: nextContext,
    });

    const updatedAsset: MediaAsset = {
      ...target,
      altText: nextAlt,
      titleAttr: nextTitle,
      caption: nextCaption,
      keywords: nextKeywords,
      context: nextContext,
      linkedProductSlug:
        linkedProductSlug !== undefined ? linkedProductSlug || undefined : target.linkedProductSlug,
      linkedPageId: linkedPageId !== undefined ? linkedPageId || undefined : target.linkedPageId,
      isLcpCandidate:
        isLcpCandidate !== undefined ? Boolean(isLcpCandidate) : target.isLcpCandidate,
      seoScore: score,
      seoChecks: checks,
      updatedAt: new Date().toISOString(),
    };

    const nextList = existing.map((a) => (a.id === id ? updatedAsset : a));
    await saveMediaLibrary(nextList);

    return NextResponse.json({ success: true, asset: updatedAsset });
  } catch (error: any) {
    console.error("[Admin Media PATCH Error]:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update Image SEO metadata." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Media asset ID is required." }, { status: 400 });
    }

    const existing = await getMediaLibrary();
    const target = existing.find((a) => a.id === id);

    if (!target) {
      return NextResponse.json({ error: "Media asset not found." }, { status: 404 });
    }

    await deleteImageBinary(target);
    const nextList = existing.filter((a) => a.id !== id);
    await saveMediaLibrary(nextList);

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error: any) {
    console.error("[Admin Media DELETE Error]:", error);
    return NextResponse.json(
      { error: error.message || "Failed to delete media asset." },
      { status: 500 }
    );
  }
}
