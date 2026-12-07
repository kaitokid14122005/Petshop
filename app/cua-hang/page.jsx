import { Suspense } from "react";
import ShopPage from "../../components/ShopPage";

export const metadata = {
  title: "Cửa hàng Thú cưng & Phụ kiện — PetShop Đà Nẵng",
  description: "Mua sắm thức ăn chó mèo, cát vệ sinh, quần áo, chuồng nệm và đặt lịch Spa thú cưng tại Đà Nẵng",
};

export default function CuaHangRoute() {
  return (
    <Suspense fallback={<div style={{ padding: 40, textAlign: "center" }}>Đang tải cửa hàng...</div>}>
      <ShopPage />
    </Suspense>
  );
}
