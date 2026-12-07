import { NextResponse } from "next/server";
import { ensureDb, getPool } from "../../../lib/db";
import { getSessionUser } from "../../../lib/auth";
import { computeCustomerTier } from "../../../lib/tiers";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới được xem danh sách khách hàng." },
      { status: 403 }
    );
  }

  await ensureDb();
  const pool = getPool();
  const { rows } = await pool.query(`
    SELECT
      u.id,
      u.name,
      u.email,
      u.phone,
      u.provider,
      u.created_at,
      COUNT(o.id) FILTER (WHERE o.status <> 'CANCELLED')::int AS order_count,
      COALESCE(SUM(o.total) FILTER (WHERE o.status <> 'CANCELLED'), 0)::bigint AS total_spent
    FROM users u
    LEFT JOIN orders o
      ON o.user_id = u.id
      OR (u.email IS NOT NULL AND u.email <> '' AND LOWER(o.customer_email) = LOWER(u.email))
      OR (u.phone <> '' AND o.customer_phone = u.phone)
    WHERE u.role = 'customer'
    GROUP BY u.id
    ORDER BY total_spent DESC, u.created_at DESC
  `);

  const customers = rows.map((r) => {
    const totalSpent = Number(r.total_spent || 0);
    return {
      id: r.id,
      name: r.name,
      email: r.email || "",
      phone: r.phone || "",
      provider: r.provider,
      createdAt: r.created_at,
      orderCount: Number(r.order_count || 0),
      totalSpent,
      tier: computeCustomerTier(totalSpent),
    };
  });

  return NextResponse.json({ customers });
}
