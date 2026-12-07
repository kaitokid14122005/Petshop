import { NextResponse } from "next/server";
import { ensureDb, getPool } from "../../../lib/db";
import { getSessionUser } from "../../../lib/auth";

function mapNotifRow(row) {
  return {
    id: row.id,
    orderId: row.order_id,
    orderCode: row.order_code,
    stage: row.stage,
    fromLocation: row.from_location,
    toLocation: row.to_location,
    destination: row.destination,
    message: row.message,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

export async function GET() {
  await ensureDb();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ notifications: [], unreadCount: 0 });
  }

  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM order_notifications
     WHERE user_id = $1
        OR ($2 <> '' AND customer_phone = $2)
     ORDER BY created_at DESC
     LIMIT 30`,
    [user.id, user.phone || ""]
  );

  const notifications = rows.map(mapNotifRow);
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return NextResponse.json({ notifications, unreadCount });
}

export async function PATCH(req) {
  await ensureDb();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const body = await req.json();
  const pool = getPool();

  if (body.markAll) {
    await pool.query(
      `UPDATE order_notifications
       SET is_read = TRUE
       WHERE user_id = $1 OR ($2 <> '' AND customer_phone = $2)`,
      [user.id, user.phone || ""]
    );
    return NextResponse.json({ success: true });
  }

  if (body.id) {
    await pool.query(
      `UPDATE order_notifications
       SET is_read = TRUE
       WHERE id = $1
         AND (user_id = $2 OR ($3 <> '' AND customer_phone = $3))`,
      [body.id, user.id, user.phone || ""]
    );
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Thiếu thông tin cập nhật." }, { status: 400 });
}
