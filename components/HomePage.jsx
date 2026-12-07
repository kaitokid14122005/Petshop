"use client";

import { useState } from "react";
import Link from "next/link";
import ShopHeader from "./ShopHeader";
import ProductCard from "./ProductCard";
import { formatVnd } from "../data/products";
import { useCart } from "../context/CartContext";

const CATEGORY_SHOWCASE = [
  { group: "DOG", title: "Shop Cho Chó", subtitle: "Hạt, Pate & Quần áo", img: "/asset/images/anhcho.png" },
  { group: "CAT", title: "Shop Cho Mèo", subtitle: "Cát đậu nành & Ciao", img: "/asset/images/anhmeo.png" },
  { group: "ACCESSORY", title: "Phụ Kiện & Nệm", subtitle: "Balo, Vòng cổ & SOS", img: "/asset/images/anhvong.png" },
  { group: "SMALL_PET", title: "Hamster & Thú Nhỏ", subtitle: "Ngũ cốc hữu cơ", img: "/asset/images/anhchuot.png" },
  { group: "SERVICE", title: "Spa & Grooming", subtitle: "Tắm 7 bước & Tỉa lông", img: "/asset/images/anhthucan.png" },
];

const TRUST_PERKS = [
  { icon: "fa-solid fa-truck-fast", title: "Giao Nhanh Đà Nẵng 2H", desc: "Miễn phí ship nội thành cho đơn từ 300.000₫" },
  { icon: "fa-solid fa-shield-dog", title: "Chính Hãng 100%", desc: "Cam kết hạn sử dụng mới, rõ nguồn gốc xuất xứ" },
  { icon: "fa-solid fa-rotate", title: "Đổi Trả Trong 7 Ngày", desc: "Đổi miễn phí nếu sản phẩm lỗi từ nhà sản xuất" },
  { icon: "fa-solid fa-user-doctor", title: "Tư Vấn Dinh Dưỡng", desc: "Hỗ trợ khẩu phần ăn & chăm sóc thú cưng 24/7" },
];

