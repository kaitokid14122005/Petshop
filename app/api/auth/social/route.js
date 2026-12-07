import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool, mapUserRow } from "../../../../lib/db";
import { signSessionToken, SESSION_COOKIE } from "../../../../lib/auth";

export async function GET(req) {
  const { searchParams, origin } = new URL(req.url);
  const provider = (searchParams.get("provider") || "").toLowerCase();

  if (provider === "google" && process.env.GOOGLE_CLIENT_ID) {
    const redirectUri = `${origin}/api/auth/oauth/google/callback`;
    const authUrl =
      `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(process.env.GOOGLE_CLIENT_ID)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=code&scope=${encodeURIComponent("openid email profile")}&prompt=select_account`;
    return NextResponse.json({ mode: "oauth", url: authUrl });
  }

  if (provider === "facebook" && process.env.FACEBOOK_APP_ID) {
    const redirectUri = `${origin}/api/auth/oauth/facebook/callback`;
    const authUrl =
      `https://www.facebook.com/v19.0/dialog/oauth?client_id=${encodeURIComponent(process.env.FACEBOOK_APP_ID)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&scope=${encodeURIComponent("email,public_profile")}&response_type=code`;
    return NextResponse.json({ mode: "oauth", url: authUrl });
  }

  return NextResponse.json({ mode: "quick", provider });
}

export async function POST(req) {
  try {
    const { provider, email, name, avatar } = await req.json();
    if (!provider || !email?.trim()) {
      return NextResponse.json(
        { error: "Thiếu thông tin tài khoản mạng xã hội." },
        { status: 400 }
      );
    }

    await ensureDb();
    const pool = getPool();
    const cleanEmail = email.trim().toLowerCase();
    let { rows } = await pool.query(
      "SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1",
      [cleanEmail]
    );
    let user = rows[0];

    if (!user) {
      const id = "usr_" + crypto.randomBytes(6).toString("hex");
      const inserted = await pool.query(
        `INSERT INTO users (id, name, email, phone, role, provider, avatar)
         VALUES ($1, $2, $3, '', 'customer', $4, $5)
         RETURNING *`,
        [id, (name || cleanEmail.split("@")[0]).trim(), cleanEmail, provider, avatar || ""]
      );
      user = inserted.rows[0];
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
    return NextResponse.json(
      { error: "Không thể đăng nhập qua mạng xã hội." },
      { status: 500 }
    );
  }
}
