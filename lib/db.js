import { Pool } from "pg";
import crypto from "crypto";
import { PRODUCTS } from "../data/products";

const CONNECTION_STRING =
  process.env.DATABASE_URL ||
  "postgresql://postgres:dTBZ4sU00nmzKyA8imKoZHkuFq-o3M1_@localhost:5432/petshop_db";

export function getPool() {
  if (!globalThis._petshopPgPool) {
    globalThis._petshopPgPool = new Pool({
      connectionString: CONNECTION_STRING,
      max: 10,
      idleTimeoutMillis: 30000,
    });
  }
  return globalThis._petshopPgPool;
}

export function hashPassword(plain, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(plain, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, origHash] = stored.split(":");
  const hash = crypto.scryptSync(plain, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(origHash, "hex"));
}

export function mapUserRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email || "",
    phone: row.phone || "",
    address: row.address || "",
    emailVerified: Boolean(row.email_verified),
    phoneVerified: Boolean(row.phone_verified),
    faceVerified: Boolean(row.face_verified),
    walletBalance: Number(row.wallet_balance || 0),
    role: row.role,
    provider: row.provider,
    avatar: row.avatar || "",
    referralCode: row.referral_code || "",
    referredBy: row.referred_by || "",
    redeemedPoints: Number(row.redeemed_points || 0),
    addresses: Array.isArray(row.addresses) ? row.addresses : [],
    settings: row.settings && typeof row.settings === "object" ? row.settings : {},
    createdAt: row.created_at,
  };
}

export function mapProductRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    group: row.product_group,
    subCategory: row.sub_category,
    price: Number(row.price),
    oldPrice: row.old_price !== null ? Number(row.old_price) : null,
    stock: Number(row.stock),
    rating: Number(row.rating),
    sold: Number(row.sold),
    badge: row.badge || "",
    image: row.image,
    fallbackImg: row.fallback_img || "/asset/images/anhthucan.png",
    variants: Array.isArray(row.variants) ? row.variants : ["Tiêu chuẩn"],
    sizes: Array.isArray(row.sizes) ? row.sizes : [],
    colors: Array.isArray(row.colors) ? row.colors : [],
    description: row.description || "",
    createdAt: row.created_at,
  };
}

export function mapVoucherRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description || "",
    discountType: row.discount_type,
    discountValue: Number(row.discount_value),
    maxDiscount: row.max_discount !== null ? Number(row.max_discount) : null,
    minOrder: Number(row.min_order),
    usageLimit: Number(row.usage_limit),
    usedCount: Number(row.used_count),
    isActive: Boolean(row.is_active),
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  };
}

export function calculateVoucherDiscount(voucherRow, subtotal, shippingFee) {
  if (!voucherRow || !voucherRow.is_active) {
    return { ok: false, error: "Mã giảm giá hiện đang tạm ngưng." };
  }
  if (voucherRow.expires_at && new Date(voucherRow.expires_at).getTime() < Date.now()) {
    return { ok: false, error: "Mã giảm giá đã hết hạn sử dụng." };
  }
  if (Number(voucherRow.used_count) >= Number(voucherRow.usage_limit)) {
    return { ok: false, error: "Mã giảm giá đã hết lượt sử dụng." };
  }
  const minOrder = Number(voucherRow.min_order || 0);
  if (subtotal < minOrder) {
    return {
      ok: false,
      error: `Đơn hàng tối thiểu ${new Intl.NumberFormat("vi-VN").format(minOrder)}₫ để dùng mã này.`,
    };
  }

  let discount = 0;
  const val = Number(voucherRow.discount_value || 0);
  if (voucherRow.discount_type === "PERCENT") {
    discount = Math.round((subtotal * val) / 100);
    if (voucherRow.max_discount !== null && voucherRow.max_discount !== undefined) {
      discount = Math.min(discount, Number(voucherRow.max_discount));
    }
    discount = Math.min(discount, subtotal);
  } else if (voucherRow.discount_type === "FIXED") {
    discount = Math.min(val, subtotal);
  } else if (voucherRow.discount_type === "FREESHIP") {
    discount = Math.min(val || shippingFee, shippingFee);
  }

  return { ok: true, discount };
}

