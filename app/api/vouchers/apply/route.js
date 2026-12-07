import { NextResponse } from "next/server";
import { ensureDb, getPool, mapVoucherRow, calculateVoucherDiscount } from "../../../../lib/db";

export async function POST(req) {
  await ensureDb();
  const pool = getPool();
  const { code, subtotal } = await req.json();
  const cleanCode = (code || "").trim().toUpperCase();

  if (!cleanCode) {
    return NextResponse.json({ error: "Vui lòng nhập mã giảm giá." }, { status: 400 });
  }

  const numSubtotal = Number(subtotal || 0);
  const shippingFee = numSubtotal >= 300000 || numSubtotal === 0 ? 0 : 25000;

  const { rows } = await pool.query(
    "SELECT * FROM vouchers WHERE UPPER(code) = $1 LIMIT 1",
    [cleanCode]
  );
  if (rows.length === 0) {
    return NextResponse.json({ error: `Không tìm thấy mã giảm giá "${cleanCode}".` }, { status: 404 });
  }

  const voucherRow = rows[0];
  const calc = calculateVoucherDiscount(voucherRow, numSubtotal, shippingFee);
  if (!calc.ok) {
    return NextResponse.json({ error: calc.error }, { status: 400 });
  }

  return NextResponse.json({
    valid: true,
    voucher: mapVoucherRow(voucherRow),
    discount: calc.discount,
    shippingFee,
    total: Math.max(0, numSubtotal + shippingFee - calc.discount),
  });
}
