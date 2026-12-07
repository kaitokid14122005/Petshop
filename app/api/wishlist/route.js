import { NextResponse } from "next/server";
import { ensureDb, getPool } from "../../../lib/db";
import { getSessionUser } from "../../../lib/auth";

export async function GET() {
  await ensureDb();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ productIds: [] });
  }
  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT product_id FROM user_wishlists WHERE user_id = $1 ORDER BY created_at DESC",
    [user.id]
  );
  return NextResponse.json({ productIds: rows.map((r) => r.product_id) });
}

export async function POST(req) {
  await ensureDb();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  const { productId } = await req.json();
  if (!productId) {
    return NextResponse.json({ error: "Thiếu productId." }, { status: 400 });
  }
  const pool = getPool();
  await pool.query(
    `INSERT INTO user_wishlists (user_id, product_id)
     VALUES ($1, $2)
     ON CONFLICT (user_id, product_id) DO NOTHING`,
    [user.id, String(productId)]
  );
  return NextResponse.json({ success: true });
}

export async function DELETE(req) {
  await ensureDb();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  const { productId } = await req.json();
  if (!productId) {
    return NextResponse.json({ error: "Thiếu productId." }, { status: 400 });
  }
  const pool = getPool();
  await pool.query(
    "DELETE FROM user_wishlists WHERE user_id = $1 AND product_id = $2",
    [user.id, String(productId)]
  );
  return NextResponse.json({ success: true });
}
