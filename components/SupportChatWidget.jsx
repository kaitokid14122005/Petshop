"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { usePathname } from "next/navigation";
import { useCart } from "../context/CartContext";

const GUEST_THREAD_KEY = "petshop_guest_chat_thread_v1";

const QUICK_PROMPTS = [
  "Tư vấn hạt & pate phù hợp cho chó",
  "Tư vấn cát vệ sinh & thức ăn cho mèo",
  "Đặt lịch Spa & Cắt tỉa lông 7 bước",
];

function getOrCreateGuestThreadId() {
  if (typeof window === "undefined") return "";
  try {
    let id = localStorage.getItem(GUEST_THREAD_KEY);
    if (!id || !id.startsWith("guest_")) {
      id = "guest_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem(GUEST_THREAD_KEY, id);
    }
    return id;
  } catch {
    return "guest_session";
  }
}

export default function SupportChatWidget() {
  const pathname = usePathname();
  const { user, showNotice } = useCart();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [contextProduct, setContextProduct] = useState(null);
  const [sending, setSending] = useState(false);
  const [threadId, setThreadId] = useState("");
  const listRef = useRef(null);

  useEffect(() => {
    setThreadId(user?.id || getOrCreateGuestThreadId());
  }, [user]);

  // Allow ProductModal or any page to open chat with a specific product attached
  useEffect(() => {
    const onOpenChat = (e) => {
      const prod = e?.detail?.product || null;
      if (prod) {
        setContextProduct({ id: prod.id, name: prod.name });
        setInput((prev) => prev || `Mình cần tư vấn thêm về sản phẩm "${prod.name}" ạ.`);
      }
      setOpen(true);
    };
    window.addEventListener("petshop:open-chat", onOpenChat);
    return () => window.removeEventListener("petshop:open-chat", onOpenChat);
  }, []);

  const fetchMessages = useCallback(async () => {
    if (!threadId) return;
    try {
      const q = user ? "" : `?threadId=${encodeURIComponent(threadId)}`;
      const res = await fetch(`/api/chat${q}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
      }
    } catch {}
  }, [threadId, user]);

  // ponytail: 4s polling while open; upgrade to SSE/WebSocket if concurrent chats > 100
  useEffect(() => {
    if (!open || !threadId) return;
    fetchMessages();
    const timer = setInterval(fetchMessages, 4000);
    return () => clearInterval(timer);
  }, [open, threadId, fetchMessages]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open]);

  // Hide on login page, for Admin, or when user disabled floating chat in settings (unless opened manually)
  const chatEnabled = user?.settings?.chatEnabled !== false;
  const chatAutoSuggest = user?.settings?.chatAutoSuggest !== false;
  const chatFontSize = user?.settings?.chatFontSize === "lg" ? 15 : user?.settings?.chatFontSize === "sm" ? 12 : 13.5;

  if (pathname === "/" || user?.role === "admin" || (!chatEnabled && !open)) {
    return null;
  }

  const sendMessage = async (textOverride = null) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threadId,
          message: text,
          customerName: user?.name || guestName || "Khách vãng lai",
          customerPhone: user?.phone || guestPhone || "",
          productId: contextProduct?.id || null,
          productName: contextProduct?.name || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || "Không thể gửi tin nhắn.");
        return;
      }
      setMessages((prev) => [...prev, data.message]);
      setInput("");
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ position: "fixed", right: 20, bottom: 20, zIndex: 90, fontFamily: '"Be Vietnam Pro", sans-serif' }}>
      {open && (
        <div
          style={{
            width: 360,
            maxWidth: "calc(100vw - 32px)",
            height: 500,
            maxHeight: "calc(100vh - 100px)",
            background: "#ffffff",
            borderRadius: 18,
            boxShadow: "0 18px 48px rgba(17, 24, 39, 0.22)",
            border: "1px solid #fed7aa",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            marginBottom: 12,
          }}
        >
          {/* Header */}
          <div
            style={{
              background: "linear-gradient(135deg, #ff8c00 0%, #ea580c 100%)",
              color: "#fff",
              padding: "14px 16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 15 }}>
                <span style={{ width: 9, height: 9, borderRadius: "50%", background: "#4ade80", display: "inline-block" }} />
                Tư vấn Sản phẩm 24/7
              </div>
              <div style={{ fontSize: 11.5, opacity: 0.92, marginTop: 2 }}>
                Admin trực Fanpage &amp; Hotline • Phản hồi nhanh
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng khung tư vấn"
              style={{
                background: "rgba(255,255,255,0.2)",
                color: "#fff",
                border: "none",
                width: 30,
                height: 30,
                borderRadius: "50%",
                cursor: "pointer",
                fontSize: 15,
              }}
            >
              ×
            </button>
          </div>

          {/* Quick Fanpage & Hotline Bar */}
          <div
            style={{
              display: "flex",
              gap: 8,
              padding: "8px 12px",
              background: "#fff7ed",
              borderBottom: "1px solid #ffedd5",
              fontSize: 12,
            }}
          >
            <a
              href="tel:0347148847"
              style={{
                flex: 1,
                textAlign: "center",
                padding: "5px 8px",
                borderRadius: 8,
                background: "#ffffff",
                border: "1px solid #fed7aa",
                color: "#c2410c",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              <i className="fa-solid fa-phone" style={{ marginRight: 5 }} />
              0347.14.88.47
            </a>
            <a
              href="https://www.facebook.com/"
              target="_blank"
              rel="noreferrer"
              style={{
                flex: 1,
                textAlign: "center",
                padding: "5px 8px",
                borderRadius: 8,
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
                color: "#1d4ed8",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              <i className="fa-brands fa-facebook-messenger" style={{ marginRight: 5 }} />
              Fanpage 24/7
            </a>
          </div>

          {/* Attached Product Context */}
          {contextProduct && (
            <div
              style={{
                padding: "7px 12px",
                background: "#f9fafb",
                borderBottom: "1px solid #e5e7eb",
                fontSize: 12,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <span style={{ color: "#374151", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                <i className="fa-solid fa-tag" style={{ color: "#ff8c00", marginRight: 6 }} />
                Đang hỏi: <strong>{contextProduct.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => setContextProduct(null)}
                style={{ border: "none", background: "transparent", color: "#6b7280", cursor: "pointer", fontSize: 14 }}
                title="Bỏ chọn sản phẩm"
              >
                ×
              </button>
            </div>
          )}

          {/* Optional Guest Info */}
          {!user && messages.length === 0 && (
            <div style={{ display: "flex", gap: 6, padding: "8px 12px", borderBottom: "1px solid #f3f4f6" }}>
              <input
                type="text"
                placeholder="Tên của bạn"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                style={{ flex: 1, fontSize: 12, padding: "6px 8px", borderRadius: 8, border: "1px solid #e5e7eb", outline: "none" }}
              />
              <input
                type="tel"
                placeholder="SĐT (tùy chọn)"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                style={{ flex: 1, fontSize: 12, padding: "6px 8px", borderRadius: 8, border: "1px solid #e5e7eb", outline: "none" }}
              />
            </div>
          )}

          {/* Message List */}
          <div
            ref={listRef}
            style={{
              flex: 1,
              overflowY: "auto",
              padding: 12,
              background: "#fafafa",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div
              style={{
                alignSelf: "flex-start",
                maxWidth: "85%",
                background: "#ffffff",
                border: "1px solid #e5e7eb",
                borderRadius: "14px 14px 14px 4px",
                padding: "9px 12px",
                fontSize: 13,
                color: "#1f2937",
              }}
            >
              Xin chào! 👋 Đội ngũ tư vấn 24/7 của <strong>PetShop Đà Nẵng</strong> luôn sẵn sàng hỗ trợ chọn thức ăn, phụ kiện &amp; đặt lịch Spa cho bé cưng. Bạn cần tư vấn sản phẩm nào ạ?
            </div>

            {messages.length === 0 && chatAutoSuggest && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    style={{
                      fontSize: 12,
                      padding: "6px 10px",
                      borderRadius: 999,
                      border: "1px solid #fed7aa",
                      background: "#fff7ed",
                      color: "#c2410c",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {messages.map((m) => {
              const isCustomer = m.senderRole === "customer";
              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: isCustomer ? "flex-end" : "flex-start",
                    maxWidth: "84%",
                    background: isCustomer ? "#ff8c00" : "#ffffff",
                    color: isCustomer ? "#ffffff" : "#1f2937",
                    border: isCustomer ? "none" : "1px solid #e5e7eb",
                    borderRadius: isCustomer ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                    padding: "8px 12px",
                    fontSize: chatFontSize,
                    lineHeight: 1.45,
                  }}
                >
                  {!isCustomer && (
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#ea580c", marginBottom: 2 }}>
                      {m.senderName} • Trực 24/7
                    </div>
                  )}
                  <div>{m.message}</div>
                  <div style={{ fontSize: 10.5, opacity: 0.75, marginTop: 4, textAlign: "right" }}>
                    {new Date(m.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            style={{
              display: "flex",
              gap: 8,
              padding: 10,
              background: "#ffffff",
              borderTop: "1px solid #e5e7eb",
            }}
          >
            <input
              type="text"
              placeholder="Nhập câu hỏi tư vấn 24/7..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              style={{
                flex: 1,
                border: "1px solid #e5e7eb",
                borderRadius: 10,
                padding: "8px 12px",
                fontSize: 13,
                outline: "none",
              }}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              style={{
                background: "#ff8c00",
                color: "#fff",
                border: "none",
                borderRadius: 10,
                padding: "0 14px",
                fontWeight: 700,
                fontSize: 13,
                cursor: sending ? "not-allowed" : "pointer",
                opacity: sending || !input.trim() ? 0.6 : 1,
              }}
            >
              <i className="fa-solid fa-paper-plane" />
            </button>
          </form>
        </div>
      )}

      {/* Compact Circular Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Tư vấn sản phẩm 24/7"
        aria-label="Tư vấn sản phẩm 24/7"
        style={{
          position: "relative",
          width: 52,
          height: 52,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#C2410C",
          color: "#ffffff",
          border: "none",
          borderRadius: "50%",
          fontSize: 20,
          cursor: "pointer",
          boxShadow: "0 10px 24px rgba(194, 65, 12, 0.38)",
        }}
      >
        <i className={open ? "fa-solid fa-xmark" : "fa-solid fa-headset"} />
        {!open && (
          <span
            style={{
              position: "absolute",
              top: 2,
              right: 2,
              width: 11,
              height: 11,
              borderRadius: "50%",
              background: "#22c55e",
              border: "2px solid #ffffff",
            }}
          />
        )}
      </button>
    </div>
  );
}
