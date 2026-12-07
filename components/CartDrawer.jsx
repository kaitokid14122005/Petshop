"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "../context/CartContext";
import { formatVnd } from "../data/products";
import { SHIPPING_METHODS, calculateShippingFee } from "../lib/shipping";

const FREE_SHIP_THRESHOLD = 300000;
const APPOINTMENT_SLOTS = ["08:30", "10:00", "11:30", "14:00", "15:30", "17:00", "18:30"];

function getTodayIso() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function CartDrawer() {
  const router = useRouter();
  const {
    user,
    products,
    items,
    selectedItems,
    selectedCount,
    selectedSubtotal,
    totalItems,
    isCartOpen,
    setIsCartOpen,
    updateQty,
    removeItem,
    toggleItemSelected,
    toggleAllSelected,
    removeSelectedItems,
    refreshUser,
    refreshProducts,
    refreshVouchers,
    vouchers,
    appliedVoucher,
    computeVoucherDiscount,
    applyVoucherCode,
    removeVoucher,
    pets,
    toast,
    showNotice,
  } = useCart();

  const [showCheckout, setShowCheckout] = useState(false);
  const [shippingMethod, setShippingMethod] = useState("FAST"); // "ECONOMY" | "FAST" | "EXPRESS"
  const [paymentMethod, setPaymentMethod] = useState("COD"); // "COD" | "VIETQR" | "PETSHOP_PAY"
  const [customer, setCustomer] = useState({ name: "", phone: "", address: "", note: "" });
  const [appointment, setAppointment] = useState({ date: "", slot: "", petInfo: "" });
  const [submitting, setSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);
  const [voucherInput, setVoucherInput] = useState("");
  const [voucherError, setVoucherError] = useState("");
  const [applyingVoucher, setApplyingVoucher] = useState(false);

  useEffect(() => {
    if (user) {
      const defAddr =
        (Array.isArray(user.addresses) && user.addresses.find((a) => a.isDefault)) ||
        (Array.isArray(user.addresses) && user.addresses[0]) ||
        null;
      setCustomer((prev) => ({
        ...prev,
        name: prev.name || defAddr?.recipientName || user.name || "",
        phone: prev.phone || defAddr?.phone || user.phone || "",
        address: prev.address || defAddr?.address || user.address || "",
      }));
    } else {
      setShowCheckout(false);
    }
  }, [user]);

  // Auto-fill appointment date/slot from Boarding check-in date if present
  useEffect(() => {
    if (!showCheckout) return;
    for (const it of selectedItems) {
      const m = /(\d{4}-\d{2}-\d{2})\s*→\s*(\d{4}-\d{2}-\d{2})/.exec(it.variant || "");
      if (m) {
        setAppointment((prev) => ({
          ...prev,
          date: prev.date || m[1],
          slot: prev.slot || "08:30",
        }));
        break;
      }
    }
  }, [showCheckout, selectedItems]);

  const resolveItemGroup = (it) =>
    it.group || products?.find((p) => p.id === it.id)?.group || "DOG";
  const hasSelected = selectedItems.length > 0;
  const hasService = selectedItems.some((it) => resolveItemGroup(it) === "SERVICE");
  const hasPhysical = selectedItems.some((it) => resolveItemGroup(it) !== "SERVICE");
  const isServiceOnly = hasService && !hasPhysical;
  const physicalSubtotal = selectedItems
    .filter((it) => resolveItemGroup(it) !== "SERVICE")
    .reduce((s, it) => s + Number(it.price) * Number(it.qty), 0);

  const tier = user?.role === "customer" ? user.tier : null;
  const shipCalc = !hasSelected || isServiceOnly
    ? {
        method: { key: "AT_SHOP", shortLabel: "Tại Shop", freeThreshold: 0 },
        fee: 0,
        originalFee: 0,
        isFree: true,
      }
    : calculateShippingFee(shippingMethod, physicalSubtotal || selectedSubtotal, tier);
  const shippingFee = hasSelected ? shipCalc.fee : 0;
  const voucherDiscount = hasSelected
    ? computeVoucherDiscount(appliedVoucher, selectedSubtotal, shippingFee)
    : 0;
  const tierDiscount = tier?.discountPercent ? Math.round((selectedSubtotal * tier.discountPercent) / 100) : 0;
  const grandTotal = hasSelected
    ? Math.max(0, selectedSubtotal + shippingFee - tierDiscount - voucherDiscount)
    : 0;
  const freeShipProgress = !hasSelected
    ? 0
    : shipCalc.isFree
    ? 100
    : Math.min(100, Math.round((selectedSubtotal / shipCalc.method.freeThreshold) * 100));

  const handleApplyVoucher = async (codeOverride = null) => {
    const codeToTry = (codeOverride ?? voucherInput).trim().toUpperCase();
    setVoucherError("");
    if (!codeToTry) {
      setVoucherError("Vui lòng nhập mã giảm giá.");
      return;
    }
    setApplyingVoucher(true);
    const res = await applyVoucherCode(codeToTry);
    setApplyingVoucher(false);
    if (!res.ok) {
      setVoucherError(res.error);
    } else {
      setVoucherInput(res.voucher.code);
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (!user) {
      showNotice("Vui lòng đăng nhập tài khoản để đặt hàng!");
      setShowCheckout(false);
      setIsCartOpen(false);
      router.push("/");
      return;
    }
    if (selectedItems.length === 0) {
      showNotice("Vui lòng tick chọn ít nhất 1 sản phẩm để đặt hàng!");
      setShowCheckout(false);
      return;
    }
    if (!customer.name.trim() || !customer.phone.trim()) {
      showNotice("Vui lòng nhập đầy đủ Họ tên và Số điện thoại!");
      return;
    }
    if (hasPhysical && !customer.address.trim()) {
      showNotice("Vui lòng nhập Địa chỉ nhận hàng cho sản phẩm giao tận nơi!");
      return;
    }
    if (hasService && (!appointment.date || !appointment.slot)) {
      showNotice("Vui lòng chọn Ngày hẹn và Khung giờ mang bé tới Shop!");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: selectedItems,
          customer,
          shippingMethod: isServiceOnly ? "AT_SHOP" : shippingMethod,
          paymentMethod,
          appointment: hasService ? appointment : null,
          voucherCode: voucherDiscount > 0 ? appliedVoucher?.code || "" : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Đặt hàng thất bại.");
        return;
      }

      setPlacedOrder(data.order);
      removeSelectedItems();
      removeVoucher();
      setVoucherInput("");
      refreshUser();
      refreshProducts();
      refreshVouchers();
    } catch {
      showNotice("Không thể kết nối máy chủ.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {toast && (
        <div className="ps-toast">
          <i className="fa-solid fa-circle-check" />
          <span>{toast}</span>
        </div>
      )}

      {isCartOpen && (
        <div
          className="ps-drawer-backdrop"
          onClick={() => {
            setIsCartOpen(false);
            setPlacedOrder(null);
            setShowCheckout(false);
          }}
        >
          <aside className="ps-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="ps-drawer-header">
              <div>
                <h3>
                  <i className="fa-solid fa-bag-shopping" style={{ color: "#FF8C00", marginRight: 8 }} />
                  Giỏ hàng của bạn ({totalItems})
                </h3>
                <p>Giao hỏa tốc nội thành Đà Nẵng trong 2 giờ</p>
              </div>
              <button
                type="button"
                className="ps-close-btn"
                onClick={() => {
                  setIsCartOpen(false);
                  setPlacedOrder(null);
                  setShowCheckout(false);
                }}
                title="Đóng"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            {!placedOrder && (
              <div className="ps-freeship-bar">
                <div className="ps-freeship-text">
                  {!hasSelected ? (
                    <span>Tick chọn sản phẩm bạn muốn đặt hàng bên dưới</span>
                  ) : selectedSubtotal >= FREE_SHIP_THRESHOLD ? (
                    <span>
                      <i className="fa-solid fa-truck-fast" /> Tuyệt vời! Đơn hàng được <strong>Miễn phí vận chuyển</strong>
                    </span>
                  ) : (
                    <span>
                      Mua thêm <strong>{formatVnd(FREE_SHIP_THRESHOLD - selectedSubtotal)}</strong> để được <strong>Freeship Đà Nẵng</strong>
                    </span>
                  )}
                </div>
                <div className="ps-progress-track">
                  <div className="ps-progress-fill" style={{ width: `${freeShipProgress}%` }} />
                </div>
              </div>
            )}

            <div className="ps-drawer-body">
              {placedOrder ? (
                <div className="ps-empty-state" style={{ padding: "24px 12px" }}>
                  <div className="ps-success-icon">
                    <i className="fa-solid fa-check" />
                  </div>
                  <h4>Đặt hàng thành công!</h4>
                  <p style={{ margin: "4px 0 12px" }}>
                    Mã đơn hàng: <strong style={{ color: "#ea580c" }}>#{placedOrder.code}</strong>
                  </p>

                  {placedOrder.paymentMethod === "VIETQR" && (
                    <div className="ps-vietqr-box">
                      <p style={{ margin: "0 0 8px", fontSize: 12.5, fontWeight: 700, color: "#111827" }}>
                        Quét mã VietQR để chuyển khoản nhanh:
                      </p>
                      <img
                        src={`https://img.vietqr.io/image/MB-0347148847-compact2.png?amount=${placedOrder.total}&addInfo=${encodeURIComponent(placedOrder.code)}&accountName=${encodeURIComponent("PETSHOP DA NANG")}`}
                        alt="VietQR PetShop"
                        style={{ width: 210, height: "auto", borderRadius: 10, border: "1px solid #e5e7eb" }}
                      />
                    </div>
                  )}

                  <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                    <Link
                      href="/don-hang"
                      className="ps-primary-cta"
                      onClick={() => {
                        setPlacedOrder(null);
                        setShowCheckout(false);
                        setIsCartOpen(false);
                      }}
                    >
                      <i className="fa-solid fa-receipt" /> Xem trạng thái đơn hàng
                    </Link>
                    <button
                      type="button"
                      className="ps-outline-cta"
                      onClick={() => {
                        setPlacedOrder(null);
                        setShowCheckout(false);
                        setIsCartOpen(false);
                      }}
                    >
                      Tiếp tục mua sắm
                    </button>
                  </div>
                </div>
              ) : items.length === 0 ? (
                <div className="ps-empty-state">
                  <img src="/asset/images/anhconcho.png" alt="Empty cart" style={{ width: 130, height: "auto" }} />
                  <h4>Giỏ hàng đang trống</h4>
                  <p>Hãy chọn thêm thức ăn, phụ kiện hoặc gói Spa cho bé cưng nhé!</p>
                </div>
              ) : showCheckout ? (
                <form id="ps-checkout-form" onSubmit={handlePlaceOrder} className="ps-checkout-form">
                  <button
                    type="button"
                    className="ps-back-link"
                    onClick={() => setShowCheckout(false)}
                  >
                    <i className="fa-solid fa-arrow-left" /> Quay lại danh sách món
                  </button>
                  <h4>Thông tin người nhận</h4>
                  <label>
                    Họ và tên *
                    <input
                      type="text"
                      required
                      placeholder="Nguyễn Văn A"
                      value={customer.name}
                      onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                    />
                  </label>
                  <label>
                    Số điện thoại *
                    <input
                      type="tel"
                      required
                      placeholder="0905 xxx xxx"
                      value={customer.phone}
                      onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                    />
                  </label>
                  {hasService && (
                    <div
                      style={{
                        background: "#f5f3ff",
                        border: "1.5px solid #c4b5fd",
                        borderRadius: 12,
                        padding: 12,
                        marginBottom: 8,
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: "#6d28d9" }}>
                        <i className="fa-solid fa-calendar-check" style={{ marginRight: 6 }} />
                        Đặt lịch hẹn Dịch vụ tại PetShop Đà Nẵng
                      </div>
                      <div style={{ fontSize: 12, color: "#4c1d95" }}>
                        Địa chỉ thực hiện: <strong>129 Mỹ Thị, Khuê Mỹ, Ngũ Hành Sơn, Đà Nẵng</strong> (Miễn phí ship cho gói dịch vụ).
                      </div>
                      <label style={{ margin: 0 }}>
                        Ngày mang bé tới Shop *
                        <input
                          type="date"
                          required
                          min={getTodayIso()}
                          value={appointment.date}
                          onChange={(e) => setAppointment({ ...appointment, date: e.target.value, slot: "" })}
                        />
                      </label>
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6, color: "#374151" }}>
                          Chọn khung giờ * {!appointment.slot && <span style={{ color: "#dc2626", fontWeight: 500 }}>(bắt buộc chọn)</span>}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          {APPOINTMENT_SLOTS.map((slot) => {
                            const isToday = appointment.date === getTodayIso();
                            const [h, m] = slot.split(":").map(Number);
                            const now = new Date();
                            const isPastSlot =
                              isToday && h * 60 + m <= now.getHours() * 60 + now.getMinutes();
                            return (
                              <button
                                key={slot}
                                type="button"
                                disabled={isPastSlot}
                                onClick={() => setAppointment({ ...appointment, slot })}
                                style={{
                                  padding: "5px 10px",
                                  borderRadius: 8,
                                  border: appointment.slot === slot ? "1.5px solid #7c3aed" : "1px solid #d1d5db",
                                  background: isPastSlot
                                    ? "#f3f4f6"
                                    : appointment.slot === slot
                                    ? "#7c3aed"
                                    : "#fff",
                                  color: isPastSlot
                                    ? "#9ca3af"
                                    : appointment.slot === slot
                                    ? "#fff"
                                    : "#374151",
                                  fontWeight: 700,
                                  fontSize: 12,
                                  cursor: isPastSlot ? "not-allowed" : "pointer",
                                  textDecoration: isPastSlot ? "line-through" : "none",
                                }}
                              >
                                {slot}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <label style={{ margin: 0 }}>
                        Thông tin bé cưng (Tên, giống, cân nặng, lưu ý)
                        {pets?.length > 0 && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "6px 0" }}>
                            {pets.map((pt) => {
                              const summary = `${pt.name} (${pt.breed || (pt.species === "CAT" ? "Mèo" : "Chó")} • ${pt.weightKg}kg)${pt.notes ? " - " + pt.notes : ""}`;
                              return (
                                <button
                                  key={pt.id}
                                  type="button"
                                  onClick={() => setAppointment({ ...appointment, petInfo: summary })}
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    padding: "4px 9px",
                                    borderRadius: 999,
                                    border: "1px solid #c4b5fd",
                                    background: "#ffffff",
                                    color: "#6d28d9",
                                    cursor: "pointer",
                                  }}
                                >
                                  🐾 Chọn {pt.name} ({pt.weightKg}kg)
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <input
                          type="text"
                          placeholder="VD: Bé Miu - Poodle 4kg, hơi sợ máy sấy"
                          value={appointment.petInfo}
                          onChange={(e) => setAppointment({ ...appointment, petInfo: e.target.value })}
                        />
                      </label>
                    </div>
                  )}

                  {hasPhysical && (
                    <>
                      {Array.isArray(user?.addresses) && user.addresses.length > 0 && (
                        <div style={{ marginBottom: 4 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: "#374151", marginBottom: 5 }}>
                            Chọn nhanh từ Sổ địa chỉ:
                          </div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                            {user.addresses.map((ad) => (
                              <button
                                key={ad.id}
                                type="button"
                                onClick={() =>
                                  setCustomer((prev) => ({
                                    ...prev,
                                    name: ad.recipientName || prev.name,
                                    phone: ad.phone || prev.phone,
                                    address: ad.address,
                                  }))
                                }
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  padding: "4px 10px",
                                  borderRadius: 999,
                                  border: customer.address === ad.address ? "1.5px solid #ff8c00" : "1px solid #d1d5db",
                                  background: customer.address === ad.address ? "#fff7ed" : "#ffffff",
                                  color: customer.address === ad.address ? "#ea580c" : "#374151",
                                  cursor: "pointer",
                                }}
                              >
                                📍 {ad.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <label>
                        Địa chỉ nhận hàng *
                        <input
                          type="text"
                          required
                          placeholder="Số nhà, đường, phường/quận, Đà Nẵng"
                          value={customer.address}
                          onChange={(e) => setCustomer({ ...customer, address: e.target.value })}
                        />
                      </label>

                      <div className="ps-payment-methods">
                        <div className="ps-section-label">Hình thức giao hàng:</div>
                        {SHIPPING_METHODS.map((m) => {
                          const calc = calculateShippingFee(m.key, physicalSubtotal || selectedSubtotal, tier);
                          const isSelected = shippingMethod === m.key;
                          return (
                            <label key={m.key} className={`ps-pay-option ${isSelected ? "active" : ""}`}>
                              <input
                                type="radio"
                                name="shipMethod"
                                checked={isSelected}
                                onChange={() => setShippingMethod(m.key)}
                              />
                              <div style={{ width: "100%" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                                  <strong>
                                    <i className={m.icon} style={{ color: m.color, marginRight: 6 }} />
                                    {m.label}
                                  </strong>
                                  <span style={{ fontSize: 12.5, fontWeight: 700, color: calc.isFree ? "#15803d" : "#ea580c", whiteSpace: "nowrap" }}>
                                    {calc.fee < calc.originalFee && (
                                      <s style={{ color: "#9ca3af", marginRight: 5, fontWeight: 500 }}>
                                        {formatVnd(calc.originalFee)}
                                      </s>
                                    )}
                                    {calc.isFree ? "Miễn phí" : formatVnd(calc.fee)}
                                  </span>
                                </div>
                                <small>
                                  <strong>{m.eta}</strong> • {m.desc}
                                </small>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </>
                  )}

                  <div className="ps-payment-methods">
                    <div className="ps-section-label">Phương thức thanh toán:</div>
                    <label className={`ps-pay-option ${paymentMethod === "COD" ? "active" : ""}`}>
                      <input
                        type="radio"
                        name="payMethod"
                        checked={paymentMethod === "COD"}
                        onChange={() => setPaymentMethod("COD")}
                      />
                      <div>
                        <strong>
                          {isServiceOnly ? "Thanh toán tại quầy khi tới Shop" : "Thanh toán khi nhận hàng (COD)"}
                        </strong>
                        <small>
                          {isServiceOnly
                            ? "Đưa mã lịch hẹn cho lễ tân và thanh toán trực tiếp tại PetShop"
                            : "Kiểm tra hàng trước khi thanh toán tiền mặt"}
                        </small>
                      </div>
                    </label>
                    <label className={`ps-pay-option ${paymentMethod === "VIETQR" ? "active" : ""}`}>
                      <input
                        type="radio"
                        name="payMethod"
                        checked={paymentMethod === "VIETQR"}
                        onChange={() => setPaymentMethod("VIETQR")}
                      />
                      <div>
                        <strong>Chuyển khoản ngân hàng (VietQR)</strong>
                        <small>Tạo mã QR tự động điền đúng số tiền & nội dung</small>
                      </div>
                    </label>
                    {user && user.role !== "admin" && (
                      <label className={`ps-pay-option ${paymentMethod === "PETSHOP_PAY" ? "active" : ""}`}>
                        <input
                          type="radio"
                          name="payMethod"
                          checked={paymentMethod === "PETSHOP_PAY"}
                          onChange={() => setPaymentMethod("PETSHOP_PAY")}
                        />
                        <div style={{ width: "100%" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                            <strong>
                              <i className="fa-solid fa-wallet" style={{ color: "#ea580c", marginRight: 6 }} />
                              Ví PetShop Pay
                            </strong>
                            <strong style={{ color: (user.walletBalance || 0) >= grandTotal ? "#15803d" : "#b91c1c", fontSize: 12.5 }}>
                              Số dư: {formatVnd(user.walletBalance || 0)}
                            </strong>
                          </div>
                          <small>
                            {!user.phoneVerified ? (
                              <>
                                Cần xác thực SĐT bảo mật.{" "}
                                <Link href="/tai-khoan?tab=wallet" onClick={() => setIsCartOpen(false)} style={{ color: "#ea580c", fontWeight: 700 }}>
                                  Kích hoạt ngay →
                                </Link>
                              </>
                            ) : (user.walletBalance || 0) < grandTotal ? (
                              <>
                                Số dư chưa đủ để thanh toán đơn này.{" "}
                                <Link href="/tai-khoan?tab=wallet" onClick={() => setIsCartOpen(false)} style={{ color: "#ea580c", fontWeight: 700 }}>
                                  Nạp tiền bằng quét khuôn mặt →
                                </Link>
                              </>
                            ) : (
                              "Thanh toán tức thì bằng số dư ví • Hoàn tiền ngay nếu hủy đơn"
                            )}
                          </small>
                        </div>
                      </label>
                    )}
                  </div>

                  <label>
                    Ghi chú cho PetShop (tùy chọn)
                    <textarea
                      rows={2}
                      placeholder="Giao giờ hành chính, gọi trước khi giao..."
                      value={customer.note}
                      onChange={(e) => setCustomer({ ...customer, note: e.target.value })}
                    />
                  </label>
                </form>
              ) : (
                <div className="ps-cart-list">
                  <div className="ps-cart-select-all">
                    <label className="ps-cart-check-label">
                      <input
                        type="checkbox"
                        checked={items.length > 0 && selectedItems.length === items.length}
                        onChange={(e) => toggleAllSelected(e.target.checked)}
                      />
                      <span>
                        Chọn tất cả ({selectedItems.length}/{items.length} món • {selectedCount} sản phẩm)
                      </span>
                    </label>
                  </div>
                  {items.map((it) => (
                    <div
                      key={it.key}
                      className={`ps-cart-item ${it.selected === false ? "is-unselected" : ""}`}
                    >
                      <input
                        type="checkbox"
                        className="ps-cart-checkbox"
                        checked={it.selected !== false}
                        onChange={() => toggleItemSelected(it.key)}
                        aria-label={`Chọn ${it.name}`}
                      />
                      <img
                        src={it.image}
                        alt={it.name}
                        onError={(e) => {
                          e.currentTarget.src = it.fallbackImg || "/asset/images/anhthucan.png";
                        }}
                      />
                      <div className="ps-cart-item-info">
                        <h5>{it.name}</h5>
                        <span className="ps-variant-pill">Phân loại: {it.variant}</span>
                        <div className="ps-cart-item-bottom">
                          <strong className="ps-price">{formatVnd(it.price * it.qty)}</strong>
                          <div className="ps-qty-box">
                            <button type="button" onClick={() => updateQty(it.key, -1)}>−</button>
                            <span>{it.qty}</span>
                            <button type="button" onClick={() => updateQty(it.key, 1)}>+</button>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="ps-remove-item"
                        onClick={() => removeItem(it.key)}
                        title="Xóa khỏi giỏ"
                      >
                        <i className="fa-regular fa-trash-can" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {items.length > 0 && !placedOrder && (
              <div className="ps-drawer-footer">
                <div className="ps-cart-voucher">
                  <div className="ps-cart-voucher__row">
                    <input
                      type="text"
                      placeholder="Nhập mã giảm giá (vd: PETSHOP20)"
                      value={voucherInput}
                      onChange={(e) => {
                        setVoucherInput(e.target.value.toUpperCase());
                        setVoucherError("");
                      }}
                    />
                    {appliedVoucher ? (
                      <button
                        type="button"
                        className="ps-voucher-clear"
                        onClick={() => {
                          removeVoucher();
                          setVoucherInput("");
                          setVoucherError("");
                        }}
                      >
                        Bỏ mã
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={applyingVoucher}
                        onClick={() => handleApplyVoucher()}
                      >
                        {applyingVoucher ? "..." : "Áp dụng"}
                      </button>
                    )}
                  </div>
                  {voucherError && <p className="ps-cart-voucher__err">{voucherError}</p>}
                  {vouchers.length > 0 && !appliedVoucher && user?.settings?.notifPromo !== false && (
                    <div className="ps-voucher-chips">
                      {vouchers.slice(0, 4).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          className="ps-voucher-chip"
                          title={v.description}
                          onClick={() => handleApplyVoucher(v.code)}
                        >
                          <i className="fa-solid fa-ticket" /> {v.code}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="ps-summary-row">
                  <span>Tạm tính ({selectedCount} sản phẩm):</span>
                  <span>{formatVnd(selectedSubtotal)}</span>
                </div>
                <div className="ps-summary-row">
                  <span>Phí giao hàng ({shipCalc.method.shortLabel}):</span>
                  <span>
                    {shippingFee === 0 ? "Miễn phí" : formatVnd(shippingFee)}
                  </span>
                </div>
                {tierDiscount > 0 && tier && (
                  <div className="ps-summary-row" style={{ color: "#b45309", fontWeight: 700 }}>
                    <span>Ưu đãi {tier.name} (-{tier.discountPercent}%):</span>
                    <span>-{formatVnd(tierDiscount)}</span>
                  </div>
                )}
                {voucherDiscount > 0 && appliedVoucher && (
                  <div className="ps-summary-row" style={{ color: "#15803d", fontWeight: 700 }}>
                    <span>Giảm giá ({appliedVoucher.code}):</span>
                    <span>-{formatVnd(voucherDiscount)}</span>
                  </div>
                )}
                <div className="ps-summary-row ps-summary-total">
                  <span>Tổng thanh toán:</span>
                  <strong>{formatVnd(grandTotal)}</strong>
                </div>
                {!user ? (
                  <Link
                    href="/"
                    className="ps-primary-cta"
                    onClick={() => {
                      showNotice("Vui lòng đăng nhập để tiến hành đặt hàng!");
                      setIsCartOpen(false);
                    }}
                  >
                    <i className="fa-solid fa-right-to-bracket" /> Đăng nhập để đặt hàng
                  </Link>
                ) : showCheckout ? (
                  <button
                    type="submit"
                    form="ps-checkout-form"
                    disabled={submitting}
                    className="ps-primary-cta"
                  >
                    <i className="fa-solid fa-check-double" />{" "}
                    {submitting ? "Đang tạo đơn..." : `Xác nhận đặt hàng (${formatVnd(grandTotal)})`}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ps-primary-cta"
                    disabled={!hasSelected}
                    onClick={() => {
                      if (!hasSelected) {
                        showNotice("Vui lòng tick chọn ít nhất 1 sản phẩm để đặt hàng!");
                        return;
                      }
                      setShowCheckout(true);
                    }}
                  >
                    {hasSelected ? (
                      <>
                        Tiến hành đặt hàng ({selectedCount}) <i className="fa-solid fa-arrow-right" />
                      </>
                    ) : (
                      "Chọn sản phẩm để đặt hàng"
                    )}
                  </button>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
