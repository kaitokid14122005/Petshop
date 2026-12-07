"use client";

import { useState, useEffect, useRef } from "react";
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
];

export default function ShopHeader({ activePage = "home", initialSearch = "", onSearchChange }) {
  const router = useRouter();
  const { user, logout, totalItems, setIsCartOpen } = useCart();
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (accountRef.current && !accountRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (onSearchChange) {
      onSearchChange(searchInput);
    } else {
      const q = searchInput.trim();
      router.push(q ? `/cua-hang?q=${encodeURIComponent(q)}` : "/cua-hang");
    }
  };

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
                  Trang chủ
                </Link>
              </li>
              <li className={activePage === "shop" ? "active" : ""}>
                <Link href="/cua-hang">
                  <i className="fa-solid fa-store" />
                  Cửa hàng
                </Link>
              </li>

              <li className={activePage === "DOG" ? "active" : ""}>
                <Link href="/cua-hang?group=DOG">
                  Shop cho chó <i className="fa-solid fa-angle-down" />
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
                  Shop cho mèo <i className="fa-solid fa-angle-down" />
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
                  Dịch vụ thú cưng <i className="fa-solid fa-angle-down" />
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
                  <i className="fa-solid fa-receipt" /> Đơn mua
                </Link>
              </li>

              {user?.role === "admin" && (
                <li className={activePage === "admin" ? "active" : ""}>
                  <Link href="/admin">
                    <i className="fa-solid fa-gauge-high" /> Quản lý Shop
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
