import { NextResponse } from "next/server";
import { ensureDb, getPool } from "../../../../lib/db";
import { getSessionUser } from "../../../../lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await ensureDb();
  const pool = getPool();

  const revRes = await pool.query(
    `SELECT r.*, p.name AS product_name
     FROM product_reviews r
     LEFT JOIN products p ON p.id = r.product_id
     ORDER BY r.created_at DESC
     LIMIT 50`
  );

  const fbRes = await pool.query(
    "SELECT * FROM store_feedbacks ORDER BY created_at DESC LIMIT 50"
  );

  return NextResponse.json({
    productReviews: revRes.rows.map((r) => ({
      id: r.id,
      productId: r.product_id,
      productName: r.product_name || r.product_id,
      authorName: r.author_name,
      rating: Number(r.rating),
      comment: r.comment || "",
      media: Array.isArray(r.media) ? r.media : [],
      verifiedPurchase: Boolean(r.verified_purchase),
      adminReply: r.admin_reply || "",
      createdAt: r.created_at,
    })),
    storeFeedbacks: fbRes.rows.map((f) => ({
      id: f.id,
      authorName: f.author_name,
      rating: Number(f.rating),
      category: f.category,
      comment: f.comment || "",
      createdAt: f.created_at,
    })),
  });
}
