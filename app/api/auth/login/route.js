import { NextResponse } from "next/server";
import { ensureDb, getPool, verifyPassword, mapUserRow } from "../../../../lib/db";
import { signSessionToken, SESSION_COOKIE } from "../../../../lib/auth";

export async function POST(req) {
  try {
    const { identifier, email, phone, password } = await req.json();
    const rawId = (identifier || email || phone || "").trim();
    if (!rawId || !password) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ Email / SĐT và Mật khẩu." },
        { status: 400 }
      );
    }

    await ensureDb();
    const pool = getPool();
    const cleanEmail = rawId.toLowerCase();
    const cleanPhone = rawId.replace(/\s+/g, "");

    const { rows } = await pool.query(
      `SELECT * FROM users
       WHERE LOWER(email) = $1 OR (phone != '' AND phone = $2)
       LIMIT 1`,
      [cleanEmail, cleanPhone]
    );
    const user = rows[0];

    if (!user || !user.password_hash || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { error: "Thông tin đăng nhập hoặc mật khẩu không chính xác." },
        { status: 401 }
      );
    }

    const token = signSessionToken({ userId: user.id, role: user.role });
    const res = NextResponse.json({ success: true, user: mapUserRow(user) });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 3600,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Lỗi xử lý đăng nhập." }, { status: 500 });
  }
}
