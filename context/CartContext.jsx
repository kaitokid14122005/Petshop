"use client";

import { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import { PRODUCTS as INITIAL_PRODUCTS } from "../data/products";

const CartContext = createContext(null);
const STORAGE_KEY = "petshop_dn_cart_v1";

export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [toast, setToast] = useState("");
  const [user, setUser] = useState(null);
  const [products, setProducts] = useState(INITIAL_PRODUCTS);
  const [vouchers, setVouchers] = useState([]);
  const [appliedVoucher, setAppliedVoucher] = useState(null);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
      }
    } catch {}
  }, []);

  const refreshProducts = useCallback(async () => {
    try {
      const res = await fetch("/api/products", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.products) && data.products.length > 0) {
          setProducts(data.products);
        }
      }
    } catch {}
  }, []);

  const refreshVouchers = useCallback(async () => {
    try {
      const res = await fetch("/api/vouchers", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.vouchers)) {
          setVouchers(data.vouchers);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setItems(JSON.parse(raw));
    } catch {}
    refreshUser();
    refreshProducts();
    refreshVouchers();
  }, [refreshUser, refreshProducts, refreshVouchers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {}
  }, [items]);

  const showNotice = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    setUser(null);
    showNotice("Đã đăng xuất tài khoản.");
  };

  const addToCart = (product, variant = null, qty = 1) => {
    if (user?.role === "admin") {
      showNotice("Tài khoản Quản trị viên không thể thêm sản phẩm vào giỏ hàng.");
      return;
    }
    if (product.stock !== undefined && product.stock <= 0) {
      showNotice(`Sản phẩm "${product.name}" hiện đang tạm hết hàng!`);
      return;
    }
    const chosenVariant = variant || product.variants?.[0] || "Tiêu chuẩn";
    const key = `${product.id}__${chosenVariant}`;
    setItems((prev) => {
      const existing = prev.find((it) => it.key === key);
      if (existing) {
        return prev.map((it) =>
          it.key === key ? { ...it, qty: it.qty + qty } : it
        );
      }
      return [
        ...prev,
        {
          key,
          id: product.id,
          name: product.name,
          group: product.group || "DOG",
          price: product.price,
          image: product.image,
          fallbackImg: product.fallbackImg,
          variant: chosenVariant,
          qty,
        },
      ];
    });
    showNotice(`Đã thêm "${product.name}" vào giỏ hàng!`);
  };

  const updateQty = (key, delta) => {
    setItems((prev) =>
      prev
        .map((it) => (it.key === key ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0)
    );
  };

  const removeItem = (key) => {
    setItems((prev) => prev.filter((it) => it.key !== key));
  };

  const clearCart = () => setItems([]);

  const totalItems = useMemo(
    () => items.reduce((sum, it) => sum + it.qty, 0),
    [items]
  );

  const subtotal = useMemo(
    () => items.reduce((sum, it) => sum + it.price * it.qty, 0),
    [items]
  );

  const voucherDiscount = useMemo(() => {
    if (!appliedVoucher || subtotal <= 0) return 0;
    if (subtotal < (appliedVoucher.minOrder || 0)) return 0;
    const shippingFee = subtotal >= 300000 ? 0 : 25000;
    if (appliedVoucher.discountType === "PERCENT") {
      let d = Math.round((subtotal * appliedVoucher.discountValue) / 100);
      if (appliedVoucher.maxDiscount) d = Math.min(d, appliedVoucher.maxDiscount);
      return Math.min(d, subtotal);
    }
    if (appliedVoucher.discountType === "FIXED") {
      return Math.min(appliedVoucher.discountValue, subtotal);
    }
    if (appliedVoucher.discountType === "FREESHIP") {
      return Math.min(appliedVoucher.discountValue || shippingFee, shippingFee);
    }
    return 0;
  }, [appliedVoucher, subtotal]);

  const applyVoucherCode = async (code, overrideSubtotal = null) => {
    const clean = (code || "").trim().toUpperCase();
    if (!clean) return { ok: false, error: "Vui lòng nhập mã giảm giá." };
    try {
      const res = await fetch("/api/vouchers/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: clean, subtotal: overrideSubtotal ?? subtotal }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || "Không thể áp dụng mã." };
      }
      setAppliedVoucher(data.voucher);
      showNotice(`Đã áp dụng mã giảm giá ${data.voucher.code}!`);
      return { ok: true, voucher: data.voucher, discount: data.discount };
    } catch {
      return { ok: false, error: "Không thể kết nối máy chủ." };
    }
  };

  const removeVoucher = () => setAppliedVoucher(null);

  return (
    <CartContext.Provider
      value={{
        user,
        setUser,
        refreshUser,
        logout,
        products,
        refreshProducts,
        vouchers,
        refreshVouchers,
        appliedVoucher,
        setAppliedVoucher,
        voucherDiscount,
        applyVoucherCode,
        removeVoucher,
        items,
        totalItems,
        subtotal,
        isCartOpen,
        setIsCartOpen,
        quickViewProduct,
        setQuickViewProduct,
        addToCart,
        updateQty,
        removeItem,
        clearCart,
        toast,
        showNotice,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
