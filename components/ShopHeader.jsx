"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "../context/CartContext";

export const DOG_SHOP_ITEMS = [
  "Thức ăn cho chó",
  "Quần áo cho chó",
  "Đồ chơi - phụ kiện cho chó",
  "Balo - túi vận chuyển cho chó",
  "Chuồng - nệm - giường - nhà cho chó",
  "Dụng cụ vệ sinh cho chó",
  "Vật dụng ăn uống cho chó",
  "Y tế, thuốc cho chó",
  "Thực phẩm bổ sung cho chó",
];

export const CAT_SHOP_ITEMS = [
  "Thức ăn cho mèo",
  "Quần áo cho mèo",
  "Cát vệ sinh cho mèo",
  "Đồ chơi cho mèo",
  "Vòng cổ, dây dắt cho mèo",
  "Chuồng, nệm, giường, nhà cho mèo",
  "Balo túi vận chuyển cho mèo",
  "Vật dụng ăn uống cho mèo",
  "Dụng cụ vệ sinh cho mèo",
];

export const SERVICE_ITEMS = [
  "Cắt tỉa lông cho chó mèo",
  "Spa làm đẹp cho chó mèo",
  "Cạo lông chó mèo",
  "Khách sạn & Chăm sóc khi chủ vắng nhà",
];

