import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool, hashPassword, mapUserRow } from "../../../../lib/db";
import { signSessionToken, SESSION_COOKIE } from "../../../../lib/auth";

export async function POST(req) {
  try {
    const { name, email, phone, password } = await req.json();
    const cleanName = (name || "").trim();
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPhone = (phone || "").replace(/\s+/g, "").trim();

    if (!cleanName || (!cleanEmail && !cleanPhone) || !password) {
      return NextResponse.json(
        { error: "Vui lòng điền Họ tên, Email hoặc Số điện thoại và Mật khẩu." },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Mật khẩu phải có ít nhất 6 ký tự." },
        { status: 400 }
      );
    }
    if (cleanPhone && !/^[0-9+]{8,15}$/.test(cleanPhone)) {
      return NextResponse.json(
        { error: "Số điện thoại không hợp lệ." },
        { status: 400 }
      );
    }

    await ensureDb();
    const pool = getPool();

    if (cleanEmail) {
      const existingEmail = await pool.query(
        "SELECT 1 FROM users WHERE LOWER(email) = $1 LIMIT 1",
        [cleanEmail]
      );
      if (existingEmail.rowCount > 0) {
        return NextResponse.json(
          { error: "Email này đã được đăng ký tài khoản." },
          { status: 409 }
        );
      }
    }

    if (cleanPhone) {
      const existingPhone = await pool.query(
        "SELECT 1 FROM users WHERE phone = $1 AND phone != '' LIMIT 1",
        [cleanPhone]
      );
      if (existingPhone.rowCount > 0) {
        return NextResponse.json(
          { error: "Số điện thoại này đã được đăng ký tài khoản." },
          { status: 409 }
        );
      }
    }

    const id = "usr_" + crypto.randomBytes(6).toString("hex");
    const { rows } = await pool.query(
      `INSERT INTO users (id, name, email, phone, role, provider, password_hash)
       VALUES ($1, $2, $3, $4, 'customer', 'credentials', $5)
       RETURNING *`,
      [id, cleanName, cleanEmail || null, cleanPhone, hashPassword(password)]
    );

    const newUser = rows[0];
    const token = signSessionToken({ userId: newUser.id, role: newUser.role });
    const res = NextResponse.json({ success: true, user: mapUserRow(newUser) }, { status: 201 });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 3600,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Lỗi tạo tài khoản." }, { status: 500 });
  }
}
