import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool, hashPassword, mapUserRow } from "../../../../lib/db";
import { signSessionToken, SESSION_COOKIE } from "../../../../lib/auth";

export async function POST(req) {
  try {
    const { name, email, phone, password, referralCode } = await req.json();
    const cleanName = (name || "").trim();
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPhone = (phone || "").replace(/\s+/g, "").trim();
    const cleanRef = (referralCode || "").trim().toUpperCase();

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

    let referrer = null;
    let grantReferralReward = false;
    if (cleanRef) {
      const refRes = await pool.query(
        `SELECT id, name, wallet_balance FROM users
         WHERE UPPER(referral_code) = $1
            OR ($2 <> '' AND phone = $2)
            OR ($3 <> '' AND LOWER(email) = $3)
         LIMIT 1`,
        [cleanRef, cleanRef, cleanRef.toLowerCase()]
      );
      if (refRes.rowCount === 0) {
        return NextResponse.json(
          { error: `Mã giới thiệu "${cleanRef}" không tồn tại.` },
          { status: 400 }
        );
      }
      referrer = refRes.rows[0];
      const cntRes = await pool.query(
        "SELECT COUNT(*)::int AS cnt FROM users WHERE referred_by = $1",
        [referrer.id]
      );
      // Giới hạn tối đa 10 lượt nhận thưởng giới thiệu cho mỗi tài khoản để chống lạm dụng
      grantReferralReward = Number(cntRes.rows[0]?.cnt || 0) < 10;
    }

    const id = "usr_" + crypto.randomBytes(6).toString("hex");
    let newReferralCode = "PET" + crypto.randomBytes(3).toString("hex").toUpperCase();
    for (let attempt = 0; attempt < 5; attempt++) {
      const dup = await pool.query(
        "SELECT 1 FROM users WHERE referral_code = $1 LIMIT 1",
        [newReferralCode]
      );
      if (dup.rowCount === 0) break;
      newReferralCode = "PET" + crypto.randomBytes(3).toString("hex").toUpperCase();
    }
    const welcomeBonus = referrer && grantReferralReward ? 20000 : 0;

    const { rows } = await pool.query(
      `INSERT INTO users (id, name, email, phone, role, provider, password_hash, referral_code, referred_by, wallet_balance)
       VALUES ($1, $2, $3, $4, 'customer', 'credentials', $5, $6, $7, $8)
       RETURNING *`,
      [
        id,
        cleanName,
        cleanEmail || null,
        cleanPhone,
        hashPassword(password),
        newReferralCode,
        referrer ? referrer.id : "",
        welcomeBonus,
      ]
    );

    if (referrer && grantReferralReward) {
      await pool.query(
        `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, note)
         VALUES ($1, 'TOPUP', $2, $3, $4)`,
        [
          id,
          welcomeBonus,
          welcomeBonus,
          `Thưởng chào mừng nhập mã giới thiệu từ ${referrer.name}`,
        ]
      );
      const refBalance = Number(referrer.wallet_balance || 0) + 20000;
      await pool.query("UPDATE users SET wallet_balance = $1 WHERE id = $2", [
        refBalance,
        referrer.id,
      ]);
      await pool.query(
        `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, note)
         VALUES ($1, 'TOPUP', $2, $3, $4)`,
        [
          referrer.id,
          20000,
          refBalance,
          `Thưởng giới thiệu thành viên mới (${cleanName})`,
        ]
      );
    }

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
