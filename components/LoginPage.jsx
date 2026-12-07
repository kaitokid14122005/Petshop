"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "../context/CartContext";

const PET_BADGES = [
  { cls: "badge-meo", src: "/asset/images/anhmeo.png", alt: "Shop cho mèo", href: "/cua-hang?group=CAT" },
  { cls: "badge-cho", src: "/asset/images/anhcho.png", alt: "Shop cho chó", href: "/cua-hang?group=DOG" },
  { cls: "badge-thucan", src: "/asset/images/anhthucan.png", alt: "Thức ăn thú cưng", href: "/cua-hang" },
  { cls: "badge-vong", src: "/asset/images/anhvong.png", alt: "Phụ kiện & Vệ sinh", href: "/cua-hang?group=ACCESSORY" },
  { cls: "badge-chuot", src: "/asset/images/anhchuot.png", alt: "Hamster & Thú nhỏ", href: "/cua-hang?group=SMALL_PET" },
];

function normalizeVnPhone(raw) {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.startsWith("84") && digits.length >= 11) return "0" + digits.slice(2);
  if (digits.length === 9 && /^[35789]/.test(digits)) return "0" + digits;
  return digits;
}

export default function LoginPage() {
  const router = useRouter();
  const { setUser, showNotice } = useCart();

  const [mode, setMode] = useState("login"); // "login" | "register"
  const [contactMethod, setContactMethod] = useState("email"); // "email" | "phone"

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [agreedTerms, setAgreedTerms] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  // Phone OTP verification step (Register + SĐT)
  const [otpStep, setOtpStep] = useState(false);
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [otpCountdown, setOtpCountdown] = useState(0);
  const otpRefs = useRef([]);

  // Modals: Social OAuth | Forgot Password | Terms
  const [socialModal, setSocialModal] = useState(null); // "google" | "facebook" | null
  const [socialName, setSocialName] = useState("");
  const [socialEmail, setSocialEmail] = useState("");
  const [forgotModal, setForgotModal] = useState(false);
  const [forgotInput, setForgotInput] = useState("");
  const [forgotSent, setForgotSent] = useState(false);
  const [termsModal, setTermsModal] = useState(false);

  useEffect(() => {
    if (otpCountdown <= 0) return;
    const timer = setTimeout(() => setOtpCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [otpCountdown]);

  const clearFieldError = (key) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const validateFields = () => {
    const errs = {};
    if (mode === "register" && !name.trim()) {
      errs.name = "Vui lòng nhập họ và tên của bạn.";
    }
    if (contactMethod === "email") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        errs.email = "Email chưa đúng định dạng (vd: ten@gmail.com).";
      }
    } else {
      const cleanPhone = normalizeVnPhone(phone);
      if (!/^0[35789][0-9]{8}$/.test(cleanPhone)) {
        errs.phone = "Số điện thoại Việt Nam cần 9–10 chữ số (sau +84).";
      }
    }
    if (!password || password.length < 6) {
      errs.password = "Mật khẩu cần ít nhất 6 ký tự.";
    }
    if (mode === "register") {
      if (confirmPassword !== password) {
        errs.confirmPassword = "Mật khẩu xác nhận chưa khớp.";
      }
      if (!agreedTerms) {
        errs.terms = "Bạn cần đồng ý điều khoản để tạo tài khoản.";
      }
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const completeRegister = async () => {
    setLoading(true);
    try {
      const cleanPhone = contactMethod === "phone" ? normalizeVnPhone(phone) : "";
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: contactMethod === "email" ? email.trim() : "",
          phone: cleanPhone,
          password,
          referralCode: referralCode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng ký thất bại.");
        setOtpStep(false);
        return;
      }
      setUser(data.user);
      showNotice(`Chào mừng ${data.user.name} đến với PetShop Đà Nẵng!`);
      router.push("/trangchu");
    } catch {
      setError("Không thể kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (mode === "register" && contactMethod === "phone" && otpStep) {
      const code = otpDigits.join("");
      if (!/^[0-9]{6}$/.test(code)) {
        setFieldErrors({ otp: "Vui lòng nhập đủ 6 chữ số mã xác thực OTP." });
        return;
      }
      await completeRegister();
      return;
    }

    if (!validateFields()) return;

    if (mode === "register") {
      if (contactMethod === "phone") {
        setOtpStep(true);
        setOtpDigits(["", "", "", "", "", ""]);
        setOtpCountdown(60);
        showNotice(`Mã OTP xác thực (demo) đã gửi tới +84 ${phone.trim()}: 123456`);
        setTimeout(() => otpRefs.current[0]?.focus(), 80);
        return;
      }
      await completeRegister();
    } else {
      setLoading(true);
      try {
        const identifier =
          contactMethod === "email" ? email.trim() : normalizeVnPhone(phone);
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Thông tin đăng nhập hoặc mật khẩu không đúng.");
          return;
        }
        setUser(data.user);
        showNotice(`Xin chào, ${data.user.name}!`);
        router.push(
          data.user.role === "admin"
            ? "/admin"
            : data.user.role === "shipper"
            ? "/shipper"
            : "/trangchu"
        );
      } catch {
        setError("Không thể kết nối máy chủ.");
      } finally {
        setLoading(false);
      }
    }
  };

  const handleOtpChange = (index, val) => {
    const digit = val.replace(/\D/g, "").slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    clearFieldError("otp");
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleSocialClick = async (provider) => {
    setError("");
    try {
      const res = await fetch(`/api/auth/social?provider=${provider}`);
      const data = await res.json();
      if (data.mode === "oauth" && data.url) {
        window.location.href = data.url;
        return;
      }
      setSocialModal(provider);
      if (provider === "google") {
        setSocialName("Nguyễn Minh Anh");
        setSocialEmail("minhanh.google@gmail.com");
      } else {
        setSocialName("Trần Bảo Ngọc");
        setSocialEmail("baongoc.fb@facebook.com");
      }
    } catch {
      setError("Không thể khởi tạo đăng nhập mạng xã hội.");
    }
  };

  const confirmSocialLogin = async (e) => {
    e.preventDefault();
    if (!socialEmail.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: socialModal,
          name: socialName,
          email: socialEmail,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setUser(data.user);
        setSocialModal(null);
        showNotice(`Đã đăng nhập qua ${socialModal === "google" ? "Google" : "Facebook"}!`);
        router.push("/trangchu");
      } else {
        setError(data.error || "Đăng nhập thất bại.");
      }
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setOtpStep(false);
    setError("");
    setFieldErrors({});
  };

  const switchContactMethod = (nextMethod) => {
    setContactMethod(nextMethod);
    setOtpStep(false);
    setError("");
    setFieldErrors({});
  };

  return (
    <div className="petshop-login-page">
      {/* Top Utility Bar */}
      <div className="top-bar">
        <Link href="/trangchu#lien-he" className="top-link">Liên hệ</Link>
        {" | "}
        <Link href="/cua-hang" className="top-link">Cửa hàng</Link>
        {" | "}
        <Link href="/don-hang" className="top-link">Tra cứu đơn hàng</Link>
      </div>

      {/* Header Navigation */}
      <header className="header">
        <div className="header-wapper">
          <Link href="/" className="logo">
            <img src="/asset/images/de2df74ac58363d51ae869c60a9a06be 1.png" alt="PetShop Logo" />
          </Link>
          <nav className="header-nav" aria-label="Điều hướng chính">
            <ul className="header-nav__list">
              <li>
                <Link href="/trangchu" className="nav-btn nav-btn--active">
                  TRANG CHỦ
                </Link>
              </li>
              <li>
                <Link href="/cua-hang" className="nav-btn">CỬA HÀNG</Link>
              </li>
              <li>
                <Link href="/cua-hang?group=SERVICE" className="nav-btn">DỊCH VỤ SPA</Link>
              </li>
              <li>
                <Link href="/don-hang" className="nav-btn">ĐƠN HÀNG</Link>
              </li>
              <li>
                <Link href="/cua-hang" className="nav-btn">
                  TÌM KIẾM <i className="fa-solid fa-magnifying-glass" style={{ fontSize: 16 }} />
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </header>

      {/* Wavy Orange Hero Banner + Login Card + Mascot + Pet Badges */}
      <div className="banner">
        <img src="/asset/images/backgroud1.png" className="wave-fg" alt="" aria-hidden="true" />
        <img src="/asset/images/backgoud2.png" className="wave-bg" alt="" aria-hidden="true" />

        {/* Floating Auth Card (Right Side on Desktop, Centered Stack on Mobile) */}
        <div className={`login-card ${mode === "register" ? "login-card--register" : ""}`}>
          <form onSubmit={handleSubmit} noValidate suppressHydrationWarning>
            <div className="ps-card-head">
              <h2>
                {otpStep
                  ? "Xác thực số điện thoại"
                  : mode === "login"
                  ? "Đăng nhập"
                  : "Tạo tài khoản"}
              </h2>
              {(otpStep || mode === "register") && (
                <p className="ps-card-sub">
                  {otpStep
                    ? `Nhập mã 6 số đã gửi tới +84 ${phone.trim()}`
                    : "Chỉ mất chưa đến 1 phút."}
                </p>
              )}
            </div>

            {!otpStep && (
              <div className="ps-contact-tabs" role="tablist" aria-label="Phương thức xác thực">
                <button
                  suppressHydrationWarning
                  type="button"
                  role="tab"
                  aria-selected={contactMethod === "email"}
                  className={contactMethod === "email" ? "active" : ""}
                  onClick={() => switchContactMethod("email")}
                >
                  Email
                </button>
                <button
                  suppressHydrationWarning
                  type="button"
                  role="tab"
                  aria-selected={contactMethod === "phone"}
                  className={contactMethod === "phone" ? "active" : ""}
                  onClick={() => switchContactMethod("phone")}
                >
                  Số điện thoại
                </button>
              </div>
            )}

            {error && (
              <div className="ps-auth-error" role="alert">
                <i className="fa-solid fa-circle-exclamation" /> {error}
              </div>
            )}

            {otpStep ? (
              <div className="ps-otp-section">
                <div className="ps-otp-grid" role="group" aria-label="Mã OTP 6 chữ số">
                  {otpDigits.map((d, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={idx === 0 ? "one-time-code" : "off"}
                      maxLength={1}
                      value={d}
                      aria-label={`Số thứ ${idx + 1}`}
                      className={`ps-otp-box ${fieldErrors.otp ? "is-error" : ""}`}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    />
                  ))}
                </div>
                {fieldErrors.otp && (
                  <p className="ps-field-error" role="alert" style={{ textAlign: "center" }}>
                    {fieldErrors.otp}
                  </p>
                )}
                <div className="ps-otp-actions">
                  <button
                    type="button"
                    className="ps-inline-link"
                    disabled={otpCountdown > 0}
                    onClick={() => {
                      setOtpCountdown(60);
                      showNotice(`Đã gửi lại mã OTP (demo) tới +84 ${phone.trim()}: 123456`);
                    }}
                  >
                    {otpCountdown > 0
                      ? `Gửi lại mã sau ${otpCountdown}s`
                      : "Gửi lại mã OTP"}
                  </button>
                  <button
                    type="button"
                    className="ps-inline-link"
                    onClick={() => setOtpStep(false)}
                  >
                    Đổi số điện thoại
                  </button>
                </div>
              </div>
            ) : (
              <>
                {mode === "register" && (
                  <div className={`ps-field ${fieldErrors.name ? "is-error" : ""}`}>
                    <label htmlFor="ps-name">Họ và tên *</label>
                    <div className="ps-input-wrap">
                      <i className="fa-regular fa-user ps-input-icon" aria-hidden="true" />
                      <input
                        suppressHydrationWarning
                        id="ps-name"
                        type="text"
                        autoComplete="name"
                        placeholder="Nhập họ và tên"
                        aria-invalid={!!fieldErrors.name}
                        aria-describedby="ps-err-name"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          clearFieldError("name");
                        }}
                      />
                    </div>
                    {fieldErrors.name && (
                      <p className="ps-field-error" id="ps-err-name" role="alert">
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>
                )}

                {contactMethod === "email" ? (
                  <div className={`ps-field ${fieldErrors.email ? "is-error" : ""}`}>
                    <label htmlFor="ps-email">Email *</label>
                    <div className="ps-input-wrap">
                      <i className="fa-regular fa-envelope ps-input-icon" aria-hidden="true" />
                      <input
                        suppressHydrationWarning
                        id="ps-email"
                        type="email"
                        autoComplete="email"
                        placeholder="Nhập email"
                        aria-invalid={!!fieldErrors.email}
                        aria-describedby="ps-err-email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          clearFieldError("email");
                        }}
                      />
                    </div>
                    {fieldErrors.email && (
                      <p className="ps-field-error" id="ps-err-email" role="alert">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className={`ps-field ${fieldErrors.phone ? "is-error" : ""}`}>
                    <label htmlFor="ps-phone">Số điện thoại *</label>
                    <div className="ps-input-wrap">
                      <span className="ps-phone-prefix">+84</span>
                      <input
                        suppressHydrationWarning
                        id="ps-phone"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        className="has-prefix"
                        placeholder="Nhập số điện thoại"
                        aria-invalid={!!fieldErrors.phone}
                        aria-describedby="ps-err-phone"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          clearFieldError("phone");
                        }}
                      />
                    </div>
                    {fieldErrors.phone && (
                      <p className="ps-field-error" id="ps-err-phone" role="alert">
                        {fieldErrors.phone}
                      </p>
                    )}
                  </div>
                )}

                <div className={mode === "register" ? "ps-field-row-2" : ""}>
                  <div className={`ps-field ${fieldErrors.password ? "is-error" : ""}`}>
                    <label htmlFor="ps-password">Mật khẩu *</label>
                    <div className="ps-input-wrap">
                      <i className="fa-solid fa-lock ps-input-icon" aria-hidden="true" />
                      <input
                        suppressHydrationWarning
                        id="ps-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete={mode === "login" ? "current-password" : "new-password"}
                        className="has-toggle"
                        placeholder="Nhập mật khẩu"
                        aria-invalid={!!fieldErrors.password}
                        aria-describedby="ps-hint-password ps-err-password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          clearFieldError("password");
                        }}
                      />
                      <button
                        suppressHydrationWarning
                        type="button"
                        className="ps-pw-toggle"
                        aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((v) => !v)}
                      >
                        <i className={`fa-regular ${showPassword ? "fa-eye-slash" : "fa-eye"}`} />
                      </button>
                    </div>
                    {mode === "register" && (
                      <p className="ps-field-hint" id="ps-hint-password">
                        Tối thiểu 6 ký tự.
                      </p>
                    )}
                    {fieldErrors.password && (
                      <p className="ps-field-error" id="ps-err-password" role="alert">
                        {fieldErrors.password}
                      </p>
                    )}
                  </div>

                  {mode === "register" && (
                    <div className={`ps-field ${fieldErrors.confirmPassword ? "is-error" : ""}`}>
                      <label htmlFor="ps-confirm-password">Xác nhận mật khẩu *</label>
                      <div className="ps-input-wrap">
                        <i className="fa-solid fa-lock ps-input-icon" aria-hidden="true" />
                        <input
                          suppressHydrationWarning
                          id="ps-confirm-password"
                          type={showConfirmPassword ? "text" : "password"}
                          autoComplete="new-password"
                          className="has-toggle"
                          placeholder="Nhập lại mật khẩu"
                          aria-invalid={!!fieldErrors.confirmPassword}
                          aria-describedby="ps-err-confirm"
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            clearFieldError("confirmPassword");
                          }}
                        />
                        <button
                          suppressHydrationWarning
                          type="button"
                          className="ps-pw-toggle"
                          aria-label={showConfirmPassword ? "Ẩn xác nhận mật khẩu" : "Hiện xác nhận mật khẩu"}
                          aria-pressed={showConfirmPassword}
                          onClick={() => setShowConfirmPassword((v) => !v)}
                        >
                          <i className={`fa-regular ${showConfirmPassword ? "fa-eye-slash" : "fa-eye"}`} />
                        </button>
                      </div>
                      {fieldErrors.confirmPassword && (
                        <p className="ps-field-error" id="ps-err-confirm" role="alert">
                          {fieldErrors.confirmPassword}
                        </p>
                      )}
                    </div>
                  )}

                  {mode === "register" && (
                    <div className="ps-field">
                      <label htmlFor="ps-reg-referral">Mã giới thiệu (không bắt buộc)</label>
                      <div className="ps-input-box">
                        <i className="fa-solid fa-gift ps-input-ico" />
                        <input
                          suppressHydrationWarning
                          id="ps-reg-referral"
                          type="text"
                          placeholder="Nhập mã PET... hoặc SĐT bạn bè để nhận 20.000₫"
                          value={referralCode}
                          onChange={(e) => setReferralCode(e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {mode === "login" ? (
                  <div className="ps-login-options">
                    <label className="ps-check-label">
                      <input
                        suppressHydrationWarning
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                      />
                      <span>Ghi nhớ</span>
                    </label>
                    <button
                      suppressHydrationWarning
                      type="button"
                      className="ps-inline-link"
                      onClick={() => {
                        setForgotInput(contactMethod === "email" ? email : phone);
                        setForgotSent(false);
                        setForgotModal(true);
                      }}
                    >
                      Quên mật khẩu?
                    </button>
                  </div>
                ) : (
                  <div className={`ps-field ps-terms-field ${fieldErrors.terms ? "is-error" : ""}`}>
                    <label className="ps-check-label">
                      <input
                        suppressHydrationWarning
                        type="checkbox"
                        checked={agreedTerms}
                        onChange={(e) => {
                          setAgreedTerms(e.target.checked);
                          clearFieldError("terms");
                        }}
                      />
                      <span>
                        Đồng ý{" "}
                        <button
                          type="button"
                          className="ps-inline-link ps-inline-link--sm"
                          onClick={(e) => {
                            e.preventDefault();
                            setTermsModal(true);
                          }}
                        >
                          Điều khoản và Chính sách bảo mật
                        </button>
                      </span>
                    </label>
                    {fieldErrors.terms && (
                      <p className="ps-field-error" role="alert">
                        {fieldErrors.terms}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            <button
              suppressHydrationWarning
              type="submit"
              disabled={loading}
              className="login-submit-btn"
            >
              {loading
                ? "Đang xử lý..."
                : otpStep
                ? "Xác nhận OTP & Tạo tài khoản"
                : mode === "login"
                ? "Đăng nhập"
                : "Tạo tài khoản"}
            </button>

            {!otpStep && (
              <>
                <div className="ps-social-divider">
                  <span>{mode === "login" ? "hoặc đăng nhập bằng" : "hoặc đăng ký bằng"}</span>
                </div>

                <div className="ps-social-row">
                  <button
                    suppressHydrationWarning
                    type="button"
                    className="ps-social-btn ps-btn-google"
                    onClick={() => handleSocialClick("google")}
                  >
                    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    Google
                  </button>

                  <button
                    suppressHydrationWarning
                    type="button"
                    className="ps-social-btn ps-btn-facebook"
                    onClick={() => handleSocialClick("facebook")}
                  >
                    <i className="fa-brands fa-facebook" style={{ fontSize: 16 }} aria-hidden="true" />
                    Facebook
                  </button>
                </div>

                <div className="ps-switch-mode">
                  {mode === "login" ? (
                    <button
                      suppressHydrationWarning
                      type="button"
                      className="create-link-btn"
                      onClick={() => switchMode("register")}
                    >
                      Chưa có tài khoản? <strong>Đăng ký ngay</strong>
                    </button>
                  ) : (
                    <button
                      suppressHydrationWarning
                      type="button"
                      className="create-link-btn"
                      onClick={() => switchMode("login")}
                    >
                      Đã có tài khoản? <strong>Đăng nhập</strong>
                    </button>
                  )}
                </div>
              </>
            )}
          </form>
        </div>

        {/* Left-Side Mascot & Speech Bubble */}
        <div className="corgi-wrap" aria-hidden="true">
          <img src="/asset/images/anhconcho.png" alt="" className="corgi-img" />
          <div className="hello-container">
            <img src="/asset/images/anhhello.png" alt="" />
          </div>
        </div>

        {/* 5 Circular Pet/Accessory Category Badges */}
        {PET_BADGES.map((b) => (
          <Link key={b.cls} href={b.href} className={`pet-badge ${b.cls}`} title={b.alt}>
            <img src={b.src} alt={b.alt} />
          </Link>
        ))}
      </div>

      {/* Quick Social OAuth Modal */}
      {socialModal && (
        <div className="ps-modal-backdrop" onClick={() => setSocialModal(null)}>
          <div className="ps-modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="ps-modal-close" onClick={() => setSocialModal(null)} aria-label="Đóng">
              <i className="fa-solid fa-xmark" />
            </button>
            <h3 style={{ margin: "0 0 6px", display: "flex", alignItems: "center", gap: 8 }}>
              {socialModal === "google" ? (
                <>
                  <i className="fa-brands fa-google" style={{ color: "#EA4335" }} />
                  Đăng nhập bằng Google
                </>
              ) : (
                <>
                  <i className="fa-brands fa-facebook" style={{ color: "#1877F2" }} />
                  Đăng nhập bằng Facebook
                </>
              )}
            </h3>
            <p style={{ fontSize: 13, color: "#4b5563", margin: "0 0 14px", lineHeight: 1.45 }}>
              Chọn hoặc nhập tài khoản {socialModal === "google" ? "Gmail" : "Facebook"} để liên kết và đăng nhập vào PetShop Đà Nẵng:
            </p>
            <form onSubmit={confirmSocialLogin} className="ps-checkout-form">
              <label>
                Tên hiển thị
                <input type="text" required value={socialName} onChange={(e) => setSocialName(e.target.value)} />
              </label>
              <label>
                Email {socialModal === "google" ? "Google" : "Facebook"}
                <input type="email" required value={socialEmail} onChange={(e) => setSocialEmail(e.target.value)} />
              </label>
              <button
                type="submit"
                disabled={loading}
                className="ps-primary-cta"
                style={{ marginTop: 6, background: socialModal === "facebook" ? "#1877F2" : "#fb6004" }}
              >
                Tiếp tục với tư cách {socialName || socialEmail}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Forgot Password Modal */}
      {forgotModal && (
        <div className="ps-modal-backdrop" onClick={() => setForgotModal(false)}>
          <div className="ps-modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="ps-modal-close" onClick={() => setForgotModal(false)} aria-label="Đóng">
              <i className="fa-solid fa-xmark" />
            </button>
            <h3 style={{ margin: "0 0 8px" }}>Khôi phục mật khẩu</h3>
            {forgotSent ? (
              <div>
                <p style={{ fontSize: 14, color: "#15803D", lineHeight: 1.5 }}>
                  Hướng dẫn đặt lại mật khẩu đã được gửi tới <strong>{forgotInput}</strong>. Vui lòng kiểm tra hộp thư hoặc tin nhắn SMS của bạn.
                </p>
                <button type="button" className="ps-primary-cta" onClick={() => setForgotModal(false)}>
                  Quay lại đăng nhập
                </button>
              </div>
            ) : (
              <form
                className="ps-checkout-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!forgotInput.trim()) return;
                  setForgotSent(true);
                }}
              >
                <p style={{ fontSize: 13.5, color: "#4b5563", margin: "0 0 10px" }}>
                  Nhập Email hoặc Số điện thoại đã đăng ký để nhận liên kết đặt lại mật khẩu:
                </p>
                <label>
                  Email hoặc Số điện thoại
                  <input
                    type="text"
                    required
                    placeholder="Nhập email hoặc số điện thoại"
                    value={forgotInput}
                    onChange={(e) => setForgotInput(e.target.value)}
                  />
                </label>
                <button type="submit" className="ps-primary-cta" style={{ background: "#fb6004" }}>
                  Gửi yêu cầu khôi phục
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Terms & Privacy Modal */}
      {termsModal && (
        <div className="ps-modal-backdrop" onClick={() => setTermsModal(false)}>
          <div className="ps-modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="ps-modal-close" onClick={() => setTermsModal(false)} aria-label="Đóng">
              <i className="fa-solid fa-xmark" />
            </button>
            <h3 style={{ margin: "0 0 10px" }}>Điều khoản &amp; Chính sách bảo mật</h3>
            <p style={{ fontSize: 13.5, color: "#4b5563", lineHeight: 1.55, margin: "0 0 14px" }}>
              PetShop Đà Nẵng cam kết chỉ sử dụng Email / Số điện thoại của bạn để xác thực tài khoản,
              thông báo trạng thái đơn hàng và chăm sóc khách hàng. Thông tin của bạn được mã hóa an toàn
              và không chia sẻ cho bên thứ ba.
            </p>
            <button type="button" className="ps-primary-cta" style={{ background: "#fb6004" }} onClick={() => setTermsModal(false)}>
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
