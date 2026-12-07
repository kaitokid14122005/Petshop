"use client";

import { useCart } from "../context/CartContext";
import { formatVnd } from "../data/products";

export default function ProductCard({ product }) {
  const { addToCart, setQuickViewProduct } = useCart();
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
            <strong className="ps-price">{formatVnd(product.price)}</strong>
            {product.oldPrice && (
              <span className="ps-old-price">{formatVnd(product.oldPrice)}</span>
            )}
          </div>

          <button
            type="button"
            className="ps-add-btn"
            onClick={() => addToCart(product)}
            title="Thêm vào giỏ hàng"
          >
            <i className="fa-solid fa-cart-plus" /> Thêm
          </button>
        </div>
      </div>
    </article>
  );
}
