"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import ShopHeader from "../../components/ShopHeader";
import { useCart } from "../../context/CartContext";
import { formatVnd } from "../../data/products";

const MIN_TOPUP = 10000;
const MAX_TOPUP = 50000000;
const TOPUP_PRESETS = [100000, 200000, 500000, 1000000, 2000000];
const OTP_COOLDOWN_SEC = 60;

const TX_META = {
  TOPUP: { label: "Nạp tiền ví", color: "#15803d", sign: "+" },
  PAYMENT: { label: "Thanh toán đơn", color: "#b91c1c", sign: "-" },
  REFUND: { label: "Hoàn tiền đơn", color: "#1d4ed8", sign: "+" },
};

function formatNumberDots(num) {
  const digits = String(num || "").replace(/\D/g, "");
  if (!digits) return "";
  return Number(digits).toLocaleString("vi-VN");
}

function AccountPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab");
  const resolvedTab = rawTab === "vouchers" ? "vouchers" : rawTab === "wallet" ? "wallet" : "profile";

  const {
    user,
    setUser,
    refreshUser,
    logout,
    vouchers,
    appliedVoucher,
    setAppliedVoucher,
    setIsCartOpen,
    showNotice,
  } = useCart();

  const [tab, setTab] = useState(resolvedTab);
  const [form, setForm] = useState({ name: "", email: "", phone: "", address: "" });
  const [saving, setSaving] = useState(false);

  // Voucher wallet state
  const [walletVouchers, setWalletVouchers] = useState([]);
  const [claimedIds, setClaimedIds] = useState(new Set());
  const [loadingWallet, setLoadingWallet] = useState(true);
  const [busyVoucherId, setBusyVoucherId] = useState(null);

  // Security OTP state (Email & Phone)
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtp, setEmailOtp] = useState("");
  const [emailDemoOtp, setEmailDemoOtp] = useState("");
  const [emailCooldown, setEmailCooldown] = useState(0);

  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phoneDemoOtp, setPhoneDemoOtp] = useState("");
  const [phoneCooldown, setPhoneCooldown] = useState(0);

  const [verifyingType, setVerifyingType] = useState(null);
  const [highlightedStep, setHighlightedStep] = useState(null);

  // PetShop Pay Wallet & Face Scan state
  const [payBalance, setPayBalance] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [topupAmountNum, setTopupAmountNum] = useState(500000);
  const [faceModalMode, setFaceModalMode] = useState(null); // "verify" | "topup" | null
  const [cameraError, setCameraError] = useState("");
  const [scanProgress, setScanProgress] = useState(0);
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const phoneStepRef = useRef(null);

  useEffect(() => {
    setTab(resolvedTab);
  }, [resolvedTab]);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || "",
        email: user.email || "",
        phone: user.phone || "",
        address: user.address || "",
      });
      setPayBalance(user.walletBalance || 0);
    }
  }, [user]);

  // Countdown timers for OTP resend
  useEffect(() => {
    if (phoneCooldown <= 0) return;
    const t = setTimeout(() => setPhoneCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [phoneCooldown]);

  useEffect(() => {
    if (emailCooldown <= 0) return;
    const t = setTimeout(() => setEmailCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [emailCooldown]);

  const loadVoucherWallet = useCallback(async () => {
    if (!user || user.role === "admin") {
      setWalletVouchers([]);
      setClaimedIds(new Set());
      setLoadingWallet(false);
      return;
    }
    setLoadingWallet(true);
    try {
      const res = await fetch("/api/vouchers/wallet", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setWalletVouchers(data.vouchers || []);
        setClaimedIds(new Set(data.claimedIds || []));
      }
    } finally {
      setLoadingWallet(false);
    }
  }, [user]);

  const loadPayWallet = useCallback(async () => {
    if (!user || user.role === "admin") return;
    try {
      const res = await fetch("/api/wallet", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setPayBalance(data.balance || 0);
        setTransactions(data.transactions || []);
      }
    } catch {}
  }, [user]);

  useEffect(() => {
    loadVoucherWallet();
    loadPayWallet();
  }, [loadVoucherWallet, loadPayWallet]);

  // Stop webcam stream cleanly
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!faceModalMode) {
      stopCamera();
      setScanProgress(0);
      setScanning(false);
      setCameraError("");
      return;
    }

    let cancelled = false;
    (async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraError("Trình duyệt không hỗ trợ webcam — bạn vẫn có thể bấm nút quét mô phỏng bên dưới.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: 320, height: 320 },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        setCameraError("Không mở được camera (chưa cấp quyền hoặc không có webcam) — có thể dùng chế độ quét mô phỏng.");
      }
    })();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [faceModalMode, stopCamera]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Không thể cập nhật thông tin.");
        return;
      }
      setUser(data.user);
      showNotice("Đã lưu thông tin tài khoản thành công!");
    } finally {
      setSaving(false);
    }
  };

  const handleSendOtp = async (type) => {
    setVerifyingType(`${type}-send`);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, action: "send" }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Không thể gửi mã OTP.");
        return;
      }
      if (type === "email") {
        setEmailOtpSent(true);
        setEmailDemoOtp(data.demoOtp || "");
        setEmailCooldown(OTP_COOLDOWN_SEC);
      }
      if (type === "phone") {
        setPhoneOtpSent(true);
        setPhoneDemoOtp(data.demoOtp || "");
        setPhoneCooldown(OTP_COOLDOWN_SEC);
      }
      showNotice(`${data.message} (Mã demo: ${data.demoOtp})`);
    } finally {
      setVerifyingType(null);
    }
  };

  const handleConfirmOtp = async (type) => {
    const code = type === "email" ? emailOtp : phoneOtp;
    if (!code.trim()) {
      showNotice("Vui lòng nhập mã OTP 6 chữ số.");
      return;
    }
    setVerifyingType(`${type}-confirm`);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, action: "confirm", code }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Xác thực OTP thất bại.");
        return;
      }
      setUser(data.user);
      if (type === "email") {
        setEmailOtp("");
        setEmailDemoOtp("");
        setEmailOtpSent(false);
        setEmailCooldown(0);
      } else {
        setPhoneOtp("");
        setPhoneDemoOtp("");
        setPhoneOtpSent(false);
        setPhoneCooldown(0);
      }
      showNotice(data.message);
    } finally {
      setVerifyingType(null);
    }
  };

  const handleStartFaceScan = () => {
    if (scanning) return;
    setScanning(true);
    setScanProgress(15);

    let p = 15;
    const iv = setInterval(async () => {
      p += 25;
      if (p < 100) {
        setScanProgress(p);
        return;
      }
      clearInterval(iv);
      setScanProgress(100);

      try {
        if (faceModalMode === "verify") {
          const res = await fetch("/api/auth/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "face", action: "confirm", faceCaptured: true }),
          });
          const data = await res.json();
          if (res.ok) {
            setUser(data.user);
            showNotice("Quét khuôn mặt xác thực bảo mật thành công!");
          } else {
            showNotice(data.error || "Xác thực khuôn mặt thất bại.");
          }
        } else if (faceModalMode === "topup") {
          const res = await fetch("/api/wallet", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ amount: topupAmountNum, faceScanned: true }),
          });
          const data = await res.json();
          if (res.ok) {
            setPayBalance(data.balance);
            await refreshUser();
            await loadPayWallet();
            showNotice(`Nạp thành công ${formatVnd(topupAmountNum)} vào Ví PetShop Pay!`);
          } else {
            showNotice(data.error || "Nạp tiền thất bại.");
          }
        }
      } finally {
        setScanning(false);
        setFaceModalMode(null);
      }
    }, 450);
  };

  const scrollToMissingStep = () => {
    if (phoneStepRef.current) {
      phoneStepRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedStep("phone");
      setTimeout(() => setHighlightedStep(null), 2200);
    }
  };

  const handleAmountChange = (e) => {
    const digits = e.target.value.replace(/\D/g, "");
    const num = digits ? Math.min(MAX_TOPUP, Number(digits)) : 0;
    setTopupAmountNum(num);
  };

  const handleSwitchAccount = async () => {
    await logout();
    router.push("/");
  };

  const handleClaimVoucher = async (vc) => {
    if (busyVoucherId) return;
    setBusyVoucherId(vc.id);
    try {
      const res = await fetch("/api/vouchers/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voucherId: vc.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Không thể thu thập voucher.");
        return;
      }
      showNotice(`Đã lưu mã ${vc.code} vào Kho Voucher của bạn!`);
      loadVoucherWallet();
    } finally {
      setBusyVoucherId(null);
    }
  };

  const handleRemoveVoucher = async (vc) => {
    if (busyVoucherId) return;
    setBusyVoucherId(vc.id);
    try {
      const res = await fetch(`/api/vouchers/wallet?voucherId=${encodeURIComponent(vc.id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        showNotice(`Đã bỏ lưu mã ${vc.code} khỏi kho.`);
        loadVoucherWallet();
      }
    } finally {
      setBusyVoucherId(null);
    }
  };

  const handleUseVoucher = (vc) => {
    setAppliedVoucher(vc);
    showNotice(`Đã áp dụng mã ${vc.code}!`);
    setIsCartOpen(true);
  };

  const isTopupReady = Boolean(user?.phoneVerified);
  const securityScore = [user?.phoneVerified, user?.faceVerified, user?.emailVerified].filter(Boolean).length;
  const isAmountValid = topupAmountNum >= MIN_TOPUP && topupAmountNum <= MAX_TOPUP;

  const securityPanel = (
    <div className="ps-acc-card">
      <div className="ps-sec-head">
        <div>
          <h3 className="ps-sec-title">
            <i className="fa-solid fa-shield-halved" style={{ color: "#C2410C", marginRight: 8 }} />
            Xác thực bảo mật nâng cao
          </h3>
          <p className="ps-sec-sub">
            Hoàn tất bước <strong>Bắt buộc</strong> để mở khóa nạp tiền &amp; thanh toán Ví PetShop Pay.
          </p>
        </div>
        <span className="ps-sec-progress-pill">Đã hoàn thành {securityScore}/3</span>
      </div>

      <div className="ps-sec-bar-track">
        <div className="ps-sec-bar-fill" style={{ width: `${Math.round((securityScore / 3) * 100)}%` }} />
      </div>

      {/* Step 1: Phone OTP (Required by /api/wallet & PETSHOP_PAY) */}
      <div
        ref={phoneStepRef}
        className={`ps-sec-step ${highlightedStep === "phone" ? "is-highlighted" : ""}`}
      >
        <div className="ps-sec-step__top">
          <div className="ps-sec-step__title-wrap">
            <strong>1. Xác thực Số điện thoại (OTP)</strong>
            <span className="ps-badge ps-badge--required">Bắt buộc</span>
          </div>
          <span className={`ps-status ${user?.phoneVerified ? "ps-status--done" : "ps-status--req"}`}>
            {user?.phoneVerified ? "✓ Đã xong" : "Chưa làm"}
          </span>
        </div>

        <div className="ps-sec-step__meta">
          SĐT hiện tại:{" "}
          <strong>
            {user?.phone || (
              <button type="button" className="ps-inline-link" onClick={() => setTab("profile")}>
                Chưa cập nhật — Thêm SĐT ngay →
              </button>
            )}
          </strong>
        </div>

        {!user?.phoneVerified && (
          <div className="ps-otp-area">
            {!phoneOtpSent ? (
              <button
                type="button"
                className="ps-btn-brand"
                disabled={verifyingType === "phone-send" || !user?.phone}
                onClick={() => handleSendOtp("phone")}
              >
                <i className="fa-solid fa-paper-plane" />{" "}
                {verifyingType === "phone-send" ? "Đang gửi..." : "Gửi mã"}
              </button>
            ) : (
              <>
                <div className="ps-otp-row">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Nhập 6 số OTP"
                    value={phoneOtp}
                    onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="ps-otp-input"
                  />
                  <button
                    type="button"
                    className="ps-btn-brand"
                    disabled={verifyingType === "phone-confirm" || phoneOtp.length < 6}
                    onClick={() => handleConfirmOtp("phone")}
                  >
                    {verifyingType === "phone-confirm" ? "Đang kiểm tra..." : "Xác nhận"}
                  </button>
                  <button
                    type="button"
                    className="ps-btn-ghost"
                    disabled={phoneCooldown > 0 || verifyingType === "phone-send"}
                    onClick={() => handleSendOtp("phone")}
                  >
                    {phoneCooldown > 0 ? `Gửi lại (${phoneCooldown}s)` : "Gửi lại mã"}
                  </button>
                </div>
                {phoneDemoOtp && (
                  <div className="ps-demo-otp">
                    Mã OTP SĐT (demo): <strong>{phoneDemoOtp}</strong>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Step 2: Face Scan (Required during top-up; pre-register optional/recommended) */}
      <div className="ps-sec-step">
        <div className="ps-sec-step__top">
          <div className="ps-sec-step__title-wrap">
            <strong>2. Sinh trắc học Khuôn mặt (Face ID)</strong>
            <span className="ps-badge ps-badge--required">Bắt buộc khi nạp</span>
          </div>
          <span className={`ps-status ${user?.faceVerified ? "ps-status--done" : "ps-status--req"}`}>
            {user?.faceVerified ? "✓ Đã xong" : "Chưa làm"}
          </span>
        </div>
        <div className="ps-sec-step__meta">
          Hệ thống yêu cầu quét khuôn mặt qua camera để xác nhận mỗi giao dịch nạp tiền.
        </div>
        <div className="ps-otp-area">
          <button
            type="button"
            className="ps-btn-outline"
            onClick={() => setFaceModalMode("verify")}
          >
            <i className="fa-solid fa-camera" />{" "}
            {user?.faceVerified ? "Quét lại khuôn mặt" : "Quét khuôn mặt ngay"}
          </button>
        </div>
      </div>

      {/* Step 3: Email OTP (Optional enhanced security) */}
      <div className="ps-sec-step">
        <div className="ps-sec-step__top">
          <div className="ps-sec-step__title-wrap">
            <strong>3. Xác thực Email bảo mật</strong>
            <span className="ps-badge ps-badge--optional">Tùy chọn</span>
          </div>
          <span className={`ps-status ${user?.emailVerified ? "ps-status--done" : "ps-status--opt"}`}>
            {user?.emailVerified ? "✓ Đã xong" : "Tùy chọn"}
          </span>
        </div>

        <div className="ps-sec-step__meta">
          Email hiện tại:{" "}
          <strong>
            {user?.email || (
              <button type="button" className="ps-inline-link" onClick={() => setTab("profile")}>
                Chưa cập nhật — Thêm Email →
              </button>
            )}
          </strong>
        </div>

        {!user?.emailVerified && (
          <div className="ps-otp-area">
            {!emailOtpSent ? (
              <button
                type="button"
                className="ps-btn-outline"
                disabled={verifyingType === "email-send" || !user?.email}
                onClick={() => handleSendOtp("email")}
              >
                <i className="fa-regular fa-envelope" />{" "}
                {verifyingType === "email-send" ? "Đang gửi..." : "Gửi mã"}
              </button>
            ) : (
              <>
                <div className="ps-otp-row">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Nhập 6 số OTP"
                    value={emailOtp}
                    onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="ps-otp-input"
                  />
                  <button
                    type="button"
                    className="ps-btn-brand"
                    disabled={verifyingType === "email-confirm" || emailOtp.length < 6}
                    onClick={() => handleConfirmOtp("email")}
                  >
                    {verifyingType === "email-confirm" ? "Đang kiểm tra..." : "Xác nhận"}
                  </button>
                  <button
                    type="button"
                    className="ps-btn-ghost"
                    disabled={emailCooldown > 0 || verifyingType === "email-send"}
                    onClick={() => handleSendOtp("email")}
                  >
                    {emailCooldown > 0 ? `Gửi lại (${emailCooldown}s)` : "Gửi lại mã"}
                  </button>
                </div>
                {emailDemoOtp && (
                  <div className="ps-demo-otp">
                    Mã OTP Email (demo): <strong>{emailDemoOtp}</strong>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const walletCard = (
    <div className="ps-wallet-card">
      <div className="ps-wallet-card__head">
        <div className="ps-wallet-brand">
          <i className="fa-solid fa-wallet" />
          <span>Ví PetShop Pay</span>
        </div>
        <span className="ps-wallet-pill">
          {isTopupReady ? "✓ Đã mở khóa nạp ví" : "🔒 Chưa đủ điều kiện"}
        </span>
      </div>

      <div className="ps-wallet-balance-label">Số dư khả dụng</div>
      <div className="ps-wallet-balance-val">{formatVnd(payBalance)}</div>

      <div className="ps-wallet-topup-box">
        <div className="ps-wallet-topup-title">Chọn nhanh hoặc nhập số tiền nạp</div>
        <div className="ps-preset-row">
          {TOPUP_PRESETS.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setTopupAmountNum(amt)}
              className={`ps-preset-btn ${topupAmountNum === amt ? "active" : ""}`}
            >
              {formatVnd(amt)}
            </button>
          ))}
        </div>

        <div className="ps-amount-input-wrap">
          <input
            type="text"
            inputMode="numeric"
            value={topupAmountNum ? formatNumberDots(topupAmountNum) : ""}
            onChange={handleAmountChange}
            placeholder="Nhập số tiền..."
            aria-label="Số tiền nạp vào ví"
            className="ps-amount-input"
          />
          <span className="ps-amount-suffix">₫</span>
        </div>

        <div className="ps-amount-limits">
          <span>Tối thiểu: <strong>{formatVnd(MIN_TOPUP)}</strong></span>
          <span>Tối đa: <strong>{formatVnd(MAX_TOPUP)}</strong></span>
        </div>

        {!isAmountValid && topupAmountNum > 0 && (
          <div className="ps-wallet-warn">
            Số tiền nạp phải từ {formatVnd(MIN_TOPUP)} đến {formatVnd(MAX_TOPUP)}.
          </div>
        )}

        {!isTopupReady ? (
          <div className="ps-wallet-locked-box">
            <button type="button" disabled className="ps-wallet-submit is-locked">
              <i className="fa-solid fa-lock" /> Quét khuôn mặt &amp; Nạp {formatVnd(topupAmountNum || 0)}
            </button>
            <button type="button" onClick={scrollToMissingStep} className="ps-missing-step-link">
              <i className="fa-solid fa-circle-exclamation" />
              <span>
                Còn thiếu bước bắt buộc: <strong>Xác thực Số điện thoại (OTP)</strong> — Bấm để tới bước này →
              </span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!isAmountValid}
            onClick={() => setFaceModalMode("topup")}
            className="ps-wallet-submit"
          >
            <i className="fa-solid fa-face-viewfinder" /> Quét khuôn mặt &amp; Nạp {formatVnd(topupAmountNum || 0)}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="petshop-home-page">
      <ShopHeader activePage="account" />

      <section className="ps-shop-banner">
        <div className="ps-header-container ps-shop-banner-inner">
          <div>
            <div className="ps-breadcrumb">
              <Link href="/trangchu">Trang chủ</Link>
              <span>/</span>
              <span>Tài khoản, Ví PetShop Pay &amp; Kho Voucher</span>
            </div>
            <h1>Tài Khoản &amp; Ví PetShop Pay</h1>
            <p>
              Cập nhật Email, SĐT, địa chỉ nhà, xác thực bảo mật nâng cao (OTP + Quét khuôn mặt), nạp ví mua sắm và thu thập voucher.
            </p>
          </div>
          {user && (
            <button
              type="button"
              className="ps-outline-cta"
              onClick={handleSwitchAccount}
              style={{ background: "#fff" }}
            >
              <i className="fa-solid fa-repeat" /> Đổi tài khoản
            </button>
          )}
        </div>
      </section>

      <div className="ps-header-container ps-acc-shell">
        {!user ? (
          <div className="ps-no-results">
            <h3>Vui lòng đăng nhập</h3>
            <p>Đăng nhập tài khoản để quản lý hồ sơ, xác thực bảo mật, sử dụng Ví PetShop Pay và Kho Voucher.</p>
            <Link href="/" className="ps-primary-cta">
              Đi tới trang Đăng nhập
            </Link>
          </div>
        ) : (
          <>
            {/* Underline Tabs */}
            <div className="ps-underline-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "profile"}
                className={`ps-underline-tab ${tab === "profile" ? "active" : ""}`}
                onClick={() => setTab("profile")}
              >
                <i className="fa-regular fa-id-card" /> Thông tin tài khoản
              </button>
              {user.role !== "admin" && (
                <>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "wallet"}
                    className={`ps-underline-tab ${tab === "wallet" ? "active" : ""}`}
                    onClick={() => setTab("wallet")}
                  >
                    <i className="fa-solid fa-wallet" /> Ví PetShop Pay &amp; Bảo mật ({formatVnd(payBalance)})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "vouchers"}
                    className={`ps-underline-tab ${tab === "vouchers" ? "active" : ""}`}
                    onClick={() => setTab("vouchers")}
                  >
                    <i className="fa-solid fa-ticket" /> Kho Voucher ({walletVouchers.length})
                  </button>
                </>
              )}
            </div>

            {tab === "profile" && (
              <div className="ps-two-col">
                <form onSubmit={handleSaveProfile} className="ps-checkout-form ps-acc-card">
                  <h3 style={{ margin: "0 0 14px", fontSize: 18 }}>Thông tin cá nhân &amp; Giao hàng</h3>

                  <label>
                    Họ và tên *
                    <input
                      type="text"
                      required
                      placeholder="Nhập họ và tên của bạn"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </label>

                  <label>
                    <span>
                      Email bảo mật{" "}
                      <span className={`ps-status ${user.emailVerified ? "ps-status--done" : "ps-status--opt"}`}>
                        {user.emailVerified ? "✓ Đã xong" : "Tùy chọn"}
                      </span>
                    </span>
                    <input
                      type="email"
                      placeholder="VD: tenban@gmail.com"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                  </label>

                  <label>
                    <span>
                      Số điện thoại nhận hàng &amp; Ví{" "}
                      <span className={`ps-status ${user.phoneVerified ? "ps-status--done" : "ps-status--req"}`}>
                        {user.phoneVerified ? "✓ Đã xong" : "Bắt buộc"}
                      </span>
                    </span>
                    <input
                      type="tel"
                      placeholder="VD: 0905123456"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </label>

                  <label>
                    Địa chỉ nhà (tự động điền khi đặt hàng)
                    <textarea
                      rows={3}
                      placeholder="Số nhà, tên đường, phường/xã, quận/huyện, thành phố..."
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                    />
                  </label>

                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
                    <button type="submit" className="ps-btn-brand" disabled={saving}>
                      <i className="fa-solid fa-floppy-disk" /> {saving ? "Đang lưu..." : "Lưu thay đổi"}
                    </button>
                    <button type="button" className="ps-btn-outline" onClick={handleSwitchAccount}>
                      <i className="fa-solid fa-repeat" /> Đổi tài khoản khác
                    </button>
                  </div>
                </form>

                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div className="ps-acc-card">
                    <h3 style={{ margin: "0 0 12px", fontSize: 18 }}>
                      <i className="fa-solid fa-shield-halved" style={{ color: "#C2410C", marginRight: 8 }} />
                      Bảo mật nâng cao ({securityScore}/3)
                    </h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13.5 }}>
                      <div>
                        <span className={`ps-status ${user.phoneVerified ? "ps-status--done" : "ps-status--req"}`}>
                          {user.phoneVerified ? "✓ Đã xong" : "Bắt buộc"}
                        </span>{" "}
                        SĐT (Ví PetShop Pay): <strong>{user.phone || "Chưa có"}</strong>
                      </div>
                      <div>
                        <span className={`ps-status ${user.faceVerified ? "ps-status--done" : "ps-status--req"}`}>
                          {user.faceVerified ? "✓ Đã xong" : "Bắt buộc khi nạp"}
                        </span>{" "}
                        Khuôn mặt (Face ID)
                      </div>
                      <div>
                        <span className={`ps-status ${user.emailVerified ? "ps-status--done" : "ps-status--opt"}`}>
                          {user.emailVerified ? "✓ Đã xong" : "Tùy chọn"}
                        </span>{" "}
                        Email: <strong>{user.email || "Chưa có"}</strong>
                      </div>
                    </div>
                    {user.role !== "admin" && (
                      <button
                        type="button"
                        className="ps-btn-outline"
                        style={{ marginTop: 14 }}
                        onClick={() => setTab("wallet")}
                      >
                        <i className="fa-solid fa-lock" /> Xác thực &amp; Mở Ví PetShop Pay →
                      </button>
                    )}
                  </div>

                  {user.role === "customer" && user.tier && (
                    <div
                      style={{
                        padding: 18,
                        borderRadius: 16,
                        background: user.tier.bg,
                        border: `1px solid ${user.tier.border}`,
                      }}
                    >
                      <div style={{ fontWeight: 800, color: user.tier.color, fontSize: 16 }}>
                        <i className={user.tier.icon} style={{ marginRight: 6 }} />
                        {user.tier.name}
                      </div>
                      <div style={{ fontSize: 13.5, color: "#374151", marginTop: 4 }}>
                        Chi tiêu tích lũy: <strong>{formatVnd(user.tier.totalSpent)}</strong>
                      </div>
                      {user.tier.nextTier && (
                        <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 4 }}>
                          Mua thêm <strong>{formatVnd(user.tier.remainingToNext)}</strong> để lên{" "}
                          <strong>{user.tier.nextTier.name}</strong>.
                        </div>
                      )}
                      <Link
                        href="/don-hang"
                        style={{ display: "inline-block", marginTop: 8, fontSize: 13, fontWeight: 700, color: "#C2410C" }}
                      >
                        Xem chi tiết 4 cấp bậc &amp; lịch sử đơn →
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === "wallet" && user.role !== "admin" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
                {/* Left/Right swap based on prerequisite readiness */}
                <div className="ps-two-col">
                  {isTopupReady ? (
                    <>
                      {walletCard}
                      {securityPanel}
                    </>
                  ) : (
                    <>
                      {securityPanel}
                      {walletCard}
                    </>
                  )}
                </div>

                {/* Wallet Transaction History */}
                <div className="ps-acc-card">
                  <h3 style={{ margin: "0 0 14px", fontSize: 18 }}>
                    <i className="fa-solid fa-clock-rotate-left" style={{ color: "#C2410C", marginRight: 8 }} />
                    Lịch sử giao dịch Ví PetShop Pay ({transactions.length})
                  </h3>
                  {transactions.length === 0 ? (
                    <div style={{ fontSize: 14, color: "#6b7280" }}>
                      Chưa có giao dịch nào. Hoàn tất xác thực SĐT và quét khuôn mặt để nạp tiền vào ví.
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {transactions.map((tx) => {
                        const meta = TX_META[tx.type] || TX_META.TOPUP;
                        return (
                          <div key={tx.id} className="ps-tx-row">
                            <div>
                              <strong style={{ fontSize: 14, color: "#111827" }}>{meta.label}</strong>
                              <div style={{ fontSize: 12.5, color: "#4b5563" }}>{tx.note}</div>
                              <div style={{ fontSize: 11.5, color: "#6b7280" }}>
                                {new Date(tx.createdAt).toLocaleString("vi-VN")}
                              </div>
                            </div>
                            <div style={{ textAlign: "right" }}>
                              <strong style={{ fontSize: 15, color: meta.color }}>
                                {meta.sign}{formatVnd(tx.amount)}
                              </strong>
                              <div style={{ fontSize: 11.5, color: "#6b7280" }}>
                                Số dư sau: {formatVnd(tx.balanceAfter)}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === "vouchers" && user.role !== "admin" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
                <div>
                  <h3 style={{ margin: "0 0 14px", fontSize: 18 }}>
                    <i className="fa-solid fa-wallet" style={{ color: "#C2410C", marginRight: 8 }} />
                    Voucher đã thu thập trong kho ({walletVouchers.length})
                  </h3>

                  {loadingWallet ? (
                    <div className="ps-no-results">Đang tải kho voucher...</div>
                  ) : walletVouchers.length === 0 ? (
                    <div
                      style={{
                        background: "#fff7ed",
                        border: "1px dashed #fdba74",
                        borderRadius: 14,
                        padding: 20,
                        textAlign: "center",
                        color: "#9a3412",
                        fontSize: 14,
                      }}
                    >
                      Kho voucher của bạn đang trống. Hãy thu thập mã ưu đãi bên dưới để dùng ngay khi thanh toán!
                    </div>
                  ) : (
                    <div className="ps-voucher-grid">
                      {walletVouchers.map((vc) => {
                        const isApplied = appliedVoucher?.code === vc.code;
                        const isExpired =
                          !vc.isActive ||
                          vc.usedCount >= vc.usageLimit ||
                          (vc.expiresAt && new Date(vc.expiresAt).getTime() < Date.now());
                        return (
                          <div key={vc.id} className={`ps-voucher-card ${isApplied ? "saved" : ""}`}>
                            <div className="ps-voucher-card__left">
                              <span className="ps-voucher-badge">{vc.code}</span>
                              <strong>{vc.title}</strong>
                              <p>{vc.description}</p>
                              <small>
                                Đơn tối thiểu {formatVnd(vc.minOrder)} • Còn{" "}
                                {Math.max(0, vc.usageLimit - vc.usedCount)} lượt
                              </small>
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                              <button
                                type="button"
                                disabled={isExpired}
                                className={`ps-voucher-btn ${isApplied ? "saved" : ""}`}
                                onClick={() => handleUseVoucher(vc)}
                              >
                                {isExpired ? "Hết hiệu lực" : isApplied ? "Đang dùng" : "Dùng ngay"}
                              </button>
                              <button
                                type="button"
                                disabled={busyVoucherId === vc.id}
                                onClick={() => handleRemoveVoucher(vc)}
                                style={{
                                  border: "none",
                                  background: "transparent",
                                  color: "#6b7280",
                                  fontSize: 12,
                                  cursor: "pointer",
                                }}
                              >
                                Bỏ lưu
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <h3 style={{ margin: "0 0 14px", fontSize: 18 }}>
                    <i className="fa-solid fa-gift" style={{ color: "#C2410C", marginRight: 8 }} />
                    Săn thêm Voucher đang mở ({vouchers.length})
                  </h3>

                  {vouchers.length === 0 ? (
                    <div className="ps-no-results">Hiện chưa có chương trình voucher mới.</div>
                  ) : (
                    <div className="ps-voucher-grid">
                      {vouchers.map((vc) => {
                        const isClaimed = claimedIds.has(vc.id);
                        return (
                          <div key={vc.id} className={`ps-voucher-card ${isClaimed ? "saved" : ""}`}>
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
                              disabled={isClaimed || busyVoucherId === vc.id}
                              className={`ps-voucher-btn ${isClaimed ? "saved" : ""}`}
                              onClick={() => handleClaimVoucher(vc)}
                            >
                              {isClaimed ? "✓ Đã lưu" : busyVoucherId === vc.id ? "Đang lưu..." : "Thu thập"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Face Scan Modal */}
      {faceModalMode && (
        <div className="ps-modal-backdrop" onClick={() => !scanning && setFaceModalMode(null)}>
          <div
            className="ps-modal-card"
            style={{ maxWidth: 420, textAlign: "center", padding: 24 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="ps-modal-close"
              disabled={scanning}
              onClick={() => setFaceModalMode(null)}
            >
              <i className="fa-solid fa-xmark" />
            </button>
            <h3 style={{ marginTop: 0 }}>
              <i className="fa-solid fa-face-viewfinder" style={{ color: "#C2410C", marginRight: 8 }} />
              {faceModalMode === "topup"
                ? `Quét khuôn mặt nạp ${formatVnd(topupAmountNum || 0)}`
                : "Xác thực sinh trắc học Khuôn mặt"}
            </h3>
            <p style={{ fontSize: 13, color: "#4b5563", marginBottom: 16 }}>
              Đưa khuôn mặt vào khung tròn và giữ yên trong giây lát để hệ thống xác nhận bảo mật.
            </p>

            <div
              style={{
                width: 220,
                height: 220,
                borderRadius: "50%",
                margin: "0 auto 14px",
                overflow: "hidden",
                border: `4px solid ${scanProgress >= 100 ? "#16a34a" : "#C2410C"}`,
                background: "#111827",
                position: "relative",
                display: "grid",
                placeItems: "center",
              }}
            >
              {cameraError ? (
                <div style={{ color: "#e5e7eb", padding: 16, fontSize: 12.5 }}>
                  <i className="fa-solid fa-user-shield" style={{ fontSize: 42, color: "#fb923c", marginBottom: 8, display: "block" }} />
                  Chế độ quét khuôn mặt mô phỏng
                </div>
              ) : (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }}
                />
              )}
            </div>

            {cameraError && (
              <div style={{ fontSize: 12, color: "#b45309", marginBottom: 10 }}>{cameraError}</div>
            )}

            {scanning && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#C2410C", marginBottom: 6 }}>
                  Đang nhận diện khuôn mặt... {scanProgress}%
                </div>
                <div style={{ height: 8, background: "#f3f4f6", borderRadius: 999, overflow: "hidden" }}>
                  <div style={{ width: `${scanProgress}%`, height: "100%", background: "#C2410C", transition: "width 0.3s ease" }} />
                </div>
              </div>
            )}

            <button
              type="button"
              className="ps-btn-brand"
              disabled={scanning}
              onClick={handleStartFaceScan}
              style={{ width: "100%", justifyContent: "center", padding: "11px 16px" }}
            >
              <i className="fa-solid fa-camera" />{" "}
              {scanning
                ? "Đang quét..."
                : faceModalMode === "topup"
                ? "Bắt đầu quét & Xác nhận nạp tiền"
                : "Bắt đầu quét khuôn mặt"}
            </button>
          </div>
        </div>
      )}

      <footer className="contact-strip">
        <ul>
          <li><i className="fa-solid fa-location-dot" />129 Mỹ Thị, Khuê Mỹ, Ngũ Hành Sơn, Đà Nẵng</li>
          <li><i className="fa-solid fa-phone" />0347.14.88.48</li>
          <li><i className="fa-solid fa-globe" />Petshopdanang.vn</li>
        </ul>
      </footer>

      <style>{`
        .ps-acc-shell {
          padding-top: 24px;
          padding-bottom: 84px;
          font-family: "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }
        .ps-underline-tabs {
          display: flex;
          gap: 8px;
          border-bottom: 1.5px solid #e5e7eb;
          margin-bottom: 24px;
          overflow-x: auto;
        }
        .ps-underline-tab {
          background: transparent;
          border: none;
          border-bottom: 2.5px solid transparent;
          padding: 12px 16px;
          margin-bottom: -1.5px;
          font-family: inherit;
          font-size: 14px;
          font-weight: 600;
          color: #4b5563;
          cursor: pointer;
          white-space: nowrap;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          transition: color 0.15s ease, border-color 0.15s ease;
        }
        .ps-underline-tab:hover {
          color: #C2410C;
        }
        .ps-underline-tab.active {
          color: #C2410C;
          font-weight: 700;
          border-bottom-color: #C2410C;
        }
        .ps-two-col {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 20px;
          align-items: start;
        }
        .ps-acc-card {
          background: #ffffff;
          border: 1px solid #e5e7eb;
          border-radius: 16px;
          padding: 22px;
          box-shadow: 0 4px 14px rgba(17, 24, 39, 0.04);
        }
        .ps-sec-head {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          flex-wrap: wrap;
        }
        .ps-sec-title {
          margin: 0;
          font-size: 18px;
          color: #111827;
        }
        .ps-sec-sub {
          margin: 4px 0 0;
          font-size: 13px;
          color: #4b5563;
        }
        .ps-sec-progress-pill {
          font-size: 12px;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 999px;
          background: #fff7ed;
          color: #C2410C;
          border: 1px solid #fed7aa;
          white-space: nowrap;
        }
        .ps-sec-bar-track {
          height: 6px;
          background: #f3f4f6;
          border-radius: 999px;
          overflow: hidden;
          margin: 14px 0 16px;
        }
        .ps-sec-bar-fill {
          height: 100%;
          background: #C2410C;
          border-radius: 999px;
          transition: width 0.25s ease;
        }
        .ps-sec-step {
          padding: 14px;
          border-radius: 12px;
          background: #f9fafb;
          border: 1.5px solid #e5e7eb;
          margin-bottom: 12px;
          transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
        }
        .ps-sec-step:last-child {
          margin-bottom: 0;
        }
        .ps-sec-step.is-highlighted {
          border-color: #C2410C;
          background: #fff7ed;
          box-shadow: 0 0 0 3px rgba(194, 65, 12, 0.18);
        }
        .ps-sec-step__top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .ps-sec-step__title-wrap {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          font-size: 14px;
          color: #111827;
        }
        .ps-sec-step__meta {
          font-size: 12.5px;
          color: #4b5563;
          margin-top: 6px;
          line-height: 1.45;
        }
        .ps-badge {
          font-size: 11px;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 999px;
        }
        .ps-badge--required {
          background: #fee2e2;
          color: #b91c1c;
        }
        .ps-badge--optional {
          background: #e5e7eb;
          color: #374151;
        }
        .ps-status {
          display: inline-flex;
          align-items: center;
          font-size: 11.5px;
          font-weight: 700;
          padding: 3px 9px;
          border-radius: 999px;
          white-space: nowrap;
        }
        .ps-status--done {
          background: #dcfce7;
          color: #15803d;
        }
        .ps-status--req {
          background: #fee2e2;
          color: #b91c1c;
        }
        .ps-status--opt {
          background: #f3f4f6;
          color: #4b5563;
        }
        .ps-otp-area {
          margin-top: 10px;
        }
        .ps-otp-row {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          align-items: center;
        }
        .ps-otp-input {
          flex: 1;
          min-width: 130px;
          padding: 8px 10px;
          border-radius: 8px;
          border: 1.5px solid #d1d5db;
          font-size: 14px;
          font-weight: 700;
          letter-spacing: 2px;
          outline: none;
        }
        .ps-otp-input:focus {
          border-color: #C2410C;
        }
        .ps-demo-otp {
          font-size: 12px;
          color: #C2410C;
          margin-top: 6px;
        }
        .ps-inline-link {
          background: none;
          border: none;
          padding: 0;
          color: #C2410C;
          font-weight: 700;
          cursor: pointer;
          text-decoration: underline;
          font-family: inherit;
          font-size: inherit;
        }
        .ps-btn-brand {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 14px;
          border-radius: 10px;
          border: none;
          background: #C2410C;
          color: #ffffff;
          font-family: inherit;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        }
        .ps-btn-brand:hover:not(:disabled) {
          background: #9a3412;
        }
        .ps-btn-brand:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .ps-btn-outline {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 14px;
          border-radius: 10px;
          border: 1.5px solid #C2410C;
          background: #ffffff;
          color: #C2410C;
          font-family: inherit;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        }
        .ps-btn-outline:hover:not(:disabled) {
          background: #fff7ed;
        }
        .ps-btn-outline:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .ps-btn-ghost {
          padding: 8px 10px;
          border-radius: 8px;
          border: 1px solid #d1d5db;
          background: #ffffff;
          color: #374151;
          font-family: inherit;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
        }
        .ps-btn-ghost:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }
        .ps-wallet-card {
          background: linear-gradient(145deg, #C2410C 0%, #9A3412 100%);
          color: #ffffff;
          border-radius: 18px;
          padding: 24px;
          box-shadow: 0 14px 36px rgba(154, 52, 18, 0.28);
        }
        .ps-wallet-card__head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }
        .ps-wallet-brand {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 16px;
          font-weight: 700;
        }
        .ps-wallet-pill {
          font-size: 11.5px;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.2);
          color: #ffffff;
        }
        .ps-wallet-balance-label {
          margin-top: 18px;
          font-size: 13px;
          color: rgba(255, 255, 255, 0.9);
        }
        .ps-wallet-balance-val {
          font-size: 32px;
          font-weight: 800;
          margin-top: 4px;
          letter-spacing: -0.5px;
        }
        .ps-wallet-topup-box {
          margin-top: 18px;
          background: rgba(255, 255, 255, 0.14);
          border-radius: 14px;
          padding: 16px;
        }
        .ps-wallet-topup-title {
          font-size: 13px;
          font-weight: 600;
          margin-bottom: 10px;
        }
        .ps-preset-row {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-bottom: 12px;
        }
        .ps-preset-btn {
          padding: 6px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.45);
          background: transparent;
          color: #ffffff;
          font-weight: 700;
          font-size: 12px;
          cursor: pointer;
          font-family: inherit;
        }
        .ps-preset-btn.active {
          background: #ffffff;
          color: #C2410C;
          border-color: #ffffff;
        }
        .ps-amount-input-wrap {
          position: relative;
          display: flex;
          align-items: center;
          background: #ffffff;
          border-radius: 10px;
          overflow: hidden;
        }
        .ps-amount-input {
          width: 100%;
          padding: 10px 38px 10px 14px;
          border: none;
          font-size: 16px;
          font-weight: 800;
          color: #111827;
          outline: none;
          font-family: inherit;
        }
        .ps-amount-suffix {
          position: absolute;
          right: 14px;
          font-size: 16px;
          font-weight: 800;
          color: #4b5563;
          pointer-events: none;
        }
        .ps-amount-limits {
          display: flex;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          margin-top: 8px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.92);
        }
        .ps-wallet-warn {
          margin-top: 8px;
          padding: 7px 10px;
          border-radius: 8px;
          background: rgba(127, 29, 29, 0.45);
          color: #fef2f2;
          font-size: 12px;
          font-weight: 600;
        }
        .ps-wallet-locked-box {
          margin-top: 12px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .ps-wallet-submit {
          margin-top: 12px;
          width: 100%;
          padding: 12px 16px;
          border-radius: 12px;
          border: none;
          background: #ffffff;
          color: #C2410C;
          font-family: inherit;
          font-weight: 800;
          font-size: 14px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
        }
        .ps-wallet-submit:disabled,
        .ps-wallet-submit.is-locked {
          margin-top: 0;
          background: rgba(255, 255, 255, 0.24);
          color: rgba(255, 255, 255, 0.8);
          cursor: not-allowed;
        }
        .ps-missing-step-link {
          width: 100%;
          padding: 10px 12px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.45);
          background: rgba(0, 0, 0, 0.22);
          color: #ffffff;
          font-family: inherit;
          font-size: 12.5px;
          line-height: 1.45;
          text-align: left;
          cursor: pointer;
          display: flex;
          align-items: flex-start;
          gap: 8px;
        }
        .ps-missing-step-link:hover {
          background: rgba(0, 0, 0, 0.34);
        }
        .ps-tx-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 10px 14px;
          border-radius: 12px;
          background: #f9fafb;
          border: 1px solid #f3f4f6;
        }
        @media (max-width: 768px) {
          .ps-two-col {
            grid-template-columns: 1fr;
          }
          .ps-wallet-balance-val {
            font-size: 26px;
          }
        }
      `}</style>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<div className="ps-no-results">Đang tải...</div>}>
      <AccountPageInner />
    </Suspense>
  );
}
