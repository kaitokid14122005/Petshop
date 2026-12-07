import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool } from "../../../../../../lib/db";
import { signSessionToken, SESSION_COOKIE } from "../../../../../../lib/auth";

export async function GET(req, { params }) {
  const { provider } = await params;
  const { searchParams, origin } = new URL(req.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(`${origin}/?error=oauth_cancelled`);
  }

  try {
    let profile = null;
    const redirectUri = `${origin}/api/auth/oauth/${provider}/callback`;

    if (provider === "google") {
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: process.env.GOOGLE_CLIENT_ID || "",
          client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }),
      });
      const tokenData = await tokenRes.json();
      const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const u = await userRes.json();
      profile = { email: u.email, name: u.name, avatar: u.picture };
    } else if (provider === "facebook") {
      const tokenUrl =
        `https://graph.facebook.com/v19.0/oauth/access_token?client_id=${encodeURIComponent(process.env.FACEBOOK_APP_ID || "")}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&client_secret=${encodeURIComponent(process.env.FACEBOOK_APP_SECRET || "")}` +
        `&code=${encodeURIComponent(code)}`;
      const tokenRes = await fetch(tokenUrl);
      const tokenData = await tokenRes.json();
      const userRes = await fetch(
        `https://graph.facebook.com/me?fields=id,name,email,picture&access_token=${encodeURIComponent(tokenData.access_token)}`
      );
      const u = await userRes.json();
      profile = {
        email: u.email || `fb_${u.id}@facebook.user`,
        name: u.name || "Facebook User",
        avatar: u.picture?.data?.url || "",
      };
    }

    if (!profile?.email) {
      return NextResponse.redirect(`${origin}/?error=oauth_failed`);
    }

    await ensureDb();
    const pool = getPool();
    const cleanEmail = profile.email.toLowerCase();
    let { rows } = await pool.query("SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1", [
      cleanEmail,
    ]);
    let user = rows[0];

    if (!user) {
      const id = "usr_" + crypto.randomBytes(6).toString("hex");
      const inserted = await pool.query(
        `INSERT INTO users (id, name, email, phone, role, provider, avatar)
         VALUES ($1, $2, $3, '', 'customer', $4, $5)
         RETURNING *`,
        [id, profile.name, cleanEmail, provider, profile.avatar || ""]
      );
      user = inserted.rows[0];
    }

    const token = signSessionToken({ userId: user.id, role: user.role });
    const res = NextResponse.redirect(`${origin}/trangchu`);
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 3600,
    });
    return res;
  } catch {
    return NextResponse.redirect(`${origin}/?error=oauth_error`);
  }
}
