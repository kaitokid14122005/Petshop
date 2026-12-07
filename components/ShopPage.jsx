"use client";

import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import ShopHeader from "./ShopHeader";
import ProductCard from "./ProductCard";
import { PRODUCT_GROUPS } from "../data/products";
import { useCart } from "../context/CartContext";

const PRICE_RANGES = [
  { id: "ALL", label: "Tất cả mức giá" },
  { id: "UNDER_100", label: "Dưới 100.000₫" },
  { id: "100_200", label: "100.000₫ – 200.000₫" },
  { id: "OVER_200", label: "Trên 200.000₫" },
];

const SORT_OPTIONS = [
  { id: "popular", label: "Bán chạy nhất" },
  { id: "price_asc", label: "Giá: Thấp → Cao" },
  { id: "price_desc", label: "Giá: Cao → Thấp" },
  { id: "discount", label: "Khuyến mãi tốt nhất" },
];

export default function ShopPage() {
  const searchParams = useSearchParams();
  const { products, wishlistIds } = useCart();
  const [selectedGroup, setSelectedGroup] = useState("ALL");
  const [selectedSub, setSelectedSub] = useState("");
  const [priceRange, setPriceRange] = useState("ALL");
  const [sortBy, setSortBy] = useState("popular");
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyWishlist, setOnlyWishlist] = useState(false);

  useEffect(() => {
    const g = searchParams.get("group");
    const sub = searchParams.get("sub");
    const q = searchParams.get("q");
    const wl = searchParams.get("wishlist");
    if (g) setSelectedGroup(g.toUpperCase());
    else setSelectedGroup("ALL");
    setSelectedSub(sub || "");
    if (q !== null) setSearchQuery(q);
    setOnlyWishlist(wl === "1");
  }, [searchParams]);

  const availableSubCategories = useMemo(() => {
    const base =
      selectedGroup === "ALL"
        ? products
        : products.filter((p) => p.group === selectedGroup);
    return Array.from(new Set(base.map((p) => p.subCategory)));
  }, [selectedGroup, products]);

  const filteredProducts = useMemo(() => {
    let list = [...products];

    if (onlyWishlist) {
      list = list.filter((p) => wishlistIds?.includes(p.id));
    }

    if (selectedGroup !== "ALL") {
      list = list.filter((p) => p.group === selectedGroup);
    }

    if (selectedSub) {
      list = list.filter(
        (p) => p.subCategory.toLowerCase() === selectedSub.toLowerCase()
      );
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.subCategory.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }

    if (priceRange === "UNDER_100") {
      list = list.filter((p) => p.price < 100000);
    } else if (priceRange === "100_200") {
      list = list.filter((p) => p.price >= 100000 && p.price <= 200000);
    } else if (priceRange === "OVER_200") {
      list = list.filter((p) => p.price > 200000);
    }

    if (sortBy === "price_asc") {
      list.sort((a, b) => a.price - b.price);
    } else if (sortBy === "price_desc") {
      list.sort((a, b) => b.price - a.price);
    } else if (sortBy === "discount") {
      list.sort((a, b) => {
        const da = a.oldPrice ? (a.oldPrice - a.price) / a.oldPrice : 0;
        const db = b.oldPrice ? (b.oldPrice - b.price) / b.oldPrice : 0;
        return db - da;
      });
    } else {
      list.sort((a, b) => b.sold - a.sold);
    }

    return list;
  }, [products, onlyWishlist, wishlistIds, selectedGroup, selectedSub, searchQuery, priceRange, sortBy]);

  const resetFilters = () => {
    setSelectedGroup("ALL");
    setSelectedSub("");
    setPriceRange("ALL");
    setSortBy("popular");
    setSearchQuery("");
  };

  return (
    <div className="petshop-home-page">
      <ShopHeader
        activePage={selectedGroup !== "ALL" ? selectedGroup : "shop"}
        initialSearch={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {/* Storefront Hero Banner */}
      <section className="ps-shop-banner">
        <div className="ps-container ps-shop-banner-inner">
          <div>
            <div className="ps-breadcrumb">
              <Link href="/trangchu">Trang chủ</Link>
              <span>/</span>
              <span>Cửa hàng thú cưng</span>
            </div>
            <h1>Siêu Thị Thú Cưng & Phụ Kiện Chính Hãng</h1>
            <p>
              Đầy đủ hạt dinh dưỡng, pate, cát vệ sinh, quần áo, phụ kiện & gói Spa làm đẹp — Freeship nội thành Đà Nẵng cho đơn từ 300.000₫.
            </p>
          </div>
          <img
            src="/asset/images/anhconcho.png"
            alt="PetShop Mascot"
            className="ps-shop-mascot"
          />
        </div>
      </section>

      <div className="ps-container ps-shop-layout">
        {/* Sidebar Filters */}
        <aside className="ps-shop-sidebar">
          <div className="ps-filter-card">
            <h4>
              <i className="fa-solid fa-layer-group" /> Danh mục thú cưng
            </h4>
            <ul className="ps-group-list">
              {PRODUCT_GROUPS.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    className={`ps-group-btn ${selectedGroup === g.id ? "active" : ""}`}
                    onClick={() => {
                      setSelectedGroup(g.id);
                      setSelectedSub("");
                    }}
                  >
                    <img src={g.badgeImg} alt={g.label} />
                    <span>{g.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="ps-filter-card">
            <h4>
              <i className="fa-solid fa-tags" /> Khoảng giá
            </h4>
            <div className="ps-radio-list">
              {PRICE_RANGES.map((pr) => (
                <label key={pr.id} className="ps-radio-item">
                  <input
                    type="radio"
                    name="priceRange"
                    checked={priceRange === pr.id}
                    onChange={() => setPriceRange(pr.id)}
                  />
                  <span>{pr.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="ps-promo-box">
            <span className="ps-promo-tag">ƯU ĐÃI THÁNG NÀY</span>
            <h5>Giảm 15% Gói Tắm Spa 7 Bước</h5>
            <p>Áp dụng khi mua kèm bất kỳ sản phẩm thức ăn hạt từ 200.000₫.</p>
            <button
              type="button"
              className="ps-primary-cta"
              onClick={() => {
                setSelectedGroup("SERVICE");
                setSelectedSub("");
              }}
            >
              Xem gói Spa ngay
            </button>
          </div>
        </aside>

        {/* Main Product Listing */}
        <section className="ps-shop-main">
          {/* Toolbar */}
          <div className="ps-shop-toolbar">
            <div className="ps-toolbar-left" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span>
                <strong>{filteredProducts.length}</strong> sản phẩm phù hợp
              </span>
              <button
                type="button"
                onClick={() => setOnlyWishlist((v) => !v)}
                style={{
                  padding: "5px 12px",
                  borderRadius: 999,
                  border: onlyWishlist ? "1.5px solid #dc2626" : "1px solid #d1d5db",
                  background: onlyWishlist ? "#fef2f2" : "#ffffff",
                  color: onlyWishlist ? "#dc2626" : "#374151",
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <i className={`${onlyWishlist ? "fa-solid" : "fa-regular"} fa-heart`} /> Yêu thích ({wishlistIds?.length || 0})
              </button>
              {(selectedGroup !== "ALL" || selectedSub || priceRange !== "ALL" || searchQuery) && (
                <button type="button" className="ps-clear-filter" onClick={resetFilters}>
                  <i className="fa-solid fa-rotate-left" /> Xóa bộ lọc
                </button>
              )}
            </div>

            <div className="ps-toolbar-right">
              <span>Sắp xếp:</span>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Sub-category Pills */}
          {availableSubCategories.length > 1 && (
            <div className="ps-subcat-pills">
              <button
                type="button"
                className={`ps-pill ${selectedSub === "" ? "active" : ""}`}
                onClick={() => setSelectedSub("")}
              >
                Tất cả
              </button>
              {availableSubCategories.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  className={`ps-pill ${selectedSub === sub ? "active" : ""}`}
                  onClick={() => setSelectedSub(selectedSub === sub ? "" : sub)}
                >
                  {sub}
                </button>
              ))}
            </div>
          )}

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="ps-no-results">
              <img src="/asset/images/anhmeo.png" alt="No products" style={{ width: 110 }} />
              <h3>Không tìm thấy sản phẩm phù hợp</h3>
              <p>Bạn thử đổi từ khóa tìm kiếm hoặc xóa bớt bộ lọc đang chọn nhé!</p>
              <button type="button" className="ps-primary-cta" onClick={resetFilters}>
                Xem toàn bộ sản phẩm
              </button>
            </div>
          ) : (
            <div className="ps-product-grid">
              {filteredProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Footer */}
      <footer id="lien-he" className="contact-strip">
        <ul>
          <li>
            <i className="fa-solid fa-location-dot" />
            129 Mỹ Thị, Khuê Mỹ, Ngũ Hành Sơn, Đà Nẵng
          </li>
          <li>
            <i className="fa-solid fa-phone" />
            0347.14.88.48
          </li>
          <li>
            <i className="fa-solid fa-globe" />
            Petshopdanang.vn
          </li>
        </ul>
      </footer>
    </div>
  );
}
