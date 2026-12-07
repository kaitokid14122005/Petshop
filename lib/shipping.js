export const SHIPPING_METHODS = [
  {
    key: "ECONOMY",
    label: "Giao Tiết Kiệm (Chậm)",
    shortLabel: "Tiết kiệm",
    eta: "2 – 4 ngày làm việc",
    baseFee: 15000,
    freeThreshold: 200000,
    desc: "Phí thấp nhất, miễn phí cho đơn từ 200.000₫",
    icon: "fa-solid fa-box",
    color: "#047857",
    bg: "#ecfdf5",
  },
  {
    key: "FAST",
    label: "Giao Nhanh (Tiêu chuẩn)",
    shortLabel: "Giao nhanh",
    eta: "Trong ngày – 24 giờ",
    baseFee: 25000,
    freeThreshold: 300000,
    desc: "Cân bằng tốc độ & chi phí, miễn phí đơn từ 300.000₫",
    icon: "fa-solid fa-truck-fast",
    color: "#1d4ed8",
    bg: "#eff6ff",
  },
  {
    key: "EXPRESS",
    label: "Giao Hỏa Tốc (2 Giờ)",
    shortLabel: "Hỏa tốc 2H",
    eta: "Nhận hàng trong 2 giờ",
    baseFee: 45000,
    freeThreshold: 800000,
    desc: "Ưu tiên giao gấp nội thành • Đơn ≥ 500K chỉ 20K, ≥ 800K miễn phí",
    icon: "fa-solid fa-bolt",
    color: "#c2410c",
    bg: "#fff7ed",
  },
];

export function getShippingMethod(key) {
  if (key === "AT_SHOP") {
    return {
      key: "AT_SHOP",
      label: "Thực hiện tại Shop",
      shortLabel: "Tại Shop",
      eta: "Theo lịch hẹn tại cửa hàng",
      baseFee: 0,
      freeThreshold: 0,
      icon: "fa-solid fa-store",
      color: "#7c3aed",
      bg: "#f5f3ff",
    };
  }
  return SHIPPING_METHODS.find((m) => m.key === key) || SHIPPING_METHODS[1]; // default FAST
}

export function calculateShippingFee(methodKey, subtotal = 0, tier = null) {
  const method = getShippingMethod(methodKey);
  const sub = Math.max(0, Number(subtotal) || 0);
  if (sub === 0) {
    return { method, fee: 0, originalFee: method.baseFee, isFree: true };
  }

  let fee = method.baseFee;
  if (method.key === "EXPRESS") {
    if (tier?.key === "DIAMOND" || sub >= method.freeThreshold) {
      fee = 0;
    } else if (tier?.key === "GOLD") {
      fee = 15000;
    } else if (sub >= 500000) {
      fee = 20000;
    }
  } else {
    if (tier?.freeShip || sub >= method.freeThreshold) {
      fee = 0;
    }
  }

  return {
    method,
    fee,
    originalFee: method.baseFee,
    isFree: fee === 0,
  };
}
