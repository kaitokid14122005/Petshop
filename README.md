# 🐾 PetShop — Hệ thống Thương mại Điện tử & Dịch vụ Thú cưng (Next.js)

**PetShop** là ứng dụng web thương mại điện tử và quản lý bán hàng dành cho cửa hàng thú cưng, được xây dựng trên nền tảng **Next.js 15 (App Router)**, **React 19** và **PostgreSQL**. Hệ thống hỗ trợ đầy đủ 3 vai trò vận hành: **Khách hàng**, **Quản trị viên (Admin)** và **Nhân viên giao hàng (Shipper)**.

---

## ✨ Tính năng chính

### 1. Dành cho Khách hàng (`/`, `/trangchu`, `/cua-hang`, `/don-hang`, `/tai-khoan`)
- **Mua sắm & Tìm kiếm sản phẩm:** Duyệt danh mục thức ăn, phụ kiện, đồ chơi, dịch vụ chăm sóc thú cưng; hỗ trợ chọn phân loại (variants), xem chi tiết và thêm vào giỏ hàng nhanh (`CartDrawer`).
- **Giỏ hàng & Đặt hàng:** Tự động tính phí vận chuyển, áp dụng ưu đãi hạng thành viên và mã giảm giá.
- **Ví điện tử & Kho Voucher:** Nạp/thanh toán/hoàn tiền qua ví nội bộ (`wallet_transactions`), lưu và áp dụng mã khuyến mãi (giảm cố định, giảm theo phần trăm, miễn phí vận chuyển).
- **Hạng thành viên tự động (Loyalty Tiers):**
  - **Đồng (`BRONZE`):** Tích lũy chi tiêu tự động, miễn phí ship nội thành cho đơn từ 300.000₫.
  - **Bạc (`SILVER` — từ 1.000.000₫):** Tự động giảm 3% mọi đơn hàng.
  - **Vàng (`GOLD` — từ 3.000.000₫):** Tự động giảm 5% và miễn phí vận chuyển mọi đơn hàng.
- **Theo dõi đơn hàng & Hỗ trợ trực tuyến:** Xem lịch sử và trạng thái giao hàng theo thời gian thực, nhắn tin hỗ trợ qua `SupportChatWidget`.
- **Xác thực linh hoạt:** Đăng ký / đăng nhập bằng Email & Mật khẩu (băm `scrypt`, phiên cookie ký HMAC-SHA256), kèm tùy chọn đăng nhập nhanh Google / Facebook OAuth.

### 2. Dành cho Quản trị viên (`/admin`)
- Quản lý danh mục sản phẩm (thêm, sửa, cập nhật tồn kho, giá, nhãn nổi bật).
- Quản lý và điều phối đơn hàng.
- Quản lý danh sách khách hàng và theo dõi chi tiêu/hạng thành viên.
- Tạo và bật/tắt mã giảm giá (Voucher) theo điều kiện đơn tối thiểu, giới hạn lượt dùng, hạn sử dụng.

### 3. Dành cho Shipper (`/shipper`)
- Xem danh sách đơn hàng cần giao và cập nhật trạng thái giao hàng trực tiếp.

---

## 🛠️ Công nghệ sử dụng

- **Frontend & Backend API:** Next.js 15 (`App Router` + Route Handlers), React 19
- **Cơ sở dữ liệu:** PostgreSQL (`pg` driver) — tự động khởi tạo bảng và dữ liệu mẫu khi chạy lần đầu (`lib/db.js`)
- **Xác thực & Bảo mật:** `crypto.scryptSync` + `timingSafeEqual` cho mật khẩu, HMAC-SHA256 signed HTTP-only cookie (`petshop_session`)

---

## 📁 Cấu trúc thư mục

```text
petshop-nextjs/
├── app/
│   ├── api/                 # REST API Route Handlers (auth, products, orders, vouchers, wallet, chat, customers)
│   ├── admin/               # Trang quản trị hệ thống
│   ├── cua-hang/            # Trang danh sách sản phẩm & mua sắm
│   ├── don-hang/            # Trang theo dõi đơn hàng của khách
│   ├── shipper/             # Trang giao hàng cho Shipper
│   ├── tai-khoan/           # Trang hồ sơ, ví & voucher cá nhân
│   ├── trangchu/            # Trang chủ giới thiệu
│   ├── layout.jsx           # Root layout
│   └── page.jsx             # Trang vào chính
├── components/              # UI Components (Header, CartDrawer, ProductCard, SupportChatWidget, ...)
├── context/                 # React Context (CartContext)
├── data/                    # Dữ liệu sản phẩm khởi tạo (16 sản phẩm mẫu)
├── lib/                     # Kết nối DB & seed (db.js), Auth (auth.js), Hạng thành viên (tiers.js), Giao hàng (shipping.js, delivery.js)
├── public/                  # Hình ảnh & tài nguyên tĩnh
├── .env.example             # Mẫu biến môi trường
└── package.json
```

