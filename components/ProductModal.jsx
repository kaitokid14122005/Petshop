"use client";

import { useState, useEffect } from "react";
import { useCart } from "../context/CartContext";
import { formatVnd } from "../data/products";

export default function ProductModal() {
  const { quickViewProduct, setQuickViewProduct, addToCart, setIsCartOpen } = useCart();
  const [selectedVariant, setSelectedVariant] = useState("");
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (quickViewProduct) {
      setSelectedVariant(quickViewProduct.variants?.[0] || "Tiêu chuẩn");
      setQty(1);
    }
  }, [quickViewProduct]);

  if (!quickViewProduct) return null;

  const p = quickViewProduct;
  const discountPct = p.oldPrice
    ? Math.round(((p.oldPrice - p.price) / p.oldPrice) * 100)
    : 0;

  return (
    <div className="ps-modal-backdrop" onClick={() => setQuickViewProduct(null)}>
      <div className="ps-modal-card" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="ps-modal-close"
          onClick={() => setQuickViewProduct(null)}
        >
          <i className="fa-solid fa-xmark" />
        </button>

        <div className="ps-modal-grid">
          <div className="ps-modal-img-wrap">
            {p.badge && <span className="ps-card-badge">{p.badge}</span>}
            <img
              src={p.image}
              alt={p.name}
              onError={(e) => {
                e.currentTarget.src = p.fallbackImg || "/asset/images/anhthucan.png";
              }}
            />
          </div>

          <div className="ps-modal-details">
            <span className="ps-subcat-tag">{p.subCategory}</span>
            <h2>{p.name}</h2>

            <div className="ps-rating-row">
              <span className="ps-stars">
                <i className="fa-solid fa-star" /> {p.rating}
              </span>
              <span>•</span>
              <span>Đã bán {p.sold}</span>
              <span>•</span>
              <span style={{ color: "#059669", fontWeight: 600 }}>Còn hàng</span>
            </div>

            <div className="ps-modal-price-box">
              <strong className="ps-modal-price">{formatVnd(p.price)}</strong>
              {p.oldPrice && (
                <>
                  <span className="ps-old-price">{formatVnd(p.oldPrice)}</span>
                  <span className="ps-discount-tag">-{discountPct}%</span>
                </>
              )}
            </div>

            <p className="ps-modal-desc">{p.description}</p>

            {p.variants?.length > 0 && (
              <div className="ps-variant-section">
                <div className="ps-section-label">Chọn phân loại:</div>
                <div className="ps-variant-list">
                  {p.variants.map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={`ps-variant-btn ${selectedVariant === v ? "active" : ""}`}
                      onClick={() => setSelectedVariant(v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="ps-variant-section">
              <div className="ps-section-label">Số lượng:</div>
              <div className="ps-qty-box ps-qty-lg">
                <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
                <span>{qty}</span>
                <button type="button" onClick={() => setQty((q) => q + 1)}>+</button>
              </div>
            </div>

            <div className="ps-modal-actions">
              <button
                type="button"
                className="ps-outline-cta"
                onClick={() => {
                  addToCart(p, selectedVariant, qty);
                  setQuickViewProduct(null);
                }}
              >
                <i className="fa-solid fa-cart-plus" /> Thêm vào giỏ
              </button>
              <button
                type="button"
                className="ps-primary-cta"
                onClick={() => {
                  addToCart(p, selectedVariant, qty);
                  setQuickViewProduct(null);
                  setIsCartOpen(true);
                }}
              >
                Mua ngay
              </button>
            </div>
            <button
              type="button"
              className="ps-outline-cta"
              style={{ width: "100%", marginTop: 10, justifyContent: "center" }}
              onClick={() => {
                setQuickViewProduct(null);
                window.dispatchEvent(new CustomEvent("petshop:open-chat", { detail: { product: p } }));
              }}
            >
              <i className="fa-solid fa-headset" /> Tư vấn sản phẩm này 24/7
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
