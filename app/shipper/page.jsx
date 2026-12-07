"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import ShopHeader from "../../components/ShopHeader";
import { useCart } from "../../context/CartContext";
import { formatVnd } from "../../data/products";
import { getShippingMethod } from "../../lib/shipping";
import {
  DELIVERY_STAGES,
  PETSHOP_DRIVERS,
  DANANG_ROUTE_PRESETS,
  getDeliveryStageIndex,
  getDeliveryStageMeta,
} from "../../lib/delivery";

export default function ShipperPortalPage() {
  const { user, showNotice } = useCart();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("active"); // "waiting" | "active" | "done"
  const [busyId, setBusyId] = useState(null);

  // Selected order for updating route location / assigning driver
  const [trackingOrder, setTrackingOrder] = useState(null);
  const [stageInput, setStageInput] = useState("IN_TRANSIT");
  const [driverIdx, setDriverIdx] = useState(0);
  const [locationInput, setLocationInput] = useState(DANANG_ROUTE_PRESETS[2]);
  const [noteInput, setNoteInput] = useState("");

  const canAccess = user && (user.role === "shipper" || user.role === "admin");

  const loadOrders = useCallback(async () => {
    if (!canAccess) {
      setOrders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/orders?scope=shipper", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } finally {
      setLoading(false);
    }
  }, [canAccess]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const waitingOrders = useMemo(
    () => orders.filter((o) => ["CONFIRMED", "PACKED"].includes(o.delivery?.stage || "CONFIRMED")),
    [orders]
  );
  const activeOrders = useMemo(
    () => orders.filter((o) => ["PICKED_UP", "IN_TRANSIT"].includes(o.delivery?.stage)),
    [orders]
  );
  const doneOrders = useMemo(
    () => orders.filter((o) => o.delivery?.stage === "DELIVERED" || o.status === "COMPLETED"),
    [orders]
  );

  const visibleOrders = tab === "waiting" ? waitingOrders : tab === "done" ? doneOrders : activeOrders;

  const updateDelivery = async (orderId, payload, successMsg) => {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delivery", ...payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Không thể cập nhật tiến trình giao hàng.");
        return false;
      }
      showNotice(successMsg);
      await loadOrders();
      return true;
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickPack = (ord) => {
    updateDelivery(
      ord.id,
      {
        stage: "PACKED",
        location: "Kho PetShop 129 Mỹ Thị, Ngũ Hành Sơn (đã đóng gói xong)",
        note: "Shop đã đóng gói & dán mã vận đơn, chờ tài xế nhận.",
      },
      `Đơn #${ord.code} đã chuyển sang Đã đóng gói!`
    );
  };

  const handleQuickPickup = (ord) => {
    const drv =
      user?.role === "shipper"
        ? { name: user.name, phone: user.phone || "0905222101", plate: "43C1-682.19" }
        : PETSHOP_DRIVERS[0];
    updateDelivery(
      ord.id,
      {
        stage: "PICKED_UP",
        driverName: drv.name,
        driverPhone: drv.phone,
        driverPlate: drv.plate,
        location: "Tài xế đã nhận hàng & rời kho PetShop 129 Mỹ Thị",
        note: `Tài xế ${drv.name} (${drv.plate}) đã tiếp nhận đơn giao cho khách.`,
      },
      `Tài xế ${drv.name} đã nhận giao đơn #${ord.code}!`
    );
  };

  const openTrackingModal = (ord) => {
    setTrackingOrder(ord);
    const curStage = ord.delivery?.stage || "CONFIRMED";
    setStageInput(curStage === "PACKED" || curStage === "CONFIRMED" ? "PICKED_UP" : curStage === "PICKED_UP" ? "IN_TRANSIT" : curStage);
    const matchedIdx = PETSHOP_DRIVERS.findIndex((d) => d.name === ord.delivery?.driverName);
    setDriverIdx(matchedIdx >= 0 ? matchedIdx : 0);
    setLocationInput(ord.delivery?.location || DANANG_ROUTE_PRESETS[2]);
    setNoteInput("");
  };

  const handleSubmitTracking = async (e) => {
    e.preventDefault();
    if (!trackingOrder) return;
    const drv = PETSHOP_DRIVERS[driverIdx] || PETSHOP_DRIVERS[0];
    const ok = await updateDelivery(
      trackingOrder.id,
      {
        stage: stageInput,
        driverName: drv.name,
        driverPhone: drv.phone,
        driverPlate: drv.plate,
        location: locationInput,
        note: noteInput,
      },
      `Đã cập nhật hành trình đơn #${trackingOrder.code}!`
    );
    if (ok) setTrackingOrder(null);
  };

  if (!canAccess) {
    return (
      <div className="petshop-home-page">
        <ShopHeader activePage="shipper" />
        <div className="ps-header-container" style={{ padding: "64px 20px", textAlign: "center" }}>
          <img src="/asset/images/Lock.png" alt="Restricted" style={{ width: 52, marginBottom: 12 }} />
          <h2>Cổng Giao Hàng &amp; Điều Phối Tài Xế PetShop</h2>
          <p style={{ color: "#6b7280", marginBottom: 20 }}>
            Khu vực này dành cho Tài xế giao hàng và Quản trị viên. Vui lòng đăng nhập đúng tài khoản để nhận đơn &amp; cập nhật lộ trình.
          </p>
          <Link href="/" className="ps-primary-cta">
            Đi tới trang Đăng nhập
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="petshop-home-page">
      <ShopHeader activePage="shipper" />

      <section className="ps-shop-banner">
        <div className="ps-header-container ps-shop-banner-inner">
          <div>
            <div className="ps-breadcrumb">
              <Link href="/trangchu">Trang chủ</Link>
              <span>/</span>
              <span>Cổng Tài xế &amp; Theo dõi giao hàng</span>
            </div>
            <h1>Điều Phối &amp; Lộ Trình Giao Hàng</h1>
            <p>
              Xem đơn hàng đã đóng gói, tài xế nhận giao và cập nhật vị trí thực tế trên tuyến đường Đà Nẵng cho khách hàng theo dõi.
            </p>
          </div>
          <button type="button" className="ps-outline-cta" onClick={loadOrders} style={{ background: "#fff" }}>
            <i className="fa-solid fa-rotate" /> Làm mới
          </button>
        </div>
      </section>

      <div
        className="ps-header-container"
        style={{
          paddingTop: 24,
          paddingBottom: 80,
          fontFamily: '"Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        {/* 3 Summary KPIs */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 20 }}>
          <div className="ps-kpi-card">
            <span>Chờ đóng gói / Chờ tài xế nhận</span>
            <strong style={{ color: "#d97706" }}>{waitingOrders.length} đơn</strong>
          </div>
          <div className="ps-kpi-card">
            <span>Tài xế đang giao trên đường</span>
            <strong style={{ color: "#1d4ed8" }}>{activeOrders.length} đơn</strong>
          </div>
          <div className="ps-kpi-card">
            <span>Đã giao thành công</span>
            <strong style={{ color: "#15803d" }}>{doneOrders.length} đơn</strong>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="ps-home-tabs" style={{ marginBottom: 20 }}>
          <button type="button" className={`ps-tab-btn ${tab === "waiting" ? "active" : ""}`} onClick={() => setTab("waiting")}>
            <i className="fa-solid fa-box-open" /> Đóng gói &amp; Chờ nhận ({waitingOrders.length})
          </button>
          <button type="button" className={`ps-tab-btn ${tab === "active" ? "active" : ""}`} onClick={() => setTab("active")}>
            <i className="fa-solid fa-motorcycle" /> Đang giao hàng ({activeOrders.length})
          </button>
          <button type="button" className={`ps-tab-btn ${tab === "done" ? "active" : ""}`} onClick={() => setTab("done")}>
            <i className="fa-solid fa-circle-check" /> Đã giao xong ({doneOrders.length})
          </button>
        </div>

        {loading ? (
          <div className="ps-no-results">Đang tải danh sách đơn giao hàng...</div>
        ) : visibleOrders.length === 0 ? (
          <div className="ps-no-results">Không có đơn hàng nào trong mục này.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {visibleOrders.map((ord) => {
              const stageKey = ord.delivery?.stage || "CONFIRMED";
              const stageIdx = getDeliveryStageIndex(stageKey);
              const stageMeta = getDeliveryStageMeta(stageKey);
              const sm = getShippingMethod(ord.shippingMethod);

              return (
                <div
                  key={ord.id}
                  style={{
                    background: "#ffffff",
                    border: "1px solid #e5e7eb",
                    borderRadius: 16,
                    padding: 20,
                    boxShadow: "0 4px 14px rgba(0,0,0,0.03)",
                  }}
                >
                  {/* Top Row */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, paddingBottom: 12, borderBottom: "1px solid #f3f4f6" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 16 }}>Đơn #{ord.code}</strong>
                      <span style={{ fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: sm.bg, color: sm.color }}>
                        <i className={sm.icon} style={{ marginRight: 5 }} />
                        {sm.shortLabel}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: "#fff7ed", color: "#C2410C" }}>
                        <i className={stageMeta.icon} style={{ marginRight: 5 }} />
                        {stageMeta.label}
                      </span>
                    </div>
                    <div style={{ fontSize: 14 }}>
                      Thu hộ / Tổng:{" "}
                      <strong style={{ color: "#C2410C", fontSize: 16 }}>
                        {ord.paymentMethod === "COD" ? formatVnd(ord.total) : "0₫ (Đã thanh toán)"}
                      </strong>
                    </div>
                  </div>

                  {/* 5-Stage Progress Bar */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, margin: "14px 0" }}>
                    {DELIVERY_STAGES.map((st, i) => {
                      const reached = i <= stageIdx;
                      return (
                        <div
                          key={st.key}
                          style={{
                            padding: "8px 6px",
                            borderRadius: 10,
                            textAlign: "center",
                            fontSize: 11.5,
                            fontWeight: reached ? 700 : 500,
                            background: reached ? "#fff7ed" : "#f9fafb",
                            color: reached ? "#C2410C" : "#9ca3af",
                            border: reached ? "1px solid #fdba74" : "1px solid #e5e7eb",
                          }}
                        >
                          <i className={st.icon} style={{ display: "block", marginBottom: 4, fontSize: 14 }} />
                          {st.label}
                        </div>
                      );
                    })}
                  </div>

                  {/* Customer & Driver Info */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14, fontSize: 13.5 }}>
                    <div style={{ background: "#f9fafb", padding: 12, borderRadius: 12 }}>
                      <div style={{ fontSize: 12, color: "#6b7280", fontWeight: 700, marginBottom: 4 }}>NGƯỜI NHẬN HÀNG</div>
                      <strong>{ord.customer?.name}</strong> —{" "}
                      <a href={`tel:${ord.customer?.phone}`} style={{ color: "#C2410C", fontWeight: 700 }}>
                        {ord.customer?.phone}
                      </a>
                      <div style={{ color: "#374151", marginTop: 4 }}>{ord.customer?.address}</div>
                      <div style={{ fontSize: 12, color: "#6b7280", marginTop: 6 }}>
                        {ord.items.map((it) => `${it.name} ×${it.qty}`).join(" • ")}
                      </div>
                    </div>

                    <div style={{ background: "#eff6ff", padding: 12, borderRadius: 12, border: "1px solid #bfdbfe" }}>
                      <div style={{ fontSize: 12, color: "#1d4ed8", fontWeight: 700, marginBottom: 4 }}>
                        TÀI XẾ &amp; VỊ TRÍ HIỆN TẠI
                      </div>
                      {ord.delivery?.driverName ? (
                        <>
                          <strong>{ord.delivery.driverName}</strong> ({ord.delivery.driverPhone}) • Biển số{" "}
                          <strong>{ord.delivery.driverPlate || "43C1-682.19"}</strong>
                        </>
                      ) : (
                        <span style={{ color: "#6b7280" }}>Chưa có tài xế nhận đơn</span>
                      )}
                      <div style={{ color: "#1e3a8a", marginTop: 6, fontWeight: 600 }}>
                        <i className="fa-solid fa-location-crosshairs" style={{ marginRight: 6 }} />
                        {ord.delivery?.location || "Đang chờ cập nhật vị trí tại Kho PetShop 129 Mỹ Thị"}
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
                    {stageKey === "CONFIRMED" && (
                      <button
                        type="button"
                        className="ps-outline-cta"
                        disabled={busyId === ord.id}
                        onClick={() => handleQuickPack(ord)}
                      >
                        <i className="fa-solid fa-box-open" /> 1. Đánh dấu Đã đóng gói
                      </button>
                    )}
                    {(stageKey === "CONFIRMED" || stageKey === "PACKED") && (
                      <button
                        type="button"
                        className="ps-primary-cta"
                        disabled={busyId === ord.id}
                        onClick={() => handleQuickPickup(ord)}
                      >
                        <i className="fa-solid fa-motorcycle" /> 2. Tài xế nhận &amp; Rời kho
                      </button>
                    )}
                    {stageKey !== "DELIVERED" && (
                      <button
                        type="button"
                        className="ps-outline-cta"
                        disabled={busyId === ord.id}
                        onClick={() => openTrackingModal(ord)}
                      >
                        <i className="fa-solid fa-route" /> Cập nhật vị trí / Đổi tài xế
                      </button>
                    )}
                    {(stageKey === "PICKED_UP" || stageKey === "IN_TRANSIT") && (
                      <button
                        type="button"
                        className="ps-primary-cta"
                        style={{ background: "#15803d" }}
                        disabled={busyId === ord.id}
                        onClick={() =>
                          updateDelivery(
                            ord.id,
                            {
                              stage: "DELIVERED",
                              location: "Đã tới địa chỉ khách hàng & bàn giao thành công",
                              note: "Khách đã nhận đủ hàng.",
                            },
                            `Đã hoàn tất giao đơn #${ord.code}!`
                          )
                        }
                      >
                        <i className="fa-solid fa-check-double" /> Xác nhận đã giao xong
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Update Route & Driver Modal */}
      {trackingOrder && (
        <div className="ps-modal-backdrop" onClick={() => setTrackingOrder(null)}>
          <div className="ps-modal-card" style={{ maxWidth: 540, padding: 24 }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="ps-modal-close" onClick={() => setTrackingOrder(null)}>
              <i className="fa-solid fa-xmark" />
            </button>
            <h3 style={{ marginTop: 0 }}>Cập nhật giao hàng — Đơn #{trackingOrder.code}</h3>
            <form onSubmit={handleSubmitTracking} className="ps-checkout-form">
              <label>
                Trạng thái chặng giao hàng
                <select value={stageInput} onChange={(e) => setStageInput(e.target.value)}>
                  {DELIVERY_STAGES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.step}. {s.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Tài xế phụ trách
                <select value={driverIdx} onChange={(e) => setDriverIdx(Number(e.target.value))}>
                  {PETSHOP_DRIVERS.map((d, idx) => (
                    <option key={d.phone} value={idx}>
                      {d.name} — {d.phone} ({d.plate} • {d.vehicle})
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Vị trí hiện tại của tài xế (hiển thị trực tiếp cho khách)
                <input
                  type="text"
                  required
                  value={locationInput}
                  onChange={(e) => setLocationInput(e.target.value)}
                  placeholder="VD: Đang qua Cầu Rồng, cách nhà khách 1km..."
                />
              </label>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {DANANG_ROUTE_PRESETS.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setLocationInput(loc)}
                    style={{
                      fontSize: 11.5,
                      padding: "4px 9px",
                      borderRadius: 999,
                      border: "1px solid #fed7aa",
                      background: locationInput === loc ? "#C2410C" : "#fff7ed",
                      color: locationInput === loc ? "#fff" : "#9a3412",
                      cursor: "pointer",
                    }}
                  >
                    {loc}
                  </button>
                ))}
              </div>

              <label>
                Ghi chú chặng (tùy chọn)
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="VD: Đã gọi trước cho khách, dự kiến 10 phút nữa tới"
                />
              </label>

              <button type="submit" className="ps-primary-cta" disabled={busyId === trackingOrder.id} style={{ justifyContent: "center" }}>
                <i className="fa-solid fa-paper-plane" /> Lưu cập nhật lộ trình
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