---

## 🚀 Hướng dẫn cài đặt & chạy dự án

### 1. Yêu cầu môi trường
- **Node.js** >= 18.x (khuyến nghị Node.js 20+ hoặc 22+)
- **PostgreSQL** >= 14.x đang chạy trên máy (hoặc Docker)

### 2. Tạo cơ sở dữ liệu PostgreSQL
Tạo một database mới tên `petshop_db`:
```sql
CREATE DATABASE petshop_db;
```

### 3. Cấu hình biến môi trường
Sao chép file `.env.example` thành `.env.local` và bổ sung `DATABASE_URL`:
```bash
cp .env.example .env.local
```

Ví dụ nội dung `.env.local`:
```env
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/petshop_db
AUTH_SECRET=petshop-danang-hmac-secret-key-2026

# Tùy chọn: Để trống để dùng chế độ đăng nhập nhanh OAuth khi chạy local
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
FACEBOOK_APP_ID=
FACEBOOK_APP_SECRET=
```

### 4. Cài đặt thư viện & Khởi chạy
```bash
# Cài đặt dependencies
npm install

# Chạy môi trường phát triển (cổng 3001)
npm run dev
```

Truy cập ứng dụng tại: **http://localhost:3001**

> **Lưu ý:** Trong lần gọi API đầu tiên, `lib/db.js` sẽ **tự động tạo toàn bộ bảng** (`users`, `products`, `orders`, `vouchers`, `user_vouchers`, `wallet_transactions`, ...) và **nạp sẵn 16 sản phẩm mẫu, 4 mã voucher cùng 3 tài khoản mặc định**.

### 5. Build cho môi trường Production
```bash
npm run build
npm run start
```

---

## 🔑 Tài khoản Demo & Mã giảm giá mặc định

| Vai trò | Email | Mật khẩu | Đường dẫn chính |
| :--- | :--- | :--- | :--- |
| **Quản trị viên (Admin)** | `admin@petshop.vn` | `Admin@123` | `/admin` |
| **Khách hàng (Customer)** | `khachhang@petshop.vn` | `Khach@123` | `/cua-hang` |
| **Shipper** | `shipper@petshop.vn` | `Shipper@123` | `/shipper` |

**Mã Voucher có sẵn:**
- `PETSHOP20`: Giảm 20.000₫ cho đơn từ 150.000₫
- `BOSS15`: Giảm 15% (tối đa 50.000₫) cho đơn từ 250.000₫
- `FREESHIPDN`: Miễn phí vận chuyển (tối đa 25.000₫) cho đơn từ 100.000₫
- `SPA50K`: Giảm 50.000₫ cho đơn từ 450.000₫

---

## 🗺️ Định hướng phát triển trong tương lai (Roadmap)

- [ ] **Thanh toán trực tuyến:** Tích hợp cổng thanh toán VNPay / MoMo / VietQR tự động xác nhận giao dịch.
- [ ] **Đặt lịch dịch vụ Spa & Thú y:** Cho phép khách chọn khung giờ, chi nhánh và theo dõi hồ sơ sức khỏe/tiêm phòng của thú cưng.
- [ ] **AI Tư vấn thông minh:** Tích hợp LLM vào `SupportChatWidget` để gợi ý khẩu phần ăn và sản phẩm phù hợp theo giống, cân nặng và độ tuổi thú cưng.
- [ ] **Thông báo Realtime:** Gửi thông báo trạng thái đơn hàng qua WebSocket, Email hoặc Zalo OA.
- [ ] **Nâng cấp hạ tầng & Kiểm thử:**
  - Chuyển đổi quản lý schema sang ORM/Migration (Prisma hoặc Drizzle) và thêm `docker-compose.yml` để chạy 1 lệnh.
  - Bổ sung kiểm thử tự động (Unit test API với Vitest/Jest & E2E với Playwright).
  - Tối ưu ảnh, SEO metadata động cho trang sản phẩm và thêm phân trang/lọc nâng cao phía server.
