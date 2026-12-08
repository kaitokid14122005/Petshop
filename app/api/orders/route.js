import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool, calculateVoucherDiscount } from "../../../lib/db";
import { getSessionUser } from "../../../lib/auth";
import { calculateShippingFee } from "../../../lib/shipping";
import { notifyNewOrderToTelegram } from "../../../lib/telegram";

async function hydrateOrdersWithItems(pool, orderRows) {
  if (orderRows.length === 0) return [];
  const orderIds = orderRows.map((o) => o.id);
  const { rows: itemRows } = await pool.query(
    "SELECT * FROM order_items WHERE order_id = ANY($1::text[]) ORDER BY id ASC",
    [orderIds]
  );

  const byOrder = new Map();
  for (const it of itemRows) {
    if (!byOrder.has(it.order_id)) byOrder.set(it.order_id, []);
    byOrder.get(it.order_id).push({
      key: it.item_key,
      id: it.product_id,
      name: it.product_name,
      variant: it.variant,
      price: Number(it.price),
      qty: Number(it.qty),
    });
  }

  return orderRows.map((o) => ({
    id: o.id,
    code: o.code,
    userId: o.user_id,
    customer: {
      name: o.customer_name,
      phone: o.customer_phone,
      email: o.customer_email,
      address: o.customer_address,
      note: o.customer_note,
    },
    items: byOrder.get(o.id) || [],
    subtotal: Number(o.subtotal),
    shippingFee: Number(o.shipping_fee),
    shippingMethod: o.shipping_method || "FAST",
    orderType: o.order_type || "PRODUCT",
    appointment:
      o.appointment_date || o.appointment_slot || o.pet_info
        ? {
            date: o.appointment_date || "",
            slot: o.appointment_slot || "",
            petInfo: o.pet_info || "",
          }
        : null,
    checkedInAt: o.checked_in_at || null,
    cancelReason: o.cancel_reason || "",
    delivery: {
      stage: o.delivery_stage || "CONFIRMED",
      driverName: o.driver_name || "",
      driverPhone: o.driver_phone || "",
      driverPlate: o.driver_plate || "",
      location: o.driver_location || "",
      logs: Array.isArray(o.tracking_logs) ? o.tracking_logs : [],
    },
    boardingLogs: Array.isArray(o.boarding_logs) ? o.boarding_logs : [],
    returnRequest: o.return_request || null,
    paymentConfirmedAt: o.payment_confirmed_at || null,
    voucherCode: o.voucher_code || "",
    discount: Number(o.discount || 0),
    total: Number(o.total),
    paymentMethod: o.payment_method,
    status: o.status,
    createdAt: o.created_at,
    updatedAt: o.updated_at,
  }));
}

export async function GET(req) {
  await ensureDb();
  const pool = getPool();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để xem lịch sử đơn hàng." },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope");

  let orderRows = [];
  if (user.role === "admin" && scope === "all") {
    const res = await pool.query("SELECT * FROM orders ORDER BY created_at DESC");
    orderRows = res.rows;
  } else if ((user.role === "shipper" || user.role === "admin") && scope === "shipper") {
    const res = await pool.query(
      `SELECT * FROM orders
       WHERE order_type <> 'SERVICE'
         AND status <> 'CANCELLED'
       ORDER BY created_at DESC`
    );
    orderRows = res.rows;
  } else {
    const res = await pool.query(
      `SELECT * FROM orders
       WHERE user_id = $1
          OR ($2 <> '' AND LOWER(customer_email) = LOWER($2))
          OR ($3 <> '' AND customer_phone = $3)
       ORDER BY created_at DESC`,
      [user.id, user.email || "", user.phone || ""]
    );
    orderRows = res.rows;
  }

  const orders = await hydrateOrdersWithItems(pool, orderRows);
  return NextResponse.json({ orders });
}