async function initSchemaAndSeed() {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE,
        phone TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'customer',
        provider TEXT NOT NULL DEFAULT 'credentials',
        avatar TEXT NOT NULL DEFAULT '',
        password_hash TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS address TEXT NOT NULL DEFAULT '';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code TEXT NOT NULL DEFAULT '';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by TEXT NOT NULL DEFAULT '';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS addresses JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;

      CREATE TABLE IF NOT EXISTS store_feedbacks (
        id TEXT PRIMARY KEY,
        user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL,
        rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
        category TEXT NOT NULL DEFAULT 'PRODUCT',
        comment TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_store_feedbacks_user ON store_feedbacks(user_id, created_at DESC);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS face_verified BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS wallet_balance BIGINT NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS redeemed_points INTEGER NOT NULL DEFAULT 0;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique ON users(phone) WHERE phone != '';
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_unique ON users(referral_code) WHERE referral_code != '';

      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        product_group TEXT NOT NULL,
        sub_category TEXT NOT NULL,
        price BIGINT NOT NULL CHECK (price >= 0),
        old_price BIGINT,
        stock INTEGER NOT NULL DEFAULT 50 CHECK (stock >= 0),
        rating NUMERIC(2,1) NOT NULL DEFAULT 5.0,
        sold INTEGER NOT NULL DEFAULT 0,
        badge TEXT NOT NULL DEFAULT '',
        image TEXT NOT NULL,
        fallback_img TEXT NOT NULL DEFAULT '/asset/images/anhthucan.png',
        variants JSONB NOT NULL DEFAULT '["Tiêu chuẩn"]'::jsonb,
        sizes JSONB NOT NULL DEFAULT '[]'::jsonb,
        colors JSONB NOT NULL DEFAULT '[]'::jsonb,
        description TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE products ADD COLUMN IF NOT EXISTS sizes JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE products ADD COLUMN IF NOT EXISTS colors JSONB NOT NULL DEFAULT '[]'::jsonb;
      CREATE INDEX IF NOT EXISTS idx_products_group ON products(product_group);

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        customer_name TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        customer_email TEXT NOT NULL DEFAULT '',
        customer_address TEXT NOT NULL,
        customer_note TEXT NOT NULL DEFAULT '',
        subtotal BIGINT NOT NULL,
        shipping_fee BIGINT NOT NULL,
        total BIGINT NOT NULL,
        payment_method TEXT NOT NULL DEFAULT 'COD',
        status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
      CREATE INDEX IF NOT EXISTS idx_orders_customer_phone ON orders(customer_phone);
      CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);

      CREATE TABLE IF NOT EXISTS order_items (
        id BIGSERIAL PRIMARY KEY,
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
        item_key TEXT NOT NULL,
        product_name TEXT NOT NULL,
        variant TEXT NOT NULL,
        price BIGINT NOT NULL,
        qty INTEGER NOT NULL CHECK (qty > 0)
      );
      CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);

      ALTER TABLE orders ADD COLUMN IF NOT EXISTS voucher_code TEXT NOT NULL DEFAULT '';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount BIGINT NOT NULL DEFAULT 0;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_method TEXT NOT NULL DEFAULT 'FAST';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_type TEXT NOT NULL DEFAULT 'PRODUCT';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS appointment_date TEXT NOT NULL DEFAULT '';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS appointment_slot TEXT NOT NULL DEFAULT '';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS pet_info TEXT NOT NULL DEFAULT '';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancel_reason TEXT NOT NULL DEFAULT '';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_stage TEXT NOT NULL DEFAULT 'CONFIRMED';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_name TEXT NOT NULL DEFAULT '';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_phone TEXT NOT NULL DEFAULT '';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_plate TEXT NOT NULL DEFAULT '';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_location TEXT NOT NULL DEFAULT '';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_logs JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS boarding_logs JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS return_request JSONB;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_confirmed_at TIMESTAMPTZ;

      CREATE TABLE IF NOT EXISTS vouchers (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        discount_type TEXT NOT NULL CHECK (discount_type IN ('PERCENT', 'FIXED', 'FREESHIP')),
        discount_value BIGINT NOT NULL CHECK (discount_value >= 0),
        max_discount BIGINT,
        min_order BIGINT NOT NULL DEFAULT 0 CHECK (min_order >= 0),
        usage_limit INTEGER NOT NULL DEFAULT 100,
        used_count INTEGER NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS support_messages (
        id BIGSERIAL PRIMARY KEY,
        thread_id TEXT NOT NULL,
        customer_name TEXT NOT NULL DEFAULT 'Khách vãng lai',
        customer_phone TEXT NOT NULL DEFAULT '',
        product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
        product_name TEXT NOT NULL DEFAULT '',
        sender_role TEXT NOT NULL CHECK (sender_role IN ('customer', 'admin')),
        sender_name TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_support_messages_thread ON support_messages(thread_id, created_at ASC);

      CREATE TABLE IF NOT EXISTS user_vouchers (
        id BIGSERIAL PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        voucher_id TEXT NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
        claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_id, voucher_id)
      );
      CREATE INDEX IF NOT EXISTS idx_user_vouchers_user ON user_vouchers(user_id);

      CREATE TABLE IF NOT EXISTS wallet_transactions (
        id BIGSERIAL PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type TEXT NOT NULL CHECK (type IN ('TOPUP', 'PAYMENT', 'REFUND')),
        amount BIGINT NOT NULL CHECK (amount > 0),
        balance_after BIGINT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON wallet_transactions(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS product_reviews (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL,
        rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
        comment TEXT NOT NULL DEFAULT '',
        media JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_product_reviews_product ON product_reviews(product_id, created_at DESC);
      ALTER TABLE product_reviews ADD COLUMN IF NOT EXISTS verified_purchase BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE product_reviews ADD COLUMN IF NOT EXISTS admin_reply TEXT NOT NULL DEFAULT '';
      ALTER TABLE product_reviews ADD COLUMN IF NOT EXISTS admin_replied_at TIMESTAMPTZ;

      CREATE TABLE IF NOT EXISTS uploaded_media_blobs (
        filename TEXT PRIMARY KEY,
        content_type TEXT NOT NULL,
        byte_size INTEGER NOT NULL,
        data BYTEA NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS pet_profiles (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        species TEXT NOT NULL DEFAULT 'DOG',
        breed TEXT NOT NULL DEFAULT '',
        weight_kg NUMERIC(5,2) NOT NULL DEFAULT 3.0,
        birthday TEXT NOT NULL DEFAULT '',
        vaccine_note TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_pet_profiles_user ON pet_profiles(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS user_wishlists (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, product_id)
      );
      CREATE INDEX IF NOT EXISTS idx_user_wishlists_user ON user_wishlists(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS order_notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
        customer_phone TEXT NOT NULL DEFAULT '',
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        order_code TEXT NOT NULL,
        stage TEXT NOT NULL,
        from_location TEXT NOT NULL,
        to_location TEXT NOT NULL,
        destination TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL,
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_order_notif_user ON order_notifications(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_order_notif_phone ON order_notifications(customer_phone, created_at DESC);
    `);

    // Seed default Admin, Customer & Shipper accounts
    await client.query(
      `INSERT INTO users (id, name, email, phone, role, provider, password_hash)
       VALUES
         ($1, $2, $3, $4, $5, $6, $7),
         ($8, $9, $10, $11, $12, $13, $14),
         ($15, $16, $17, $18, $19, $20, $21)
       ON CONFLICT (email) DO NOTHING`,
      [
        "usr_admin_01",
        "Quản trị viên PetShop",
        "admin@petshop.vn",
        "0347148847",
        "admin",
        "credentials",
        hashPassword("Admin@123"),
        "usr_demo_01",
        "Khách hàng Thân thiết",
        "khachhang@petshop.vn",
        "0905123456",
        "customer",
        "credentials",
        hashPassword("Khach@123"),
        "usr_shipper_01",
        "Nguyễn Minh Tuấn",
        "shipper@petshop.vn",
        "0905222101",
        "shipper",
        "credentials",
        hashPassword("Shipper@123"),
      ]
    );

    // Ensure every user has a referral_code
    await client.query(
      `UPDATE users
       SET referral_code = UPPER('PET' || SUBSTR(MD5(id || COALESCE(phone, '')), 1, 5))
       WHERE referral_code = ''`
    );

    // Seed any missing PetShop products (including newly added Deal/Trend items)
    for (const p of PRODUCTS) {
      await client.query(
        `INSERT INTO products (
           id, name, product_group, sub_category, price, old_price,
           stock, rating, sold, badge, image, fallback_img, variants, sizes, colors, description
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15::jsonb,$16)
         ON CONFLICT (id) DO NOTHING`,
        [
          p.id,
          p.name,
          p.group,
          p.subCategory,
          p.price,
          p.oldPrice || null,
          50,
          p.rating || 5.0,
          p.sold || 0,
          p.badge || "",
          p.image,
          p.fallbackImg || "/asset/images/anhthucan.png",
          JSON.stringify(p.variants || ["Tiêu chuẩn"]),
          JSON.stringify(p.sizes || []),
          JSON.stringify(p.colors || []),
          p.description || "",
        ]
      );
      if ((p.sizes && p.sizes.length > 0) || (p.colors && p.colors.length > 0)) {
        await client.query(
          `UPDATE products
           SET variants = $1::jsonb, sizes = $2::jsonb, colors = $3::jsonb
           WHERE id = $4
             AND COALESCE(jsonb_array_length(sizes), 0) = 0
             AND COALESCE(jsonb_array_length(colors), 0) = 0`,
          [
            JSON.stringify(p.variants || ["Tiêu chuẩn"]),
            JSON.stringify(p.sizes || []),
            JSON.stringify(p.colors || []),
            p.id,
          ]
        );
      }
    }

    // Seed initial 4 PetShop vouchers if table is empty
    const { rows: vCntRows } = await client.query("SELECT COUNT(*)::int AS cnt FROM vouchers");
    if (vCntRows[0].cnt === 0) {
      await client.query(
        `INSERT INTO vouchers (id, code, title, description, discount_type, discount_value, max_discount, min_order, usage_limit)
         VALUES
           ('vc_01', 'PETSHOP20', 'Giảm 20.000₫', 'Áp dụng cho đơn hàng từ 150.000₫', 'FIXED', 20000, NULL, 150000, 200),
           ('vc_02', 'BOSS15', 'Giảm 15% (tối đa 50K)', 'Áp dụng cho đơn hàng từ 250.000₫', 'PERCENT', 15, 50000, 250000, 150),
           ('vc_03', 'FREESHIPDN', 'Miễn phí vận chuyển', 'Giảm tối đa 25.000₫ phí ship cho đơn từ 100.000₫', 'FREESHIP', 25000, 25000, 100000, 300),
           ('vc_04', 'SPA50K', 'Giảm 50.000₫ đơn lớn', 'Áp dụng cho đơn hàng & dịch vụ từ 450.000₫', 'FIXED', 50000, NULL, 450000, 100)
         ON CONFLICT (code) DO NOTHING`
      );
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function ensureDb() {
  if (!globalThis._petshopDbInitPromise) {
    globalThis._petshopDbInitPromise = initSchemaAndSeed().catch((err) => {
      globalThis._petshopDbInitPromise = null;
      throw err;
    });
  }
  return globalThis._petshopDbInitPromise;
}
