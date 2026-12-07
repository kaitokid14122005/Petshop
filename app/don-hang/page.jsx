"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import ShopHeader from "../../components/ShopHeader";
import { useCart } from "../../context/CartContext";
import { formatVnd } from "../../data/products";
import { CUSTOMER_TIERS } from "../../lib/tiers";
import { SHIPPING_METHODS, calculateShippingFee, getShippingMethod } from "../../lib/shipping";
import { DELIVERY_STAGES, getDeliveryStageIndex, getDeliveryStageMeta } from "../../lib/delivery";

const CANCEL_REASONS = [
  "Muốn thay đổi hình thức giao hàng",
  "Đặt nhầm sản phẩm / phân loại",
  "Muốn thay đổi lịch hẹn Spa",
  "Tìm thấy giá tốt hơn / Đổi ý không mua nữa",
  "Lý do khác",
];

const APPOINTMENT_SLOTS = ["08:30", "10:00", "11:30", "14:00", "15:30", "17:00", "18:30"];

const STATUS_META = {
  PENDING: { label: "Chờ xác nhận", bg: "#fef3c7", color: "#b45309" },
  SHIPPING: { label: "Đang giao hàng", bg: "#dbeafe", color: "#1d4ed8" },
  COMPLETED: { label: "Hoàn thành", bg: "#dcfce7", color: "#15803d" },
  CANCELLED: { label: "Đã hủy", bg: "#fee2e2", color: "#b91c1c" },
};

