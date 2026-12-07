import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool } from "../../../../lib/db";
import { getSessionUser } from "../../../../lib/auth";
import { calculateShippingFee } from "../../../../lib/shipping";

function checkOwnsOrder(existing, user) {
  return (
    existing.user_id === user.id ||
    (user.email && existing.customer_email?.toLowerCase() === user.email.toLowerCase()) ||
    (user.phone && existing.customer_phone === user.phone)
  );
}

export async function PATCH(req, { params }) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const { id } = await params;
  const body = await req.json();
  const isAdmin = user.role === "admin";
  const isShipper = user.role === "shipper";

  await ensureDb();
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const curRes = await client.query("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [id]);
    if (curRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Không tìm thấy đơn hàng." }, { status: 404 });
    }
    const existing = curRes.rows[0];

    // Case 0: Admin or Shipper updating delivery packing / driver assignment / live route location
    if (body.action === "delivery") {
      if (!isAdmin && !isShipper) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Chỉ Quản trị viên hoặc Tài xế mới được cập nhật giao hàng." },
          { status: 403 }
        );
      }
      if (existing.status === "CANCELLED") {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Không thể cập nhật giao hàng cho đơn đã hủy." },
          { status: 400 }
        );
      }

      const validStages = ["CONFIRMED", "PACKED", "PICKED_UP", "IN_TRANSIT", "DELIVERED"];
      const nextStage = validStages.includes(body.stage)
        ? body.stage
        : existing.delivery_stage || "CONFIRMED";

      const driverName = (body.driverName ?? existing.driver_name ?? (isShipper ? user.name : "")).trim();
      const driverPhone = (body.driverPhone ?? existing.driver_phone ?? (isShipper ? user.phone : "")).trim();
      const driverPlate = (body.driverPlate ?? existing.driver_plate ?? (isShipper ? "43C1-682.19" : "")).trim();
      const location = (body.location ?? existing.driver_location ?? "").trim();
      const note = (body.note || "").trim();

      let nextStatus = existing.status;
      if (nextStage === "PICKED_UP" || nextStage === "IN_TRANSIT") {
        nextStatus = "SHIPPING";
      } else if (nextStage === "DELIVERED") {
        nextStatus = "COMPLETED";
      }

      const SHOP_ORIGIN = "Kho PetShop 129 Mỹ Thị, Ngũ Hành Sơn, Đà Nẵng";
      const prevLocation = (existing.driver_location || "").trim();
      const fromLocation =
        (body.fromLocation || "").trim() || prevLocation || SHOP_ORIGIN;
      const toLocation =
        (body.toLocation || location || "").trim() ||
        (nextStage === "PACKED"
          ? SHOP_ORIGIN
          : nextStage === "DELIVERED"
          ? existing.customer_address
          : existing.customer_address);

      const prevLogs = Array.isArray(existing.tracking_logs) ? existing.tracking_logs : [];
      const newLog = {
        stage: nextStage,
        fromLocation,
        toLocation,
        location: toLocation,
        note,
        driverName,
        actor: user.name,
        at: new Date().toISOString(),
      };
      const updatedLogs = [newLog, ...prevLogs].slice(0, 25);

      const { rows } = await client.query(
        `UPDATE orders
         SET status = $1,
             delivery_stage = $2,
             driver_name = $3,
             driver_phone = $4,
             driver_plate = $5,
             driver_location = $6,
             tracking_logs = $7::jsonb,
             updated_at = NOW()
         WHERE id = $8
         RETURNING *`,
        [
          nextStatus,
          nextStage,
          driverName,
          driverPhone,
          driverPlate,
          toLocation,
          JSON.stringify(updatedLogs),
          id,
        ]
      );

      // Tạo thông báo vận chuyển "Từ đâu -> Đến đâu" gửi cho khách hàng
      const destination = existing.customer_address || "";
      let notifMessage = "";
      if (nextStage === "CONFIRMED") {
        notifMessage = `Đơn #${existing.code} đã được xác nhận tại ${SHOP_ORIGIN}, chuẩn bị giao tới ${destination}.`;
      } else if (nextStage === "PACKED") {
        notifMessage = `Đơn #${existing.code} đã đóng gói xong tại ${fromLocation}, sẵn sàng giao tới ${destination}.`;
      } else if (nextStage === "DELIVERED") {
        notifMessage = `Đơn #${existing.code} đã giao thành công từ ${fromLocation} → ${destination}.`;
      } else {
        notifMessage = `Đơn #${existing.code} đang vận chuyển từ ${fromLocation} → ${toLocation}${
          destination && toLocation !== destination ? ` (Đích: ${destination})` : ""
        }.`;
      }

      const notifId = "ntf_" + crypto.randomBytes(6).toString("hex");
      await client.query(
        `INSERT INTO order_notifications (
           id, user_id, customer_phone, order_id, order_code, stage,
           from_location, to_location, destination, message
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          notifId,
          existing.user_id || null,
          existing.customer_phone || "",
          existing.id,
          existing.code,
          nextStage,
          fromLocation,
          toLocation,
          destination,
          notifMessage,
        ]
      );

      await client.query("COMMIT");
      return NextResponse.json({ success: true, order: rows[0] });
    }

    // Case 0b: Admin adding daily Boarding Diary log for pet hotel orders
    if (body.action === "boarding_log") {
      if (!isAdmin) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Chỉ Quản trị viên mới được đăng nhật ký gửi bé." }, { status: 403 });
      }
      const note = String(body.note || "").trim().slice(0, 500);
      const mediaUrl = String(body.mediaUrl || "").trim();
      const mediaType = body.mediaType === "video" ? "video" : "image";
      if (!note && !mediaUrl) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Vui lòng nhập nội dung hoặc ảnh/video nhật ký." }, { status: 400 });
      }
      const prevLogs = Array.isArray(existing.boarding_logs) ? existing.boarding_logs : [];
      const entry = {
        id: "bd_" + crypto.randomBytes(4).toString("hex"),
        note,
        mediaUrl,
        mediaType,
        author: user.name || "Chuyên viên PetShop",
        at: new Date().toISOString(),
      };
      const nextLogs = [entry, ...prevLogs].slice(0, 50);
      await client.query(
        "UPDATE orders SET boarding_logs = $1::jsonb, updated_at = NOW() WHERE id = $2",
        [JSON.stringify(nextLogs), id]
      );
      await client.query("COMMIT");
      return NextResponse.json({ success: true, entry });
    }

    // Case 0c: Customer confirming VietQR bank transfer or Admin verifying payment
    if (body.action === "confirm_vietqr") {
      if (!isAdmin && !checkOwnsOrder(existing, user)) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Không có quyền xác nhận đơn này." }, { status: 403 });
      }
      await client.query(
        "UPDATE orders SET payment_confirmed_at = COALESCE(payment_confirmed_at, NOW()), updated_at = NOW() WHERE id = $1",
        [id]
      );
      await client.query("COMMIT");
      return NextResponse.json({ success: true });
    }

    // Case 0d: Customer submitting Return / Refund request on COMPLETED order
    if (body.action === "return_request") {
      if (!checkOwnsOrder(existing, user)) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Không có quyền yêu cầu đổi trả đơn này." }, { status: 403 });
      }
      if (existing.status !== "COMPLETED") {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Chỉ có thể gửi yêu cầu đổi trả / hoàn tiền cho đơn đã Hoàn thành." },
          { status: 400 }
        );
      }
      const reason = String(body.reason || "").trim().slice(0, 500);
      if (!reason) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Vui lòng nhập lý do đổi trả / hoàn tiền." }, { status: 400 });
      }
      const reqObj = {
        status: "PENDING",
        reason,
        createdAt: new Date().toISOString(),
      };
      await client.query(
        "UPDATE orders SET return_request = $1::jsonb, updated_at = NOW() WHERE id = $2",
        [JSON.stringify(reqObj), id]
      );
      await client.query("COMMIT");
      return NextResponse.json({ success: true, returnRequest: reqObj });
    }

    // Case 0e: Admin approving / rejecting Return & Refund request (auto-refunds to PetShop Pay wallet if approved)
    if (body.action === "resolve_return") {
      if (!isAdmin) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Chỉ Quản trị viên mới được duyệt đổi trả." }, { status: 403 });
      }
      const curReq = existing.return_request;
      if (!curReq || curReq.status !== "PENDING") {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Đơn này không có yêu cầu đổi trả đang chờ duyệt." }, { status: 400 });
      }
      const decision = body.decision === "APPROVED" ? "APPROVED" : "REJECTED";
      const adminNote = String(body.adminNote || "").trim().slice(0, 300);
      const updatedReq = {
        ...curReq,
        status: decision,
        adminNote,
        resolvedAt: new Date().toISOString(),
      };
      await client.query(
        "UPDATE orders SET return_request = $1::jsonb, updated_at = NOW() WHERE id = $2",
        [JSON.stringify(updatedReq), id]
      );
      if (decision === "APPROVED" && existing.user_id && Number(existing.total) > 0) {
        const refundAmt = Number(existing.total);
        const uRes = await client.query(
          "UPDATE users SET wallet_balance = wallet_balance + $1 WHERE id = $2 RETURNING wallet_balance",
          [refundAmt, existing.user_id]
        );
        if (uRes.rowCount > 0) {
          await client.query(
            `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, note)
             VALUES ($1, 'REFUND', $2, $3, $4)`,
            [
              existing.user_id,
              refundAmt,
              Number(uRes.rows[0].wallet_balance),
              `Hoàn tiền duyệt đổi trả đơn #${existing.code}`,
            ]
          );
        }
      }
      await client.query("COMMIT");
      return NextResponse.json({ success: true, returnRequest: updatedReq });
    }

    // Case 1: Customer modifying a PENDING order (shipping method / payment method / spa appointment)
    if (body.action === "update") {
      if (!isAdmin && !checkOwnsOrder(existing, user)) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Bạn không có quyền chỉnh sửa đơn hàng này." },
          { status: 403 }
        );
      }
      if (existing.status !== "PENDING") {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Chỉ có thể thay đổi đơn hàng khi đang ở trạng thái Chờ xác nhận." },
          { status: 400 }
        );
      }

      const validPay = ["COD", "VIETQR", "PETSHOP_PAY"];
      const newPaymentMethod = validPay.includes(body.paymentMethod)
        ? body.paymentMethod
        : existing.payment_method;

      const isServiceOnly = existing.order_type === "SERVICE";
      const subtotal = Number(existing.subtotal || 0);
      const discount = Number(existing.discount || 0);

      let newShippingMethod = existing.shipping_method || "FAST";
      let newShippingFee = Number(existing.shipping_fee || 0);

      if (!isServiceOnly && body.shippingMethod) {
        const calc = calculateShippingFee(body.shippingMethod, subtotal, user.tier || null);
        newShippingMethod = calc.method.key;
        newShippingFee = calc.fee;
      }

      const newTotal = Math.max(0, subtotal + newShippingFee - discount);

      // Reconcile PetShop Pay wallet difference atomically
      const oldPaid = existing.payment_method === "PETSHOP_PAY" ? Number(existing.total || 0) : 0;
      const newPaid = newPaymentMethod === "PETSHOP_PAY" ? newTotal : 0;
      const delta = newPaid - oldPaid;

      if (delta > 0) {
        if (!user.phoneVerified) {
          await client.query("ROLLBACK");
          return NextResponse.json(
            { error: "Vui lòng xác thực SĐT bảo mật trong Ví PetShop Pay trước khi chuyển sang thanh toán bằng ví." },
            { status: 403 }
          );
        }
        const wRes = await client.query(
          "SELECT wallet_balance FROM users WHERE id = $1 FOR UPDATE",
          [user.id]
        );
        const curBalance = Number(wRes.rows[0]?.wallet_balance || 0);
        if (curBalance < delta) {
          await client.query("ROLLBACK");
          return NextResponse.json(
            { error: "Số dư Ví PetShop Pay không đủ để thanh toán chênh lệch." },
            { status: 400 }
          );
        }
        const nextBalance = curBalance - delta;
        await client.query("UPDATE users SET wallet_balance = $1 WHERE id = $2", [nextBalance, user.id]);
        await client.query(
          `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, note)
           VALUES ($1, 'PAYMENT', $2, $3, $4)`,
          [user.id, delta, nextBalance, `Thanh toán / bù chênh lệch sửa đơn #${existing.code}`]
        );
      } else if (delta < 0 && existing.user_id) {
        const refundAmt = Math.abs(delta);
        const uRes = await client.query(
          "UPDATE users SET wallet_balance = wallet_balance + $1 WHERE id = $2 RETURNING wallet_balance",
          [refundAmt, existing.user_id]
        );
        if (uRes.rowCount > 0) {
          await client.query(
            `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, note)
             VALUES ($1, 'REFUND', $2, $3, $4)`,
            [
              existing.user_id,
              refundAmt,
              Number(uRes.rows[0].wallet_balance),
              `Hoàn tiền chênh lệch khi sửa đơn #${existing.code}`,
            ]
          );
        }
      }

      const newApptDate =
        existing.order_type !== "PRODUCT" && body.appointment?.date !== undefined
          ? String(body.appointment.date).trim()
          : existing.appointment_date || "";
      const newApptSlot =
        existing.order_type !== "PRODUCT" && body.appointment?.slot !== undefined
          ? String(body.appointment.slot).trim()
          : existing.appointment_slot || "";
      const newPetInfo =
        existing.order_type !== "PRODUCT" && body.appointment?.petInfo !== undefined
          ? String(body.appointment.petInfo).trim().slice(0, 200)
          : existing.pet_info || "";

      const { rows } = await client.query(
        `UPDATE orders
         SET shipping_method = $1,
             shipping_fee = $2,
             payment_method = $3,
             total = $4,
             appointment_date = $5,
             appointment_slot = $6,
             pet_info = $7,
             updated_at = NOW()
         WHERE id = $8
         RETURNING *`,
        [
          newShippingMethod,
          newShippingFee,
          newPaymentMethod,
          newTotal,
          newApptDate,
          newApptSlot,
          newPetInfo,
          id,
        ]
      );

      await client.query("COMMIT");
      return NextResponse.json({ success: true, order: rows[0] });
    }

    // Case 2: Status update / Check-in / Cancel with reason
    const checkIn = Boolean(body.checkIn);
    const status = checkIn ? "SHIPPING" : body.status;
    const validStatuses = ["PENDING", "SHIPPING", "COMPLETED", "CANCELLED"];
    if (!validStatuses.includes(status)) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Trạng thái không hợp lệ." }, { status: 400 });
    }

    if (!isAdmin && status !== "CANCELLED") {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Chỉ Quản trị viên mới được cập nhật trạng thái đơn." },
        { status: 403 }
      );
    }

    if (!isAdmin) {
      if (!checkOwnsOrder(existing, user)) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Bạn không có quyền thao tác trên đơn hàng này." },
          { status: 403 }
        );
      }
      if (existing.status !== "PENDING") {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Chỉ có thể hủy đơn hàng khi đang ở trạng thái Chờ xác nhận." },
          { status: 400 }
        );
      }
    }

    const cancelReason =
      status === "CANCELLED"
        ? String(body.cancelReason || existing.cancel_reason || "").trim().slice(0, 200)
        : existing.cancel_reason || "";

    // Restore product stock, voucher usage & refund PetShop Pay once when transitioning to CANCELLED
    if (status === "CANCELLED" && existing.status !== "CANCELLED") {
      const itemsRes = await client.query(
        `SELECT oi.product_id, oi.qty, p.product_group, p.sub_category
         FROM order_items oi
         LEFT JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id = $1 AND oi.product_id IS NOT NULL`,
        [id]
      );
      for (const it of itemsRes.rows) {
        if (it.product_group === "SERVICE") {
          const isBoardingItem = String(it.sub_category || "").includes("Khách sạn");
          const soldDecrement = isBoardingItem ? 1 : Number(it.qty);
          await client.query(
            "UPDATE products SET sold = GREATEST(0, sold - $1) WHERE id = $2",
            [soldDecrement, it.product_id]
          );
        } else {
          await client.query(
            "UPDATE products SET stock = stock + $1, sold = GREATEST(0, sold - $1) WHERE id = $2",
            [Number(it.qty), it.product_id]
          );
        }
      }
      if (existing.voucher_code) {
        await client.query(
          "UPDATE vouchers SET used_count = GREATEST(0, used_count - 1) WHERE UPPER(code) = UPPER($1)",
          [existing.voucher_code]
        );
      }
      if (existing.payment_method === "PETSHOP_PAY" && existing.user_id && Number(existing.total) > 0) {
        const uRes = await client.query(
          "UPDATE users SET wallet_balance = wallet_balance + $1 WHERE id = $2 RETURNING wallet_balance",
          [Number(existing.total), existing.user_id]
        );
        if (uRes.rowCount > 0) {
          await client.query(
            `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, note)
             VALUES ($1, 'REFUND', $2, $3, $4)`,
            [
              existing.user_id,
              Number(existing.total),
              Number(uRes.rows[0].wallet_balance),
              `Hoàn tiền hủy đơn #${existing.code}`,
            ]
          );
        }
      }
    }

    const shouldStampCheckIn =
      checkIn || (isAdmin && existing.order_type !== "PRODUCT" && status === "SHIPPING");

    const { rows } = await client.query(
      `UPDATE orders
       SET status = $1,
           checked_in_at = CASE WHEN $2 THEN COALESCE(checked_in_at, NOW()) ELSE checked_in_at END,
           cancel_reason = $3,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [status, shouldStampCheckIn, cancelReason, id]
    );

    await client.query("COMMIT");
    return NextResponse.json({ success: true, order: rows[0] });
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json({ error: "Không thể cập nhật đơn hàng." }, { status: 500 });
  } finally {
    client.release();
  }
}
