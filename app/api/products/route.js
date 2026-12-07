import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool, mapProductRow } from "../../../lib/db";
import { getSessionUser } from "../../../lib/auth";

export async function GET() {
  await ensureDb();
  const pool = getPool();
  const { rows } = await pool.query("SELECT * FROM products ORDER BY created_at DESC, id ASC");
  return NextResponse.json({ products: rows.map(mapProductRow) });
}

export async function POST(req) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới có quyền thêm sản phẩm." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    if (!body.name?.trim() || !body.price) {
      return NextResponse.json({ error: "Tên sản phẩm và giá bán là bắt buộc." }, { status: 400 });
    }

    await ensureDb();
    const pool = getPool();
    const id = "ps-" + crypto.randomBytes(4).toString("hex");
    const variants =
      Array.isArray(body.variants) && body.variants.length > 0 ? body.variants : ["Tiêu chuẩn"];
    const sizes = Array.isArray(body.sizes) ? body.sizes : [];
    const colors = Array.isArray(body.colors) ? body.colors : [];

    const { rows } = await pool.query(
      `INSERT INTO products (
         id, name, product_group, sub_category, price, old_price,
         stock, rating, sold, badge, image, fallback_img, variants, sizes, colors, description
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,5.0,0,$8,$9,'/asset/images/anhthucan.png',$10::jsonb,$11::jsonb,$12::jsonb,$13)
       RETURNING *`,
      [
        id,
        body.name.trim(),
        body.group || "DOG",
        body.subCategory?.trim() || "Sản phẩm mới",
        Number(body.price) || 0,
        body.oldPrice ? Number(body.oldPrice) : null,
        body.stock !== undefined ? Number(body.stock) : 30,
        body.badge || "Mới về",
        body.image?.trim() || "/asset/images/anhthucan.png",
        JSON.stringify(variants),
        JSON.stringify(sizes),
        JSON.stringify(colors),
        body.description?.trim() || "Sản phẩm chính hãng phân phối tại PetShop Đà Nẵng.",
      ]
    );

    return NextResponse.json({ success: true, product: mapProductRow(rows[0]) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Không thể thêm sản phẩm." }, { status: 500 });
  }
}
