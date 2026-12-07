export const DELIVERY_STAGES = [
  { key: "CONFIRMED", label: "Đã xác nhận", icon: "fa-solid fa-clipboard-check", step: 1 },
  { key: "PACKED", label: "Đã đóng gói", icon: "fa-solid fa-box-open", step: 2 },
  { key: "PICKED_UP", label: "Tài xế đã nhận", icon: "fa-solid fa-motorcycle", step: 3 },
  { key: "IN_TRANSIT", label: "Đang giao hàng", icon: "fa-solid fa-route", step: 4 },
  { key: "DELIVERED", label: "Đã giao thành công", icon: "fa-solid fa-house-circle-check", step: 5 },
];

export const PETSHOP_DRIVERS = [
  {
    name: "Nguyễn Minh Tuấn",
    phone: "0905222101",
    plate: "43C1-682.19",
    vehicle: "Xe máy giao nhanh",
  },
  {
    name: "Trần Quốc Huy",
    phone: "0905333202",
    plate: "43D1-451.88",
    vehicle: "Xe máy giao tiêu chuẩn",
  },
  {
    name: "Lê Văn Khải",
    phone: "0905444303",
    plate: "43E1-904.55",
    vehicle: "Tài xế Hỏa tốc 2H",
  },
];

export const DANANG_ROUTE_PRESETS = [
  "Kho PetShop 129 Mỹ Thị, Ngũ Hành Sơn (đã đóng gói)",
  "Tài xế đã lấy hàng & rời kho 129 Mỹ Thị",
  "Đang di chuyển trên đường Võ Nguyên Giáp / Lê Văn Hiến",
  "Đang qua Cầu Rồng — hướng trung tâm Hải Châu",
  "Đang trên đường Nguyễn Văn Linh / Điện Biên Phủ",
  "Cách địa chỉ khách khoảng 1km (dự kiến 5–10 phút)",
  "Đã tới địa chỉ khách hàng & bàn giao đơn",
];

export function getDeliveryStageIndex(stageKey) {
  const idx = DELIVERY_STAGES.findIndex((s) => s.key === stageKey);
  return idx >= 0 ? idx : 0;
}

export function getDeliveryStageMeta(stageKey) {
  return DELIVERY_STAGES.find((s) => s.key === stageKey) || DELIVERY_STAGES[0];
}