export default function OrderHistoryPage() {
  const { user, products, addToCart, setIsCartOpen, refreshUser, refreshProducts, showNotice } = useCart();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);
  const [cancelModalOrder, setCancelModalOrder] = useState(null);
  const [selectedCancelReason, setSelectedCancelReason] = useState(CANCEL_REASONS[0]);
  const [customCancelReason, setCustomCancelReason] = useState("");
  const [returnModalOrder, setReturnModalOrder] = useState(null);
  const [returnReason, setReturnReason] = useState("");
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const [editModalOrder, setEditModalOrder] = useState(null);
  const [editShippingMethod, setEditShippingMethod] = useState("FAST");
  const [editPaymentMethod, setEditPaymentMethod] = useState("COD");
  const [editAppointment, setEditAppointment] = useState({ date: "", slot: "10:00", petInfo: "" });
  const [savingEdit, setSavingEdit] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!user || user.role === "admin") {
      setOrders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/orders", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const openCancelModal = (ord) => {
    setCancelModalOrder(ord);
    setSelectedCancelReason(CANCEL_REASONS[0]);
    setCustomCancelReason("");
  };

  const handleReorder = (ord) => {
    let added = 0;
    for (const it of ord.items || []) {
      const catalogProd = products?.find((p) => p.id === it.id);
      const prodObj = catalogProd || {
        id: it.id || it.key,
        name: it.name,
        price: it.price,
        image: "/asset/images/anhthucan.png",
        group: "DOG",
      };
      if (addToCart(prodObj, it.variant, it.qty)) added++;
    }
    if (added > 0) {
      setIsCartOpen(true);
    }
  };

  const handleConfirmVietQr = async (ord) => {
    try {
      const res = await fetch(`/api/orders/${ord.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm_vietqr" }),
      });
      if (res.ok) {
        showNotice(`Đã gửi xác nhận chuyển khoản cho đơn #${ord.code}!`);
        loadOrders();
      }
    } catch {
      showNotice("Không thể kết nối máy chủ.");
    }
  };

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    if (!returnModalOrder || !returnReason.trim()) return;
    setSubmittingReturn(true);
    try {
      const res = await fetch(`/api/orders/${returnModalOrder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "return_request", reason: returnReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Không thể gửi yêu cầu đổi trả.");
        return;
      }
      showNotice(`Đã gửi yêu cầu đổi trả cho đơn #${returnModalOrder.code}!`);
      setReturnModalOrder(null);
      setReturnReason("");
      loadOrders();
    } catch {
      showNotice("Không thể kết nối máy chủ.");
    } finally {
      setSubmittingReturn(false);
    }
  };

  const handlePrintInvoice = (ord) => {
    const win = window.open("", "_blank", "width=760,height=840");
    if (!win) return;
    const rowsHtml = (ord.items || [])
      .map(
        (it, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${it.name}</strong><br/><small>${it.variant || ""}</small></td>
          <td style="text-align:center">${it.qty}</td>
          <td style="text-align:right">${formatVnd(it.price)}</td>
          <td style="text-align:right">${formatVnd(it.price * it.qty)}</td>
        </tr>`
      )
      .join("");
    win.document.write(`<!doctype html>
      <html lang="vi">
      <head>
        <meta charset="utf-8"/>
        <title>Hóa đơn #${ord.code} - PetShop Đà Nẵng</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 28px; color: #111827; }
          .head { display: flex; justify-content: space-between; border-bottom: 2px solid #ff8c00; padding-bottom: 14px; margin-bottom: 18px; }
          h1 { margin: 0; color: #ea580c; font-size: 22px; }
          table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13.5px; }
          th, td { border: 1px solid #e5e7eb; padding: 9px 10px; }
          th { background: #fff7ed; text-align: left; }
          .sum { text-align: right; font-size: 14px; line-height: 1.8; }
          .total { font-size: 18px; color: #ea580c; font-weight: bold; }
          @media print { .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="head">
          <div>
            <h1>PETSHOP ĐÀ NẴNG</h1>
            <div>129 Mỹ Thị, Khuê Mỹ, Ngũ Hành Sơn, Đà Nẵng</div>
            <div>Hotline: 0961 218 015</div>
          </div>
          <div style="text-align:right">
            <strong>HÓA ĐƠN BÁN HÀNG</strong><br/>
            Mã đơn: <strong>#${ord.code}</strong><br/>
            Ngày đặt: ${new Date(ord.createdAt).toLocaleString("vi-VN")}
          </div>
        </div>
        <div>
          <strong>Khách hàng:</strong> ${ord.customer?.name || ""} — ${ord.customer?.phone || ""}<br/>
          <strong>Địa chỉ:</strong> ${ord.customer?.address || ""}<br/>
          <strong>Thanh toán:</strong> ${ord.paymentMethod}
        </div>
        <table>
          <thead>
            <tr><th>#</th><th>Sản phẩm / Dịch vụ</th><th style="text-align:center">SL</th><th style="text-align:right">Đơn giá</th><th style="text-align:right">Thành tiền</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="sum">
          <div>Tạm tính: ${formatVnd(ord.subtotal)}</div>
          <div>Phí vận chuyển: ${ord.shippingFee === 0 ? "Miễn phí" : formatVnd(ord.shippingFee)}</div>
          ${ord.discount > 0 ? `<div>Giảm giá: -${formatVnd(ord.discount)}</div>` : ""}
          <div class="total">TỔNG THANH TOÁN: ${formatVnd(ord.total)}</div>
        </div>
        <div class="no-print" style="margin-top:20px;text-align:right">
          <button onclick="window.print()" style="background:#ff8c00;color:#fff;border:none;padding:10px 18px;border-radius:8px;font-weight:bold;cursor:pointer">In / Lưu PDF</button>
        </div>
      </body></html>`);
    win.document.close();
  };

  const refillItems = (() => {
    const map = new Map();
    for (const ord of orders) {
      if (ord.status === "CANCELLED") continue;
      for (const it of ord.items || []) {
        if (/hạt|pate|súp|cát|thức ăn|thịt/i.test(it.name || "") && !map.has(it.id || it.name)) {
          const daysAgo = Math.max(
            0,
            Math.floor((Date.now() - new Date(ord.createdAt).getTime()) / (24 * 3600 * 1000))
          );
          map.set(it.id || it.name, { item: it, daysAgo, cycleDays: 30 });
        }
      }
    }
    return Array.from(map.values()).slice(0, 3);
  })();

  const handleConfirmCancelOrder = async (e) => {
    e.preventDefault();
    if (!cancelModalOrder || cancellingId) return;
    const reason =
      selectedCancelReason === "Lý do khác"
        ? customCancelReason.trim() || "Khách hàng đổi ý"
        : selectedCancelReason;
    setCancellingId(cancelModalOrder.id);
    try {
      const res = await fetch(`/api/orders/${cancelModalOrder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CANCELLED", cancelReason: reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Không thể hủy đơn hàng.");
        return;
      }
      showNotice("Đã hủy đơn hàng thành công.");
      setCancelModalOrder(null);
      loadOrders();
      refreshProducts();
      refreshUser();
    } finally {
      setCancellingId(null);
    }
  };

  const openEditModal = (ord) => {
    setEditModalOrder(ord);
    setEditShippingMethod(ord.shippingMethod === "AT_SHOP" ? "FAST" : ord.shippingMethod || "FAST");
    setEditPaymentMethod(ord.paymentMethod || "COD");
    setEditAppointment({
      date: ord.appointment?.date || "",
      slot: ord.appointment?.slot || "10:00",
      petInfo: ord.appointment?.petInfo || "",
    });
  };

  const handleSaveOrderEdit = async (e) => {
    e.preventDefault();
    if (!editModalOrder || savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/orders/${editModalOrder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          shippingMethod: editModalOrder.orderType === "SERVICE" ? "AT_SHOP" : editShippingMethod,
          paymentMethod: editPaymentMethod,
          appointment: editModalOrder.appointment ? editAppointment : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Không thể cập nhật đơn hàng.");
        return;
      }
      showNotice(`Đã cập nhật đơn #${editModalOrder.code} thành công!`);
      setEditModalOrder(null);
      loadOrders();
      refreshUser();
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="petshop-home-page">
      <ShopHeader activePage="orders" />

      <section className="ps-shop-banner">
        <div className="ps-container ps-shop-banner-inner">
          <div>
            <div className="ps-breadcrumb">
              <Link href="/trangchu">Trang chủ</Link>
              <span>/</span>
              <span>Đơn hàng của bạn</span>
            </div>
            <h1>Lịch Sử Đơn Hàng</h1>
            <p>
              {user?.role === "admin"
                ? "Tài khoản Quản trị viên vui lòng theo dõi và duyệt toàn bộ đơn hàng tại trang Quản trị."
                : user
                ? `Đang hiển thị đơn hàng của tài khoản ${user.name} (${user.email || user.phone}).`
                : "Vui lòng đăng nhập tài khoản khách hàng để xem lịch sử đơn hàng của bạn."}
            </p>
          </div>
        </div>
      </section>

      <div className="ps-container" style={{ padding: "32px 20px 64px", fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}>
        {!user ? (
          <div className="ps-no-results">
            <h3>Vui lòng đăng nhập</h3>
            <p>Đăng nhập để xem lịch sử và trạng thái đơn hàng của riêng bạn.</p>
            <Link href="/" className="ps-primary-cta">
              Đi tới trang Đăng nhập
            </Link>
          </div>
        ) : user.role === "admin" ? (
          <div className="ps-no-results">
            <h3>Khu vực đơn mua dành cho Khách hàng</h3>
            <p>Quản trị viên quản lý toàn bộ đơn hàng hệ thống tại Trung tâm Quản trị.</p>
            <Link href="/admin" className="ps-primary-cta">
              <i className="fa-solid fa-sliders" /> Đi tới trang Quản trị
            </Link>
          </div>
        ) : loading ? (
          <div className="ps-no-results">Đang tải danh sách đơn hàng...</div>
        ) : (
          <>
            {/* Customer Membership Tier Card & 4-Level Breakdown */}
            {user?.tier && (
              <div
                style={{
                  background: "#ffffff",
                  border: `1.5px solid ${user.tier.border}`,
                  borderRadius: 16,
                  padding: 20,
                  marginBottom: 24,
                  boxShadow: "0 6px 20px rgba(0,0,0,0.04)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 14,
                        background: user.tier.bg,
                        color: user.tier.color,
                        display: "grid",
                        placeItems: "center",
                        fontSize: 22,
                        border: `1px solid ${user.tier.border}`,
                      }}
                    >
                      <i className={user.tier.icon} />
                    </div>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "#6b7280", textTransform: "uppercase" }}>
                        Cấp bậc thành viên hiện tại
                      </div>
                      <div style={{ fontSize: 20, fontWeight: 800, color: user.tier.color }}>
                        {user.tier.name}
                        {user.tier.discountPercent > 0 && (
                          <span style={{ marginLeft: 8, fontSize: 13, padding: "2px 9px", borderRadius: 999, background: user.tier.bg }}>
                            Giảm {user.tier.discountPercent}% mọi đơn
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 12, color: "#6b7280" }}>Tổng chi tiêu tích lũy</div>
                    <strong style={{ fontSize: 20, color: "#ea580c" }}>{formatVnd(user.tier.totalSpent)}</strong>
                  </div>
                </div>

                {/* Progress bar to next tier */}
                <div style={{ marginTop: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "#4b5563", marginBottom: 6 }}>
                    <span>
                      {user.tier.nextTier
                        ? `Mua thêm ${formatVnd(user.tier.remainingToNext)} để lên ${user.tier.nextTier.name} (giảm ${user.tier.nextTier.discountPercent}%)`
                        : "Chúc mừng! Bạn đang ở cấp bậc cao nhất của PetShop Đà Nẵng."}
                    </span>
                    <strong>{user.tier.progressPercent}%</strong>
                  </div>
                  <div style={{ height: 8, background: "#f3f4f6", borderRadius: 999, overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${user.tier.progressPercent}%`,
                        height: "100%",
                        background: "linear-gradient(90deg, #ff8c00, #ea580c)",
                        borderRadius: 999,
                      }}
                    />
                  </div>
                </div>

                {/* 4 Tiers Overview */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10, marginTop: 16 }}>
                  {CUSTOMER_TIERS.map((t) => {
                    const isCurrent = t.key === user.tier.key;
                    return (
                      <div
                        key={t.key}
                        style={{
                          padding: 12,
                          borderRadius: 12,
                          background: isCurrent ? t.bg : "#f9fafb",
                          border: isCurrent ? `1.5px solid ${t.border}` : "1px solid #e5e7eb",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                          <strong style={{ color: t.color, fontSize: 13.5 }}>
                            <i className={t.icon} style={{ marginRight: 6 }} />
                            {t.shortName}
                          </strong>
                          <span style={{ fontSize: 11.5, fontWeight: 700, color: "#4b5563" }}>
                            {t.minSpent === 0 ? "Từ 0₫" : `≥ ${formatVnd(t.minSpent)}`}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: "#374151", lineHeight: 1.45 }}>
                          {t.discountPercent > 0 ? `• Giảm ${t.discountPercent}% mọi đơn` : "• Tích lũy lên hạng"}
                          <br />
                          {t.freeShip ? "• Freeship mọi đơn" : "• Freeship đơn ≥ 300K"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {orders.length === 0 ? (
              <div className="ps-no-results">
                <img src="/asset/images/anhconcho.png" alt="No orders" style={{ width: 120 }} />
                <h3>Chưa có đơn hàng nào</h3>
                <p>Bạn hãy ghé Cửa hàng chọn món ngon cho bé cưng nhé!</p>
                <Link href="/cua-hang" className="ps-primary-cta">
                  <i className="fa-solid fa-store" /> Mua sắm ngay
                </Link>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                {refillItems.length > 0 && (
                  <div
                    style={{
                      background: "#fff7ed",
                      border: "1px solid #fdba74",
                      borderRadius: 16,
                      padding: "14px 18px",
                    }}
                  >
                    <div style={{ fontWeight: 800, color: "#9a3412", fontSize: 14.5, marginBottom: 8 }}>
                      <i className="fa-solid fa-clock-rotate-left" style={{ marginRight: 6 }} />
                      Nhắc mua định kỳ (Chu kỳ 30 ngày cho thức ăn &amp; cát vệ sinh)
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {refillItems.map(({ item, daysAgo, cycleDays }, idx) => {
                        const remain = Math.max(0, cycleDays - daysAgo);
                        return (
                          <div
                            key={idx}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 10,
                              flexWrap: "wrap",
                              background: "#ffffff",
                              padding: "8px 12px",
                              borderRadius: 10,
                              border: "1px solid #fed7aa",
                            }}
                          >
                            <div style={{ fontSize: 13 }}>
                              <strong>{item.name}</strong> ({item.variant}) •{" "}
                              <span style={{ color: remain <= 5 ? "#dc2626" : "#6b7280" }}>
                                {daysAgo === 0
                                  ? "Vừa mua hôm nay"
                                  : remain === 0
                                  ? `Đã ${daysAgo} ngày — Đến kỳ mua thêm!`
                                  : `Đã mua ${daysAgo} ngày trước (dự kiến còn ~${remain} ngày)`}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="ps-buy-btn"
                              onClick={() => {
                                const prod = products?.find((p) => p.id === item.id) || {
                                  id: item.id,
                                  name: item.name,
                                  price: item.price,
                                  image: "/asset/images/anhthucan.png",
                                  group: "DOG",
                                };
                                addToCart(prod, item.variant, item.qty);
                                setIsCartOpen(true);
                              }}
                            >
                              <i className="fa-solid fa-rotate-right" style={{ marginRight: 5 }} /> Mua lại
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
            {orders.map((ord) => {
              const isSvc = ord.orderType === "SERVICE";
              const st = STATUS_META[ord.status] || STATUS_META.PENDING;
              const statusLabel = isSvc
                ? ord.status === "PENDING"
                  ? "Chờ xác nhận lịch"
                  : ord.status === "SHIPPING"
                  ? "Đang làm dịch vụ tại Shop"
                  : ord.status === "COMPLETED"
                  ? "Hoàn thành dịch vụ"
                  : st.label
                : st.label;
              return (
                <div
                  key={ord.id}
                  style={{
                    background: "#fff",
                    border: "1px solid #e5e7eb",
                    borderRadius: 16,
                    padding: 20,
                    boxShadow: "0 4px 14px rgba(0,0,0,0.03)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, paddingBottom: 12, borderBottom: "1px solid #f3f4f6" }}>
                    <div>
                      <strong style={{ fontSize: 16, color: "#111827" }}>Mã đơn: #{ord.code}</strong>
                      <span style={{ marginLeft: 12, fontSize: 13, color: "#6b7280" }}>
                        {new Date(ord.createdAt).toLocaleString("vi-VN")}
                      </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      {(() => {
                        const sm = getShippingMethod(ord.shippingMethod);
                        return (
                          <span style={{ fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 999, background: sm.bg, color: sm.color }}>
                            <i className={sm.icon} style={{ marginRight: 5 }} />
                            {sm.shortLabel}
                          </span>
                        );
                      })()}
                      <span style={{ fontSize: 12.5, fontWeight: 700, padding: "4px 10px", borderRadius: 999, background: "#f3f4f6", color: "#374151" }}>
                        {ord.paymentMethod === "PETSHOP_PAY"
                          ? "Ví PetShop Pay"
                          : ord.paymentMethod === "VIETQR"
                          ? "Chuyển khoản VietQR"
                          : "Thanh toán COD"}
                      </span>
                      <span style={{ fontSize: 12.5, fontWeight: 700, padding: "4px 12px", borderRadius: 999, background: st.bg, color: st.color }}>
                        {statusLabel}
                      </span>
                      {ord.status === "PENDING" && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(ord)}
                            style={{
                              fontSize: 12.5,
                              fontWeight: 700,
                              padding: "5px 12px",
                              borderRadius: 999,
                              border: "1px solid #fed7aa",
                              background: "#fff7ed",
                              color: "#c2410c",
                              cursor: "pointer",
                            }}
                          >
                            <i className="fa-solid fa-pen" style={{ marginRight: 5 }} />
                            Thay đổi đơn
                          </button>
                          <button
                            type="button"
                            disabled={cancellingId === ord.id}
                            onClick={() => openCancelModal(ord)}
                            style={{
                              fontSize: 12.5,
                              fontWeight: 700,
                              padding: "5px 12px",
                              borderRadius: 999,
                              border: "1px solid #fecaca",
                              background: "#fef2f2",
                              color: "#b91c1c",
                              cursor: cancellingId === ord.id ? "not-allowed" : "pointer",
                            }}
                          >
                            {cancellingId === ord.id ? "Đang hủy..." : "Hủy đơn"}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div style={{ padding: "12px 0", display: "flex", flexDirection: "column", gap: 10 }}>
                    {ord.items.map((it) => (
                      <div key={it.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 14 }}>
                        <div>
                          <strong>{it.name}</strong>{" "}
                          <span style={{ color: "#6b7280", fontSize: 12.5 }}>({it.variant}) × {it.qty}</span>
                        </div>
                        <strong style={{ color: "#374151" }}>{formatVnd(it.price * it.qty)}</strong>
                      </div>
                    ))}
                  </div>

                  {ord.orderType !== "SERVICE" && ord.status !== "CANCELLED" && (
                    <div
                      style={{
                        marginBottom: 14,
                        padding: 14,
                        borderRadius: 12,
                        background: "#f8fafc",
                        border: "1px solid #e2e8f0",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                        <strong style={{ fontSize: 13.5, color: "#0f172a" }}>
                          <i className="fa-solid fa-route" style={{ color: "#C2410C", marginRight: 6 }} />
                          Hành trình giao hàng: {getDeliveryStageMeta(ord.delivery?.stage).label}
                        </strong>
                        {ord.delivery?.driverName ? (
                          <span style={{ fontSize: 12.5, color: "#1d4ed8", fontWeight: 700 }}>
                            <i className="fa-solid fa-motorcycle" style={{ marginRight: 5 }} />
                            Tài xế: {ord.delivery.driverName} ({ord.delivery.driverPlate || "43C1-682.19"}) •{" "}
                            <a href={`tel:${ord.delivery.driverPhone}`} style={{ color: "#C2410C", textDecoration: "underline" }}>
                              {ord.delivery.driverPhone}
                            </a>
                          </span>
                        ) : (
                          <span style={{ fontSize: 12, color: "#64748b" }}>
                            Đang chờ Shop đóng gói &amp; bàn giao tài xế
                          </span>
                        )}
                      </div>

                      {/* 5-Step Progress */}
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
                        {DELIVERY_STAGES.map((st, idx) => {
                          const curIdx = getDeliveryStageIndex(
                            ord.status === "COMPLETED" ? "DELIVERED" : ord.delivery?.stage || "CONFIRMED"
                          );
                          const reached = idx <= curIdx;
                          return (
                            <div
                              key={st.key}
                              style={{
                                padding: "7px 4px",
                                borderRadius: 8,
                                textAlign: "center",
                                fontSize: 11,
                                fontWeight: reached ? 700 : 500,
                                background: reached ? "#fff7ed" : "#ffffff",
                                color: reached ? "#C2410C" : "#94a3b8",
                                border: reached ? "1px solid #fdba74" : "1px solid #e2e8f0",
                              }}
                            >
                              <i className={st.icon} style={{ display: "block", marginBottom: 3, fontSize: 13 }} />
                              {st.label}
                            </div>
                          );
                        })}
                      </div>

                      <div style={{ marginTop: 10, fontSize: 12.5, color: "#1e3a8a", fontWeight: 600, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                        <i className="fa-solid fa-route" style={{ color: "#C2410C" }} />
                        <span>
                          Tuyến vận chuyển:{" "}
                          {ord.delivery?.logs?.[0]?.fromLocation || "Kho PetShop 129 Mỹ Thị, Ngũ Hành Sơn"}
                          {" → "}
                          <strong style={{ color: "#C2410C" }}>
                            {ord.delivery?.location || ord.customer?.address}
                          </strong>
                        </span>
                      </div>

                      {ord.delivery?.logs?.length > 0 && (
                        <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px dashed #cbd5e1", display: "flex", flexDirection: "column", gap: 4 }}>
                          {ord.delivery.logs.slice(0, 5).map((lg, i) => (
                            <div key={i} style={{ fontSize: 12, color: "#475569", display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                              <span>
                                • <strong>{getDeliveryStageMeta(lg.stage).label}</strong>
                                {lg.fromLocation && lg.toLocation
                                  ? ` — Từ ${lg.fromLocation} → ${lg.toLocation}`
                                  : lg.location
                                  ? ` — ${lg.location}`
                                  : ""}
                                {lg.note ? ` (${lg.note})` : ""}
                              </span>
                              <span style={{ color: "#94a3b8", fontSize: 11.5 }}>
                                {new Date(lg.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {ord.appointment && (
                    <div
                      style={{
                        marginBottom: 12,
                        padding: "12px 14px",
                        borderRadius: 12,
                        background: "#f5f3ff",
                        border: "1px dashed #a78bfa",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 10,
                        fontSize: 13,
                      }}
                    >
                      <div>
                        <strong style={{ color: "#6d28d9" }}>
                          <i className="fa-solid fa-calendar-check" style={{ marginRight: 6 }} />
                          Thẻ Check-in Dịch vụ tại Shop — Mã #{ord.code}
                        </strong>
                        <div style={{ color: "#374151", marginTop: 4 }}>
                          Lịch hẹn: <strong>{ord.appointment.date}</strong> lúc <strong>{ord.appointment.slot}</strong>
                          {ord.appointment.petInfo ? ` • Bé cưng: ${ord.appointment.petInfo}` : ""}
                        </div>
                        <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
                          Khi tới 129 Mỹ Thị, Đà Nẵng, vui lòng đọc mã <strong>#{ord.code}</strong> hoặc SĐT tại quầy lễ tân để check-in.
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          padding: "5px 10px",
                          borderRadius: 999,
                          background: ord.checkedInAt ? "#dcfce7" : "#ede9fe",
                          color: ord.checkedInAt ? "#15803d" : "#6d28d9",
                        }}
                      >
                        {ord.checkedInAt
                          ? `✓ Đã Check-in lúc ${new Date(ord.checkedInAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`
                          : "Chờ khách Check-in tại Shop"}
                      </span>
                    </div>
                  )}

                  {/* Nhật ký gửi bé (Boarding Diary) */}
                  {Array.isArray(ord.boardingLogs) && ord.boardingLogs.length > 0 && (
                    <div
                      style={{
                        marginBottom: 12,
                        padding: "12px 14px",
                        borderRadius: 12,
                        background: "#f0fdf4",
                        border: "1px solid #86efac",
                      }}
                    >
                      <div style={{ fontWeight: 800, fontSize: 13.5, color: "#166534", marginBottom: 8 }}>
                        <i className="fa-solid fa-paw" style={{ marginRight: 6 }} />
                        Nhật ký chăm sóc bé hằng ngày tại PetShop ({ord.boardingLogs.length} cập nhật)
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {ord.boardingLogs.map((bl) => (
                          <div
                            key={bl.id}
                            style={{
                              background: "#ffffff",
                              borderRadius: 10,
                              padding: "8px 12px",
                              border: "1px solid #bbf7d0",
                              fontSize: 13,
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "#15803d", fontWeight: 700 }}>
                              <span>{bl.author}</span>
                              <span>{new Date(bl.at).toLocaleString("vi-VN")}</span>
                            </div>
                            {bl.note && <p style={{ margin: "4px 0 0", color: "#1f2937" }}>{bl.note}</p>}
                            {bl.mediaUrl && (
                              <div style={{ marginTop: 6 }}>
                                {bl.mediaType === "video" ? (
                                  <video src={bl.mediaUrl} controls style={{ maxWidth: 220, borderRadius: 8 }} />
                                ) : (
                                  <img src={bl.mediaUrl} alt="Nhật ký bé cưng" style={{ width: 110, height: 110, objectFit: "cover", borderRadius: 8 }} />
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Trạng thái chuyển khoản VietQR */}
                  {ord.paymentMethod === "VIETQR" && ord.status !== "CANCELLED" && (
                    <div
                      style={{
                        marginBottom: 12,
                        padding: "10px 14px",
                        borderRadius: 12,
                        background: "#eff6ff",
                        border: "1px solid #bfdbfe",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 10,
                        fontSize: 13,
                      }}
                    >
                      <span>
                        <i className="fa-solid fa-qrcode" style={{ color: "#1d4ed8", marginRight: 6 }} />
                        {ord.paymentConfirmedAt
                          ? `✓ Đã xác nhận chuyển khoản lúc ${new Date(ord.paymentConfirmedAt).toLocaleString("vi-VN")}`
                          : `Chuyển khoản VietQR MB Bank (0347148847) nội dung: ${ord.code}`}
                      </span>
                      {!ord.paymentConfirmedAt && (
                        <button
                          type="button"
                          className="ps-buy-btn"
                          onClick={() => handleConfirmVietQr(ord)}
                        >
                          Tôi đã chuyển khoản
                        </button>
                      )}
                    </div>
                  )}

                  {/* Trạng thái yêu cầu đổi trả / hoàn tiền */}
                  {ord.returnRequest && (
                    <div
                      style={{
                        marginBottom: 12,
                        padding: "10px 14px",
                        borderRadius: 12,
                        background:
                          ord.returnRequest.status === "APPROVED"
                            ? "#dcfce7"
                            : ord.returnRequest.status === "REJECTED"
                            ? "#fee2e2"
                            : "#fef3c7",
                        fontSize: 13,
                      }}
                    >
                      <strong>
                        Yêu cầu đổi trả / hoàn tiền:{" "}
                        {ord.returnRequest.status === "APPROVED"
                          ? "✓ Đã duyệt & Hoàn tiền vào Ví PetShop Pay"
                          : ord.returnRequest.status === "REJECTED"
                          ? "✕ Từ chối"
                          : "⏳ Đang chờ Shop xử lý"}
                      </strong>
                      <div style={{ marginTop: 3 }}>Lý do: {ord.returnRequest.reason}</div>
                      {ord.returnRequest.adminNote && (
                        <div style={{ marginTop: 2, fontWeight: 600 }}>Phản hồi Shop: {ord.returnRequest.adminNote}</div>
                      )}
                    </div>
                  )}

                  <div style={{ paddingTop: 12, borderTop: "1px dashed #e5e7eb", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, fontSize: 13.5 }}>
                    <div style={{ color: "#4b5563" }}>
                      <i className="fa-solid fa-location-dot" style={{ color: "#FF8C00", marginRight: 6 }} />
                      <strong>{ord.customer?.name}</strong> ({ord.customer?.phone}) — {ord.customer?.address}
                      {ord.cancelReason && (
                        <div style={{ fontSize: 12.5, color: "#b91c1c", marginTop: 4 }}>
                          <i className="fa-solid fa-circle-info" style={{ marginRight: 5 }} />
                          Lý do hủy: <strong>{ord.cancelReason}</strong>
                        </div>
                      )}
                    </div>
                    <div style={{ textAlign: "right" }}>
                      {ord.discount > 0 && (
                        <div style={{ fontSize: 12.5, color: "#15803d", fontWeight: 700, marginBottom: 2 }}>
                          Mã {ord.voucherCode}: -{formatVnd(ord.discount)}
                        </div>
                      )}
                      <div style={{ fontSize: 16 }}>
                        Tổng cộng: <strong style={{ color: "#ea580c", fontSize: 18 }}>{formatVnd(ord.total)}</strong>
                      </div>
                      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 8 }}>
                        <button
                          type="button"
                          className="ps-add-btn"
                          onClick={() => handlePrintInvoice(ord)}
                        >
                          <i className="fa-solid fa-file-invoice" /> Hóa đơn PDF
                        </button>
                        <button
                          type="button"
                          className="ps-buy-btn"
                          onClick={() => handleReorder(ord)}
                        >
                          <i className="fa-solid fa-rotate-right" style={{ marginRight: 4 }} /> Mua lại
                        </button>
                        {ord.status === "COMPLETED" && !ord.returnRequest && (
                          <button
                            type="button"
                            className="ps-add-btn"
                            onClick={() => {
                              setReturnModalOrder(ord);
                              setReturnReason("");
                            }}
                          >
                            <i className="fa-solid fa-rotate-left" /> Đổi trả / Hoàn tiền
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Edit PENDING Order Modal (Change Shipping / Payment / Appointment) */}
      {returnModalOrder && (
        <div className="ps-modal-backdrop" onClick={() => !submittingReturn && setReturnModalOrder(null)}>
          <div className="ps-modal-card" style={{ maxWidth: 480, padding: 24 }} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="ps-modal-close"
              disabled={submittingReturn}
              onClick={() => setReturnModalOrder(null)}
            >
              <i className="fa-solid fa-xmark" />
            </button>
            <h3 style={{ marginTop: 0 }}>Yêu cầu Đổi trả / Hoàn tiền #{returnModalOrder.code}</h3>
            <p style={{ fontSize: 13, color: "#6b7280" }}>
              Nếu được duyệt, số tiền <strong>{formatVnd(returnModalOrder.total)}</strong> sẽ được hoàn trực tiếp vào Ví PetShop Pay của bạn.
            </p>
            <form onSubmit={handleSubmitReturn} className="ps-checkout-form">
              <label>
                Lý do yêu cầu đổi trả / hoàn tiền *
                <textarea
                  rows={3}
                  required
                  placeholder="Mô tả tình trạng sản phẩm (lỗi nhà sản xuất, giao nhầm phân loại, hư hỏng khi vận chuyển...)"
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                />
              </label>
              <button type="submit" disabled={submittingReturn} className="ps-primary-cta">
                {submittingReturn ? "Đang gửi..." : "Gửi yêu cầu"}
              </button>
            </form>
          </div>
        </div>
      )}

      {editModalOrder && (
        <div className="ps-modal-backdrop" onClick={() => !savingEdit && setEditModalOrder(null)}>
          <div className="ps-modal-card" style={{ maxWidth: 540, padding: 24 }} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="ps-modal-close"
              disabled={savingEdit}
              onClick={() => setEditModalOrder(null)}
            >
              <i className="fa-solid fa-xmark" />
            </button>
            <h3 style={{ marginTop: 0 }}>Thay đổi đơn hàng #{editModalOrder.code}</h3>
            <form onSubmit={handleSaveOrderEdit} className="ps-checkout-form">
              {editModalOrder.orderType !== "SERVICE" && (
                <div className="ps-payment-methods">
                  <div className="ps-section-label">Đổi hình thức giao hàng:</div>
                  {SHIPPING_METHODS.map((m) => {
                    const calc = calculateShippingFee(m.key, editModalOrder.subtotal, user?.tier || null);
                    return (
                      <label
                        key={m.key}
                        className={`ps-pay-option ${editShippingMethod === m.key ? "active" : ""}`}
                        style={{ display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "flex-start", gap: 12 }}
                      >
                        <input
                          type="radio"
                          name="editShip"
                          checked={editShippingMethod === m.key}
                          onChange={() => setEditShippingMethod(m.key)}
                          style={{ width: 16, height: 16, flex: "0 0 16px", margin: 0, padding: 0, accentColor: "#C2410C" }}
                        />
                        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                          <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            <i className={m.icon} style={{ color: m.color, marginRight: 6 }} />
                            <strong>{m.label}</strong>{" "}
                            <small style={{ color: "#6b7280" }}>({m.eta})</small>
                          </span>
                          <strong style={{ color: calc.isFree ? "#15803d" : "#C2410C", fontSize: 12.5, whiteSpace: "nowrap", flexShrink: 0 }}>
                            {calc.isFree ? "Miễn phí" : formatVnd(calc.fee)}
                          </strong>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="ps-payment-methods">
                <div className="ps-section-label">Đổi phương thức thanh toán:</div>
                {[
                  {
                    key: "COD",
                    label: editModalOrder.orderType === "SERVICE" ? "Thanh toán tại quầy khi tới Shop" : "Thanh toán khi nhận hàng (COD)",
                  },
                  { key: "VIETQR", label: "Chuyển khoản ngân hàng (VietQR)" },
                  {
                    key: "PETSHOP_PAY",
                    label: `Ví PetShop Pay (Số dư: ${formatVnd(user?.walletBalance || 0)})`,
                  },
                ].map((pm) => (
                  <label
                    key={pm.key}
                    className={`ps-pay-option ${editPaymentMethod === pm.key ? "active" : ""}`}
                    style={{ display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "flex-start", gap: 12 }}
                  >
                    <input
                      type="radio"
                      name="editPay"
                      checked={editPaymentMethod === pm.key}
                      onChange={() => setEditPaymentMethod(pm.key)}
                      style={{ width: 16, height: 16, flex: "0 0 16px", margin: 0, padding: 0, accentColor: "#C2410C" }}
                    />
                    <strong style={{ flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontSize: 13.5 }}>
                      {pm.label}
                    </strong>
                  </label>
                ))}
              </div>

              {editModalOrder.appointment && (
                <div style={{ background: "#f5f3ff", padding: 12, borderRadius: 12, border: "1px solid #c4b5fd" }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5, color: "#6d28d9", marginBottom: 8 }}>
                    Đổi lịch hẹn Spa tại Shop:
                  </div>
                  <label>
                    Ngày hẹn
                    <input
                      type="date"
                      value={editAppointment.date}
                      onChange={(e) => setEditAppointment({ ...editAppointment, date: e.target.value })}
                    />
                  </label>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "8px 0" }}>
                    {APPOINTMENT_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setEditAppointment({ ...editAppointment, slot })}
                        style={{
                          padding: "4px 9px",
                          borderRadius: 8,
                          border: editAppointment.slot === slot ? "1.5px solid #7c3aed" : "1px solid #d1d5db",
                          background: editAppointment.slot === slot ? "#7c3aed" : "#fff",
                          color: editAppointment.slot === slot ? "#fff" : "#374151",
                          fontWeight: 700,
                          fontSize: 12,
                          cursor: "pointer",
                        }}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                  <label>
                    Thông tin bé cưng
                    <input
                      type="text"
                      value={editAppointment.petInfo}
                      onChange={(e) => setEditAppointment({ ...editAppointment, petInfo: e.target.value })}
                    />
                  </label>
                </div>
              )}

              {(() => {
                const newFee =
                  editModalOrder.orderType === "SERVICE"
                    ? 0
                    : calculateShippingFee(editShippingMethod, editModalOrder.subtotal, user?.tier || null).fee;
                const newTotal = Math.max(0, editModalOrder.subtotal + newFee - (editModalOrder.discount || 0));
                return (
                  <div style={{ padding: "10px 12px", borderRadius: 10, background: "#f9fafb", fontSize: 13.5, display: "flex", justifyContent: "space-between" }}>
                    <span>Tổng thanh toán sau thay đổi:</span>
                    <strong style={{ color: "#ea580c", fontSize: 16 }}>{formatVnd(newTotal)}</strong>
                  </div>
                );
              })()}

              <button type="submit" className="ps-primary-cta" disabled={savingEdit} style={{ justifyContent: "center" }}>
                <i className="fa-solid fa-floppy-disk" /> {savingEdit ? "Đang cập nhật..." : "Lưu thay đổi đơn"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Order Reason Modal */}
      {cancelModalOrder && (
        <div className="ps-modal-backdrop" onClick={() => !cancellingId && setCancelModalOrder(null)}>
          <div className="ps-modal-card" style={{ maxWidth: 500, padding: 24 }} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="ps-modal-close"
              disabled={Boolean(cancellingId)}
              onClick={() => setCancelModalOrder(null)}
            >
              <i className="fa-solid fa-xmark" />
            </button>
            <h3 style={{ marginTop: 0 }}>Hủy đơn hàng #{cancelModalOrder.code}</h3>
            <p style={{ fontSize: 13, color: "#4b5563", marginTop: 0 }}>
              Vui lòng chọn lý do hủy đơn (nếu đã thanh toán bằng Ví PetShop Pay, tiền sẽ được hoàn lại ví ngay lập tức):
            </p>
            <form onSubmit={handleConfirmCancelOrder} className="ps-checkout-form">
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {CANCEL_REASONS.map((r) => (
                  <label
                    key={r}
                    className={`ps-pay-option ${selectedCancelReason === r ? "active" : ""}`}
                    style={{ display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "flex-start", gap: 12 }}
                  >
                    <input
                      type="radio"
                      name="cancelReason"
                      checked={selectedCancelReason === r}
                      onChange={() => setSelectedCancelReason(r)}
                      style={{ width: 16, height: 16, flex: "0 0 16px", margin: 0, padding: 0, accentColor: "#C2410C" }}
                    />
                    <span style={{ flex: 1, fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {r}
                    </span>
                  </label>
                ))}
              </div>
              {selectedCancelReason === "Lý do khác" && (
                <textarea
                  rows={2}
                  placeholder="Nhập lý do hủy đơn của bạn..."
                  value={customCancelReason}
                  onChange={(e) => setCustomCancelReason(e.target.value)}
                />
              )}
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 6 }}>
                <button type="button" className="ps-outline-cta" onClick={() => setCancelModalOrder(null)}>
                  Giữ lại đơn
                </button>
                <button
                  type="submit"
                  disabled={Boolean(cancellingId)}
                  style={{
                    background: "#dc2626",
                    color: "#fff",
                    border: "none",
                    borderRadius: 10,
                    padding: "10px 16px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {cancellingId ? "Đang hủy..." : "Xác nhận hủy đơn"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <footer className="contact-strip">
        <ul>
          <li><i className="fa-solid fa-location-dot" />129 Mỹ Thị, Khuê Mỹ, Ngũ Hành Sơn, Đà Nẵng</li>
          <li><i className="fa-solid fa-phone" />0347.14.88.48</li>
          <li><i className="fa-solid fa-globe" />Petshopdanang.vn</li>
        </ul>
      </footer>
    </div>
  );
}
