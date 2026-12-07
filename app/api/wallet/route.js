import { NextResponse } from "next/server";
import { ensureDb, getPool } from "../../../lib/db";
import { getSessionUser } from "../../../lib/auth";

function mapTx(r) {
  return {
    id: Number(r.id),
    type: r.type,
    amount: Number(r.amount),
    balanceAfter: Number(r.balance_after),
    note: r.note || "",
    createdAt: r.created_at,
  };
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  if (user.role === "admin") {
    return NextResponse.json({ error: "Ví PetShop Pay chỉ dành cho Khách hàng." }, { status: 403 });
  }

  await ensureDb();
  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT * FROM wallet_transactions WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 30",
    [user.id]
  );

  return NextResponse.json({
    balance: user.walletBalance || 0,
    security: {
      emailVerified: Boolean(user.emailVerified),
      phoneVerified: Boolean(user.phoneVerified),
      faceVerified: Boolean(user.faceVerified),
    },
    transactions: rows.map(mapTx),
  });
}

export async function POST(req) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  if (user.role === "admin") {
    return NextResponse.json({ error: "Tài khoản Quản trị viên không sử dụng ví mua hàng." }, { status: 403 });
  }

  const { amount, faceScanned } = await req.json();
  const topupAmount = Math.round(Number(amount || 0));
  if (!Number.isFinite(topupAmount) || topupAmount < 10000 || topupAmount > 50000000) {
    return NextResponse.json(
      { error: "Số tiền nạp phải từ 10.000₫ đến 50.000.000₫." },
      { status: 400 }
    );
  }
  if (!user.phoneVerified) {
    return NextResponse.json(
      { error: "Vui lòng xác thực Số điện thoại bảo mật trước khi nạp tiền vào Ví PetShop Pay." },
      { status: 403 }
    );
  }
  if (!faceScanned) {
    return NextResponse.json(
      { error: "Vui lòng quét khuôn mặt để xác nhận giao dịch nạp tiền." },
      { status: 400 }
    );
  }

  await ensureDb();
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const uRes = await client.query(
      `UPDATE users
       SET wallet_balance = wallet_balance + $1, face_verified = TRUE
       WHERE id = $2
       RETURNING wallet_balance`,
      [topupAmount, user.id]
    );
    const newBalance = Number(uRes.rows[0].wallet_balance);

    const txRes = await client.query(
      `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, note)
       VALUES ($1, 'TOPUP', $2, $3, $4)
       RETURNING *`,
      [user.id, topupAmount, newBalance, "Nạp tiền vào Ví PetShop Pay (Xác thực khuôn mặt + SĐT)"]
    );
    await client.query("COMMIT");

    return NextResponse.json(
      {
        success: true,
        balance: newBalance,
        transaction: mapTx(txRes.rows[0]),
      },
      { status: 201 }
    );
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json({ error: "Không thể nạp tiền vào ví." }, { status: 500 });
  } finally {
    client.release();
  }
}
