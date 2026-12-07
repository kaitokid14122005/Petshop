import { NextResponse } from "next/server";
import path from "path";
import { stat, open } from "fs/promises";
import { ensureDb, getPool } from "../../../../../lib/db";

const UPLOAD_DIR = path.join(process.cwd(), "uploads", "reviews");

const EXT_MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
};

function respondWithBuffer(buffer, contentType, rangeHeader) {
  const fileSize = buffer.length;
  if (rangeHeader) {
    const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
      if (start >= fileSize || start > end) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${fileSize}` },
        });
      }
      const slice = buffer.subarray(start, end + 1);
      return new NextResponse(slice, {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(slice.length),
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }
  }
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(fileSize),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

export async function GET(req, context) {
  const { filename } = await context.params;
  if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const range = req.headers.get("range");

  // 1. Primary: Read from PostgreSQL BYTEA storage (serverless/Vercel safe)
  try {
    await ensureDb();
    const pool = getPool();
    const dbRes = await pool.query(
      "SELECT content_type, data FROM uploaded_media_blobs WHERE filename = $1 LIMIT 1",
      [filename]
    );
    if (dbRes.rowCount > 0) {
      const row = dbRes.rows[0];
      return respondWithBuffer(row.data, row.content_type, range);
    }
  } catch {
    // fallback to disk below
  }

  // 2. Fallback: Legacy local disk files if any
  const filePath = path.resolve(UPLOAD_DIR, filename);
  if (!filePath.startsWith(path.resolve(UPLOAD_DIR) + path.sep)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = EXT_MIME[ext] || "application/octet-stream";
  const fh = await open(filePath, "r");
  try {
    const buf = Buffer.alloc(fileStat.size);
    await fh.read(buf, 0, fileStat.size, 0);
    return respondWithBuffer(buf, contentType, range);
  } finally {
    await fh.close();
  }
}
