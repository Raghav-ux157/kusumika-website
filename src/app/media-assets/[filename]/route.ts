import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";

const UPLOAD_DIR = path.resolve(process.cwd(), "data", "uploads");

const MIME_BY_EXT: Record<string, string> = {
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

export async function GET(
  _req: NextRequest,
  context: { params: { filename: string } }
) {
  try {
    const rawName = context.params.filename || "";
    const safeName = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, "");
    if (!safeName || safeName !== rawName) {
      return NextResponse.json({ error: "Invalid filename." }, { status: 400 });
    }

    const ext = path.extname(safeName).toLowerCase();
    const contentType = MIME_BY_EXT[ext];
    if (!contentType) {
      return NextResponse.json({ error: "Unsupported media type." }, { status: 400 });
    }

    const filePath = path.join(UPLOAD_DIR, safeName);
    if (!filePath.startsWith(UPLOAD_DIR)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const fileBuffer = await fs.readFile(filePath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Media asset not found." }, { status: 404 });
  }
}