export default function ShopHeader({ activePage = "home", initialSearch = "", onSearchChange }) {
  const router = useRouter();
  const { user, logout, totalItems, wishlistIds, setIsCartOpen, showNotice } = useCart();
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const accountRef = useRef(null);
  const notifRef = useRef(null);
  const seenNotifIdsRef = useRef(null);

  const loadNotifications = useCallback(async () => {
    if (!user || user.role !== "customer") {
      setNotifications([]);
      setUnreadCount(0);
      seenNotifIdsRef.current = null;
      return;
    }
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data.notifications) ? data.notifications : [];
      setNotifications(list);
      setUnreadCount(Number(data.unreadCount || 0));

      if (seenNotifIdsRef.current === null) {
        seenNotifIdsRef.current = new Set(list.map((n) => n.id));
      } else {
        const fresh = list.find((n) => !n.isRead && !seenNotifIdsRef.current.has(n.id));
        list.forEach((n) => seenNotifIdsRef.current.add(n.id));
        if (fresh && user?.settings?.notifOrder !== false) {
          showNotice(fresh.message);
        }
      }
    } catch {}
  }, [user, showNotice]);

  useEffect(() => {
    loadNotifications();
    if (!user || user.role !== "customer") return;
    const timer = setInterval(loadNotifications, 15000);
    const isEn = user?.settings?.language === "en";

  return () => clearInterval(timer);
  }, [user, loadNotifications]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (accountRef.current && !accountRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        setAccountMenuOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    const isEn = user?.settings?.language === "en";

  return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const markNotificationRead = async (notif) => {
    if (!notif.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: notif.id }),
      }).catch(() => {});
    }
    setNotifOpen(false);
    router.push("/don-hang");
  };

  const markAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
    } catch {}
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (onSearchChange) {
      onSearchChange(searchInput);
    } else {
      const q = searchInput.trim();
      router.push(q ? `/cua-hang?q=${encodeURIComponent(q)}` : "/cua-hang");
    }
  };

  const isEn = user?.settings?.language === "en";

  return (
    <header className="ps-site-header">
      {/* Header chính: Logo trái — Tìm kiếm giữa — Tài khoản & Giỏ hàng phải */}
      <div className="ps-header-main-bar">
        <div className="ps-header-container ps-header-main-bar__inner">
          <Link href="/trangchu" className="ps-header-logo" aria-label="PetShop Đà Nẵng">
            <img
              src="/trangchu/images/de2df74ac58363d51ae869c60a9a06be 1.png"
              alt="PetShop Logo"
            />
          </Link>

          <form className="ps-header-search" onSubmit={handleSearchSubmit} role="search" suppressHydrationWarning>
            <input
              suppressHydrationWarning
              type="text"
              placeholder="Tìm kiếm sản phẩm..."
              aria-label="Tìm kiếm sản phẩm"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (onSearchChange) onSearchChange(e.target.value);
              }}
            />
            <button suppressHydrationWarning type="submit" title="Tìm kiếm" aria-label="Tìm kiếm">
              <i className="fa-solid fa-magnifying-glass" />
            </button>
          </form>

          <div className="ps-header-actions">
            {user ? (
              <div className="ps-account-dropdown" ref={accountRef}>
                <button
                  suppressHydrationWarning
                  type="button"
                  className="ps-account-trigger"
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setAccountMenuOpen((o) => !o)}
                >
                  <i
                    className={
                      user.provider === "google"
                        ? "fa-brands fa-google"
                        : user.provider === "facebook"
                        ? "fa-brands fa-facebook"
                        : "fa-regular fa-circle-user"
                    }
                    aria-hidden="true"
                  />
                  <span className="ps-account-name">{user.name}</span>
                  <i className="fa-solid fa-chevron-down ps-account-caret" aria-hidden="true" />
                </button>

                {accountMenuOpen && (
                  <div className="ps-account-menu" role="menu">
                    <div className="ps-account-menu__head">
                      <strong>{user.name}</strong>
                      <span>{user.email || user.phone}</span>
                      {user.role === "customer" && user.tier && (
                        <span
                          style={{
                            marginTop: 6,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            width: "fit-content",
                            fontSize: 11.5,
                            fontWeight: 700,
                            padding: "3px 9px",
                            borderRadius: 999,
                            background: user.tier.bg,
                            color: user.tier.color,
                            border: `1px solid ${user.tier.border}`,
                          }}
                        >
                          <i className={user.tier.icon} /> {user.tier.name}
                          {user.tier.discountPercent > 0 ? ` (-${user.tier.discountPercent}%)` : ""}
                        </span>
                      )}
                    </div>
                    {user.role === "admin" ? (
                      <>
                        <Link
                          href="/admin"
                          role="menuitem"
                          className="ps-account-menu__item"
                          onClick={() => setAccountMenuOpen(false)}
                        >
                          <i className="fa-solid fa-sliders" /> Quản trị
                        </Link>
                        <Link
                          href="/shipper"
                          role="menuitem"
                          className="ps-account-menu__item"
                          onClick={() => setAccountMenuOpen(false)}
                        >
                          <i className="fa-solid fa-motorcycle" /> Điều phối Tài xế
                        </Link>
                      </>
                    ) : user.role === "shipper" ? (
                      <Link
                        href="/shipper"
                        role="menuitem"
                        className="ps-account-menu__item"
                        onClick={() => setAccountMenuOpen(false)}
                      >
                        <i className="fa-solid fa-motorcycle" /> Cổng Tài xế giao hàng
                      </Link>
                    ) : (
                      <>
                        <Link
                          href="/tai-khoan"
                          role="menuitem"
                          className="ps-account-menu__item"
                          onClick={() => setAccountMenuOpen(false)}
                        >
                          <i className="fa-regular fa-id-card" /> Thông tin tài khoản
                        </Link>
                        <Link
                          href="/tai-khoan?tab=wallet"
                          role="menuitem"
                          className="ps-account-menu__item"
                          onClick={() => setAccountMenuOpen(false)}
                          style={{ justifyContent: "space-between" }}
                        >
                          <span>
                            <i className="fa-solid fa-wallet" style={{ color: "#ea580c", marginRight: 8 }} />
                            Ví PetShop Pay
                          </span>
                          <strong style={{ fontSize: 12, color: "#ea580c" }}>
                            {new Intl.NumberFormat("vi-VN").format(user.walletBalance || 0)}₫
                          </strong>
                        </Link>
                        <Link
                          href="/tai-khoan?tab=vouchers"
                          role="menuitem"
                          className="ps-account-menu__item"
                          onClick={() => setAccountMenuOpen(false)}
                        >
                          <i className="fa-solid fa-ticket" /> Kho Voucher
                        </Link>
                        <Link
                          href="/don-hang"
                          role="menuitem"
                          className="ps-account-menu__item"
                          onClick={() => setAccountMenuOpen(false)}
                        >
                          <i className="fa-solid fa-receipt" /> Đơn mua
                        </Link>
                      </>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      className="ps-account-menu__item"
                      onClick={async () => {
                        setAccountMenuOpen(false);
                        await logout();
                        router.push("/");
                      }}
                    >
                      <i className="fa-solid fa-repeat" /> Đổi tài khoản
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="ps-account-menu__item ps-account-menu__logout"
                      onClick={async () => {
                        setAccountMenuOpen(false);
                        await logout();
                        router.push("/");
                      }}
                    >
                      <i className="fa-solid fa-arrow-right-from-bracket" /> Đăng xuất
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link href="/" className="ps-account-trigger" title="Đăng nhập / Đăng ký">
                <i className="fa-regular fa-circle-user" aria-hidden="true" />
                <span className="ps-account-name">Đăng nhập</span>
              </Link>
            )}

            {user?.role === "customer" && (
              <div className="ps-notif-dropdown" ref={notifRef}>
                <button
                  suppressHydrationWarning
                  type="button"
                  className="ps-cart-trigger ps-notif-trigger"
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setAccountMenuOpen(false);
                    if (!notifOpen) loadNotifications();
                  }}
                  title="Thông báo vận chuyển đơn hàng"
                  aria-label={`Thông báo vận chuyển (${unreadCount} chưa đọc)`}
                >
                  <i className="fa-regular fa-bell" />
                  {unreadCount > 0 && <span className="ps-cart-count">{unreadCount}</span>}
                </button>

                {notifOpen && (
                  <div className="ps-notif-panel" role="menu">
                    <div className="ps-notif-panel-head">
                      <strong>
                        <i className="fa-solid fa-truck-fast" style={{ color: "#ea580c", marginRight: 6 }} />
                        Thông báo vận chuyển
                      </strong>
                      {unreadCount > 0 && (
                        <button type="button" onClick={markAllNotificationsRead}>
                          Đọc tất cả
                        </button>
                      )}
                    </div>

                    <div className="ps-notif-panel-list">
                      {notifications.length === 0 ? (
                        <div className="ps-notif-empty">
                          Chưa có thông báo vận chuyển nào. Khi đơn hàng rời kho hoặc đổi trạm giao hàng, bạn sẽ nhận thông báo tại đây.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            className={`ps-notif-item ${!n.isRead ? "unread" : ""}`}
                            onClick={() => markNotificationRead(n)}
                          >
                            <div className="ps-notif-item-top">
                              <span className="ps-notif-code">#{n.orderCode}</span>
                              <time>
                                {new Date(n.createdAt).toLocaleString("vi-VN", {
                                  dateStyle: "short",
                                  timeStyle: "short",
                                })}
                              </time>
                            </div>
                            <div className="ps-notif-route">
                              <span>
                                <strong>Từ:</strong> {n.fromLocation}
                              </span>
                              <span>
                                <strong>Đến:</strong> {n.toLocation}
                              </span>
                            </div>
                            {n.destination && n.destination !== n.toLocation && (
                              <div className="ps-notif-dest">
                                Đích giao: {n.destination}
                              </div>
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {user?.role !== "admin" && user?.role !== "shipper" && (
              <Link
                href="/cua-hang?wishlist=1"
                className="ps-cart-trigger"
                title={isEn ? "Wishlist" : "Sản phẩm yêu thích"}
                aria-label="Danh sách sản phẩm yêu thích"
              >
                <i className="fa-regular fa-heart" />
                {wishlistIds?.length > 0 && <span className="ps-cart-count">{wishlistIds.length}</span>}
              </Link>
            )}

            {user?.role !== "admin" && user?.role !== "shipper" && (
              <button
                suppressHydrationWarning
                type="button"
                className="ps-cart-trigger"
                onClick={() => setIsCartOpen(true)}
                title="Mở giỏ hàng"
                aria-label={`Mở giỏ hàng (${totalItems} sản phẩm)`}
              >
                <i className="fa-solid fa-cart-shopping" />
                {totalItems > 0 && <span className="ps-cart-count">{totalItems}</span>}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. Thanh menu điều hướng thẳng lề max-width 1200px */}
      <div className="header-main">
        <nav className="menu" aria-label="Danh mục cửa hàng">
          <div className="ps-header-container">
            <ul>
              <li className={activePage === "home" ? "active" : ""}>
                <Link href="/trangchu">
                  <i className="fa-solid fa-house" />
                  {isEn ? "Home" : "Trang chủ"}
                </Link>
              </li>
              <li className={activePage === "shop" ? "active" : ""}>
                <Link href="/cua-hang">
                  <i className="fa-solid fa-store" />
                  {isEn ? "Shop" : "Cửa hàng"}
                </Link>
              </li>

              <li className={activePage === "DOG" ? "active" : ""}>
                <Link href="/cua-hang?group=DOG">
                  {isEn ? "Dog Shop" : "Shop cho chó"} <i className="fa-solid fa-angle-down" />
                </Link>
                <div className="dropdown-box">
                  <ul>
                    {DOG_SHOP_ITEMS.map((item) => (
                      <li key={item}>
                        <Link href={`/cua-hang?group=DOG&sub=${encodeURIComponent(item)}`}>
                          {item}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>

              <li className={activePage === "CAT" ? "active" : ""}>
                <Link href="/cua-hang?group=CAT">
                  {isEn ? "Cat Shop" : "Shop cho mèo"} <i className="fa-solid fa-angle-down" />
                </Link>
                <div className="dropdown-box">
                  <ul>
                    {CAT_SHOP_ITEMS.map((item) => (
                      <li key={item}>
                        <Link href={`/cua-hang?group=CAT&sub=${encodeURIComponent(item)}`}>
                          {item}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>

              <li className={activePage === "SERVICE" ? "active" : ""}>
                <Link href="/cua-hang?group=SERVICE">
                  {isEn ? "Pet Services & Boarding" : "Dịch vụ thú cưng"} <i className="fa-solid fa-angle-down" />
                </Link>
                <div className="dropdown-box">
                  <ul>
                    {SERVICE_ITEMS.map((item) => (
                      <li key={item}>
                        <Link href={`/cua-hang?group=SERVICE&sub=${encodeURIComponent(item)}`}>
                          {item}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>

              <li className={activePage === "orders" ? "active" : ""}>
                <Link href="/don-hang">
                  <i className="fa-solid fa-receipt" /> {isEn ? "My Orders" : "Đơn mua"}
                </Link>
              </li>

              {user?.role === "admin" && (
                <li className={activePage === "admin" ? "active" : ""}>
                  <Link href="/admin">
                    <i className="fa-solid fa-gauge-high" /> {isEn ? "Admin Dashboard" : "Quản lý Shop"}
                  </Link>
                </li>
              )}
            </ul>
          </div>
        </nav>
      </div>
    </header>
  );
}