export default function HomePage() {
  const { user, products, vouchers, appliedVoucher, setAppliedVoucher, addToCart, setIsCartOpen, setQuickViewProduct, showNotice } = useCart();
  const [activeTab, setActiveTab] = useState("ALL");

  const featuredProducts =
    activeTab === "ALL"
      ? products.slice(0, 8)
      : products.filter((p) => p.group === activeTab).slice(0, 8);

  const dealProducts = [...products]
    .filter((p) => p.oldPrice && p.oldPrice > p.price && p.group !== "SERVICE")
    .sort((a, b) => (b.oldPrice - b.price) / b.oldPrice - (a.oldPrice - a.price) / a.oldPrice)
    .slice(0, 4);

  const trendProducts = [...products]
    .filter((p) => p.group !== "SERVICE")
    .sort((a, b) => Number(b.sold || 0) - Number(a.sold || 0))
    .slice(0, 4);

  const spaPackages = products.filter((p) => p.group === "SERVICE");

  return (
    <div className="petshop-home-page">
      <ShopHeader activePage="home" />

      {/* Original Hero Banner */}
      <section className="hero-container">
        <div className="hero-banner">
          <img src="/trangchu/images/bannerpetshop.jpeg" alt="PetShop Banner" />
        </div>
      </section>

      {/* 4 Service Perks Strip */}
      <section className="ps-perks-section">
        <div className="ps-container ps-perks-grid">
          {TRUST_PERKS.map((perk) => (
            <div key={perk.title} className="ps-perk-item">
              <div className="ps-perk-icon">
                <i className={perk.icon} />
              </div>
              <div>
                <h4>{perk.title}</h4>
                <p>{perk.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Promotions & Vouchers Strip */}
      {vouchers.length > 0 && (
        <section className="ps-home-section ps-voucher-section">
          <div className="ps-container">
            <div className="ps-section-head">
              <div>
                <span className="ps-eyebrow">🎁 ƯU ĐÃI ĐỘC QUYỀN</span>
                <h2>Chương Trình Khuyến Mãi &amp; Voucher Giảm Giá</h2>
              </div>
              <Link href="/cua-hang" className="ps-viewall-link">
                Mua sắm dùng mã ngay <i className="fa-solid fa-arrow-right" />
              </Link>
            </div>

            <div className="ps-voucher-grid">
              {vouchers.map((vc) => {
                const isSaved = appliedVoucher?.code === vc.code;
                return (
                  <div key={vc.id} className={`ps-voucher-card ${isSaved ? "saved" : ""}`}>
                    <div className="ps-voucher-card__left">
                      <span className="ps-voucher-badge">{vc.code}</span>
                      <strong>{vc.title}</strong>
                      <p>{vc.description}</p>
                      <small>
                        Còn {Math.max(0, vc.usageLimit - vc.usedCount)}/{vc.usageLimit} lượt
                      </small>
                    </div>
                    <button
                      type="button"
                      className={`ps-voucher-btn ${isSaved ? "saved" : ""}`}
                      onClick={() => {
                        setAppliedVoucher(vc);
                        if (user && user.role !== "admin") {
                          fetch("/api/vouchers/wallet", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ voucherId: vc.id }),
                          }).catch(() => {});
                        }
                        if (navigator.clipboard) {
                          navigator.clipboard.writeText(vc.code).catch(() => {});
                        }
                        showNotice(`Đã lưu mã ${vc.code} vào Kho Voucher & sao chép!`);
                      }}
                    >
                      {isSaved ? (
                        <>
                          <i className="fa-solid fa-check" /> Đã lưu
                        </>
                      ) : (
                        "Lưu mã"
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Featured Categories */}
      <section className="ps-home-section">
        <div className="ps-container">
          <div className="ps-section-head">
            <div>
              <span className="ps-eyebrow">KHÁM PHÁ THEO NHU CẦU</span>
              <h2>Danh Mục Sản Phẩm Nổi Bật</h2>
            </div>
            <Link href="/cua-hang" className="ps-viewall-link">
              Xem toàn bộ cửa hàng <i className="fa-solid fa-arrow-right" />
            </Link>
          </div>

          <div className="ps-cat-grid">
            {CATEGORY_SHOWCASE.map((cat) => (
              <Link
                key={cat.group}
                href={`/cua-hang?group=${cat.group}`}
                className="ps-cat-card"
              >
                <img src={cat.img} alt={cat.title} />
                <h3>{cat.title}</h3>
                <span>{cat.subtitle}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Deal Hot Giá Sốc */}
      {dealProducts.length > 0 && (
        <section className="ps-home-section ps-bg-warm">
          <div className="ps-container">
            <div className="ps-section-head">
              <div>
                <span className="ps-eyebrow">🔥 DEAL HOT HÔM NAY</span>
                <h2>Săn Deal Giảm Sâu Cho Boss</h2>
              </div>
              <Link href="/cua-hang" className="ps-viewall-link">
                Xem tất cả deal <i className="fa-solid fa-arrow-right" />
              </Link>
            </div>
            <div className="ps-product-grid ps-product-grid-4">
              {dealProducts.map((product) => (
                <ProductCard key={`deal-${product.id}`} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Xu hướng / Trend */}
      {trendProducts.length > 0 && (
        <section className="ps-home-section">
          <div className="ps-container">
            <div className="ps-section-head">
              <div>
                <span className="ps-eyebrow">📈 ĐANG TREND 2026</span>
                <h2>Sản Phẩm Xu Hướng Được Yêu Thích</h2>
              </div>
              <Link href="/cua-hang" className="ps-viewall-link">
                Xem thêm xu hướng <i className="fa-solid fa-arrow-right" />
              </Link>
            </div>
            <div className="ps-product-grid ps-product-grid-4">
              {trendProducts.map((product) => (
                <ProductCard key={`trend-${product.id}`} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Gợi ý hôm nay với bộ lọc */}
      <section className="ps-home-section ps-bg-warm">
        <div className="ps-container">
          <div className="ps-section-head">
            <div>
              <span className="ps-eyebrow">✨ GỢI Ý DÀNH RIÊNG CHO BẠN</span>
              <h2>Gợi Ý Sản Phẩm Nổi Bật</h2>
            </div>

            <div className="ps-home-tabs">
              {[
                { id: "ALL", label: "Nổi bật" },
                { id: "DOG", label: "Cho Chó" },
                { id: "CAT", label: "Cho Mèo" },
                { id: "ACCESSORY", label: "Phụ kiện" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`ps-tab-btn ${activeTab === t.id ? "active" : ""}`}
                  onClick={() => setActiveTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ps-product-grid ps-product-grid-4">
            {featuredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>

          <div style={{ textAlign: "center", marginTop: 32 }}>
            <Link href="/cua-hang" className="ps-primary-cta ps-inline-cta">
              <i className="fa-solid fa-bag-shopping" /> Khám phá tất cả {products.length} sản phẩm
            </Link>
          </div>
        </div>
      </section>

      {/* Spa & Grooming Packages */}
      <section id="dich-vu-spa" className="ps-home-section">
        <div className="ps-container">
          <div className="ps-section-head">
            <div>
              <span className="ps-eyebrow">CHĂM SÓC TOÀN DIỆN</span>
              <h2>Dịch Vụ Spa &amp; Nhận Chăm Sóc Khi Chủ Đi Xa</h2>
            </div>
            <Link href="/cua-hang?group=SERVICE" className="ps-viewall-link">
              Xem chi tiết dịch vụ <i className="fa-solid fa-arrow-right" />
            </Link>
          </div>

          <div className="ps-spa-grid">
            {spaPackages.map((sp) => (
              <div key={sp.id} className="ps-spa-card">
                <div className="ps-spa-info">
                  <span className="ps-subcat-tag">{sp.badge}</span>
                  <h3>{sp.name}</h3>
                  <p>{sp.description}</p>
                  <div className="ps-spa-bottom">
                    <div>
                      <strong className="ps-price" style={{ fontSize: 24 }}>
                        {formatVnd(sp.price)}
                        {sp.subCategory?.includes("Khách sạn") && (
                          <span style={{ fontSize: 13, fontWeight: 600, color: "#6b7280" }}> / ngày</span>
                        )}
                      </strong>
                      {sp.oldPrice && (
                        <span className="ps-old-price" style={{ marginLeft: 8 }}>
                          {formatVnd(sp.oldPrice)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="ps-primary-cta"
                      onClick={() => {
                        if (sp.subCategory?.includes("Khách sạn")) {
                          setQuickViewProduct(sp);
                        } else {
                          addToCart(sp);
                          setIsCartOpen(true);
                        }
                      }}
                    >
                      <i className="fa-regular fa-calendar-check" />{" "}
                      {sp.subCategory?.includes("Khách sạn") ? "Chọn ngày gửi bé" : "Đặt lịch ngay"}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Footer */}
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
