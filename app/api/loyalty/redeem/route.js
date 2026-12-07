import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool } from "../../../../lib/db";
import { getSessionUser } from "../../../../lib/auth";

const REWARD_TIERS = {
  REWARD_15K: { points: 150, value: 15000, minOrder: 80000, prefix: "RW15K", title: "Voucher Đổi Điểm 15.000₫" },
  REWARD_40K: { points: 350, value: 40000, minOrder: 180000, prefix: "RW40K", title: "Voucher Đổi Điểm 40.000₫" },
  REWARD_90K: { points: 700, value: 90000, minOrder: 350000, prefix: "RW90K", title: "Voucher Đổi Điểm 90.000₫" },
};

export async function POST(req) {
  await ensureDb();
  const user = await getSessionUser();
  if (!user || user.role !== "customer") {
    return NextResponse.json({ error: "Chỉ tài khoản khách hàng mới được đổi điểm." }, { status: 403 });
  }

  const { rewardKey } = await req.json();
  const tier = REWARD_TIERS[rewardKey];
  if (!tier) {
    return NextResponse.json({ error: "Gói đổi điểm không hợp lệ." }, { status: 400 });
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const uRes = await client.query(
      "SELECT redeemed_points FROM users WHERE id = $1 FOR UPDATE",
      [user.id]
    );
    const curRedeemed = Number(uRes.rows[0]?.redeemed_points || 0);
    const earnedPoints = Math.floor(Number(user.totalSpent || 0) / 1000);
    const available = Math.max(0, earnedPoints - curRedeemed);

    if (available < tier.points) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: `Bạn hiện có ${available} điểm, cần ${tier.points} điểm để đổi ưu đãi này.` },
        { status: 400 }
      );
    }

    await client.query(
      "UPDATE users SET redeemed_points = redeemed_points + $1 WHERE id = $2",
      [tier.points, user.id]
    );

    const vcId = "vc_rw_" + crypto.randomBytes(5).toString("hex");
    const vcCode = `${tier.prefix}${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    await client.query(
      `INSERT INTO vouchers (id, code, title, description, discount_type, discount_value, max_discount, min_order, usage_limit, is_active)
       VALUES ($1, $2, $3, $4, 'FIXED', $5, NULL, $6, 1, TRUE)`,
      [
        vcId,
        vcCode,
        tier.title,
        `Đổi từ ${tier.points} điểm thành viên • Đơn tối thiểu ${tier.minOrder.toLocaleString("vi-VN")}₫`,
        tier.value,
        tier.minOrder,
      ]
    );

    await client.query(
      `INSERT INTO user_vouchers (user_id, voucher_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id, voucher_id) DO NOTHING`,
      [user.id, vcId]
    );

    await client.query("COMMIT");
    return NextResponse.json({
      success: true,
      code: vcCode,
      remainingPoints: available - tier.points,
    });
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json({ error: "Không thể đổi điểm lúc này." }, { status: 500 });
  } finally {
    client.release();
  }
}
