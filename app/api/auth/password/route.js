import { NextResponse } from "next/server";
import { ensureDb, getPool, hashPassword, verifyPassword } from "../../../../lib/db";
import { getSessionUser } from "../../../../lib/auth";

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const { currentPassword, newPassword } = await req.json();
  if (!newPassword || String(newPassword).length < 6) {
    return NextResponse.json(
      { error: "Mật khẩu mới phải có ít nhất 6 ký tự." },
      { status: 400 }
    );
  }

  await ensureDb();
  const pool = getPool();
  const { rows } = await pool.query("SELECT password_hash FROM users WHERE id = $1 LIMIT 1", [
    user.id,
  ]);
  const storedHash = rows[0]?.password_hash || "";

  if (storedHash) {
    if (!currentPassword || !verifyPassword(currentPassword, storedHash)) {
      return NextResponse.json(
        { error: "Mật khẩu hiện tại không chính xác." },
        { status: 400 }
      );
    }
  }

  await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [
    hashPassword(String(newPassword)),
    user.id,
  ]);

  return NextResponse.json({ success: true });
}
