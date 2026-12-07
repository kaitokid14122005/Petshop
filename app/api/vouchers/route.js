import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool, mapVoucherRow } from "../../../lib/db";
import { getSessionUser } from "../../../lib/auth";

export async function GET(req) {
  await ensureDb();
  const pool = getPool();
  const user = await getSessionUser();
  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope");

  const isAdminAll = user?.role === "admin" && scope === "all";
  const { rows } = isAdminAll
    ? await pool.query("SELECT * FROM vouchers ORDER BY created_at DESC")
    : await pool.query(
        `SELECT * FROM vouchers
         WHERE is_active = TRUE
           AND used_count < usage_limit
           AND (expires_at IS NULL OR expires_at > NOW())
         ORDER BY min_order ASC, created_at DESC`
      );

  return NextResponse.json({ vouchers: rows.map(mapVoucherRow) });
}

export async function POST(req) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Chỉ quản trị viên mới được tạo voucher." }, { status: 403 });
  }

  await ensureDb();
  const pool = getPool();
  const body = await req.json();
  const cleanCode = (body.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");

  if (!cleanCode || !body.title?.trim() || Number(body.discountValue) <= 0) {
    return NextResponse.json(
      { error: "Vui lòng nhập đầy đủ Mã code, Tiêu đề và Giá trị giảm." },
      { status: 400 }
    );
  }

  try {
    const id = "vc_" + crypto.randomBytes(4).toString("hex");
    const { rows } = await pool.query(
      `INSERT INTO vouchers (
         id, code, title, description, discount_type, discount_value,
         max_discount, min_order, usage_limit, is_active, expires_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [
        id,
        cleanCode,
        body.title.trim(),
        (body.description || "").trim(),
        body.discountType || "FIXED",
        Number(body.discountValue),
        body.maxDiscount ? Number(body.maxDiscount) : null,
        Number(body.minOrder || 0),
        Number(body.usageLimit || 100),
        body.isActive !== false,
        body.expiresAt || null,
      ]
    );
    return NextResponse.json({ success: true, voucher: mapVoucherRow(rows[0]) }, { status: 201 });
  } catch (err) {
    if (err.code === "23505") {
      return NextResponse.json({ error: "Mã voucher này đã tồn tại." }, { status: 409 });
    }
    return NextResponse.json({ error: "Không thể tạo voucher." }, { status: 500 });
  }
}
