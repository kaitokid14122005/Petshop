export const CUSTOMER_TIERS = [
  {
    key: "BRONZE",
    name: "Thành viên Đồng",
    shortName: "Đồng",
    minSpent: 0,
    discountPercent: 0,
    freeShip: false,
    color: "#92400e",
    bg: "#fef3c7",
    border: "#fcd34d",
    icon: "fa-solid fa-medal",
    perks: [
      "Tích lũy chi tiêu tự động mọi đơn hàng",
      "Miễn phí ship nội thành cho đơn từ 300.000₫",
      "Hỗ trợ tư vấn sản phẩm 24/7",
    ],
  },
  {
    key: "SILVER",
    name: "Thành viên Bạc",
    shortName: "Bạc",
    minSpent: 1000000,
    discountPercent: 3,
    freeShip: false,
    color: "#334155",
    bg: "#f1f5f9",
    border: "#cbd5e1",
    icon: "fa-solid fa-award",
    perks: [
      "Giảm tự động 3% trên mọi đơn hàng",
      "Miễn phí ship nội thành cho đơn từ 300.000₫",
      "Ưu tiên tư vấn dinh dưỡng & chăm sóc 24/7",
    ],
  },
  {
    key: "GOLD",
    name: "Thành viên Vàng",
    shortName: "Vàng",
    minSpent: 3000000,
    discountPercent: 5,
    freeShip: true,
    color: "#b45309",
    bg: "#fef9c3",
    border: "#facc15",
    icon: "fa-solid fa-crown",
    perks: [
      "Giảm tự động 5% trên mọi đơn hàng",
      "Miễn phí vận chuyển cho mọi đơn hàng",
      "Ưu tiên xử lý đơn & tặng quà sinh nhật bé cưng",
    ],
  },
  {
    key: "DIAMOND",
    name: "Thành viên Kim Cương",
    shortName: "Kim Cương",
    minSpent: 7000000,
    discountPercent: 10,
    freeShip: true,
    color: "#1d4ed8",
    bg: "#dbeafe",
    border: "#60a5fa",
    icon: "fa-solid fa-gem",
    perks: [
      "Giảm tự động 10% trên mọi đơn hàng",
      "Miễn phí vận chuyển toàn bộ đơn hàng",
      "Ưu tiên đặt lịch Spa & Grooming VIP 24/7",
    ],
  },
];

export function computeCustomerTier(totalSpent = 0) {
  const spent = Math.max(0, Number(totalSpent) || 0);
  let currentIdx = 0;
  for (let i = CUSTOMER_TIERS.length - 1; i >= 0; i--) {
    if (spent >= CUSTOMER_TIERS[i].minSpent) {
      currentIdx = i;
      break;
    }
  }
  const current = CUSTOMER_TIERS[currentIdx];
  const next = CUSTOMER_TIERS[currentIdx + 1] || null;
  const remainingToNext = next ? Math.max(0, next.minSpent - spent) : 0;
  const progressPercent = next
    ? Math.min(
        100,
        Math.round(((spent - current.minSpent) / (next.minSpent - current.minSpent)) * 100)
      )
    : 100;

  return {
    ...current,
    totalSpent: spent,
    nextTier: next
      ? {
          key: next.key,
          name: next.name,
          shortName: next.shortName,
          minSpent: next.minSpent,
          discountPercent: next.discountPercent,
        }
      : null,
    remainingToNext,
    progressPercent,
  };
}
