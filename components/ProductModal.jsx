"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useCart } from "../context/CartContext";
import { formatVnd } from "../data/products";

const STAR_LABELS = {
  1: "Tệ",
  2: "Không hài lòng",
  3: "Bình thường",
  4: "Hài lòng",
  5: "Tuyệt vời",
};

function getTodayIso() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDaysIso(iso, days) {
  const d = new Date((iso || getTodayIso()) + "T00:00:00");
  d.setDate(d.getDate() + Number(days || 1));
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function diffDaysIso(startIso, endIso) {
  const s = new Date(startIso + "T00:00:00").getTime();
  const e = new Date(endIso + "T00:00:00").getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return 1;
  return Math.max(1, Math.round((e - s) / (24 * 3600 * 1000)));
}

function getColorHex(name) {
  const s = (name || "").toLowerCase();
  if (s.includes("cam")) return "#f97316";
  if (s.includes("vàng")) return "#facc15";
  if (s.includes("navy")) return "#1e3a8a";
  if (s.includes("mint") || s.includes("bạc hà")) return "#34d399";
  if (s.includes("xanh lá")) return "#22c55e";
  if (s.includes("xanh")) return "#3b82f6";
  if (s.includes("đỏ")) return "#dc2626";
  if (s.includes("hồng")) return "#f472b6";
  if (s.includes("tím")) return "#8b5cf6";
  if (s.includes("đen")) return "#111827";
  if (s.includes("trắng") || s.includes("sứ")) return "#f9fafb";
  if (s.includes("kem") || s.includes("be")) return "#f5e6ca";
  if (s.includes("xám") || s.includes("bạc")) return "#9ca3af";
  if (s.includes("nâu") || s.includes("gỗ") || s.includes("cà phê")) return "#92400e";
  return "#d1d5db";
}

function renderStars(count, size = 13) {
  return Array.from({ length: 5 }, (_, idx) => (
    <i
      key={idx}
      className={idx < Math.round(count) ? "fa-solid fa-star" : "fa-regular fa-star"}
      style={{ fontSize: size, color: idx < Math.round(count) ? "#f59e0b" : "#d1d5db" }}
    />
  ));
}

export default function ProductModal() {
  const {
    user,
    quickViewProduct,
    setQuickViewProduct,
    addToCart,
    buyNow,
    wishlistIds,
    toggleWishlist,
    refreshProducts,
    showNotice,
  } = useCart();

  const [selectedVariant, setSelectedVariant] = useState("");
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [qty, setQty] = useState(1);
  const [checkInDate, setCheckInDate] = useState(getTodayIso());
  const [checkOutDate, setCheckOutDate] = useState(addDaysIso(getTodayIso(), 1));

  // Review state
  const [reviews, setReviews] = useState([]);
  const [reviewStats, setReviewStats] = useState({
    totalCount: 0,
    avgRating: 5,
    breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    hasPurchased: false,
  });
  const [replyingId, setReplyingId] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [filterMode, setFilterMode] = useState("ALL"); // "ALL" | "MEDIA" | "5" | "4" | "3" | "2" | "1"

  // Compose review state
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [mediaList, setMediaList] = useState([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [lightboxImg, setLightboxImg] = useState(null);

  const loadReviews = useCallback(async (productId) => {
    setLoadingReviews(true);
    try {
      const res = await fetch(`/api/products/${productId}/reviews`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setReviews(Array.isArray(data.reviews) ? data.reviews : []);
        setReviewStats({
          totalCount: Number(data.totalCount || 0),
          avgRating: Number(data.avgRating || 5),
          breakdown: data.breakdown || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
          hasPurchased: Boolean(data.hasPurchased),
        });
      }
    } catch {
      // ignore network error
    } finally {
      setLoadingReviews(false);
    }
  }, []);

  useEffect(() => {
    if (quickViewProduct) {
      setSelectedVariant(quickViewProduct.variants?.[0] || "Tiêu chuẩn");
      setSelectedSize(quickViewProduct.sizes?.[0] || "");
      setSelectedColor(quickViewProduct.colors?.[0] || "");
      setQty(1);
      const today = getTodayIso();
      setCheckInDate(today);
      setCheckOutDate(addDaysIso(today, 1));
      setFilterMode("ALL");
      setRating(5);
      setHoverRating(0);
      setComment("");
      setMediaList([]);
      setLightboxImg(null);
      loadReviews(quickViewProduct.id);
    }
  }, [quickViewProduct, loadReviews]);

  if (!quickViewProduct) return null;

  const p = quickViewProduct;
  const isBoarding = Boolean(p.subCategory?.includes("Khách sạn"));
  const combinedVariant = [
    selectedVariant,
    selectedSize || "",
    selectedColor ? `Màu: ${selectedColor}` : "",
    isBoarding ? `${qty} ngày (${checkInDate} → ${checkOutDate})` : "",
  ]
    .filter(Boolean)
    .join(" • ");
  const discountPct = p.oldPrice
    ? Math.round(((p.oldPrice - p.price) / p.oldPrice) * 100)
    : 0;
  const displayRating = reviewStats.totalCount > 0 ? reviewStats.avgRating : p.rating;

  const handleSelectFiles = async (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = "";
    if (selected.length === 0) return;

    const remaining = 4 - mediaList.length;
    if (remaining <= 0) {
      showNotice("Mỗi đánh giá chỉ đính kèm tối đa 4 ảnh/video.");
      return;
    }
    const batch = selected.slice(0, remaining);
    if (selected.length > remaining) {
      showNotice(`Chỉ thêm tối đa ${remaining} tệp nữa (tối đa 4 ảnh/video).`);
    }

    const formData = new FormData();
    batch.forEach((f) => formData.append("files", f));

    setUploadingMedia(true);
    try {
      const res = await fetch("/api/reviews/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Tải ảnh/video thất bại.");
        return;
      }
      if (Array.isArray(data.files)) {
        setMediaList((prev) => [...prev, ...data.files].slice(0, 4));
      }
    } catch {
      showNotice("Không thể kết nối máy chủ khi tải ảnh/video.");
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      showNotice("Vui lòng đăng nhập để gửi đánh giá!");
      return;
    }
    if (!comment.trim() && mediaList.length === 0) {
      showNotice("Vui lòng nhập nhận xét hoặc đính kèm ít nhất 1 ảnh/video.");
      return;
    }

    setSubmittingReview(true);
    try {
      const res = await fetch(`/api/products/${p.id}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating,
          comment: comment.trim(),
          media: mediaList,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Không thể gửi đánh giá.");
        return;
      }
      setComment("");
      setMediaList([]);
      setRating(5);
      showNotice("Cảm ơn bạn đã đánh giá sản phẩm!");
      await loadReviews(p.id);
      if (typeof data.newProductRating === "number") {
        setQuickViewProduct((prev) =>
          prev && prev.id === p.id ? { ...prev, rating: data.newProductRating } : prev
        );
      }
      refreshProducts();
    } catch {
      showNotice("Không thể kết nối máy chủ.");
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    try {
      const res = await fetch(
        `/api/products/${p.id}/reviews?reviewId=${encodeURIComponent(reviewId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Không thể xóa đánh giá.");
        return;
      }
      showNotice("Đã xóa đánh giá.");
      await loadReviews(p.id);
      if (typeof data.newProductRating === "number") {
        setQuickViewProduct((prev) =>
          prev && prev.id === p.id ? { ...prev, rating: data.newProductRating } : prev
        );
      }
      refreshProducts();
    } catch {
      showNotice("Không thể kết nối máy chủ.");
    }
  };

  const filteredReviews = reviews.filter((r) => {
    if (filterMode === "MEDIA") return Array.isArray(r.media) && r.media.length > 0;
    if (["1", "2", "3", "4", "5"].includes(filterMode)) {
      return Number(r.rating) === Number(filterMode);
    }
    return true;
  });

  const mediaReviewCount = reviews.filter((r) => Array.isArray(r.media) && r.media.length > 0).length;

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
                <i className="fa-solid fa-star" /> {displayRating}
              </span>
              <span>•</span>
              <span>{reviewStats.totalCount} đánh giá</span>
              <span>•</span>
              <span>Đã bán {p.sold}</span>
              <span>•</span>
              <span style={{ color: "#059669", fontWeight: 600 }}>Còn hàng</span>
            </div>

            <div className="ps-modal-price-box">
              <strong className="ps-modal-price">
                {formatVnd(p.price)}
                {isBoarding && <span style={{ fontSize: 14, fontWeight: 600, color: "#6b7280" }}> / ngày</span>}
              </strong>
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

            {p.sizes?.length > 0 && (
              <div className="ps-variant-section">
                <div className="ps-section-label">Chọn kích cỡ:</div>
                <div className="ps-variant-list">
                  {p.sizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      className={`ps-variant-btn ${selectedSize === sz ? "active" : ""}`}
                      onClick={() => setSelectedSize(sz)}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {p.colors?.length > 0 && (
              <div className="ps-variant-section">
                <div className="ps-section-label">Chọn màu sắc:</div>
                <div className="ps-variant-list">
                  {p.colors.map((cl) => (
                    <button
                      key={cl}
                      type="button"
                      className={`ps-variant-btn ps-color-btn ${selectedColor === cl ? "active" : ""}`}
                      onClick={() => setSelectedColor(cl)}
                    >
                      <span
                        className="ps-color-dot"
                        style={{ backgroundColor: getColorHex(cl) }}
                      />
                      {cl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isBoarding ? (
              <div
                className="ps-variant-section"
                style={{
                  background: "#fff7ed",
                  border: "1px solid #fed7aa",
                  borderRadius: 12,
                  padding: 12,
                }}
              >
                <div className="ps-section-label" style={{ color: "#9a3412", marginBottom: 8 }}>
                  <i className="fa-regular fa-calendar-days" style={{ marginRight: 6 }} />
                  Thời gian chủ vắng nhà (Tính tiền theo ngày):
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
                  <label style={{ fontSize: 12.5, fontWeight: 600, color: "#374151" }}>
                    Ngày gửi bé
                    <input
                      type="date"
                      min={getTodayIso()}
                      value={checkInDate}
                      onChange={(e) => {
                        const nextIn = e.target.value || getTodayIso();
                        const nextOut = nextIn >= checkOutDate ? addDaysIso(nextIn, 1) : checkOutDate;
                        setCheckInDate(nextIn);
                        setCheckOutDate(nextOut);
                        setQty(diffDaysIso(nextIn, nextOut));
                      }}
                      style={{ width: "100%", marginTop: 4, padding: "7px 9px", borderRadius: 8, border: "1px solid #d1d5db" }}
                    />
                  </label>
                  <label style={{ fontSize: 12.5, fontWeight: 600, color: "#374151" }}>
                    Ngày đón bé
                    <input
                      type="date"
                      min={addDaysIso(checkInDate, 1)}
                      value={checkOutDate}
                      onChange={(e) => {
                        const nextOut = e.target.value || addDaysIso(checkInDate, 1);
                        setCheckOutDate(nextOut);
                        setQty(diffDaysIso(checkInDate, nextOut));
                      }}
                      style={{ width: "100%", marginTop: 4, padding: "7px 9px", borderRadius: 8, border: "1px solid #d1d5db" }}
                    />
                  </label>
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <div className="ps-qty-box ps-qty-lg">
                    <button
                      type="button"
                      onClick={() => {
                        const nextQty = Math.max(1, qty - 1);
                        setQty(nextQty);
                        setCheckOutDate(addDaysIso(checkInDate, nextQty));
                      }}
                    >
                      −
                    </button>
                    <span>{qty} ngày</span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextQty = qty + 1;
                        setQty(nextQty);
                        setCheckOutDate(addDaysIso(checkInDate, nextQty));
                      }}
                    >
                      +
                    </button>
                  </div>
                  <div style={{ fontSize: 13.5, color: "#9a3412" }}>
                    Tiền chăm sóc: <strong>{formatVnd(p.price * qty)}</strong>
                  </div>
                </div>
              </div>
            ) : (
              <div className="ps-variant-section">
                <div className="ps-section-label">Số lượng:</div>
                <div className="ps-qty-box ps-qty-lg">
                  <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
                  <span>{qty}</span>
                  <button type="button" onClick={() => setQty((q) => q + 1)}>+</button>
                </div>
              </div>
            )}

            <div className="ps-modal-actions">
              <button
                type="button"
                className="ps-outline-cta"
                onClick={() => {
                  addToCart(p, combinedVariant, qty);
                  setQuickViewProduct(null);
                }}
              >
                <i className="fa-solid fa-cart-plus" /> Thêm vào giỏ
              </button>
              <button
                type="button"
                className="ps-primary-cta"
                onClick={() => {
                  if (buyNow(p, combinedVariant, qty)) {
                    setQuickViewProduct(null);
                  }
                }}
              >
                Mua ngay
              </button>
              <button
                type="button"
                className="ps-outline-cta"
                onClick={() => toggleWishlist(p.id)}
                title="Lưu vào danh sách yêu thích"
                style={{
                  color: wishlistIds?.includes(p.id) ? "#dc2626" : undefined,
                  borderColor: wishlistIds?.includes(p.id) ? "#fca5a5" : undefined,
                }}
              >
                <i className={`${wishlistIds?.includes(p.id) ? "fa-solid" : "fa-regular"} fa-heart`} />{" "}
                {wishlistIds?.includes(p.id) ? "Đã thích" : "Yêu thích"}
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

        {/* Khu vực đánh giá sản phẩm */}
        <section className="ps-reviews-section">
          <div className="ps-reviews-header">
            <div>
              <h3>
                <i className="fa-solid fa-star" style={{ color: "#f59e0b", marginRight: 6 }} />
                Đánh giá sản phẩm ({reviewStats.totalCount})
              </h3>
              <p className="ps-reviews-sub">
                Xem nhận xét, hình ảnh và video thực tế từ khách hàng đã mua
              </p>
            </div>
            <div className="ps-reviews-score-box">
              <strong>{displayRating}</strong>
              <span>/ 5</span>
              <div className="ps-reviews-score-stars">{renderStars(displayRating, 14)}</div>
            </div>
          </div>

          {/* Bộ lọc đánh giá */}
          <div className="ps-review-filters">
            <button
              type="button"
              className={`ps-review-filter-btn ${filterMode === "ALL" ? "active" : ""}`}
              onClick={() => setFilterMode("ALL")}
            >
              Tất cả ({reviewStats.totalCount})
            </button>
            <button
              type="button"
              className={`ps-review-filter-btn ${filterMode === "MEDIA" ? "active" : ""}`}
              onClick={() => setFilterMode("MEDIA")}
            >
              <i className="fa-regular fa-images" /> Có ảnh/video ({mediaReviewCount})
            </button>
            {[5, 4, 3, 2, 1].map((star) => (
              <button
                key={star}
                type="button"
                className={`ps-review-filter-btn ${filterMode === String(star) ? "active" : ""}`}
                onClick={() => setFilterMode(String(star))}
              >
                {star} ★ ({reviewStats.breakdown?.[star] || 0})
              </button>
            ))}
          </div>

          {/* Form viết đánh giá */}
          {!user ? (
            <div className="ps-review-login-prompt">
              <span>
                <i className="fa-regular fa-comment-dots" /> Đăng nhập để gửi bình luận, ảnh hoặc video đánh giá sản phẩm đã mua.
              </span>
              <Link
                href="/"
                className="ps-review-login-btn"
                onClick={() => setQuickViewProduct(null)}
              >
                Đăng nhập ngay
              </Link>
            </div>
          ) : !reviewStats.hasPurchased && user.role !== "admin" ? (
            <div className="ps-review-login-prompt">
              <span>
                <i className="fa-solid fa-bag-shopping" style={{ color: "#ea580c", marginRight: 6 }} />
                Chỉ khách hàng <strong>đã đặt mua sản phẩm này</strong> mới có thể gửi đánh giá để đảm bảo tính xác thực.
              </span>
            </div>
          ) : (
            <form className="ps-review-form" onSubmit={handleSubmitReview}>
              <div className="ps-review-form-top">
                <span className="ps-review-form-label">Đánh giá của bạn:</span>
                <div className="ps-star-picker">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= (hoverRating || rating);
                    return (
                      <button
                        key={star}
                        type="button"
                        onMouseEnter={() => setHoverRating(star)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => setRating(star)}
                        aria-label={`${star} sao`}
                      >
                        <i
                          className={active ? "fa-solid fa-star" : "fa-regular fa-star"}
                          style={{ color: active ? "#f59e0b" : "#d1d5db" }}
                        />
                      </button>
                    );
                  })}
                  <span className="ps-star-picker-text">
                    {STAR_LABELS[hoverRating || rating]}
                  </span>
                </div>
              </div>

              <textarea
                rows={3}
                placeholder="Chia sẻ cảm nhận về chất lượng sản phẩm, hạn sử dụng, hoặc phản ứng của bé cưng..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={1500}
              />

              {mediaList.length > 0 && (
                <div className="ps-review-media-preview">
                  {mediaList.map((m, idx) => (
                    <div key={`${m.url}-${idx}`} className="ps-review-media-chip">
                      {m.type === "video" ? (
                        <video src={m.url} muted playsInline />
                      ) : (
                        <img src={m.url} alt={m.name || "Ảnh đính kèm"} />
                      )}
                      <button
                        type="button"
                        className="ps-review-media-remove"
                        onClick={() =>
                          setMediaList((prev) => prev.filter((_, i) => i !== idx))
                        }
                        title="Gỡ tệp này"
                      >
                        <i className="fa-solid fa-xmark" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="ps-review-form-actions">
                <label className="ps-review-upload-btn">
                  <input
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    disabled={uploadingMedia || mediaList.length >= 4}
                    onChange={handleSelectFiles}
                    hidden
                  />
                  <i className="fa-solid fa-camera" />{" "}
                  {uploadingMedia
                    ? "Đang tải tệp..."
                    : `Thêm Ảnh / Video (${mediaList.length}/4)`}
                </label>

                <button
                  type="submit"
                  className="ps-primary-cta ps-review-submit-btn"
                  disabled={submittingReview || uploadingMedia}
                >
                  <i className="fa-solid fa-paper-plane" />{" "}
                  {submittingReview ? "Đang gửi..." : "Gửi đánh giá"}
                </button>
              </div>
            </form>
          )}

          {/* Danh sách đánh giá */}
          <div className="ps-review-list">
            {loadingReviews ? (
              <div className="ps-review-empty">Đang tải đánh giá...</div>
            ) : filteredReviews.length === 0 ? (
              <div className="ps-review-empty">
                {reviewStats.totalCount === 0
                  ? "Chưa có đánh giá nào cho sản phẩm này. Hãy là người đầu tiên chia sẻ trải nghiệm!"
                  : "Không có đánh giá nào khớp bộ lọc đã chọn."}
              </div>
            ) : (
              filteredReviews.map((rev) => {
                const canDelete = user && (user.role === "admin" || user.id === rev.userId);
                const initial = (rev.authorName || "K").trim().charAt(0).toUpperCase();
                return (
                  <article key={rev.id} className="ps-review-item">
                    <div className="ps-review-item-head">
                      <div className="ps-review-author">
                        <span className="ps-review-avatar">{initial}</span>
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <strong>{rev.authorName}</strong>
                            {rev.verifiedPurchase && (
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  color: "#15803d",
                                  background: "#dcfce7",
                                  padding: "2px 7px",
                                  borderRadius: 999,
                                }}
                              >
                                <i className="fa-solid fa-circle-check" /> Đã mua hàng
                              </span>
                            )}
                          </div>
                          <div className="ps-review-meta">
                            <span>{renderStars(rev.rating, 12)}</span>
                            <span>•</span>
                            <time>
                              {new Date(rev.createdAt).toLocaleString("vi-VN", {
                                dateStyle: "short",
                                timeStyle: "short",
                              })}
                            </time>
                          </div>
                        </div>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          className="ps-review-delete-btn"
                          onClick={() => handleDeleteReview(rev.id)}
                          title="Xóa đánh giá"
                        >
                          <i className="fa-regular fa-trash-can" />
                        </button>
                      )}
                    </div>

                    {rev.comment && <p className="ps-review-comment">{rev.comment}</p>}

                    {Array.isArray(rev.media) && rev.media.length > 0 && (
                      <div className="ps-review-media-grid">
                        {rev.media.map((m, idx) =>
                          m.type === "video" ? (
                            <video
                              key={`${rev.id}-vid-${idx}`}
                              src={m.url}
                              controls
                              preload="metadata"
                              className="ps-review-media-video"
                            />
                          ) : (
                            <img
                              key={`${rev.id}-img-${idx}`}
                              src={m.url}
                              alt={m.name || "Ảnh đánh giá"}
                              className="ps-review-media-img"
                              onClick={() => setLightboxImg(m.url)}
                            />
                          )
                        )}
                      </div>
                    )}

                    {rev.adminReply && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: "9px 12px",
                          borderRadius: 10,
                          background: "#fff7ed",
                          borderLeft: "3px solid #ff8c00",
                          fontSize: 12.5,
                          color: "#7c2d12",
                        }}
                      >
                        <strong>Phản hồi từ PetShop Đà Nẵng:</strong>
                        <p style={{ margin: "3px 0 0", whiteSpace: "pre-wrap" }}>{rev.adminReply}</p>
                      </div>
                    )}

                    {user?.role === "admin" && (
                      <div style={{ marginTop: 8 }}>
                        {replyingId === rev.id ? (
                          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                            <input
                              type="text"
                              placeholder="Nhập phản hồi của PetShop..."
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              style={{ flex: 1, padding: "6px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 12.5 }}
                            />
                            <button
                              type="button"
                              className="ps-buy-btn"
                              onClick={async () => {
                                const res = await fetch(`/api/products/${p.id}/reviews`, {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ reviewId: rev.id, reply: replyText }),
                                });
                                if (res.ok) {
                                  setReplyingId(null);
                                  setReplyText("");
                                  loadReviews(p.id);
                                  showNotice("Đã lưu phản hồi đánh giá!");
                                }
                              }}
                            >
                              Lưu
                            </button>
                            <button
                              type="button"
                              className="ps-add-btn"
                              onClick={() => setReplyingId(null)}
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingId(rev.id);
                              setReplyText(rev.adminReply || "");
                            }}
                            style={{ border: "none", background: "transparent", color: "#ea580c", fontSize: 12, fontWeight: 700, cursor: "pointer", padding: 0 }}
                          >
                            <i className="fa-solid fa-reply" /> {rev.adminReply ? "Sửa phản hồi" : "Trả lời đánh giá"}
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>

      {lightboxImg && (
        <div
          className="ps-lightbox-backdrop"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxImg(null);
          }}
        >
          <img
            src={lightboxImg}
            alt="Ảnh đánh giá phóng to"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            className="ps-lightbox-close"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxImg(null);
            }}
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      )}
    </div>
  );
}
