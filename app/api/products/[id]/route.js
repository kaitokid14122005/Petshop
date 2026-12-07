import { NextResponse } from "next/server";
import { ensureDb, getPool, mapProductRow } from "../../../../lib/db";
import { getSessionUser } from "../../../../lib/auth";

export async function PUT(req, { params }) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Không có quyền chỉnh sửa." }, { status: 403 });
  }

  const { id } = await params;
  const body = await req.json();

  await ensureDb();
  const pool = getPool();
  const existing = await pool.query("SELECT * FROM products WHERE id = $1 LIMIT 1", [id]);
  if (existing.rowCount === 0) {
    return NextResponse.json({ error: "Không tìm thấy sản phẩm." }, { status: 404 });
  }
  const cur = existing.rows[0];

  const variants =
    Array.isArray(body.variants) && body.variants.length > 0 ? body.variants : cur.variants;
  const sizes = Array.isArray(body.sizes) ? body.sizes : cur.sizes || [];
  const colors = Array.isArray(body.colors) ? body.colors : cur.colors || [];

  const { rows } = await pool.query(
    `UPDATE products SET
       name = $1,
       product_group = $2,
       sub_category = $3,
       price = $4,
       old_price = $5,
       stock = $6,
       badge = $7,
       image = $8,
       variants = $9::jsonb,
       sizes = $10::jsonb,
       colors = $11::jsonb,
       description = $12
     WHERE id = $13
     RETURNING *`,
    [
      body.name !== undefined ? body.name.trim() : cur.name,
      body.group !== undefined ? body.group : cur.product_group,
      body.subCategory !== undefined ? body.subCategory : cur.sub_category,
      body.price !== undefined ? Number(body.price) : Number(cur.price),
      body.oldPrice !== undefined ? (body.oldPrice ? Number(body.oldPrice) : null) : cur.old_price,
      body.stock !== undefined ? Number(body.stock) : cur.stock,
      body.badge !== undefined ? body.badge : cur.badge,
      body.image !== undefined ? body.image : cur.image,
      JSON.stringify(variants),
      JSON.stringify(sizes),
      JSON.stringify(colors),
      body.description !== undefined ? body.description : cur.description,
      id,
    ]
  );

  return NextResponse.json({ success: true, product: mapProductRow(rows[0]) });
}

export async function DELETE(_req, { params }) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Không có quyền xóa." }, { status: 403 });
  }

  const { id } = await params;
  await ensureDb();
  const pool = getPool();
  await pool.query("DELETE FROM products WHERE id = $1", [id]);
  return NextResponse.json({ success: true });
}
