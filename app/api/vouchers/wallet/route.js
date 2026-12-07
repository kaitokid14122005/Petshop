import { NextResponse } from "next/server";
import { ensureDb, getPool, mapVoucherRow } from "../../../../lib/db";
import { getSessionUser } from "../../../../lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để xem kho voucher." }, { status: 401 });
  }
  if (user.role === "admin") {
    return NextResponse.json({ error: "Kho voucher chỉ dành cho Khách hàng." }, { status: 403 });
  }

  await ensureDb();
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT v.*, uv.claimed_at
     FROM user_vouchers uv
     JOIN vouchers v ON v.id = uv.voucher_id
     WHERE uv.user_id = $1
     ORDER BY uv.claimed_at DESC`,
    [user.id]
  );

  const vouchers = rows.map((r) => ({
    ...mapVoucherRow(r),
    claimedAt: r.claimed_at,
  }));

  return NextResponse.json({ vouchers, claimedIds: vouchers.map((v) => v.id) });
}

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để thu thập voucher." }, { status: 401 });
  }
  if (user.role === "admin") {
    return NextResponse.json({ error: "Tài khoản Quản trị viên không thể thu thập voucher." }, { status: 403 });
  }

  const { voucherId } = await req.json();
  if (!voucherId) {
    return NextResponse.json({ error: "Thiếu mã voucher." }, { status: 400 });
  }

  await ensureDb();
  const pool = getPool();
  const vRes = await pool.query(
    `SELECT * FROM vouchers
     WHERE id = $1
       AND is_active = TRUE
       AND used_count < usage_limit
       AND (expires_at IS NULL OR expires_at > NOW())`,
    [voucherId]
  );
  if (vRes.rowCount === 0) {
    return NextResponse.json({ error: "Voucher không tồn tại hoặc đã hết lượt." }, { status: 404 });
  }

  await pool.query(
    `INSERT INTO user_vouchers (user_id, voucher_id)
     VALUES ($1, $2)
     ON CONFLICT (user_id, voucher_id) DO NOTHING`,
    [user.id, voucherId]
  );

  return NextResponse.json({ success: true, voucher: mapVoucherRow(vRes.rows[0]) }, { status: 201 });
}

export async function DELETE(req) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const voucherId = (searchParams.get("voucherId") || "").trim();
  if (!voucherId) {
    return NextResponse.json({ error: "Thiếu mã voucher." }, { status: 400 });
  }

  await ensureDb();
  const pool = getPool();
  await pool.query("DELETE FROM user_vouchers WHERE user_id = $1 AND voucher_id = $2", [
    user.id,
    voucherId,
  ]);

  return NextResponse.json({ success: true });
}
