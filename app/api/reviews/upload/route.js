import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool } from "../../../../lib/db";
import { getSessionUser } from "../../../../lib/auth";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_VIDEO_BYTES = 20 * 1024 * 1024; // 20MB

const MIME_EXT = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
};

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để tải ảnh hoặc video." },
      { status: 401 }
    );
  }

  let formData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Dữ liệu tải lên không hợp lệ." }, { status: 400 });
  }

  const files = formData.getAll("files");
  if (!files || files.length === 0) {
    return NextResponse.json({ error: "Chưa chọn tệp ảnh hoặc video." }, { status: 400 });
  }
  if (files.length > 4) {
    return NextResponse.json({ error: "Mỗi lần tải chỉ tối đa 4 ảnh/video." }, { status: 400 });
  }

  await ensureDb();
  const pool = getPool();

  const uploaded = [];
  for (const file of files) {
    if (!file || typeof file.arrayBuffer !== "function") continue;

    const mime = (file.type || "").toLowerCase();
    const ext = MIME_EXT[mime];
    if (!ext) {
      return NextResponse.json(
        { error: `Định dạng "${file.name}" không được hỗ trợ. Chỉ nhận JPG, PNG, WEBP, GIF, MP4, WEBM, MOV.` },
        { status: 400 }
      );
    }

    const isVideo = mime.startsWith("video/");
    const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > maxBytes) {
      return NextResponse.json(
        {
          error: isVideo
            ? `Video "${file.name}" vượt quá giới hạn 20MB.`
            : `Ảnh "${file.name}" vượt quá giới hạn 5MB.`,
        },
        { status: 400 }
      );
    }

    const filename = `rev_${Date.now()}_${crypto.randomBytes(6).toString("hex")}${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    // Store binary directly in PostgreSQL so deployments on Vercel / serverless never lose media
    await pool.query(
      `INSERT INTO uploaded_media_blobs (filename, content_type, byte_size, data)
       VALUES ($1, $2, $3, $4)`,
      [filename, mime, buffer.length, buffer]
    );

    uploaded.push({
      type: isVideo ? "video" : "image",
      url: `/api/uploads/reviews/${filename}`,
      name: file.name || filename,
    });
  }

  return NextResponse.json({ files: uploaded }, { status: 201 });
}
