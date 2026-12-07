import { NextResponse } from "next/server";
import { ensureDb, getPool, mapVoucherRow } from "../../../../lib/db";
import { getSessionUser } from "../../../../lib/auth";

export async function PATCH(req, { params }) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Không có quyền chỉnh sửa." }, { status: 403 });
  }

  await ensureDb();
  const pool = getPool();
  const { id } = await params;
  const body = await req.json();

  const { rows: existing } = await pool.query("SELECT * FROM vouchers WHERE id = $1 LIMIT 1", [id]);
  if (existing.length === 0) {
    return NextResponse.json({ error: "Không tìm thấy voucher." }, { status: 404 });
  }
  const cur = existing[0];

  const { rows } = await pool.query(
    `UPDATE vouchers
     SET title = $1,
         description = $2,
         discount_type = $3,
         discount_value = $4,
         max_discount = $5,
         min_order = $6,
         usage_limit = $7,
         is_active = $8
     WHERE id = $9
     RETURNING *`,
    [
      body.title !== undefined ? body.title.trim() : cur.title,
      body.description !== undefined ? body.description.trim() : cur.description,
      body.discountType !== undefined ? body.discountType : cur.discount_type,
      body.discountValue !== undefined ? Number(body.discountValue) : cur.discount_value,
      body.maxDiscount !== undefined ? (body.maxDiscount ? Number(body.maxDiscount) : null) : cur.max_discount,
      body.minOrder !== undefined ? Number(body.minOrder) : cur.min_order,
      body.usageLimit !== undefined ? Number(body.usageLimit) : cur.usage_limit,
      body.isActive !== undefined ? Boolean(body.isActive) : cur.is_active,
      id,
    ]
  );

  return NextResponse.json({ success: true, voucher: mapVoucherRow(rows[0]) });
}

export async function DELETE(_req, { params }) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Không có quyền xóa." }, { status: 403 });
  }

  await ensureDb();
  const pool = getPool();
  const { id } = await params;
  await pool.query("DELETE FROM vouchers WHERE id = $1", [id]);
  return NextResponse.json({ success: true });
}
