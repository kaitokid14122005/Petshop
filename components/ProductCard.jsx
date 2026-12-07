"use client";

import { useCart } from "../context/CartContext";
import { formatVnd } from "../data/products";

export default function ProductCard({ product }) {
  const { addToCart, buyNow, wishlistIds, toggleWishlist, setQuickViewProduct } = useCart();
  const isWished = wishlistIds?.includes(product.id);
  const discountPct = product.oldPrice
    ? Math.round(((product.oldPrice - product.price) / product.oldPrice) * 100)
    : 0;

  return (
    <article className="ps-product-card">
      <div
        className="ps-product-thumb"
        onClick={() => setQuickViewProduct(product)}
      >
        {product.badge && <span className="ps-card-badge">{product.badge}</span>}
        {discountPct > 0 && (
          <span className="ps-card-discount">-{discountPct}%</span>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          title={isWished ? "Bỏ yêu thích" : "Thêm vào yêu thích"}
          style={{
            position: "absolute",
            bottom: 10,
            right: 10,
            zIndex: 3,
            width: 32,
            height: 32,
            borderRadius: "50%",
            border: "1px solid rgba(0,0,0,0.08)",
            background: "rgba(255,255,255,0.92)",
            color: isWished ? "#dc2626" : "#6b7280",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 14,
            boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
          }}
        >
          <i className={`${isWished ? "fa-solid" : "fa-regular"} fa-heart`} />
        </button>
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.src = product.fallbackImg || "/asset/images/anhthucan.png";
          }}
        />
        <div className="ps-thumb-overlay">
          <button
            type="button"
            className="ps-quickview-btn"
            onClick={(e) => {
              e.stopPropagation();
              setQuickViewProduct(product);
            }}
          >
            <i className="fa-regular fa-eye" /> Xem nhanh
          </button>
        </div>
      </div>

      <div className="ps-product-body">
        <span className="ps-product-subcat">{product.subCategory}</span>
        <h3
          className="ps-product-title"
          title={product.name}
          onClick={() => setQuickViewProduct(product)}
        >
          {product.name}
        </h3>

        <div className="ps-product-meta">
          <span className="ps-stars">
            <i className="fa-solid fa-star" /> {product.rating}
          </span>
          <span className="ps-sold">Đã bán {product.sold}</span>
        </div>

        <div className="ps-product-footer">
          <div className="ps-price-col">
            <strong className="ps-price">
              {formatVnd(product.price)}
              {product.subCategory?.includes("Khách sạn") && (
                <span style={{ fontSize: 11.5, fontWeight: 600, color: "#6b7280" }}>/ngày</span>
              )}
            </strong>
            {product.oldPrice && (
              <span className="ps-old-price">{formatVnd(product.oldPrice)}</span>
            )}
          </div>

          <div className="ps-card-actions">
            <button
              type="button"
              className="ps-add-btn"
              onClick={() => addToCart(product)}
              title="Thêm vào giỏ hàng"
            >
              <i className="fa-solid fa-cart-plus" /> Thêm
            </button>
            <button
              type="button"
              className="ps-buy-btn"
              onClick={() => buyNow(product)}
              title="Mua ngay sản phẩm này"
            >
              Mua ngay
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
