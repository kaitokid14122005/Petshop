import { NextResponse } from "next/server";
import { ensureDb, getPool } from "../../../lib/db";
import { getSessionUser } from "../../../lib/auth";

function mapMessageRow(r) {
  return {
    id: Number(r.id),
    threadId: r.thread_id,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    productId: r.product_id || null,
    productName: r.product_name || "",
    senderRole: r.sender_role,
    senderName: r.sender_name,
    message: r.message,
    createdAt: r.created_at,
  };
}

export async function GET(req) {
  await ensureDb();
  const pool = getPool();
  const user = await getSessionUser();
  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope");
  const threadId = (searchParams.get("threadId") || "").trim();

  // Admin: list all threads or view a specific thread
  if (user?.role === "admin" && scope === "all") {
    const { rows } = await pool.query(`
      SELECT DISTINCT ON (thread_id)
        thread_id,
        customer_name,
        customer_phone,
        product_id,
        product_name,
        sender_role AS last_sender_role,
        message AS last_message,
        created_at AS last_at,
        (SELECT COUNT(*)::int FROM support_messages m2 WHERE m2.thread_id = support_messages.thread_id) AS message_count
      FROM support_messages
      ORDER BY thread_id, created_at DESC
    `);
    const threads = rows
      .map((r) => ({
        threadId: r.thread_id,
        customerName: r.customer_name,
        customerPhone: r.customer_phone,
        productId: r.product_id || null,
        productName: r.product_name || "",
        lastSenderRole: r.last_sender_role,
        lastMessage: r.last_message,
        lastAt: r.last_at,
        messageCount: Number(r.message_count),
      }))
      .sort((a, b) => new Date(b.lastAt) - new Date(a.lastAt));

    return NextResponse.json({ threads });
  }

  if (user?.role === "admin" && threadId) {
    const { rows } = await pool.query(
      "SELECT * FROM support_messages WHERE thread_id = $1 ORDER BY created_at ASC, id ASC",
      [threadId]
    );
    return NextResponse.json({ messages: rows.map(mapMessageRow) });
  }

  // Customer or guest: can only read their own thread
  const targetThread = user ? user.id : threadId;
  if (!targetThread || (!user && !targetThread.startsWith("guest_"))) {
    return NextResponse.json({ messages: [] });
  }

  const { rows } = await pool.query(
    "SELECT * FROM support_messages WHERE thread_id = $1 ORDER BY created_at ASC, id ASC",
    [targetThread]
  );
  return NextResponse.json({ messages: rows.map(mapMessageRow) });
}

export async function POST(req) {
  await ensureDb();
  const pool = getPool();
  const user = await getSessionUser();
  const body = await req.json();

  const text = (body.message || "").trim();
  if (!text) {
    return NextResponse.json({ error: "Vui lòng nhập nội dung tin nhắn." }, { status: 400 });
  }
  if (text.length > 1500) {
    return NextResponse.json({ error: "Tin nhắn tối đa 1500 ký tự." }, { status: 400 });
  }

  // Admin replying to a customer thread
  if (user?.role === "admin") {
    const targetThread = (body.threadId || "").trim();
    if (!targetThread) {
      return NextResponse.json({ error: "Thiếu mã hội thoại khách hàng." }, { status: 400 });
    }
    const existing = await pool.query(
      "SELECT customer_name, customer_phone, product_id, product_name FROM support_messages WHERE thread_id = $1 ORDER BY created_at DESC LIMIT 1",
      [targetThread]
    );
    const meta = existing.rows[0] || {};
    const { rows } = await pool.query(
      `INSERT INTO support_messages (
         thread_id, customer_name, customer_phone, product_id, product_name,
         sender_role, sender_name, message
       ) VALUES ($1,$2,$3,$4,$5,'admin',$6,$7)
       RETURNING *`,
      [
        targetThread,
        meta.customer_name || "Khách hàng",
        meta.customer_phone || "",
        meta.product_id || null,
        meta.product_name || "",
        user.name || "Admin PetShop",
        text,
      ]
    );
    return NextResponse.json({ success: true, message: mapMessageRow(rows[0]) }, { status: 201 });
  }

  // Customer or guest sending a consultation message
  const targetThread = user ? user.id : (body.threadId || "").trim();
  if (!targetThread || (!user && !targetThread.startsWith("guest_"))) {
    return NextResponse.json({ error: "Phiên tư vấn không hợp lệ." }, { status: 400 });
  }

  const customerName = (user?.name || body.customerName || "Khách vãng lai").trim().slice(0, 80);
  const customerPhone = (user?.phone || body.customerPhone || "").trim().slice(0, 20);
  const productId = body.productId || null;
  const productName = (body.productName || "").trim().slice(0, 140);

  const { rows } = await pool.query(
    `INSERT INTO support_messages (
       thread_id, customer_name, customer_phone, product_id, product_name,
       sender_role, sender_name, message
     ) VALUES ($1,$2,$3,$4,$5,'customer',$6,$7)
     RETURNING *`,
    [targetThread, customerName, customerPhone, productId, productName, customerName, text]
  );

  return NextResponse.json({ success: true, message: mapMessageRow(rows[0]) }, { status: 201 });
}
