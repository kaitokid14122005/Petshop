import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool } from "../../../../../lib/db";
import { getSessionUser } from "../../../../../lib/auth";

function mapReview(row) {
  return {
    id: row.id,
    productId: row.product_id,
    userId: row.user_id,
    authorName: row.author_name,
    rating: Number(row.rating),
    comment: row.comment || "",
    media: Array.isArray(row.media) ? row.media : [],
    verifiedPurchase: Boolean(row.verified_purchase),
    adminReply: row.admin_reply || "",
    adminRepliedAt: row.admin_replied_at || null,
    createdAt: row.created_at,
  };
}

async function recalculateProductRating(pool, productId) {
  const agg = await pool.query(
    `SELECT COUNT(*)::int AS cnt, COALESCE(ROUND(AVG(rating)::numeric, 1), 5.0) AS avg
     FROM product_reviews WHERE product_id = $1`,
    [productId]
  );
  const cnt = Number(agg.rows[0]?.cnt || 0);
  const avg = cnt > 0 ? Number(agg.rows[0].avg) : 5.0;
  await pool.query("UPDATE products SET rating = $1 WHERE id = $2", [avg, productId]);
  return { count: cnt, avgRating: avg };
}

export async function GET(_req, context) {
  await ensureDb();
  const pool = getPool();
  const { id } = await context.params;
  const user = await getSessionUser();

  const pRes = await pool.query("SELECT id, rating FROM products WHERE id = $1", [id]);
  if (pRes.rowCount === 0) {
    return NextResponse.json({ error: "Không tìm thấy sản phẩm." }, { status: 404 });
  }

  const { rows } = await pool.query(
    "SELECT * FROM product_reviews WHERE product_id = $1 ORDER BY created_at DESC",
    [id]
  );

  let canReviewPurchased = false;
  if (user) {
    const pur = await pool.query(
      `SELECT 1
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       WHERE oi.product_id = $1
         AND o.status <> 'CANCELLED'
         AND (o.user_id = $2 OR ($3 <> '' AND o.customer_phone = $3))
       LIMIT 1`,
      [id, user.id, user.phone || ""]
    );
    canReviewPurchased = pur.rowCount > 0;
  }

  const reviews = rows.map(mapReview);
  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  for (const r of reviews) {
    if (breakdown[r.rating] !== undefined) breakdown[r.rating] += 1;
    sum += r.rating;
  }

  const totalCount = reviews.length;
  const avgRating =
    totalCount > 0 ? Math.round((sum / totalCount) * 10) / 10 : Number(pRes.rows[0].rating || 5.0);

  return NextResponse.json({
    reviews,
    totalCount,
    avgRating,
    breakdown,
    hasPurchased: canReviewPurchased,
  });
}

export async function POST(req, context) {
  await ensureDb();
  const pool = getPool();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để gửi đánh giá sản phẩm." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const pRes = await pool.query("SELECT id FROM products WHERE id = $1", [id]);
  if (pRes.rowCount === 0) {
    return NextResponse.json({ error: "Không tìm thấy sản phẩm." }, { status: 404 });
  }

  // Check if user actually purchased this product
  const purRes = await pool.query(
    `SELECT 1
     FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     WHERE oi.product_id = $1
       AND o.status <> 'CANCELLED'
       AND (o.user_id = $2 OR ($3 <> '' AND o.customer_phone = $3))
     LIMIT 1`,
    [id, user.id, user.phone || ""]
  );
  const verifiedPurchase = purRes.rowCount > 0;
  if (!verifiedPurchase && user.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ khách hàng đã đặt mua sản phẩm này mới có thể gửi đánh giá." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const rating = Number(body.rating);
  const comment = String(body.comment || "").trim().slice(0, 1500);
  const rawMedia = Array.isArray(body.media) ? body.media : [];
  const media = rawMedia
    .filter(
      (m) =>
        m &&
        (m.type === "image" || m.type === "video") &&
        typeof m.url === "string" &&
        m.url.startsWith("/api/uploads/reviews/")
    )
    .slice(0, 4)
    .map((m) => ({
      type: m.type,
      url: m.url,
      name: String(m.name || "").slice(0, 120),
    }));

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: "Vui lòng chọn số sao từ 1 đến 5." }, { status: 400 });
  }
  if (!comment && media.length === 0) {
    return NextResponse.json(
      { error: "Vui lòng nhập nhận xét hoặc đính kèm ít nhất 1 ảnh/video." },
      { status: 400 }
    );
  }

  const reviewId = "rev_" + crypto.randomBytes(6).toString("hex");
  const { rows } = await pool.query(
    `INSERT INTO product_reviews (id, product_id, user_id, author_name, rating, comment, media, verified_purchase)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
     RETURNING *`,
    [
      reviewId,
      id,
      user.id,
      user.name || "Khách hàng",
      rating,
      comment,
      JSON.stringify(media),
      verifiedPurchase,
    ]
  );

  const stats = await recalculateProductRating(pool, id);
  return NextResponse.json(
    {
      review: mapReview(rows[0]),
      newProductRating: stats.avgRating,
      totalCount: stats.count,
    },
    { status: 201 }
  );
}

export async function PATCH(req, context) {
  await ensureDb();
  const pool = getPool();
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Chỉ Quản trị viên mới được trả lời đánh giá." }, { status: 403 });
  }

  const { id } = await context.params;
  const { reviewId, reply } = await req.json();
  if (!reviewId) {
    return NextResponse.json({ error: "Thiếu reviewId." }, { status: 400 });
  }

  const cleanReply = String(reply || "").trim().slice(0, 1000);
  const { rows, rowCount } = await pool.query(
    `UPDATE product_reviews
     SET admin_reply = $1,
         admin_replied_at = CASE WHEN $1 = '' THEN NULL ELSE NOW() END
     WHERE id = $2 AND product_id = $3
     RETURNING *`,
    [cleanReply, reviewId, id]
  );

  if (rowCount === 0) {
    return NextResponse.json({ error: "Không tìm thấy đánh giá." }, { status: 404 });
  }

  return NextResponse.json({ success: true, review: mapReview(rows[0]) });
}

export async function DELETE(req, context) {
  await ensureDb();
  const pool = getPool();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const reviewId = searchParams.get("reviewId");
  if (!reviewId) {
    return NextResponse.json({ error: "Thiếu reviewId." }, { status: 400 });
  }

  const rRes = await pool.query(
    "SELECT id, user_id FROM product_reviews WHERE id = $1 AND product_id = $2",
    [reviewId, id]
  );
  if (rRes.rowCount === 0) {
    return NextResponse.json({ error: "Không tìm thấy đánh giá." }, { status: 404 });
  }
  const existing = rRes.rows[0];
  if (user.role !== "admin" && existing.user_id !== user.id) {
    return NextResponse.json({ error: "Bạn không có quyền xóa đánh giá này." }, { status: 403 });
  }

  await pool.query("DELETE FROM product_reviews WHERE id = $1", [reviewId]);
  const stats = await recalculateProductRating(pool, id);
  return NextResponse.json({
    success: true,
    newProductRating: stats.avgRating,
    totalCount: stats.count,
  });
}
