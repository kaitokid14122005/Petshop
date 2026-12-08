function formatVnd(amount) {
  return Number(amount || 0).toLocaleString("vi-VN") + " ₫";
}

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Gửi thông báo đơn hàng mới từ Web PetShop về nhóm/tài khoản Telegram của chủ shop.
 * Không làm gián đoạn quá trình đặt hàng nếu chưa cấu hình Token hoặc mất mạng.
 */
export async function notifyNewOrderToTelegram(order) {
  const token = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || "").trim();
  if (!token || !chatId || !order) return;

  const itemsText = (order.items || [])
    .map((it) => `  • ${escapeHtml(it.name)} (<code>${escapeHtml(it.id)}</code>) × <b>${it.qty}</b>`)
    .join("\n");

  const lines = [
    `🛒 <b>ĐƠN HÀNG MỚI TỪ WEB PETSHOP</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `🧾 Mã đơn: <b><code>${escapeHtml(order.code)}</code></b>`,
    `👤 Khách: <b>${escapeHtml(order.customer?.name)}</b> | 📞 <code>${escapeHtml(order.customer?.phone)}</code>`,
    `📍 Địa chỉ: ${escapeHtml(order.customer?.address)}`,
    itemsText ? `📦 Sản phẩm:\n${itemsText}` : "",
    `💵 Tổng thanh toán: <b>${formatVnd(order.total)}</b> (${escapeHtml(order.paymentMethod)})`,
    order.customer?.note ? `📝 Ghi chú: <i>${escapeHtml(order.customer.note)}</i>` : "",
  ].filter(Boolean);

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: "🚚 Đang giao", callback_data: `status:${order.code}:shipping` },
        { text: "✅ Hoàn thành", callback_data: `status:${order.code}:done` },
        { text: "❌ Hủy đơn", callback_data: `status:${order.code}:cancel` },
      ],
    ],
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: lines.join("\n"),
        parse_mode: "HTML",
        reply_markup: replyMarkup,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
  } catch {
    // Bỏ qua lỗi mạng Telegram để không ảnh hưởng khách đặt hàng trên Web
  }
}
