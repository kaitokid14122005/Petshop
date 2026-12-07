"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import ShopHeader from "../../components/ShopHeader";
import { useCart } from "../../context/CartContext";
import { formatVnd, PRODUCT_GROUPS } from "../../data/products";
import { getShippingMethod } from "../../lib/shipping";
import { getDeliveryStageMeta } from "../../lib/delivery";

const STATUS_OPTIONS = [
  { value: "PENDING", label: "Chờ xác nhận" },
  { value: "SHIPPING", label: "Đang giao hàng" },
  { value: "COMPLETED", label: "Hoàn thành" },
  { value: "CANCELLED", label: "Đã hủy" },
];

const EMPTY_FORM = {
  name: "",
  group: "DOG",
  subCategory: "Thức ăn cho chó",
  price: "",
  oldPrice: "",
  stock: 30,
  badge: "Mới về",
  image: "/asset/images/anhthucan.png",
  variantsText: "500g, 1.5kg",
  sizesText: "",
  colorsText: "",
  description: "",
};

const EMPTY_VOUCHER = {
  code: "",
  title: "",
  description: "",
  discountType: "FIXED",
  discountValue: "",
  maxDiscount: "",
  minOrder: 0,
  usageLimit: 100,
};

export default function AdminDashboardPage() {
  const { user, products, refreshProducts, refreshVouchers, showNotice } = useCart();
  const [tab, setTab] = useState("orders"); // "orders" | "products" | "vouchers" | "customers" | "support"
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [adminVouchers, setAdminVouchers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [chatThreads, setChatThreads] = useState([]);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [threadMessages, setThreadMessages] = useState([]);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [vForm, setVForm] = useState(EMPTY_VOUCHER);
  const [adminReviews, setAdminReviews] = useState({ productReviews: [], storeFeedbacks: [] });
  const [revReplyMap, setRevReplyMap] = useState({});
  const [boardingOrder, setBoardingOrder] = useState(null);
  const [boardingNote, setBoardingNote] = useState("");
  const [boardingMedia, setBoardingMedia] = useState(null);
  const [uploadingBoarding, setUploadingBoarding] = useState(false);

  const loadAllOrders = useCallback(async () => {
    setLoadingOrders(true);
    try {
      const res = await fetch("/api/orders?scope=all", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  const loadAllVouchers = useCallback(async () => {
    try {
      const res = await fetch("/api/vouchers?scope=all", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setAdminVouchers(data.vouchers || []);
      }
    } catch {}
  }, []);

  const loadCustomers = useCallback(async () => {
    try {
      const res = await fetch("/api/customers", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCustomers(data.customers || []);
      }
    } catch {}
  }, []);

  const loadAdminReviews = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/reviews", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setAdminReviews({
          productReviews: Array.isArray(data.productReviews) ? data.productReviews : [],
          storeFeedbacks: Array.isArray(data.storeFeedbacks) ? data.storeFeedbacks : [],
        });
      }
    } catch {}
  }, []);

  const loadChatThreads = useCallback(async () => {
    try {
      const res = await fetch("/api/chat?scope=all", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list = data.threads || [];
        setChatThreads(list);
        setActiveThreadId((prev) => prev || list[0]?.threadId || null);
      }
    } catch {}
  }, []);

  const loadThreadMessages = useCallback(async (tid) => {
    if (!tid) return;
    try {
      const res = await fetch(`/api/chat?threadId=${encodeURIComponent(tid)}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setThreadMessages(data.messages || []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (user?.role === "admin") {
      loadAllOrders();
      loadAllVouchers();
      loadCustomers();
      loadChatThreads();
      loadAdminReviews();
    }
  }, [user, loadAllOrders, loadAllVouchers, loadCustomers, loadChatThreads, loadAdminReviews]);

  useEffect(() => {
    if (user?.role !== "admin" || tab !== "support") return;
    loadChatThreads();
    if (activeThreadId) loadThreadMessages(activeThreadId);
    const timer = setInterval(() => {
      loadChatThreads();
      if (activeThreadId) loadThreadMessages(activeThreadId);
    }, 4000);
    return () => clearInterval(timer);
  }, [user, tab, activeThreadId, loadChatThreads, loadThreadMessages]);

  const handleSendAdminReply = async (e) => {
    e.preventDefault();
    const text = replyText.trim();
    if (!text || !activeThreadId || sendingReply) return;
    setSendingReply(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: activeThreadId, message: text }),
      });
      const data = await res.json();
      if (res.ok) {
        setThreadMessages((prev) => [...prev, data.message]);
        setReplyText("");
        loadChatThreads();
      } else {
        showNotice(data.error || "Không thể gửi phản hồi.");
      }
    } finally {
      setSendingReply(false);
    }
  };

  const stats = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== "CANCELLED");
    const revenue = validOrders.reduce((s, o) => s + (o.total || 0), 0);
    const pending = orders.filter((o) => o.status === "PENDING").length;
    return {
      revenue,
      totalOrders: orders.length,
      pending,
      totalProducts: products.length,
    };
  }, [orders, products]);

  const handleStatusChange = async (orderId, newStatus) => {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (res.ok) {
      showNotice("Đã cập nhật trạng thái đơn hàng!");
      loadAllOrders();
    }
  };

  const openAddModal = () => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (p) => {
    setEditingProduct(p);
    setForm({
      name: p.name,
      group: p.group,
      subCategory: p.subCategory,
      price: p.price,
      oldPrice: p.oldPrice || "",
      stock: p.stock ?? 30,
      badge: p.badge || "",
      image: p.image || "",
      variantsText: (p.variants || []).join(", "),
      sizesText: (p.sizes || []).join(", "),
      colorsText: (p.colors || []).join(", "),
      description: p.description || "",
    });
    setModalOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      group: form.group,
      subCategory: form.subCategory,
      price: Number(form.price),
      oldPrice: form.oldPrice ? Number(form.oldPrice) : null,
      stock: Number(form.stock),
      badge: form.badge,
      image: form.image,
      variants: form.variantsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      sizes: (form.sizesText || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      colors: (form.colorsText || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      description: form.description,
    };

    const url = editingProduct ? `/api/products/${editingProduct.id}` : "/api/products";
    const method = editingProduct ? "PUT" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      showNotice(editingProduct ? "Đã cập nhật sản phẩm!" : "Đã thêm sản phẩm mới!");
      setModalOpen(false);
      refreshProducts();
    } else {
      const err = await res.json().catch(() => ({}));
      showNotice(err.error || "Lưu sản phẩm thất bại.");
    }
  };

  const handleDeleteProduct = async (p) => {
    if (!window.confirm(`Xóa sản phẩm "${p.name}" khỏi cửa hàng?`)) return;
    const res = await fetch(`/api/products/${p.id}`, { method: "DELETE" });
    if (res.ok) {
      showNotice("Đã xóa sản phẩm.");
      refreshProducts();
    }
  };

  const handleCreateVoucher = async (e) => {
    e.preventDefault();
    const res = await fetch("/api/vouchers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(vForm),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      showNotice(`Đã tạo mã giảm giá ${data.voucher.code}!`);
      setVoucherModalOpen(false);
      setVForm(EMPTY_VOUCHER);
      loadAllVouchers();
      refreshVouchers();
    } else {
      showNotice(data.error || "Không thể tạo voucher.");
    }
  };

  const handleToggleVoucher = async (vc) => {
    const res = await fetch(`/api/vouchers/${vc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !vc.isActive }),
    });
    if (res.ok) {
      showNotice(vc.isActive ? `Đã tạm ngưng mã ${vc.code}.` : `Đã kích hoạt mã ${vc.code}.`);
      loadAllVouchers();
      refreshVouchers();
    }
  };

  const handleDeleteVoucher = async (vc) => {
    if (!window.confirm(`Xóa mã giảm giá "${vc.code}"?`)) return;
    const res = await fetch(`/api/vouchers/${vc.id}`, { method: "DELETE" });
    if (res.ok) {
      showNotice(`Đã xóa mã ${vc.code}.`);
      loadAllVouchers();
      refreshVouchers();
    }
  };

  if (!user || user.role !== "admin") {
    return (
      <div className="petshop-home-page">
        <ShopHeader activePage="admin" />
        <div className="ps-container" style={{ padding: "64px 20px", textAlign: "center", fontFamily: "sans-serif" }}>
          <img src="/asset/images/Lock.png" alt="Restricted" style={{ width: 52, marginBottom: 12 }} />
          <h2>Khu vực dành cho Quản trị viên PetShop</h2>
          <p style={{ color: "#6b7280", marginBottom: 20 }}>
            Vui lòng đăng nhập bằng tài khoản Quản trị viên để quản lý sản phẩm, voucher và duyệt đơn hàng.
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
      <ShopHeader activePage="admin" />

      <div className="ps-container ps-admin-wrap">
        <div className="ps-admin-head">
          <div>
            <span className="ps-eyebrow">TRUNG TÂM ĐIỀU HÀNH NGƯỜI BÁN</span>
            <h1>Quản Trị Cửa Hàng & Đơn Hàng PetShop</h1>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link href="/shipper" className="ps-outline-cta" style={{ background: "#fff" }}>
              <i className="fa-solid fa-motorcycle" /> Điều phối Tài xế
            </Link>
            <button type="button" className="ps-outline-cta" onClick={() => { loadAllOrders(); loadAllVouchers(); }}>
              <i className="fa-solid fa-rotate" /> Làm mới
            </button>
            <button type="button" className="ps-outline-cta" onClick={() => { setVForm(EMPTY_VOUCHER); setVoucherModalOpen(true); }}>
              <i className="fa-solid fa-ticket" /> Tạo Voucher
            </button>
            <button type="button" className="ps-primary-cta" onClick={openAddModal}>
              <i className="fa-solid fa-plus" /> Thêm sản phẩm mới
            </button>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="ps-admin-kpis">
          <div className="ps-kpi-card">
            <span>Tổng doanh thu</span>
            <strong style={{ color: "#ea580c" }}>{formatVnd(stats.revenue)}</strong>
          </div>
          <div className="ps-kpi-card">
            <span>Tổng đơn hàng</span>
            <strong>{stats.totalOrders}</strong>
          </div>
          <div className="ps-kpi-card">
            <span>Chờ xác nhận</span>
            <strong style={{ color: "#d97706" }}>{stats.pending}</strong>
          </div>
          <div className="ps-kpi-card">
            <span>Sản phẩm đang bán</span>
            <strong style={{ color: "#059669" }}>{stats.totalProducts}</strong>
          </div>
        </div>

        {/* Admin Tabs */}
        <div className="ps-home-tabs" style={{ marginBottom: 20 }}>
          <button
            type="button"
            className={`ps-tab-btn ${tab === "orders" ? "active" : ""}`}
            onClick={() => setTab("orders")}
          >
            <i className="fa-solid fa-clipboard-list" /> Quản lý Đơn hàng ({orders.length})
          </button>
          <button
            type="button"
            className={`ps-tab-btn ${tab === "products" ? "active" : ""}`}
            onClick={() => setTab("products")}
          >
            <i className="fa-solid fa-box-open" /> Quản lý Sản phẩm & Kho ({products.length})
          </button>
          <button
            type="button"
            className={`ps-tab-btn ${tab === "vouchers" ? "active" : ""}`}
            onClick={() => setTab("vouchers")}
          >
            <i className="fa-solid fa-ticket" /> Khuyến mãi & Voucher ({adminVouchers.length})
          </button>
          <button
            type="button"
            className={`ps-tab-btn ${tab === "customers" ? "active" : ""}`}
            onClick={() => setTab("customers")}
          >
            <i className="fa-solid fa-crown" /> Khách hàng &amp; Hạng ({customers.length})
          </button>
          <button
            type="button"
            className={`ps-tab-btn ${tab === "support" ? "active" : ""}`}
            onClick={() => setTab("support")}
          >
            <i className="fa-solid fa-headset" /> Tư vấn 24/7 ({chatThreads.length})
          </button>
          <button
            type="button"
            className={`ps-tab-btn ${tab === "analytics" ? "active" : ""}`}
            onClick={() => {
              setTab("analytics");
              loadAdminReviews();
            }}
          >
            <i className="fa-solid fa-chart-column" /> Thống kê &amp; Đánh giá ({adminReviews.productReviews.length})
          </button>
        </div>

        {tab === "orders" ? (
          loadingOrders ? (
            <div className="ps-no-results">Đang tải đơn hàng...</div>
          ) : orders.length === 0 ? (
            <div className="ps-no-results">Chưa có khách đặt đơn hàng nào.</div>
          ) : (
            <div className="ps-admin-table-wrap">
              <table className="ps-admin-table">
                <thead>
                  <tr>
                    <th>Mã đơn</th>
                    <th>Khách hàng & Địa chỉ</th>
                    <th>Sản phẩm đặt</th>
                    <th>Thanh toán</th>
                    <th>Tổng tiền</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((ord) => (
                    <tr key={ord.id}>
                      <td>
                        <strong>#{ord.code}</strong>
                        <div style={{ fontSize: 11.5, color: "#6b7280" }}>
                          {new Date(ord.createdAt).toLocaleString("vi-VN")}
                        </div>
                      </td>
                      <td>
                        <strong>{ord.customer?.name}</strong> — {ord.customer?.phone}
                        <div style={{ fontSize: 12, color: "#4b5563" }}>{ord.customer?.address}</div>
                        {ord.appointment && (
                          <div style={{ fontSize: 12, color: "#6d28d9", fontWeight: 600, marginTop: 3 }}>
                            <i className="fa-solid fa-calendar-check" style={{ marginRight: 4 }} />
                            Hẹn Spa: {ord.appointment.date} lúc {ord.appointment.slot}
                            {ord.appointment.petInfo ? ` (${ord.appointment.petInfo})` : ""}
                            {ord.checkedInAt ? " • ✓ Đã Check-in" : ""}
                          </div>
                        )}
                        {ord.orderType !== "SERVICE" && ord.status !== "CANCELLED" && (
                          <div style={{ fontSize: 12, color: "#1d4ed8", fontWeight: 600, marginTop: 3 }}>
                            <i className="fa-solid fa-motorcycle" style={{ marginRight: 4 }} />
                            {getDeliveryStageMeta(ord.delivery?.stage).label}
                            {ord.delivery?.driverName ? ` • TX: ${ord.delivery.driverName}` : ""}
                            {ord.delivery?.location ? ` (${ord.delivery.location})` : ""}
                          </div>
                        )}
                        {ord.customer?.note && (
                          <div style={{ fontSize: 11.5, color: "#d97706" }}>Ghi chú: {ord.customer.note}</div>
                        )}
                        {ord.cancelReason && (
                          <div style={{ fontSize: 11.5, color: "#b91c1c", fontWeight: 600, marginTop: 2 }}>
                            Lý do hủy: {ord.cancelReason}
                          </div>
                        )}
                      </td>
                      <td>
                        {ord.items.map((it) => (
                          <div key={it.key} style={{ fontSize: 12.5 }}>
                            • {it.name} ({it.variant}) × <strong>{it.qty}</strong>
                          </div>
                        ))}
                      </td>
                      <td>
                        <div>{ord.paymentMethod}</div>
                        {(() => {
                          const sm = getShippingMethod(ord.shippingMethod);
                          return (
                            <span style={{ display: "inline-block", marginTop: 4, fontSize: 11.5, fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: sm.bg, color: sm.color }}>
                              <i className={sm.icon} style={{ marginRight: 4 }} />
                              {sm.shortLabel}
                            </span>
                          );
                        })()}
                      </td>
                      <td>
                        <strong style={{ color: "#ea580c" }}>{formatVnd(ord.total)}</strong>
                      </td>
                      <td>
                        <select
                          value={ord.status}
                          onChange={(e) => handleStatusChange(ord.id, e.target.value)}
                          className="ps-status-select"
                        >
                          {STATUS_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value}>
                              {ord.orderType === "SERVICE" && s.value === "SHIPPING"
                                ? "Đang làm dịch vụ"
                                : s.label}
                            </option>
                          ))}
                        </select>
                        {ord.appointment && !ord.checkedInAt && ord.status === "PENDING" && (
                          <button
                            type="button"
                            className="ps-sm-btn"
                            style={{ marginTop: 6, background: "#f5f3ff", color: "#6d28d9", borderColor: "#c4b5fd" }}
                            onClick={async () => {
                              const res = await fetch(`/api/orders/${ord.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ checkIn: true }),
                              });
                              if (res.ok) {
                                showNotice(`Đã Check-in khách #${ord.code} tại Shop!`);
                                loadAllOrders();
                              }
                            }}
                          >
                            <i className="fa-solid fa-user-check" /> Check-in tại Shop
                          </button>
                        )}
                        {ord.paymentConfirmedAt && (
                          <div style={{ marginTop: 6, fontSize: 11.5, fontWeight: 700, color: "#15803d" }}>
                            ✓ Khách báo đã CK VietQR
                          </div>
                        )}
                        {ord.orderType !== "PRODUCT" && ord.status !== "CANCELLED" && (
                          <button
                            type="button"
                            className="ps-sm-btn"
                            style={{ marginTop: 6, background: "#f0fdf4", color: "#166534", borderColor: "#86efac" }}
                            onClick={() => {
                              setBoardingOrder(ord);
                              setBoardingNote("");
                              setBoardingMedia(null);
                            }}
                          >
                            <i className="fa-solid fa-paw" /> Nhật ký gửi bé ({ord.boardingLogs?.length || 0})
                          </button>
                        )}
                        {ord.returnRequest?.status === "PENDING" && (
                          <div style={{ marginTop: 8, padding: 8, borderRadius: 8, background: "#fef3c7", border: "1px solid #fcd34d", fontSize: 11.5 }}>
                            <strong style={{ color: "#92400e" }}>Yêu cầu đổi trả:</strong>
                            <div style={{ margin: "2px 0 6px" }}>{ord.returnRequest.reason}</div>
                            <div style={{ display: "flex", gap: 4 }}>
                              <button
                                type="button"
                                className="ps-sm-btn"
                                style={{ background: "#16a34a", color: "#fff", border: "none" }}
                                onClick={async () => {
                                  const res = await fetch(`/api/orders/${ord.id}`, {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ action: "resolve_return", decision: "APPROVED", adminNote: "Đã duyệt và hoàn tiền vào Ví PetShop Pay" }),
                                  });
                                  if (res.ok) {
                                    showNotice(`Đã duyệt đổi trả & hoàn tiền ví đơn #${ord.code}`);
                                    loadAllOrders();
                                  }
                                }}
                              >
                                Duyệt &amp; Hoàn ví
                              </button>
                              <button
                                type="button"
                                className="ps-sm-btn ps-danger"
                                onClick={async () => {
                                  const res = await fetch(`/api/orders/${ord.id}`, {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ action: "resolve_return", decision: "REJECTED", adminNote: "Chưa đủ điều kiện đổi trả" }),
                                  });
                                  if (res.ok) {
                                    showNotice(`Đã từ chối yêu cầu đổi trả đơn #${ord.code}`);
                                    loadAllOrders();
                                  }
                                }}
                              >
                                Từ chối
                              </button>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === "products" ? (
          <div className="ps-admin-table-wrap">
            <table className="ps-admin-table">
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th>Nhóm / Danh mục</th>
                  <th>Giá bán</th>
                  <th>Tồn kho</th>
                  <th>Đã bán</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <img
                          src={p.image}
                          alt={p.name}
                          style={{ width: 46, height: 46, borderRadius: 8, objectFit: "cover" }}
                          onError={(e) => {
                            e.currentTarget.src = "/asset/images/anhthucan.png";
                          }}
                        />
                        <strong>{p.name}</strong>
                      </div>
                    </td>
                    <td>
                      {p.group} — <span style={{ color: "#6b7280" }}>{p.subCategory}</span>
                    </td>
                    <td>
                      <strong style={{ color: "#ea580c" }}>{formatVnd(p.price)}</strong>
                    </td>
                    <td>
                      <strong style={{ color: (p.stock ?? 50) <= 5 ? "#dc2626" : "#059669" }}>
                        {p.stock ?? 50}
                      </strong>
                    </td>
                    <td>{p.sold || 0}</td>
                    <td>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button type="button" className="ps-sm-btn" onClick={() => openEditModal(p)}>
                          <i className="fa-regular fa-pen-to-square" /> Sửa
                        </button>
                        <button
                          type="button"
                          className="ps-sm-btn ps-sm-danger"
                          onClick={() => handleDeleteProduct(p)}
                        >
                          <i className="fa-regular fa-trash-can" /> Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : tab === "vouchers" ? (
          <div className="ps-admin-table-wrap">
            <table className="ps-admin-table">
              <thead>
                <tr>
                  <th>Mã Voucher</th>
                  <th>Chương trình</th>
                  <th>Loại / Mức giảm</th>
                  <th>Đơn tối thiểu</th>
                  <th>Lượt dùng</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {adminVouchers.map((vc) => (
                  <tr key={vc.id}>
                    <td><strong style={{ color: "#ea580c" }}>{vc.code}</strong></td>
                    <td>
                      <strong>{vc.title}</strong>
                      <div style={{ fontSize: 12, color: "#6b7280" }}>{vc.description}</div>
                    </td>
                    <td>
                      {vc.discountType === "PERCENT"
                        ? `${vc.discountValue}%${vc.maxDiscount ? ` (tối đa ${formatVnd(vc.maxDiscount)})` : ""}`
                        : vc.discountType === "FREESHIP"
                        ? `Freeship (${formatVnd(vc.discountValue)})`
                        : formatVnd(vc.discountValue)}
                    </td>
                    <td>{formatVnd(vc.minOrder)}</td>
                    <td>{vc.usedCount} / {vc.usageLimit}</td>
                    <td>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          padding: "3px 10px",
                          borderRadius: 999,
                          background: vc.isActive ? "#dcfce7" : "#f3f4f6",
                          color: vc.isActive ? "#15803d" : "#6b7280",
                        }}
                      >
                        {vc.isActive ? "Đang chạy" : "Tạm ngưng"}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" className="ps-sm-btn" onClick={() => handleToggleVoucher(vc)}>
                          {vc.isActive ? "Tạm ngưng" : "Kích hoạt"}
                        </button>
                        <button type="button" className="ps-sm-btn ps-sm-danger" onClick={() => handleDeleteVoucher(vc)}>
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {tab === "customers" && (
          <div className="ps-admin-table-wrap">
            <table className="ps-admin-table">
              <thead>
                <tr>
                  <th>Khách hàng</th>
                  <th>Liên hệ</th>
                  <th>Số đơn hợp lệ</th>
                  <th>Tổng chi tiêu</th>
                  <th>Cấp bậc thành viên</th>
                  <th>Quyền lợi tự động</th>
                </tr>
              </thead>
              <tbody>
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", color: "#6b7280", padding: 24 }}>
                      Chưa có tài khoản khách hàng nào.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.name}</strong>
                        <div style={{ fontSize: 11.5, color: "#6b7280" }}>ID: {c.id}</div>
                      </td>
                      <td>
                        <div>{c.email || "—"}</div>
                        <div style={{ fontSize: 12, color: "#6b7280" }}>{c.phone || "—"}</div>
                      </td>
                      <td><strong>{c.orderCount}</strong> đơn</td>
                      <td><strong style={{ color: "#ea580c" }}>{formatVnd(c.totalSpent)}</strong></td>
                      <td>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            fontSize: 12,
                            fontWeight: 700,
                            padding: "4px 10px",
                            borderRadius: 999,
                            background: c.tier.bg,
                            color: c.tier.color,
                            border: `1px solid ${c.tier.border}`,
                          }}
                        >
                          <i className={c.tier.icon} /> {c.tier.name}
                        </span>
                      </td>
                      <td style={{ fontSize: 12.5, color: "#374151" }}>
                        {c.tier.discountPercent > 0 ? `Giảm ${c.tier.discountPercent}%` : "Tích lũy cơ bản"}
                        {c.tier.freeShip ? " + Freeship mọi đơn" : ""}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "support" && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "320px 1fr",
              gap: 16,
              background: "#fff",
              border: "1px solid #e5e7eb",
              borderRadius: 16,
              overflow: "hidden",
              minHeight: 460,
            }}
          >
            {/* Thread list */}
            <div style={{ borderRight: "1px solid #e5e7eb", background: "#f9fafb", overflowY: "auto", maxHeight: 540 }}>
              <div style={{ padding: "12px 14px", borderBottom: "1px solid #e5e7eb", fontWeight: 700, fontSize: 13.5, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Hội thoại khách hàng ({chatThreads.length})</span>
                <button type="button" className="ps-sm-btn" onClick={loadChatThreads}>Làm mới</button>
              </div>
              {chatThreads.length === 0 ? (
                <div style={{ padding: 20, fontSize: 13, color: "#6b7280", textAlign: "center" }}>
                  Chưa có khách nhắn tin tư vấn.
                </div>
              ) : (
                chatThreads.map((t) => {
                  const selected = t.threadId === activeThreadId;
                  const needsReply = t.lastSenderRole === "customer";
                  return (
                    <button
                      key={t.threadId}
                      type="button"
                      onClick={() => {
                        setActiveThreadId(t.threadId);
                        loadThreadMessages(t.threadId);
                      }}
                      style={{
                        width: "100%",
                        textAlign: "left",
                        padding: "12px 14px",
                        border: "none",
                        borderBottom: "1px solid #f3f4f6",
                        background: selected ? "#fff7ed" : "#ffffff",
                        cursor: "pointer",
                        display: "block",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                        <strong style={{ fontSize: 13.5, color: "#111827" }}>{t.customerName}</strong>
                        {needsReply && (
                          <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 7px", borderRadius: 999, background: "#fee2e2", color: "#b91c1c" }}>
                            Chờ trả lời
                          </span>
                        )}
                      </div>
                      {t.customerPhone && (
                        <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>{t.customerPhone}</div>
                      )}
                      {t.productName && (
                        <div style={{ fontSize: 11.5, color: "#ea580c", fontWeight: 600, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          SP: {t.productName}
                        </div>
                      )}
                      <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {t.lastSenderRole === "admin" ? "Bạn: " : ""}{t.lastMessage}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Active thread messages & reply box */}
            <div style={{ display: "flex", flexDirection: "column", height: 540 }}>
              {!activeThreadId ? (
                <div style={{ flex: 1, display: "grid", placeItems: "center", color: "#6b7280", fontSize: 14 }}>
                  Chọn một hội thoại bên trái để tư vấn khách hàng 24/7.
                </div>
              ) : (
                <>
                  <div style={{ padding: "12px 16px", borderBottom: "1px solid #e5e7eb", background: "#fff" }}>
                    {(() => {
                      const active = chatThreads.find((x) => x.threadId === activeThreadId);
                      return (
                        <div>
                          <strong>{active?.customerName || "Khách hàng"}</strong>
                          {active?.customerPhone && <span style={{ marginLeft: 8, color: "#6b7280", fontSize: 13 }}>({active.customerPhone})</span>}
                          {active?.productName && (
                            <div style={{ fontSize: 12.5, color: "#ea580c", marginTop: 2 }}>
                              Đang quan tâm: <strong>{active.productName}</strong>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div style={{ flex: 1, overflowY: "auto", padding: 16, background: "#fafafa", display: "flex", flexDirection: "column", gap: 10 }}>
                    {threadMessages.map((m) => {
                      const isAdminMsg = m.senderRole === "admin";
                      return (
                        <div
                          key={m.id}
                          style={{
                            alignSelf: isAdminMsg ? "flex-end" : "flex-start",
                            maxWidth: "78%",
                            background: isAdminMsg ? "#ff8c00" : "#ffffff",
                            color: isAdminMsg ? "#ffffff" : "#1f2937",
                            border: isAdminMsg ? "none" : "1px solid #e5e7eb",
                            borderRadius: isAdminMsg ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                            padding: "9px 13px",
                            fontSize: 13.5,
                            lineHeight: 1.45,
                          }}
                        >
                          <div style={{ fontSize: 11, fontWeight: 700, opacity: 0.85, marginBottom: 2 }}>
                            {m.senderName}
                          </div>
                          <div>{m.message}</div>
                          <div style={{ fontSize: 10.5, opacity: 0.75, marginTop: 4, textAlign: "right" }}>
                            {new Date(m.createdAt).toLocaleString("vi-VN")}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <form
                    onSubmit={handleSendAdminReply}
                    style={{ display: "flex", gap: 8, padding: 12, borderTop: "1px solid #e5e7eb", background: "#fff" }}
                  >
                    <input
                      type="text"
                      placeholder="Nhập nội dung tư vấn trả lời khách hàng..."
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      style={{ flex: 1, border: "1px solid #d1d5db", borderRadius: 10, padding: "10px 12px", fontSize: 13.5, outline: "none" }}
                    />
                    <button type="submit" className="ps-primary-cta" disabled={sendingReply || !replyText.trim()}>
                      <i className="fa-solid fa-paper-plane" /> {sendingReply ? "Đang gửi..." : "Gửi tư vấn"}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        )}

        {tab === "analytics" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
            {/* Low stock alert + Top bestsellers */}
            <div className="ps-two-col">
              <div className="ps-acc-card" style={{ background: "#ffffff" }}>
                <h3 style={{ margin: "0 0 12px", fontSize: 17 }}>
                  <i className="fa-solid fa-triangle-exclamation" style={{ color: "#dc2626", marginRight: 8 }} />
                  Cảnh báo sắp hết hàng (Tồn kho ≤ 10)
                </h3>
                {(() => {
                  const lowStock = products.filter((p) => p.group !== "SERVICE" && Number(p.stock ?? 50) <= 10);
                  if (lowStock.length === 0) {
                    return <div className="ps-review-empty">Tất cả sản phẩm vật lý đều còn tồn kho an toàn (&gt; 10 món).</div>;
                  }
                  return (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {lowStock.map((p) => (
                        <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 10px", borderRadius: 10, background: "#fef2f2", border: "1px solid #fecaca", fontSize: 13 }}>
                          <span>
                            <strong>{p.name}</strong> — Còn <strong style={{ color: "#dc2626" }}>{p.stock}</strong> món
                          </span>
                          <button type="button" className="ps-sm-btn" onClick={() => openEditModal(p)}>
                            Nhập thêm kho
                          </button>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              <div className="ps-acc-card" style={{ background: "#ffffff" }}>
                <h3 style={{ margin: "0 0 12px", fontSize: 17 }}>
                  <i className="fa-solid fa-trophy" style={{ color: "#f59e0b", marginRight: 8 }} />
                  Top 5 sản phẩm &amp; dịch vụ bán chạy nhất
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {[...products]
                    .sort((a, b) => Number(b.sold || 0) - Number(a.sold || 0))
                    .slice(0, 5)
                    .map((p, idx) => (
                      <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 10px", borderRadius: 10, background: "#f9fafb", border: "1px solid #e5e7eb", fontSize: 13 }}>
                        <span>
                          <strong>#{idx + 1}</strong> {p.name}
                        </span>
                        <strong style={{ color: "#ea580c", whiteSpace: "nowrap" }}>{p.sold || 0} lượt mua</strong>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            {/* Product Reviews Management & Replies */}
            <div className="ps-acc-card" style={{ background: "#ffffff" }}>
              <h3 style={{ margin: "0 0 12px", fontSize: 17 }}>
                <i className="fa-solid fa-star" style={{ color: "#f59e0b", marginRight: 8 }} />
                Đánh giá sản phẩm từ khách hàng ({adminReviews.productReviews.length})
              </h3>
              {adminReviews.productReviews.length === 0 ? (
                <div className="ps-review-empty">Chưa có đánh giá sản phẩm nào.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {adminReviews.productReviews.map((rv) => (
                    <div key={rv.id} className="ps-review-item">
                      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                        <div>
                          <strong>{rv.authorName}</strong> đánh giá <strong>{rv.rating} ★</strong> cho{" "}
                          <strong style={{ color: "#ea580c" }}>{rv.productName}</strong>
                        </div>
                        <small style={{ color: "#9ca3af" }}>{new Date(rv.createdAt).toLocaleString("vi-VN")}</small>
                      </div>
                      {rv.comment && <p style={{ margin: "6px 0", fontSize: 13.5 }}>{rv.comment}</p>}
                      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                        <input
                          type="text"
                          placeholder="Trả lời đánh giá này với tư cách PetShop Đà Nẵng..."
                          value={revReplyMap[rv.id] !== undefined ? revReplyMap[rv.id] : rv.adminReply}
                          onChange={(e) => setRevReplyMap({ ...revReplyMap, [rv.id]: e.target.value })}
                          style={{ flex: 1, padding: "7px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                        />
                        <button
                          type="button"
                          className="ps-buy-btn"
                          onClick={async () => {
                            const replyVal = revReplyMap[rv.id] !== undefined ? revReplyMap[rv.id] : rv.adminReply;
                            const res = await fetch(`/api/products/${rv.productId}/reviews`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ reviewId: rv.id, reply: replyVal }),
                            });
                            if (res.ok) {
                              showNotice("Đã lưu phản hồi đánh giá!");
                              loadAdminReviews();
                            }
                          }}
                        >
                          Phản hồi
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Store Satisfaction Feedbacks */}
            <div className="ps-acc-card" style={{ background: "#ffffff" }}>
              <h3 style={{ margin: "0 0 12px", fontSize: 17 }}>
                <i className="fa-solid fa-face-smile" style={{ color: "#16a34a", marginRight: 8 }} />
                Phản hồi hài lòng về Shop &amp; Dịch vụ ({adminReviews.storeFeedbacks.length})
              </h3>
              {adminReviews.storeFeedbacks.length === 0 ? (
                <div className="ps-review-empty">Chưa có góp ý hài lòng nào.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {adminReviews.storeFeedbacks.map((fb) => (
                    <div key={fb.id} className="ps-review-item">
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                        <strong>
                          {fb.authorName} • {fb.rating} ★ ({fb.category})
                        </strong>
                        <small style={{ color: "#9ca3af" }}>{new Date(fb.createdAt).toLocaleString("vi-VN")}</small>
                      </div>
                      {fb.comment && <p style={{ margin: "4px 0 0", fontSize: 13 }}>{fb.comment}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal Đăng Nhật Ký Gửi Bé (Admin) */}
      {boardingOrder && (
        <div className="ps-modal-backdrop" onClick={() => setBoardingOrder(null)}>
          <div className="ps-modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="ps-modal-close" onClick={() => setBoardingOrder(null)}>
              <i className="fa-solid fa-xmark" />
            </button>
            <h3 style={{ marginTop: 0 }}>
              <i className="fa-solid fa-paw" style={{ color: "#16a34a", marginRight: 8 }} />
              Đăng nhật ký gửi bé #{boardingOrder.code}
            </h3>
            <form
              className="ps-checkout-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch(`/api/orders/${boardingOrder.id}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "boarding_log",
                    note: boardingNote,
                    mediaUrl: boardingMedia?.url || "",
                    mediaType: boardingMedia?.type || "image",
                  }),
                });
                if (res.ok) {
                  showNotice(`Đã gửi cập nhật nhật ký bé cưng cho đơn #${boardingOrder.code}!`);
                  setBoardingOrder(null);
                  loadAllOrders();
                } else {
                  const d = await res.json();
                  showNotice(d.error || "Không thể đăng nhật ký.");
                }
              }}
            >
              <label>
                Cập nhật tình trạng ăn uống / vui chơi hôm nay *
                <textarea
                  rows={3}
                  required={!boardingMedia}
                  placeholder="VD: Hôm nay bé ăn hết 2 bữa pate gà, đi dạo sân cỏ rất ngoan và ngủ ngon..."
                  value={boardingNote}
                  onChange={(e) => setBoardingNote(e.target.value)}
                />
              </label>
              <div>
                <label className="ps-review-upload-btn">
                  <input
                    type="file"
                    accept="image/*,video/*"
                    hidden
                    disabled={uploadingBoarding}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      const fd = new FormData();
                      fd.append("files", f);
                      setUploadingBoarding(true);
                      try {
                        const r = await fetch("/api/reviews/upload", { method: "POST", body: fd });
                        const d = await r.json();
                        if (r.ok && d.files?.[0]) {
                          setBoardingMedia(d.files[0]);
                        } else {
                          showNotice(d.error || "Tải tệp thất bại.");
                        }
                      } finally {
                        setUploadingBoarding(false);
                      }
                    }}
                  />
                  <i className="fa-solid fa-camera" />{" "}
                  {uploadingBoarding ? "Đang tải..." : boardingMedia ? "Đã đính kèm 1 ảnh/video (Bấm để đổi)" : "Đính kèm Ảnh / Video bé cưng"}
                </label>
              </div>
              <button type="submit" disabled={uploadingBoarding} className="ps-primary-cta">
                Đăng nhật ký cho chủ xem
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create Voucher Modal */}
      {voucherModalOpen && (
        <div className="ps-modal-backdrop" onClick={() => setVoucherModalOpen(false)}>
          <div className="ps-modal-card" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="ps-modal-close" onClick={() => setVoucherModalOpen(false)}>
              <i className="fa-solid fa-xmark" />
            </button>
            <h3 style={{ marginTop: 0 }}>Tạo Mã Khuyến Mãi / Voucher Mới</h3>
            <form onSubmit={handleCreateVoucher} className="ps-checkout-form">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 12 }}>
                <label>
                  Mã Code *
                  <input
                    type="text"
                    required
                    placeholder="VD: TET2026"
                    value={vForm.code}
                    onChange={(e) => setVForm({ ...vForm, code: e.target.value.toUpperCase() })}
                  />
                </label>
                <label>
                  Tên chương trình *
                  <input
                    type="text"
                    required
                    placeholder="VD: Giảm 30.000₫ mừng lễ"
                    value={vForm.title}
                    onChange={(e) => setVForm({ ...vForm, title: e.target.value })}
                  />
                </label>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                <label>
                  Loại giảm giá
                  <select
                    value={vForm.discountType}
                    onChange={(e) => setVForm({ ...vForm, discountType: e.target.value })}
                  >
                    <option value="FIXED">Giảm tiền (VNĐ)</option>
                    <option value="PERCENT">Giảm theo %</option>
                    <option value="FREESHIP">Miễn phí ship</option>
                  </select>
                </label>
                <label>
                  Mức giảm *
                  <input
                    type="number"
                    required
                    placeholder={vForm.discountType === "PERCENT" ? "15" : "30000"}
                    value={vForm.discountValue}
                    onChange={(e) => setVForm({ ...vForm, discountValue: e.target.value })}
                  />
                </label>
                <label>
                  Giảm tối đa (VNĐ)
                  <input
                    type="number"
                    placeholder="50000"
                    value={vForm.maxDiscount}
                    onChange={(e) => setVForm({ ...vForm, maxDiscount: e.target.value })}
                  />
                </label>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <label>
                  Đơn tối thiểu (VNĐ)
                  <input
                    type="number"
                    value={vForm.minOrder}
                    onChange={(e) => setVForm({ ...vForm, minOrder: e.target.value })}
                  />
                </label>
                <label>
                  Tổng lượt sử dụng
                  <input
                    type="number"
                    value={vForm.usageLimit}
                    onChange={(e) => setVForm({ ...vForm, usageLimit: e.target.value })}
                  />
                </label>
              </div>
              <label>
                Mô tả điều kiện
                <input
                  type="text"
                  placeholder="Áp dụng cho tất cả sản phẩm thú cưng..."
                  value={vForm.description}
                  onChange={(e) => setVForm({ ...vForm, description: e.target.value })}
                />
              </label>
              <button type="submit" className="ps-primary-cta" style={{ marginTop: 6 }}>
                <i className="fa-solid fa-floppy-disk" /> Lưu Voucher vào PostgreSQL
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="ps-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="ps-modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="ps-modal-close" onClick={() => setModalOpen(false)}>
              <i className="fa-solid fa-xmark" />
            </button>
            <h3 style={{ marginTop: 0 }}>
              {editingProduct ? "Chỉnh sửa sản phẩm" : "Thêm sản phẩm mới"}
            </h3>
            <form onSubmit={handleSaveProduct} className="ps-checkout-form">
              <label>
                Tên sản phẩm *
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <label>
                  Nhóm thú cưng
                  <select
                    value={form.group}
                    onChange={(e) => setForm({ ...form, group: e.target.value })}
                    style={{ padding: "9px 10px", borderRadius: 8, border: "1px solid #d1d5db" }}
                  >
                    {PRODUCT_GROUPS.filter((g) => g.id !== "ALL").map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Danh mục phụ
                  <input
                    type="text"
                    value={form.subCategory}
                    onChange={(e) => setForm({ ...form, subCategory: e.target.value })}
                  />
                </label>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                <label>
                  Giá bán (VNĐ) *
                  <input
                    type="number"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </label>
                <label>
                  Giá gốc (VNĐ)
                  <input
                    type="number"
                    value={form.oldPrice}
                    onChange={(e) => setForm({ ...form, oldPrice: e.target.value })}
                  />
                </label>
                <label>
                  Tồn kho *
                  <input
                    type="number"
                    required
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  />
                </label>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: 12 }}>
                <label>
                  Nhãn nổi bật
                  <input
                    type="text"
                    placeholder="Bán chạy / -20%"
                    value={form.badge}
                    onChange={(e) => setForm({ ...form, badge: e.target.value })}
                  />
                </label>
                <label>
                  Phân loại (cách nhau dấu phẩy)
                  <input
                    type="text"
                    placeholder="500g, 1.5kg, 3kg"
                    value={form.variantsText}
                    onChange={(e) => setForm({ ...form, variantsText: e.target.value })}
                  />
                </label>
              </div>
              <div className="ps-form-row">
                <label>
                  Kích cỡ (cách nhau dấu phẩy)
                  <input
                    type="text"
                    placeholder="Size S, Size M, Size L"
                    value={form.sizesText}
                    onChange={(e) => setForm({ ...form, sizesText: e.target.value })}
                  />
                </label>
                <label>
                  Màu sắc (cách nhau dấu phẩy)
                  <input
                    type="text"
                    placeholder="Cam, Xanh dương, Đen, Hồng"
                    value={form.colorsText}
                    onChange={(e) => setForm({ ...form, colorsText: e.target.value })}
                  />
                </label>
              </div>
              <label>
                URL Hình ảnh
                <input
                  type="text"
                  value={form.image}
                  onChange={(e) => setForm({ ...form, image: e.target.value })}
                />
              </label>
              <label>
                Mô tả sản phẩm
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
                <button type="button" className="ps-outline-cta" onClick={() => setModalOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="ps-primary-cta">
                  Lưu sản phẩm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