export async function POST(req) {
  await ensureDb();
  const pool = getPool();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập tài khoản khách hàng để đặt hàng." },
      { status: 401 }
    );
  }
  if (user.role === "admin" || user.role === "shipper") {
    return NextResponse.json(
      { error: "Tài khoản Quản trị / Tài xế không thể đặt mua hàng." },
      { status: 403 }
    );
  }

  const { items, customer, paymentMethod, shippingMethod, voucherCode, appointment } = await req.json();
  if (!Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: "Giỏ hàng đang trống." }, { status: 400 });
  }
  if (!customer?.name?.trim() || !customer?.phone?.trim()) {
    return NextResponse.json(
      { error: "Vui lòng nhập đầy đủ Họ tên và Số điện thoại." },
      { status: 400 }
    );
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    let hasService = false;
    let hasSpaAppointmentService = false;
    let hasPhysical = false;
    let physicalSubtotal = 0;

    // Lock products in deterministic ID order to avoid deadlocks
    const sortedItems = [...items].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    for (const item of sortedItems) {
      const pRes = await client.query(
        "SELECT id, name, stock, product_group, sub_category FROM products WHERE id = $1 FOR UPDATE",
        [item.id]
      );
      if (pRes.rowCount > 0) {
        const prod = pRes.rows[0];
        if (prod.product_group === "SERVICE") {
          hasService = true;
          const isBoardingItem = String(prod.sub_category || "").includes("Khách sạn");
          if (!isBoardingItem) {
            hasSpaAppointmentService = true;
          }
          const soldIncrement = isBoardingItem ? 1 : Number(item.qty);
          await client.query(
            "UPDATE products SET sold = sold + $1 WHERE id = $2",
            [soldIncrement, item.id]
          );
        } else {
          hasPhysical = true;
          physicalSubtotal += Number(item.price) * Number(item.qty);
          if (prod.stock < item.qty) {
            await client.query("ROLLBACK");
            return NextResponse.json(
              { error: `Sản phẩm "${prod.name}" chỉ còn ${prod.stock} món trong kho.` },
              { status: 400 }
            );
          }
          await client.query(
            "UPDATE products SET stock = stock - $1, sold = sold + $1 WHERE id = $2",
            [Number(item.qty), item.id]
          );
        }
      } else {
        if (item.group === "SERVICE") {
          hasService = true;
        } else {
          hasPhysical = true;
          physicalSubtotal += Number(item.price) * Number(item.qty);
        }
      }
    }

    const orderType = hasService && hasPhysical ? "MIXED" : hasService ? "SERVICE" : "PRODUCT";
    const isServiceOnly = orderType === "SERVICE";

    if (hasPhysical && !customer?.address?.trim()) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Vui lòng nhập Địa chỉ nhận hàng cho sản phẩm giao tận nơi." },
        { status: 400 }
      );
    }
    if (hasService && (!appointment?.date?.trim() || !appointment?.slot?.trim())) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Vui lòng chọn Ngày hẹn và Khung giờ mang bé tới Shop." },
        { status: 400 }
      );
    }

    // Check Spa slot capacity (max 3 bookings per date + slot)
    if (hasSpaAppointmentService && appointment?.date?.trim() && appointment?.slot?.trim()) {
      const slotRes = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM orders
         WHERE appointment_date = $1
           AND appointment_slot = $2
           AND status <> 'CANCELLED'`,
        [appointment.date.trim(), appointment.slot.trim()]
      );
      if (Number(slotRes.rows[0]?.cnt || 0) >= 3) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          {
            error: `Khung giờ ${appointment.slot.trim()} ngày ${appointment.date.trim()} đã đủ 3 bé đặt lịch. Vui lòng chọn khung giờ khác!`,
          },
          { status: 400 }
        );
      }
    }

    const subtotal = items.reduce((s, it) => s + Number(it.price) * Number(it.qty), 0);
    const tier = user?.role === "customer" ? user.tier : null;
    const shipCalc = isServiceOnly
      ? { method: { key: "AT_SHOP" }, fee: 0 }
      : calculateShippingFee(shippingMethod, physicalSubtotal || subtotal, tier);
    const shippingFee = shipCalc.fee;
    const resolvedShippingMethod = shipCalc.method.key;
    const tierDiscount = tier?.discountPercent
      ? Math.round((subtotal * tier.discountPercent) / 100)
      : 0;

    let appliedCode = "";
    let voucherDiscount = 0;
    const cleanVoucher = (voucherCode || "").trim().toUpperCase();
    if (cleanVoucher) {
      const vRes = await client.query(
        "SELECT * FROM vouchers WHERE UPPER(code) = $1 FOR UPDATE",
        [cleanVoucher]
      );
      if (vRes.rowCount === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: `Mã giảm giá "${cleanVoucher}" không tồn tại.` }, { status: 400 });
      }
      const vRow = vRes.rows[0];
      const calc = calculateVoucherDiscount(vRow, subtotal, shippingFee);
      if (!calc.ok) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: calc.error }, { status: 400 });
      }
      appliedCode = vRow.code;
      voucherDiscount = calc.discount;
      await client.query("UPDATE vouchers SET used_count = used_count + 1 WHERE id = $1", [vRow.id]);
    }

    const discount = Math.min(subtotal + shippingFee, tierDiscount + voucherDiscount);
    const total = Math.max(0, subtotal + shippingFee - discount);

    const method = paymentMethod || "COD";
    if (method === "PETSHOP_PAY") {
      if (!user) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Vui lòng đăng nhập để thanh toán bằng Ví PetShop Pay." },
          { status: 401 }
        );
      }
      if (!user.phoneVerified) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Vui lòng xác thực SĐT bảo mật trong mục Ví PetShop Pay trước khi thanh toán." },
          { status: 403 }
        );
      }
      const wRes = await client.query(
        "SELECT wallet_balance FROM users WHERE id = $1 FOR UPDATE",
        [user.id]
      );
      const curBalance = Number(wRes.rows[0]?.wallet_balance || 0);
      if (curBalance < total) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Số dư Ví PetShop Pay không đủ. Vui lòng nạp thêm tiền để thanh toán." },
          { status: 400 }
        );
      }
      const newBalance = curBalance - total;
      await client.query("UPDATE users SET wallet_balance = $1 WHERE id = $2", [newBalance, user.id]);
      await client.query(
        `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, note)
         VALUES ($1, 'PAYMENT', $2, $3, $4)`,
        [user.id, total, newBalance, "Thanh toán đơn hàng PetShop Đà Nẵng"]
      );
    }

    const orderId = "ord_" + crypto.randomBytes(6).toString("hex");
    const orderCode = "PS" + Date.now().toString().slice(-6) + crypto.randomInt(10, 99);

    const resolvedAddress =
      (customer.address || "").trim() ||
      "Sử dụng dịch vụ tại PetShop Đà Nẵng (129 Mỹ Thị, Ngũ Hành Sơn)";

    const ordRes = await client.query(
      `INSERT INTO orders (
         id, code, user_id, customer_name, customer_phone, customer_email,
         customer_address, customer_note, subtotal, shipping_fee, shipping_method,
         order_type, appointment_date, appointment_slot, pet_info,
         voucher_code, discount, total, payment_method, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'PENDING')
       RETURNING *`,
      [
        orderId,
        orderCode,
        user?.id || null,
        customer.name.trim(),
        customer.phone.trim(),
        user?.email || customer.email || "",
        resolvedAddress,
        (customer.note || "").trim(),
        subtotal,
        shippingFee,
        resolvedShippingMethod,
        orderType,
        hasService ? (appointment?.date || "").trim() : "",
        hasService ? (appointment?.slot || "").trim() : "",
        hasService ? (appointment?.petInfo || "").trim().slice(0, 200) : "",
        appliedCode,
        discount,
        total,
        method,
      ]
    );

    for (const item of items) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, item_key, product_name, variant, price, qty)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          orderId,
          item.id || null,
          item.key || `${item.id}__${item.variant}`,
          item.name,
          item.variant || "Tiêu chuẩn",
          Number(item.price),
          Number(item.qty),
        ]
      );
    }

    await client.query("COMMIT");

    const [hydrated] = await hydrateOrdersWithItems(pool, ordRes.rows);
    void notifyNewOrderToTelegram(hydrated);
    return NextResponse.json({ success: true, order: hydrated }, { status: 201 });
  } catch (err) {
    await client.query("ROLLBACK");
    return NextResponse.json({ error: "Không thể tạo đơn hàng." }, { status: 500 });
  } finally {
    client.release();
  }
}
