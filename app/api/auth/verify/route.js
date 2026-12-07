import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool, mapUserRow } from "../../../../lib/db";
import { getSessionUser } from "../../../../lib/auth";

// ponytail: in-memory OTP store for single-instance demo; swap to Redis + SMS/SMTP in production
const otpStore = globalThis._petshopOtpStore || (globalThis._petshopOtpStore = new Map());

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const { type, action, code, faceCaptured } = await req.json();
  if (!["email", "phone", "face"].includes(type)) {
    return NextResponse.json({ error: "Loại xác thực không hợp lệ." }, { status: 400 });
  }

  await ensureDb();
  const pool = getPool();

  if (type === "face") {
    if (!faceCaptured) {
      return NextResponse.json(
        { error: "Chưa nhận diện được khuôn mặt từ camera." },
        { status: 400 }
      );
    }
    const { rows } = await pool.query(
      "UPDATE users SET face_verified = TRUE WHERE id = $1 RETURNING *",
      [user.id]
    );
    const updated = mapUserRow(rows[0]);
    if (user.tier) {
      updated.totalSpent = user.totalSpent;
      updated.tier = user.tier;
    }
    return NextResponse.json({
      success: true,
      message: "Đã xác thực khuôn mặt thành công.",
      user: updated,
    });
  }

  const target = type === "email" ? user.email : user.phone;
  if (!target) {
    return NextResponse.json(
      {
        error:
          type === "email"
            ? "Vui lòng cập nhật Email trước khi xác thực."
            : "Vui lòng cập nhật Số điện thoại trước khi xác thực.",
      },
      { status: 400 }
    );
  }

  const key = `${user.id}:${type}`;

  if (action === "send") {
    const otp = String(crypto.randomInt(100000, 999999));
    otpStore.set(key, { otp, target, expiresAt: Date.now() + 5 * 60 * 1000 });
    return NextResponse.json({
      success: true,
      message: `Mã OTP xác thực đã gửi tới ${target}.`,
      demoOtp: otp,
    });
  }

  if (action === "confirm") {
    const record = otpStore.get(key);
    if (!record || record.target !== target || Date.now() > record.expiresAt) {
      return NextResponse.json(
        { error: "Mã OTP đã hết hạn hoặc chưa được gửi. Vui lòng gửi lại mã." },
        { status: 400 }
      );
    }
    if (String(code || "").trim() !== record.otp) {
      return NextResponse.json({ error: "Mã OTP không chính xác." }, { status: 400 });
    }

    otpStore.delete(key);
    const col = type === "email" ? "email_verified" : "phone_verified";
    const { rows } = await pool.query(
      `UPDATE users SET ${col} = TRUE WHERE id = $1 RETURNING *`,
      [user.id]
    );
    const updated = mapUserRow(rows[0]);
    if (user.tier) {
      updated.totalSpent = user.totalSpent;
      updated.tier = user.tier;
    }
    return NextResponse.json({
      success: true,
      message:
        type === "email"
          ? "Xác thực Email bảo mật thành công!"
          : "Xác thực Số điện thoại bảo mật thành công!",
      user: updated,
    });
  }

  return NextResponse.json({ error: "Hành động không hợp lệ." }, { status: 400 });
}
