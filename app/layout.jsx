import "./globals.css";
import { CartProvider } from "../context/CartContext";
import CartDrawer from "../components/CartDrawer";
import ProductModal from "../components/ProductModal";
import SupportChatWidget from "../components/SupportChatWidget";

export const metadata = {
  title: "PetShop — Đà Nẵng",
  description: "Cửa hàng thú cưng, phụ kiện & dịch vụ spa chó mèo Đà Nẵng",
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Oswald:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.6.0/css/all.min.css"
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
        />
      </head>
      <body suppressHydrationWarning>
        <CartProvider>
          {children}
          <CartDrawer />
          <ProductModal />
          <SupportChatWidget />
        </CartProvider>
      </body>
    </html>
  );
}
