import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool } from "../../../lib/db";
import { getSessionUser } from "../../../lib/auth";

export async function GET() {
  await ensureDb();
  const pool = getPool();
  const user = await getSessionUser();

  const agg = await pool.query(
    "SELECT COUNT(*)::int AS cnt, COALESCE(ROUND(AVG(rating)::numeric, 1), 5.0) AS avg FROM store_feedbacks"
  );

  let myFeedbacks = [];
  if (user) {
    const res = await pool.query(
      "SELECT * FROM store_feedbacks WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20",
      [user.id]
    );
    myFeedbacks = res.rows.map((r) => ({
      id: r.id,
      rating: Number(r.rating),
      category: r.category,
      comment: r.comment,
      createdAt: r.created_at,
    }));
  }

  return NextResponse.json({
    totalFeedbacks: Number(agg.rows[0]?.cnt || 0),
    avgSatisfaction: Number(agg.rows[0]?.avg || 5.0),
    myFeedbacks,
  });
}

export async function POST(req) {
  await ensureDb();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để gửi đánh giá hài lòng." },
      { status: 401 }
    );
  }

  const body = await req.json();
  const rating = Number(body.rating);
  const category = String(body.category || "PRODUCT").trim().toUpperCase();
  const comment = String(body.comment || "").trim().slice(0, 1000);

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: "Vui lòng chọn mức độ hài lòng từ 1 đến 5 sao." }, { status: 400 });
  }

  const pool = getPool();
  const id = "fb_" + crypto.randomBytes(6).toString("hex");
  const { rows } = await pool.query(
    `INSERT INTO store_feedbacks (id, user_id, author_name, rating, category, comment)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [id, user.id, user.name || "Khách hàng", rating, category, comment]
  );

  return NextResponse.json(
    {
      feedback: {
        id: rows[0].id,
        rating: Number(rows[0].rating),
        category: rows[0].category,
        comment: rows[0].comment,
        createdAt: rows[0].created_at,
      },
    },
    { status: 201 }
  );
}
