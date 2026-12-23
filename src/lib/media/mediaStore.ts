import fs from "fs/promises";
import path from "path";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { MediaAsset } from "@/types/media";

const MEDIA_SETTINGS_KEY = "media_seo_library";
const LOCAL_DATA_DIR = path.resolve(process.cwd(), "data");
const LOCAL_MANIFEST_PATH = path.join(LOCAL_DATA_DIR, "media-library.json");
const LOCAL_UPLOAD_DIR = path.join(LOCAL_DATA_DIR, "uploads");

export async function getMediaLibrary(): Promise<MediaAsset[]> {
  const supabase = getSupabaseAdminClient();

  if (supabase) {
    try {
      const { data, error } = await (supabase as any)
        .from("site_settings")
        .select("value")
        .eq("key", MEDIA_SETTINGS_KEY)
        .maybeSingle();

      if (!error && data && Array.isArray(data.value)) {
        return data.value as MediaAsset[];
      }
    } catch (err) {
      console.warn("[mediaStore] Supabase read fallback:", err);
    }
  }

  try {
    const raw = await fs.readFile(LOCAL_MANIFEST_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MediaAsset[]) : [];
  } catch {
    return [];
  }
}

export async function saveMediaLibrary(assets: MediaAsset[]): Promise<void> {
  const supabase = getSupabaseAdminClient();

  if (supabase) {
    const { error } = await (supabase as any).from("site_settings").upsert(
      {
        key: MEDIA_SETTINGS_KEY,
        value: assets,
        description: "Kusumika Image SEO & Media Asset Library",
        is_public: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );
    if (!error) return;
    console.warn("[mediaStore] Supabase save failed, using local manifest:", error.message);
  }

  await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
  await fs.writeFile(LOCAL_MANIFEST_PATH, JSON.stringify(assets, null, 2), "utf8");
}

export async function uploadImageBinary(
  buffer: Buffer,
  filename: string,
  contentType: string
): Promise<{ url: string; storageProvider: "supabase" | "local" }> {
  const safeFilename = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, "-");
  const supabase = getSupabaseAdminClient();

  if (supabase) {
    try {
      const storagePath = `seo-media/${safeFilename}`;
      const { error } = await supabase.storage
        .from("product-images")
        .upload(storagePath, buffer, {
          contentType,
          cacheControl: "31536000",
          upsert: true,
        });

      if (!error) {
        const { data: pubData } = supabase.storage
          .from("product-images")
          .getPublicUrl(storagePath);
        if (pubData?.publicUrl) {
          return { url: pubData.publicUrl, storageProvider: "supabase" };
        }
      }
      console.warn("[mediaStore] Supabase storage upload fallback:", error?.message);
    } catch (err) {
      console.warn("[mediaStore] Supabase storage exception:", err);
    }
  }

  await fs.mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
  const targetPath = path.join(LOCAL_UPLOAD_DIR, safeFilename);
  await fs.writeFile(targetPath, buffer);
  return {
    url: `/media-assets/${safeFilename}`,
    storageProvider: "local",
  };
}

export async function deleteImageBinary(asset: MediaAsset): Promise<void> {
  const supabase = getSupabaseAdminClient();

  if (asset.storageProvider === "supabase" && supabase) {
    try {
      await supabase.storage
        .from("product-images")
        .remove([`seo-media/${path.basename(asset.filename)}`]);
    } catch (err) {
      console.warn("[mediaStore] Supabase delete notice:", err);
    }
    return;
  }

  if (asset.url.startsWith("/media-assets/") || asset.url.startsWith("/uploads/media/")) {
    const safeName = path.basename(asset.url);
    const fullPath = path.join(LOCAL_UPLOAD_DIR, safeName);
    if (fullPath.startsWith(LOCAL_UPLOAD_DIR)) {
      await fs.unlink(fullPath).catch(() => {});
    }
  }
}

export async function syncLinkedProductImage(asset: MediaAsset): Promise<void> {
  if (!asset.linkedProductSlug) return;
  const supabase = getSupabaseAdminClient();
  if (!supabase) return;

  try {
    const { data: product } = await (supabase as any)
      .from("products")
      .select("id")
      .eq("slug", asset.linkedProductSlug)
      .maybeSingle();

    if (!product?.id) return;

    await (supabase as any).from("product_images").insert({
      product_id: product.id,
      image_url: asset.url,
      alt_text: asset.altText,
      is_primary: asset.isLcpCandidate,
      sort_order: asset.isLcpCandidate ? 0 : 10,
    });
  } catch (err) {
    console.warn("[mediaStore] Product image link sync notice:", err);
  }
}
