"use client";

import { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import { PRODUCTS as INITIAL_PRODUCTS } from "../data/products";

const CartContext = createContext(null);
const STORAGE_KEY = "petshop_dn_cart_v1";
const WISHLIST_STORAGE_KEY = "petshop_dn_wishlist_v1";

export function computeVoucherDiscountForCart(voucher, sub, actualShipFee = 25000) {
  if (!voucher || sub <= 0) return 0;
  if (sub < (voucher.minOrder || 0)) return 0;
  if (voucher.discountType === "PERCENT") {
    let d = Math.round((sub * voucher.discountValue) / 100);
    if (voucher.maxDiscount) d = Math.min(d, voucher.maxDiscount);
    return Math.min(d, sub);
  }
  if (voucher.discountType === "FIXED") {
    return Math.min(voucher.discountValue, sub);
  }
  if (voucher.discountType === "FREESHIP") {
    let d = Math.min(voucher.discountValue || actualShipFee, actualShipFee);
    if (voucher.maxDiscount) d = Math.min(d, voucher.maxDiscount);
    return Math.max(0, d);
  }
  return 0;
}

export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [toast, setToast] = useState("");
  const [user, setUser] = useState(null);
  const [products, setProducts] = useState(INITIAL_PRODUCTS);
  const [vouchers, setVouchers] = useState([]);
  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [wishlistIds, setWishlistIds] = useState([]);
  const [pets, setPets] = useState([]);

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

  const refreshPets = useCallback(async () => {
    try {
      const res = await fetch("/api/pets", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setPets(Array.isArray(data.pets) ? data.pets : []);
      }
    } catch {}
  }, []);

  const refreshWishlist = useCallback(async () => {
    try {
      const res = await fetch("/api/wishlist", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.productIds)) {
          setWishlistIds(data.productIds);
          return;
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setItems(parsed.map((it) => ({ ...it, selected: it.selected !== false })));
        }
      }
    } catch {}
    try {
      const rawWish = localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (rawWish) {
        const parsedWish = JSON.parse(rawWish);
        if (Array.isArray(parsedWish)) setWishlistIds(parsedWish);
      }
    } catch {}
    refreshUser();
    refreshProducts();
    refreshVouchers();
  }, [refreshUser, refreshProducts, refreshVouchers]);

  useEffect(() => {
    if (user) {
      refreshPets();
      refreshWishlist();
    } else {
      setPets([]);
    }
  }, [user, refreshPets, refreshWishlist]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {}
  }, [items]);

  const showNotice = useCallback(
    (msg, force = false) => {
      if (!force && user?.settings?.notifSound === false) return;
      setToast(msg);
      setTimeout(() => setToast(""), 3000);
    },
    [user?.settings?.notifSound]
  );

  const toggleWishlist = async (productId) => {
    const exists = wishlistIds.includes(productId);
    const next = exists
      ? wishlistIds.filter((id) => id !== productId)
      : [productId, ...wishlistIds];
    setWishlistIds(next);
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    if (user) {
      try {
        await fetch("/api/wishlist", {
          method: exists ? "DELETE" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId }),
        });
      } catch {}
    }
    showNotice(exists ? "Đã bỏ khỏi danh sách yêu thích." : "Đã lưu vào danh sách yêu thích ❤️");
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
      return false;
    }
    if (product.stock !== undefined && product.stock <= 0) {
      showNotice(`Sản phẩm "${product.name}" hiện đang tạm hết hàng!`);
      return false;
    }
    const defaultVariant = [
      product.variants?.[0] || "Tiêu chuẩn",
      product.sizes?.[0] || "",
      product.colors?.[0] ? `Màu: ${product.colors[0]}` : "",
    ]
      .filter(Boolean)
      .join(" • ");
    const chosenVariant = variant || defaultVariant;
    const key = `${product.id}__${chosenVariant}`;
    setItems((prev) => {
      const existing = prev.find((it) => it.key === key);
      if (existing) {
        return prev.map((it) =>
          it.key === key ? { ...it, qty: it.qty + qty, selected: true } : it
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
          selected: true,
        },
      ];
    });
    showNotice(`Đã thêm "${product.name}" vào giỏ hàng!`);
    return true;
  };

  const buyNow = (product, variant = null, qty = 1) => {
    if (user?.role === "admin") {
      showNotice("Tài khoản Quản trị viên không thể đặt mua sản phẩm.");
      return false;
    }
    if (product.stock !== undefined && product.stock <= 0) {
      showNotice(`Sản phẩm "${product.name}" hiện đang tạm hết hàng!`);
      return false;
    }
    const defaultVariant = [
      product.variants?.[0] || "Tiêu chuẩn",
      product.sizes?.[0] || "",
      product.colors?.[0] ? `Màu: ${product.colors[0]}` : "",
    ]
      .filter(Boolean)
      .join(" • ");
    const chosenVariant = variant || defaultVariant;
    const key = `${product.id}__${chosenVariant}`;
    setItems((prev) => {
      const existing = prev.find((it) => it.key === key);
      const unselectedOthers = prev.map((it) => ({ ...it, selected: false }));
      if (existing) {
        return unselectedOthers.map((it) =>
          it.key === key ? { ...it, qty: it.qty + qty, selected: true } : it
        );
      }
      return [
        ...unselectedOthers,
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
          selected: true,
        },
      ];
    });
    setIsCartOpen(true);
    return true;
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

  const toggleItemSelected = (key) => {
    setItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, selected: it.selected === false } : it))
    );
  };

  const toggleAllSelected = (checked) => {
    setItems((prev) => prev.map((it) => ({ ...it, selected: Boolean(checked) })));
  };

  const removeSelectedItems = () => {
    setItems((prev) => prev.filter((it) => it.selected === false));
  };

  const totalItems = useMemo(
    () => items.reduce((sum, it) => sum + it.qty, 0),
    [items]
  );

  const subtotal = useMemo(
    () => items.reduce((sum, it) => sum + it.price * it.qty, 0),
    [items]
  );

  const selectedItems = useMemo(
    () => items.filter((it) => it.selected !== false),
    [items]
  );

  const selectedCount = useMemo(
    () => selectedItems.reduce((sum, it) => sum + it.qty, 0),
    [selectedItems]
  );

  const selectedSubtotal = useMemo(
    () => selectedItems.reduce((sum, it) => sum + it.price * it.qty, 0),
    [selectedItems]
  );

  const voucherDiscount = useMemo(() => {
    const defaultShip = selectedSubtotal >= 300000 ? 0 : 25000;
    return computeVoucherDiscountForCart(appliedVoucher, selectedSubtotal, defaultShip);
  }, [appliedVoucher, selectedSubtotal]);

  const applyVoucherCode = async (code, overrideSubtotal = null) => {
    const clean = (code || "").trim().toUpperCase();
    if (!clean) return { ok: false, error: "Vui lòng nhập mã giảm giá." };
    try {
      const res = await fetch("/api/vouchers/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: clean, subtotal: overrideSubtotal ?? selectedSubtotal }),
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
        computeVoucherDiscount: computeVoucherDiscountForCart,
        applyVoucherCode,
        removeVoucher,
        wishlistIds,
        toggleWishlist,
        pets,
        refreshPets,
        items,
        selectedItems,
        selectedCount,
        selectedSubtotal,
        totalItems,
        subtotal,
        isCartOpen,
        setIsCartOpen,
        quickViewProduct,
        setQuickViewProduct,
        addToCart,
        buyNow,
        updateQty,
        removeItem,
        clearCart,
        toggleItemSelected,
        toggleAllSelected,
        removeSelectedItems,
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
