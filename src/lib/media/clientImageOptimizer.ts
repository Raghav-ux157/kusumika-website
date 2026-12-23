import { MediaContext } from "@/types/media";
import { slugifyImageFilename } from "@/lib/seo/imageSeo";

export type TargetImageFormat = "image/webp" | "image/jpeg" | "image/png";

export interface ImageOptimizeOptions {
  context: MediaContext;
  targetFormat?: TargetImageFormat;
  quality?: number; // 0.5 - 0.95
  maxWidth?: number;
  maxHeight?: number;
  seoFilenameBase?: string;
}

export interface OptimizedImageResult {
  optimizedFile: File;
  previewUrl: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  originalSizeBytes: number;
  optimizedSizeBytes: number;
  savingsPercent: number;
  mimeType: string;
}

export function getPresetDimensions(context: MediaContext): {
  maxWidth: number;
  maxHeight: number;
  quality: number;
} {
  switch (context) {
    case "hero":
      return { maxWidth: 1920, maxHeight: 1440, quality: 0.88 };
    case "og":
      return { maxWidth: 1200, maxHeight: 630, quality: 0.88 };
    case "swatch":
      return { maxWidth: 400, maxHeight: 400, quality: 0.82 };
    case "collection":
      return { maxWidth: 1200, maxHeight: 1500, quality: 0.85 };
    case "editorial":
      return { maxWidth: 1600, maxHeight: 1600, quality: 0.86 };
    case "product":
    default:
      return { maxWidth: 1600, maxHeight: 2000, quality: 0.86 };
  }
}

function loadImageElement(file: File): Promise<{
  img: HTMLImageElement;
  objectUrl: string;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      resolve({
        img,
        objectUrl,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode image file. Please use JPEG, PNG, or WebP."));
    };
    img.src = objectUrl;
  });
}

export async function optimizeImageInBrowser(
  file: File,
  options: ImageOptimizeOptions
): Promise<OptimizedImageResult> {
  const preset = getPresetDimensions(options.context);
  const maxWidth = options.maxWidth ?? preset.maxWidth;
  const maxHeight = options.maxHeight ?? preset.maxHeight;
  const quality = options.quality ?? preset.quality;
  const targetFormat: TargetImageFormat = options.targetFormat || "image/webp";

  const { img, objectUrl, width: originalWidth, height: originalHeight } =
    await loadImageElement(file);

  try {
    let targetWidth = originalWidth;
    let targetHeight = originalHeight;

    // Preserve aspect ratio while clamping to maxWidth / maxHeight (never upscale)
    if (options.context === "og" && originalWidth >= 600 && originalHeight >= 315) {
      // Smart center-crop to 1.91:1 (1200x630) for OpenGraph if larger than target
      const desiredRatio = 1200 / 630;
      const srcRatio = originalWidth / originalHeight;
      targetWidth = Math.min(originalWidth, maxWidth);
      targetHeight = Math.round(targetWidth / desiredRatio);

      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D context unavailable.");

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      let sx = 0;
      let sy = 0;
      let sw = originalWidth;
      let sh = originalHeight;

      if (srcRatio > desiredRatio) {
        sw = Math.round(originalHeight * desiredRatio);
        sx = Math.round((originalWidth - sw) / 2);
      } else if (srcRatio < desiredRatio) {
        sh = Math.round(originalWidth / desiredRatio);
        sy = Math.round((originalHeight - sh) / 2);
      }

      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
      return await finalizeCanvas(
        canvas,
        file,
        targetFormat,
        quality,
        targetWidth,
        targetHeight,
        originalWidth,
        originalHeight,
        options.seoFilenameBase
      );
    }

    const scale = Math.min(1, maxWidth / originalWidth, maxHeight / originalHeight);
    targetWidth = Math.max(1, Math.round(originalWidth * scale));
    targetHeight = Math.max(1, Math.round(originalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context unavailable.");
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    return await finalizeCanvas(
      canvas,
      file,
      targetFormat,
      quality,
      targetWidth,
      targetHeight,
      originalWidth,
      originalHeight,
      options.seoFilenameBase
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function finalizeCanvas(
  canvas: HTMLCanvasElement,
  originalFile: File,
  targetFormat: TargetImageFormat,
  quality: number,
  width: number,
  height: number,
  originalWidth: number,
  originalHeight: number,
  seoFilenameBase?: string
): Promise<OptimizedImageResult> {
  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("Image compression failed."));
      },
      targetFormat,
      quality
    );
  });

  const ext =
    targetFormat === "image/webp" ? "webp" : targetFormat === "image/png" ? "png" : "jpg";
  const finalName = slugifyImageFilename(seoFilenameBase || originalFile.name, ext);

  // If optimized file turned out larger than an already-optimized WebP/JPEG at same dimensions, keep smaller if same mime
  const useOriginal =
    blob.size > originalFile.size &&
    originalFile.type === targetFormat &&
    width === originalWidth &&
    height === originalHeight;

  const finalBlob = useOriginal ? originalFile : blob;
  const optimizedFile = new File([finalBlob], finalName, {
    type: finalBlob.type || targetFormat,
    lastModified: Date.now(),
  });

  const previewUrl = URL.createObjectURL(optimizedFile);
  const savingsPercent =
    originalFile.size > 0
      ? Math.max(0, Math.round(((originalFile.size - optimizedFile.size) / originalFile.size) * 100))
      : 0;

  return {
    optimizedFile,
    previewUrl,
    width,
    height,
    originalWidth,
    originalHeight,
    originalSizeBytes: originalFile.size,
    optimizedSizeBytes: optimizedFile.size,
    savingsPercent,
    mimeType: optimizedFile.type,
  };
}
