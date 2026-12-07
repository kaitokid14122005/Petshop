import crypto from "crypto";
import { cookies } from "next/headers";
import { ensureDb, getPool, mapUserRow } from "./db";
import { computeCustomerTier } from "./tiers";

export const SESSION_COOKIE = "petshop_session";
const SECRET = process.env.AUTH_SECRET || "petshop-danang-hmac-secret-key-2026";

export function signSessionToken(payload) {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 7 * 24 * 3600 * 1000 })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(data).digest("base64url");
  return `${data}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || !token.includes(".")) return null;
  const [data, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", SECRET).update(data).digest("base64url");
  if (sig !== expected) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf-8"));
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const payload = verifySessionToken(token);
  if (!payload?.userId) return null;

  await ensureDb();
  const pool = getPool();
  const { rows } = await pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [
    payload.userId,
  ]);
  const user = mapUserRow(rows[0]);
  if (!user) return null;

  if (user.role === "customer") {
    const spentRes = await pool.query(
      `SELECT COALESCE(SUM(total), 0)::bigint AS total_spent
       FROM orders
       WHERE status <> 'CANCELLED'
         AND (
           user_id = $1
           OR ($2 <> '' AND LOWER(customer_email) = LOWER($2))
           OR ($3 <> '' AND customer_phone = $3)
         )`,
      [user.id, user.email || "", user.phone || ""]
    );
    const totalSpent = Number(spentRes.rows[0]?.total_spent || 0);
    user.totalSpent = totalSpent;
    user.tier = computeCustomerTier(totalSpent);
  }

  return user;
}
