import { NextResponse } from "next/server";
import { ensureDb, getPool, mapUserRow } from "../../../../lib/db";
import { getSessionUser } from "../../../../lib/auth";

export async function PATCH(req) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const body = await req.json();
  const name = (body.name ?? user.name ?? "").trim();
  const email = (body.email ?? user.email ?? "").trim().toLowerCase();
  const phone = (body.phone ?? user.phone ?? "").trim().replace(/\s+/g, "");
  const address = (body.address ?? user.address ?? "").trim();

  if (!name) {
    return NextResponse.json({ error: "Họ và tên không được để trống." }, { status: 400 });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Email không đúng định dạng." }, { status: 400 });
  }
  if (phone && !/^0[35789][0-9]{8}$/.test(phone)) {
    return NextResponse.json(
      { error: "Số điện thoại Việt Nam không hợp lệ (10 chữ số, bắt đầu bằng 03/05/07/08/09)." },
      { status: 400 }
    );
  }

  const emailChanged = email !== (user.email || "").toLowerCase();
  const phoneChanged = phone !== (user.phone || "");

  await ensureDb();
  const pool = getPool();
  try {
    const { rows } = await pool.query(
      `UPDATE users
       SET name = $1,
           email = NULLIF($2, ''),
           phone = $3,
           address = $4,
           email_verified = CASE WHEN $5 THEN FALSE ELSE email_verified END,
           phone_verified = CASE WHEN $6 THEN FALSE ELSE phone_verified END
       WHERE id = $7
       RETURNING *`,
      [
        name.slice(0, 80),
        email.slice(0, 120),
        phone,
        address.slice(0, 250),
        emailChanged,
        phoneChanged,
        user.id,
      ]
    );
    const updated = mapUserRow(rows[0]);
    if (user.tier) {
      updated.totalSpent = user.totalSpent;
      updated.tier = user.tier;
    }
    return NextResponse.json({ success: true, user: updated });
  } catch (err) {
    if (err.code === "23505") {
      return NextResponse.json(
        { error: "Email hoặc số điện thoại này đã được sử dụng bởi tài khoản khác." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Không thể cập nhật thông tin tài khoản." }, { status: 500 });
  }
}
