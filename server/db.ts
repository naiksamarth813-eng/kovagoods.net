import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AdminDashboardStats,
  Order,
  OrderItemSnapshot,
  OrderStatus,
  Product,
  ProductSpec,
  ProductType,
  ProductVariants,
  Review,
  ShippingAddress,
  TopProductStat,
} from '../src/types/store.ts';

const APP_ROOT = import.meta.dirname
  ? path.resolve(import.meta.dirname, '..')
  : process.cwd();

let DATA_DIR = path.join(os.tmpdir(), 'kova-store-data');
let db: Database.Database = null as unknown as Database.Database;

function assertDirectoryWritable(dirPath: string): void {
  fs.mkdirSync(dirPath, { recursive: true });
  const probeFile = path.join(dirPath, `.kva-db-probe-${process.pid}-${Date.now()}`);
  fs.writeFileSync(probeFile, '1');
  fs.unlinkSync(probeFile);
}

function createSchemaOnDb(targetDb: Database.Database): void {
  try {
    targetDb.pragma('journal_mode = WAL');
  } catch {
    // Fallback to SQLite default journal mode on filesystems that disallow WAL shm files
  }
  targetDb.pragma('foreign_keys = ON');
  const currentUserVersion = Number(targetDb.pragma('user_version', { simple: true }) || 0);
  targetDb.pragma(`user_version = ${currentUserVersion}`);

  targetDb.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      product_type TEXT NOT NULL CHECK (product_type IN ('physical', 'digital')),
      price_inr INTEGER NOT NULL,
      compare_at_price_inr INTEGER,
      stock INTEGER NOT NULL DEFAULT 0,
      featured INTEGER NOT NULL DEFAULT 0,
      base_likes INTEGER NOT NULL DEFAULT 50,
      description TEXT NOT NULL,
      specs_json TEXT NOT NULL DEFAULT '[]',
      images_json TEXT NOT NULL DEFAULT '[]',
      tags_json TEXT NOT NULL DEFAULT '[]',
      variants_json TEXT NOT NULL DEFAULT '{}',
      digital_asset_url TEXT,
      digital_asset_name TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      title TEXT NOT NULL,
      comment TEXT NOT NULL,
      verified_purchase INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      shipping_address_json TEXT,
      items_json TEXT NOT NULL,
      subtotal_inr INTEGER NOT NULL,
      shipping_inr INTEGER NOT NULL,
      total_inr INTEGER NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      razorpay_order_id TEXT NOT NULL,
      razorpay_payment_id TEXT NOT NULL,
      razorpay_signature TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'shipped', 'delivered')),
      email_status TEXT NOT NULL DEFAULT 'pending',
      email_html TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS store_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      email TEXT PRIMARY KEY,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_ratings (
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      visitor_id TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      updated_at TEXT NOT NULL,
      PRIMARY KEY (product_id, visitor_id)
    );

    CREATE TABLE IF NOT EXISTS product_likes (
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      visitor_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (product_id, visitor_id)
    );
  `);

  const productColumns = targetDb.prepare('PRAGMA table_info(products)').all() as Array<{ name: string }>;
  if (!productColumns.some((col) => col.name === 'tags_json')) {
    targetDb.exec("ALTER TABLE products ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]'");
  }
  if (!productColumns.some((col) => col.name === 'base_likes')) {
    targetDb.exec('ALTER TABLE products ADD COLUMN base_likes INTEGER NOT NULL DEFAULT 50');
  }
}

interface ProductRow {
  id: string;
  slug: string;
  name: string;
  category: string;
  product_type: ProductType;
  price_inr: number;
  compare_at_price_inr: number | null;
  stock: number;
  featured: number;
  description: string;
  specs_json: string;
  images_json: string;
  tags_json?: string;
  variants_json: string;
  digital_asset_url: string | null;
  digital_asset_name: string | null;
  created_at: string;
  updated_at: string;
  avg_rating?: number | null;
  review_count?: number;
  base_likes?: number;
  like_count?: number;
}

interface ReviewRow {
  id: number;
  product_id: string;
  author_name: string;
  rating: number;
  title: string;
  comment: string;
  verified_purchase: number;
  created_at: string;
}

interface OrderRow {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address_json: string | null;
  items_json: string;
  subtotal_inr: number;
  shipping_inr: number;
  total_inr: number;
  payment_method: string;
  payment_status: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  status: OrderStatus;
  email_status: string;
  email_html: string;
  created_at: string;
  updated_at: string;
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapProductRow(row: ProductRow): Product {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    productType: row.product_type,
    priceInr: row.price_inr,
    compareAtPriceInr: row.compare_at_price_inr,
    stock: row.stock,
    featured: Boolean(row.featured),
    description: row.description,
    specs: safeJsonParse<ProductSpec[]>(row.specs_json, []),
    images: safeJsonParse<string[]>(row.images_json, []),
    tags: safeJsonParse<string[]>(row.tags_json, []),
    variants: safeJsonParse<ProductVariants>(row.variants_json, {}),
    digitalAssetUrl: row.digital_asset_url,
    digitalAssetName: row.digital_asset_name,
    avgRating: row.avg_rating ? Number(Number(row.avg_rating).toFixed(1)) : 0,
    reviewCount: row.review_count ?? 0,
    likeCount: Math.max(50, row.like_count ?? row.base_likes ?? 50),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapReviewRow(row: ReviewRow): Review {
  return {
    id: row.id,
    productId: row.product_id,
    authorName: row.author_name,
    rating: row.rating,
    title: row.title,
    comment: row.comment,
    verifiedPurchase: Boolean(row.verified_purchase),
    createdAt: row.created_at,
  };
}

function mapOrderRow(row: OrderRow): Order {
  return {
    id: row.id,
    orderNumber: row.order_number,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    shippingAddress: safeJsonParse<ShippingAddress | null>(row.shipping_address_json, null),
    items: safeJsonParse<OrderItemSnapshot[]>(row.items_json, []),
    subtotalInr: row.subtotal_inr,
    shippingInr: row.shipping_inr,
    totalInr: row.total_inr,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    razorpayOrderId: row.razorpay_order_id,
    razorpayPaymentId: row.razorpay_payment_id,
    status: row.status,
    emailStatus: row.email_status,
    emailHtml: row.email_html,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function seedInitialData(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'catalog_made_to_order_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const now = '2026-11-15T05:00:00.000Z';
  const seedProducts = [
    {
      id: 'mto-raglan-01',
      slug: 'oversized-raglan-tee',
      name: 'Oversized Raglan Tee',
      category: 'Apparel',
      productType: 'physical' as ProductType,
      priceInr: 600,
      compareAtPriceInr: 899,
      stock: 50,
      featured: 1,
      description:
        'Relaxed oversized raglan-sleeve t-shirt cut from breathable 240 GSM combed cotton with contrast sleeves, reinforced ribbed crew neck, and dropped hem. Made to order in small batches.',
      specs: [
        { label: 'Fulfillment', value: 'Made to order · Ships in 5-7 business days' },
        { label: 'Fit', value: 'Relaxed Oversized Raglan Cut' },
        { label: 'Fabric', value: '240 GSM Combed Cotton Jersey' },
        { label: 'Sizes', value: 'XS, S, M, L, XL, XXL' },
      ],
      images: ['/assets/aistudio/Front_1_c_11_cbe20f88.jpg'],
      tags: ['raglan', 'oversized', 'cotton', 'tshirt', 'tee', 'graphic', 'college', 'unisex', 'made-to-order'],
      variants: {
        sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
        colors: [
          'Black Charcoal Melange',
          'Black/White',
          'Olive Green/Off White',
          'Coffee Brown/Off White',
        ],
        colorImages: {
          'Black Charcoal Melange': '/assets/aistudio/Front_1_c_11_cbe20f88.jpg',
          'Black/White': '/assets/aistudio/Front_1_c_16_d32ee3ce.jpg',
          'Olive Green/Off White': '/assets/aistudio/Front_1_c_70_e680a034.jpg',
          'Coffee Brown/Off White': '/assets/aistudio/Front_1_c_72_21a7275b.jpg',
        },
      },
      digitalAssetUrl: null,
      digitalAssetName: null,
    },
    {
      id: 'mto-tote-03',
      slug: 'everyday-large-tote-bag',
      name: 'Everyday Large Tote Bag',
      category: 'Accessories',
      productType: 'physical' as ProductType,
      priceInr: 449,
      compareAtPriceInr: 599,
      stock: 50,
      featured: 1,
      description:
        'Spacious everyday carryall stitched from structured 340 GSM heavy cotton canvas with cross-stitched shoulder straps and wide base gusset. Built to hold a 16-inch laptop, sketchbook, and daily essentials.',
      specs: [
        { label: 'Fulfillment', value: 'Made to order · Ships in 5-7 business days' },
        { label: 'Material', value: '340 GSM Heavy Cotton Canvas' },
        { label: 'Capacity', value: 'Large Daily Carry · Fits 16-inch Laptop' },
        { label: 'Colors', value: 'Black, White' },
      ],
      images: ['/assets/aistudio/Front_1_c_2_43576a67.jpg'],
      tags: ['tote', 'bag', 'canvas', 'carryall', 'laptop', 'college', 'everyday', 'minimal'],
      variants: {
        colors: ['Black', 'White'],
        colorImages: {
          Black: '/assets/aistudio/Front_1_c_2_43576a67.jpg',
          White: '/assets/aistudio/Front_1_c_1_bcdcf13d.jpg',
        },
      },
      digitalAssetUrl: null,
      digitalAssetName: null,
    },
    {
      id: 'mto-hoodie-04',
      slug: 'graffiti-statue-oversized-hoodie',
      name: 'Graffiti Statue Oversized Hoodie',
      category: 'Apparel',
      productType: 'physical' as ProductType,
      priceInr: 800,
      compareAtPriceInr: 1999,
      stock: 50,
      featured: 1,
      description:
        'Oversized hoodie with a front graffiti-statue print. Made to order. Ships in 5-7 business days. 400 GSM Cotton Poly Sandwich Fabric (90% Cotton, 10% Polyester).',
      specs: [
        { label: 'Fulfillment', value: 'Made to order · Ships in 5-7 business days' },
        {
          label: 'Fabric',
          value: '400 GSM Cotton Poly Sandwich Fabric (90% Cotton, 10% Polyester)',
        },
        { label: 'Sizes', value: 'S, M, L, XL, XXL' },
        { label: 'Colors', value: 'Black, White, Navy Blue, Off White' },
      ],
      images: ['/assets/aistudio/h2_638b169f.jpg'],
      tags: [
        'hoodie',
        'oversized',
        'graffiti',
        'statue',
        'streetwear',
        '400gsm',
        'fleece',
        'unisex',
        'made-to-order',
      ],
      variants: {
        sizes: ['S', 'M', 'L', 'XL', 'XXL'],
        colors: ['Black', 'White', 'Navy Blue', 'Off White'],
        colorImages: {
          Black: '/assets/aistudio/h2_638b169f.jpg',
          White: '/assets/aistudio/h1_cb065a42.jpg',
          'Navy Blue': '/assets/aistudio/h3_62701620.jpg',
          'Off White': '/assets/aistudio/h4_b918a37d.jpg',
        },
      },
      digitalAssetUrl: null,
      digitalAssetName: null,
    },
    {
      id: 'mto-phone-case-05',
      slug: 'art-print-phone-case',
      name: 'Art Print Phone Case',
      category: 'Accessories',
      productType: 'physical' as ProductType,
      priceInr: 300,
      compareAtPriceInr: 799,
      stock: 50,
      featured: 1,
      description: [
        'Designed for clarity, protection, and everyday reliability.',
        'Construction: A hybrid build combining flexible TPU sides with a durable PC back for enhanced shock absorption and long-term use.',
        'Protection: Features a detachable camera protector for added lens safety, along with a 2mm thick back to guard against impacts and drops.',
        'Finish & Quality: Fade-proof prints ensure lasting vibrancy, while the scratch-resistant surface keeps the case looking clean and polished.',
        'Perfect For: Daily protection without bulk, offering a sleek look with dependable durability.',
      ].join('\n'),
      specs: [
        { label: 'Fulfillment', value: 'Made to order · Ships in 5-7 business days' },
        { label: 'Construction', value: 'Hybrid flexible TPU sides + 2mm durable PC back' },
        { label: 'Camera Protection', value: 'Detachable camera protector' },
        { label: 'Finish', value: 'Fade-proof, scratch-resistant clear print' },
        {
          label: 'Designs',
          value: 'Red Dragon (Black), Dancers (Dark), Dancers (Light)',
        },
        {
          label: 'Returns',
          value:
            'Please double-check your phone model before ordering. We cannot accept returns for a wrong model selection.',
        },
      ],
      images: ['/assets/aistudio/c2_e289b3ef.jpg'],
      tags: [
        'phone case',
        'iphone',
        'case',
        'cover',
        'clear case',
        'accessories',
        'dragon',
        'dancers',
        'tpu',
        'made-to-order',
      ],
      variants: {
        colors: ['Red Dragon (Black)', 'Dancers (Dark)', 'Dancers (Light)'],
        colorImages: {
          'Red Dragon (Black)': '/assets/aistudio/c2_e289b3ef.jpg',
          'Dancers (Dark)': '/assets/aistudio/c3_651d04e6.jpg',
          'Dancers (Light)': '/assets/aistudio/c1_cfe1923b.jpg',
        },
        phoneModels: [
          'iPhone 13',
          'iPhone 13 Pro',
          'iPhone 13 Pro Max',
          'iPhone 14',
          'iPhone 14 Plus',
          'iPhone 14 Pro',
          'iPhone 14 Pro Max',
          'iPhone 15',
          'iPhone 15 Plus',
          'iPhone 15 Pro',
          'iPhone 15 Pro Max',
          'iPhone 16',
          'iPhone 16 Plus',
          'iPhone 16 Pro',
          'iPhone 16 Pro Max',
          'iPhone 17 Air',
          'iPhone 17 Pro',
          'iPhone 17 Pro Max',
        ],
      },
      digitalAssetUrl: null,
      digitalAssetName: null,
    },
  ];

  const insertProduct = db.prepare(`
    INSERT OR IGNORE INTO products (
      id, slug, name, category, product_type, price_inr, compare_at_price_inr,
      stock, featured, description, specs_json, images_json, tags_json, variants_json,
      digital_asset_url, digital_asset_name, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertOrder = db.prepare(`
    INSERT OR IGNORE INTO orders (
      id, order_number, customer_name, customer_email, customer_phone,
      shipping_address_json, items_json, subtotal_inr, shipping_inr, total_inr,
      payment_method, payment_status, razorpay_order_id, razorpay_payment_id,
      razorpay_signature, status, email_status, email_html, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    // Remove previous sample products and sample orders if present
    db.prepare(
      `DELETE FROM products WHERE id IN ('kva-lamp-01', 'kva-cer-02', 'kva-aud-03', 'kva-dig-04', 'kva-acc-05', 'kva-dig-06')`
    ).run();
    db.prepare(
      `DELETE FROM orders WHERE id IN ('ord-seed-1001', 'ord-seed-1002', 'ord-seed-1003')`
    ).run();

    for (const p of seedProducts) {
      insertProduct.run(
        p.id,
        p.slug,
        p.name,
        p.category,
        p.productType,
        p.priceInr,
        p.compareAtPriceInr,
        p.stock,
        p.featured,
        p.description,
        JSON.stringify(p.specs),
        JSON.stringify(p.images),
        JSON.stringify(p.tags ?? []),
        JSON.stringify(p.variants),
        p.digitalAssetUrl,
        p.digitalAssetName,
        now,
        now
      );
    }

    const seedOrders = [
      {
        id: 'ord-mto-2001',
        orderNumber: 'KV-2026-2001',
        customerName: 'Ananya Deshmukh',
        customerEmail: 'ananya.d@studioform.in',
        customerPhone: '+91 98201 44510',
        shippingAddress: {
          line1: '14 Pali Hill Chambers, Bandra West',
          city: 'Mumbai',
          state: 'Maharashtra',
          postalCode: '400050',
          country: 'India',
        },
        items: [
          {
            productId: 'mto-tote-03',
            name: 'Everyday Large Tote Bag',
            productType: 'physical',
            priceInr: 449,
            quantity: 2,
            selection: { color: 'Black' },
            image: '/assets/aistudio/Front_1_c_2_43576a67.jpg',
          },
        ],
        subtotalInr: 898,
        shippingInr: 199,
        totalInr: 1097,
        paymentMethod: 'Razorpay · UPI (Test)',
        status: 'delivered' as OrderStatus,
        createdAt: '2026-11-10T10:20:00.000Z',
      },
      {
        id: 'ord-mto-2002',
        orderNumber: 'KV-2026-2002',
        customerName: 'Rohan Kulkarni',
        customerEmail: 'rohan@kulkarnidesign.com',
        customerPhone: '+91 98450 22198',
        shippingAddress: {
          line1: '402 Indiranagar 100 Feet Rd',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560038',
          country: 'India',
        },
        items: [
          {
            productId: 'mto-raglan-01',
            name: 'Oversized Raglan Tee',
            productType: 'physical',
            priceInr: 799,
            quantity: 2,
            selection: { size: 'L', color: 'Black Charcoal Melange' },
            image: '/assets/aistudio/Front_1_c_11_cbe20f88.jpg',
          },
        ],
        subtotalInr: 1598,
        shippingInr: 199,
        totalInr: 1797,
        paymentMethod: 'Razorpay · Card (Test)',
        status: 'pending' as OrderStatus,
        createdAt: '2026-11-13T14:05:00.000Z',
      },
    ];

    for (const o of seedOrders) {
      insertOrder.run(
        o.id,
        o.orderNumber,
        o.customerName,
        o.customerEmail,
        o.customerPhone,
        o.shippingAddress ? JSON.stringify(o.shippingAddress) : null,
        JSON.stringify(o.items),
        o.subtotalInr,
        o.shippingInr,
        o.totalInr,
        o.paymentMethod,
        'paid',
        `order_seed_${o.orderNumber}`,
        `pay_seed_${o.orderNumber}`,
        'verified_seed_signature',
        o.status,
        'sent_preview',
        `<p>Order ${o.orderNumber} confirmed for ${o.customerName}. Total: ₹${o.totalInr}</p>`,
        o.createdAt,
        o.createdAt
      );
    }

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('catalog_made_to_order_v1', '1')"
    ).run();
  });

  tx();
}

const RAGLAN_ALLOWED_COLORS = [
  'Black Charcoal Melange',
  'Black/White',
  'Olive Green/Off White',
  'Coffee Brown/Off White',
] as const;

function syncRaglanColors(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'raglan_exact_colors_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const rows = db
    .prepare("SELECT id, variants_json FROM products WHERE id = 'mto-raglan-01' OR slug = 'oversized-raglan-tee'")
    .all() as Array<{ id: string; variants_json: string }>;

  const now = new Date().toISOString();
  const updateStmt = db.prepare('UPDATE products SET variants_json = ?, updated_at = ? WHERE id = ?');

  const tx = db.transaction(() => {
    for (const row of rows) {
      const parsed = safeJsonParse<ProductVariants>(row.variants_json, {});
      const allowedSet = new Set<string>(RAGLAN_ALLOWED_COLORS);
      const nextColorImages: Record<string, string> = {};
      if (parsed.colorImages && typeof parsed.colorImages === 'object') {
        for (const [color, url] of Object.entries(parsed.colorImages)) {
          if (allowedSet.has(color) && typeof url === 'string' && url.trim()) {
            nextColorImages[color] = url.trim();
          }
        }
      }
      const nextVariants: ProductVariants = {
        ...(parsed.sizes && parsed.sizes.length > 0 ? { sizes: parsed.sizes } : {}),
        colors: [...RAGLAN_ALLOWED_COLORS],
        ...(Object.keys(nextColorImages).length > 0 ? { colorImages: nextColorImages } : {}),
      };
      updateStmt.run(JSON.stringify(nextVariants), now, row.id);
    }

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('raglan_exact_colors_v1', '1')"
    ).run();
  });

  tx();
}

function syncRaglanPrice799(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'raglan_price_799_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE products SET price_inr = 799, updated_at = ? WHERE id = 'mto-raglan-01' OR slug = 'oversized-raglan-tee'"
    ).run(now);

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('raglan_price_799_v1', '1')"
    ).run();
  });

  tx();
}

function syncRaglanPrice649(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'raglan_price_649_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE products SET price_inr = 649, updated_at = ? WHERE id = 'mto-raglan-01' OR slug = 'oversized-raglan-tee'"
    ).run(now);

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('raglan_price_649_v1', '1')"
    ).run();
  });

  tx();
}

function syncRaglanPhotos(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'raglan_photos_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const rows = db
    .prepare("SELECT id, variants_json FROM products WHERE id = 'mto-raglan-01' OR slug = 'oversized-raglan-tee'")
    .all() as Array<{ id: string; variants_json: string }>;

  const now = new Date().toISOString();
  const updateStmt = db.prepare(
    'UPDATE products SET images_json = ?, variants_json = ?, updated_at = ? WHERE id = ?'
  );

  const raglanImages = ['/assets/aistudio/Front_1_c_11_cbe20f88.jpg'];
  const raglanColorImages: Record<string, string> = {
    'Black Charcoal Melange': '/assets/aistudio/Front_1_c_11_cbe20f88.jpg',
    'Black/White': '/assets/aistudio/Front_1_c_16_d32ee3ce.jpg',
    'Olive Green/Off White': '/assets/aistudio/Front_1_c_70_e680a034.jpg',
    'Coffee Brown/Off White': '/assets/aistudio/Front_1_c_72_21a7275b.jpg',
  };

  const tx = db.transaction(() => {
    for (const row of rows) {
      const parsed = safeJsonParse<ProductVariants>(row.variants_json, {});
      const nextVariants: ProductVariants = {
        ...parsed,
        colors: [...RAGLAN_ALLOWED_COLORS],
        colorImages: raglanColorImages,
      };
      updateStmt.run(JSON.stringify(raglanImages), JSON.stringify(nextVariants), now, row.id);
    }

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('raglan_photos_v1', '1')"
    ).run();
  });

  tx();
}

function syncRaglanPhotosV2(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'raglan_photos_v2'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const rows = db
    .prepare("SELECT id, variants_json FROM products WHERE id = 'mto-raglan-01' OR slug = 'oversized-raglan-tee'")
    .all() as Array<{ id: string; variants_json: string }>;

  const now = new Date().toISOString();
  const updateStmt = db.prepare(
    'UPDATE products SET images_json = ?, variants_json = ?, updated_at = ? WHERE id = ?'
  );

  const raglanImages = ['/assets/aistudio/Front_1_c_11_cbe20f88.jpg'];
  const raglanColorImages: Record<string, string> = {
    'Black Charcoal Melange': '/assets/aistudio/Front_1_c_11_cbe20f88.jpg',
    'Black/White': '/assets/aistudio/Front_1_c_16_d32ee3ce.jpg',
    'Olive Green/Off White': '/assets/aistudio/Front_1_c_70_e680a034.jpg',
    'Coffee Brown/Off White': '/assets/aistudio/Front_1_c_72_21a7275b.jpg',
  };

  const tx = db.transaction(() => {
    for (const row of rows) {
      const parsed = safeJsonParse<ProductVariants>(row.variants_json, {});
      const nextVariants: ProductVariants = {
        ...parsed,
        colors: [...RAGLAN_ALLOWED_COLORS],
        colorImages: raglanColorImages,
      };
      updateStmt.run(JSON.stringify(raglanImages), JSON.stringify(nextVariants), now, row.id);
    }

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('raglan_photos_v2', '1')"
    ).run();
  });

  tx();
}

function syncProductTags(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'product_tags_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const tagMap: Record<string, string[]> = {
    'mto-raglan-01': ['raglan', 'oversized', 'cotton', 'tshirt', 'tee', 'graphic', 'college', 'unisex', 'made-to-order'],
    'mto-tote-03': ['tote', 'bag', 'canvas', 'carryall', 'laptop', 'college', 'everyday', 'minimal'],
  };

  const now = new Date().toISOString();
  const updateStmt = db.prepare(
    'UPDATE products SET tags_json = ?, updated_at = ? WHERE id = ?'
  );

  const tx = db.transaction(() => {
    for (const [id, tags] of Object.entries(tagMap)) {
      updateStmt.run(JSON.stringify(tags), now, id);
    }

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('product_tags_v1', '1')"
    ).run();
  });

  tx();
}

function syncTotePhotos(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'tote_photos_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const rows = db
    .prepare("SELECT id, variants_json FROM products WHERE id = 'mto-tote-03' OR slug = 'everyday-large-tote-bag'")
    .all() as Array<{ id: string; variants_json: string }>;

  const now = new Date().toISOString();
  const updateStmt = db.prepare(
    'UPDATE products SET images_json = ?, variants_json = ?, updated_at = ? WHERE id = ?'
  );

  const toteImages = ['/assets/aistudio/Front_1_c_2_43576a67.jpg'];
  const toteColorImages: Record<string, string> = {
    Black: '/assets/aistudio/Front_1_c_2_43576a67.jpg',
    White: '/assets/aistudio/Front_1_c_1_bcdcf13d.jpg',
  };

  const tx = db.transaction(() => {
    for (const row of rows) {
      const parsed = safeJsonParse<ProductVariants>(row.variants_json, {});
      const nextVariants: ProductVariants = {
        ...parsed,
        colors: ['Black', 'White'],
        colorImages: toteColorImages,
      };
      updateStmt.run(JSON.stringify(toteImages), JSON.stringify(nextVariants), now, row.id);
    }

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('tote_photos_v1', '1')"
    ).run();
  });

  tx();
}

function removeAcidAndMug(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'remove_acid_and_mug_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const tx = db.transaction(() => {
    db.prepare(
      "DELETE FROM products WHERE id IN ('mto-acid-02', 'mto-mug-04') OR slug IN ('acid-wash-oversized-tee', 'black-coffee-mug-11-oz')"
    ).run();

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('remove_acid_and_mug_v1', '1')"
    ).run();
  });

  tx();
}

function removeFakeReviews(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'remove_fake_reviews_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM reviews').run();
    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('remove_fake_reviews_v1', '1')"
    ).run();
  });

  tx();
}

function syncToteSpecClean(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'tote_spec_clean_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const rows = db
    .prepare("SELECT id, specs_json FROM products WHERE id = 'mto-tote-03' OR slug = 'everyday-large-tote-bag'")
    .all() as Array<{ id: string; specs_json: string }>;

  const now = new Date().toISOString();
  const updateStmt = db.prepare('UPDATE products SET specs_json = ?, updated_at = ? WHERE id = ?');

  const tx = db.transaction(() => {
    for (const row of rows) {
      const specs = safeJsonParse<ProductSpec[]>(row.specs_json, []);
      const nextSpecs = specs.map((spec) =>
        spec.label === 'Material' && /heavyweight/i.test(spec.value)
          ? { ...spec, value: spec.value.replace(/heavyweight/gi, 'Heavy') }
          : spec
      );
      updateStmt.run(JSON.stringify(nextSpecs), now, row.id);
    }

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('tote_spec_clean_v1', '1')"
    ).run();
  });

  tx();
}

function syncGraffitiHoodieProduct(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'graffiti_hoodie_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const now = '2026-11-28T05:00:00.000Z';
  const specs: ProductSpec[] = [
    { label: 'Fulfillment', value: 'Made to order · Ships in 5-7 business days' },
    {
      label: 'Fabric',
      value: '400 GSM Cotton Poly Sandwich Fabric (90% Cotton, 10% Polyester)',
    },
    { label: 'Sizes', value: 'S, M, L, XL, XXL' },
    { label: 'Colors', value: 'Black, White, Navy Blue, Off White' },
  ];
  const images = ['/assets/aistudio/h2_638b169f.jpg'];
  const tags = [
    'hoodie',
    'oversized',
    'graffiti',
    'statue',
    'streetwear',
    '400gsm',
    'fleece',
    'unisex',
    'made-to-order',
  ];
  const variants: ProductVariants = {
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colors: ['Black', 'White', 'Navy Blue', 'Off White'],
    colorImages: {
      Black: '/assets/aistudio/h2_638b169f.jpg',
      White: '/assets/aistudio/h1_cb065a42.jpg',
      'Navy Blue': '/assets/aistudio/h3_62701620.jpg',
      'Off White': '/assets/aistudio/h4_b918a37d.jpg',
    },
  };

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT OR IGNORE INTO products (
        id, slug, name, category, product_type, price_inr, compare_at_price_inr,
        stock, featured, description, specs_json, images_json, tags_json, variants_json,
        digital_asset_url, digital_asset_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'mto-hoodie-04',
      'graffiti-statue-oversized-hoodie',
      'Graffiti Statue Oversized Hoodie',
      'Apparel',
      'physical',
      800,
      1999,
      50,
      1,
      'Oversized hoodie with a front graffiti-statue print. Made to order. Ships in 5-7 business days. 400 GSM Cotton Poly Sandwich Fabric (90% Cotton, 10% Polyester).',
      JSON.stringify(specs),
      JSON.stringify(images),
      JSON.stringify(tags),
      JSON.stringify(variants),
      null,
      null,
      now,
      now
    );

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('graffiti_hoodie_v1', '1')"
    ).run();
  });

  tx();
}

function syncHoodiePrice849(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'hoodie_price_849_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE products SET price_inr = 849, updated_at = ? WHERE id = 'mto-hoodie-04' OR slug = 'graffiti-statue-oversized-hoodie'"
    ).run(now);

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('hoodie_price_849_v1', '1')"
    ).run();
  });

  tx();
}

function syncRaglanPhotosV3(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'raglan_photos_v3'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const raglanImages = ['/assets/aistudio/Front_1_c_11_cbe20f88.jpg'];
  const raglanColorImages: Record<string, string> = {
    'Black Charcoal Melange': '/assets/aistudio/Front_1_c_11_cbe20f88.jpg',
    'Black/White': '/assets/aistudio/Front_1_c_16_d32ee3ce.jpg',
    'Olive Green/Off White': '/assets/aistudio/Front_1_c_70_e680a034.jpg',
    'Coffee Brown/Off White': '/assets/aistudio/Front_1_c_72_21a7275b.jpg',
  };

  const legacyImageReplacements: Record<string, string> = {
    '/assets/aistudio/Front_1_c_11_7de3d95c.jpg': '/assets/aistudio/Front_1_c_11_cbe20f88.jpg',
    '/assets/aistudio/Front_1_c_11_c955eeb3.jpg': '/assets/aistudio/Front_1_c_11_cbe20f88.jpg',
    '/assets/aistudio/Front_1_c_16_c9610f40.jpg': '/assets/aistudio/Front_1_c_16_d32ee3ce.jpg',
    '/assets/aistudio/Front_1_c_16_c90bdecd.jpg': '/assets/aistudio/Front_1_c_16_d32ee3ce.jpg',
    '/assets/aistudio/Front_1_c_70_99fb5389.jpg': '/assets/aistudio/Front_1_c_70_e680a034.jpg',
    '/assets/aistudio/Front_1_c_70_69e9b017.jpg': '/assets/aistudio/Front_1_c_70_e680a034.jpg',
    '/assets/aistudio/Front_1_c_72_42599474.jpg': '/assets/aistudio/Front_1_c_72_21a7275b.jpg',
    '/assets/aistudio/Front_1_c_72_57675a0d.jpg': '/assets/aistudio/Front_1_c_72_21a7275b.jpg',
  };

  const productRows = db
    .prepare("SELECT id, variants_json FROM products WHERE id = 'mto-raglan-01' OR slug = 'oversized-raglan-tee'")
    .all() as Array<{ id: string; variants_json: string }>;

  const orderRows = db
    .prepare('SELECT id, items_json FROM orders')
    .all() as Array<{ id: string; items_json: string }>;

  const now = new Date().toISOString();
  const updateProductStmt = db.prepare(
    'UPDATE products SET images_json = ?, variants_json = ?, updated_at = ? WHERE id = ?'
  );
  const updateOrderStmt = db.prepare(
    'UPDATE orders SET items_json = ?, updated_at = ? WHERE id = ?'
  );

  const tx = db.transaction(() => {
    for (const row of productRows) {
      const parsed = safeJsonParse<ProductVariants>(row.variants_json, {});
      const nextVariants: ProductVariants = {
        ...parsed,
        colors: [...RAGLAN_ALLOWED_COLORS],
        colorImages: raglanColorImages,
      };
      updateProductStmt.run(JSON.stringify(raglanImages), JSON.stringify(nextVariants), now, row.id);
    }

    for (const order of orderRows) {
      const items = safeJsonParse<OrderItemSnapshot[]>(order.items_json, []);
      let changed = false;
      const nextItems = items.map((item) => {
        if (
          item.productId === 'mto-raglan-01' ||
          (item.image && legacyImageReplacements[item.image])
        ) {
          const color = item.selection?.color;
          const mapped =
            (color && raglanColorImages[color]) ||
            (item.image && legacyImageReplacements[item.image]) ||
            '/assets/aistudio/Front_1_c_11_cbe20f88.jpg';
          if (mapped !== item.image) {
            changed = true;
            return { ...item, image: mapped };
          }
        }
        return item;
      });
      if (changed) {
        updateOrderStmt.run(JSON.stringify(nextItems), now, order.id);
      }
    }

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('raglan_photos_v3', '1')"
    ).run();
  });

  tx();
}

function syncApparelPrices800(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'apparel_prices_800_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE products SET price_inr = 800, updated_at = ? WHERE id IN ('mto-hoodie-04', 'mto-raglan-01') OR slug IN ('graffiti-statue-oversized-hoodie', 'oversized-raglan-tee')"
    ).run(now);

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('apparel_prices_800_v1', '1')"
    ).run();
  });

  tx();
}

function syncRaglanPrice600(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'raglan_price_600_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE products SET price_inr = 600, updated_at = ? WHERE id = 'mto-raglan-01' OR slug = 'oversized-raglan-tee'"
    ).run(now);

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('raglan_price_600_v1', '1')"
    ).run();
  });

  tx();
}

function syncArtPrintPhoneCaseProduct(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'art_print_phone_case_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const now = '2026-11-30T03:40:00.000Z';
  const description = [
    'Designed for clarity, protection, and everyday reliability.',
    'Construction: A hybrid build combining flexible TPU sides with a durable PC back for enhanced shock absorption and long-term use.',
    'Protection: Features a detachable camera protector for added lens safety, along with a 2mm thick back to guard against impacts and drops.',
    'Finish & Quality: Fade-proof prints ensure lasting vibrancy, while the scratch-resistant surface keeps the case looking clean and polished.',
    'Perfect For: Daily protection without bulk, offering a sleek look with dependable durability.',
  ].join('\n');

  const specs: ProductSpec[] = [
    { label: 'Fulfillment', value: 'Made to order · Ships in 5-7 business days' },
    { label: 'Construction', value: 'Hybrid flexible TPU sides + 2mm durable PC back' },
    { label: 'Camera Protection', value: 'Detachable camera protector' },
    { label: 'Finish', value: 'Fade-proof, scratch-resistant clear print' },
    {
      label: 'Designs',
      value: 'Red Dragon (Black), Dancers (Dark), Dancers (Light)',
    },
    {
      label: 'Returns',
      value:
        'Please double-check your phone model before ordering. We cannot accept returns for a wrong model selection.',
    },
  ];

  const images = ['/assets/aistudio/c2_e289b3ef.jpg'];
  const tags = [
    'phone case',
    'iphone',
    'case',
    'cover',
    'clear case',
    'accessories',
    'dragon',
    'dancers',
    'tpu',
    'made-to-order',
  ];

  const variants: ProductVariants = {
    colors: ['Red Dragon (Black)', 'Dancers (Dark)', 'Dancers (Light)'],
    colorImages: {
      'Red Dragon (Black)': '/assets/aistudio/c2_e289b3ef.jpg',
      'Dancers (Dark)': '/assets/aistudio/c3_651d04e6.jpg',
      'Dancers (Light)': '/assets/aistudio/c1_cfe1923b.jpg',
    },
    phoneModels: [
      'iPhone 13',
      'iPhone 13 Pro',
      'iPhone 13 Pro Max',
      'iPhone 14',
      'iPhone 14 Plus',
      'iPhone 14 Pro',
      'iPhone 14 Pro Max',
      'iPhone 15',
      'iPhone 15 Plus',
      'iPhone 15 Pro',
      'iPhone 15 Pro Max',
      'iPhone 16',
      'iPhone 16 Plus',
      'iPhone 16 Pro',
      'iPhone 16 Pro Max',
      'iPhone 17 Air',
      'iPhone 17 Pro',
      'iPhone 17 Pro Max',
    ],
  };

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT OR IGNORE INTO products (
        id, slug, name, category, product_type, price_inr, compare_at_price_inr,
        stock, featured, description, specs_json, images_json, tags_json, variants_json,
        digital_asset_url, digital_asset_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'mto-phone-case-05',
      'art-print-phone-case',
      'Art Print Phone Case',
      'Accessories',
      'physical',
      300,
      799,
      50,
      1,
      description,
      JSON.stringify(specs),
      JSON.stringify(images),
      JSON.stringify(tags),
      JSON.stringify(variants),
      null,
      null,
      now,
      now
    );

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('art_print_phone_case_v1', '1')"
    ).run();
  });

  tx();
}

function syncPhoneCasePrice300(): void {
  const migrated = db
    .prepare("SELECT value FROM store_meta WHERE key = 'phone_case_price_300_v1'")
    .get() as { value: string } | undefined;

  if (migrated?.value === '1') {
    return;
  }

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE products SET price_inr = 300, updated_at = ? WHERE id = 'mto-phone-case-05' OR slug = 'art-print-phone-case'"
    ).run(now);

    db.prepare(
      "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('phone_case_price_300_v1', '1')"
    ).run();
  });

  tx();
}

function runAllMigrations(): void {
  seedInitialData();
  syncRaglanColors();
  syncRaglanPrice799();
  syncRaglanPrice649();
  syncRaglanPhotos();
  syncRaglanPhotosV2();
  syncProductTags();
  syncTotePhotos();
  removeAcidAndMug();
  removeFakeReviews();
  syncToteSpecClean();
  syncGraffitiHoodieProduct();
  syncHoodiePrice849();
  syncRaglanPhotosV3();
  syncApparelPrices800();
  syncRaglanPrice600();
  syncArtPrintPhoneCaseProduct();
  syncPhoneCasePrice300();
}

function tryOpenAndSeedAtPath(dbPath: string): boolean {
  let candidate: Database.Database | null = null;
  try {
    const dir = path.dirname(dbPath);
    assertDirectoryWritable(dir);
    candidate = new Database(dbPath);
    createSchemaOnDb(candidate);
    db = candidate;
    DATA_DIR = dir;
    runAllMigrations();
    return true;
  } catch (err) {
    console.warn(`[db] Unable to initialize SQLite at ${dbPath}:`, err);
    if (candidate) {
      try {
        candidate.close();
      } catch {
        // ignore close errors
      }
    }
    return false;
  }
}

function initializeDatabaseWithFallback(): void {
  const tmpDbPath = path.join(os.tmpdir(), 'kova-store-data', 'store.db');
  const candidates: string[] = [];
  const customDbPath = process.env.DATABASE_PATH?.trim();
  if (customDbPath) {
    candidates.push(path.resolve(process.cwd(), customDbPath));
  }
  candidates.push(path.join(APP_ROOT, 'data', 'store.db'));
  candidates.push(tmpDbPath);

  const uniqueCandidates = Array.from(new Set(candidates));
  for (const candidatePath of uniqueCandidates) {
    if (tryOpenAndSeedAtPath(candidatePath)) {
      return;
    }
  }

  // Last-resort clean reset in os.tmpdir() in case a stale/corrupt temp DB file exists
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.unlinkSync(`${tmpDbPath}${suffix}`);
    } catch {
      // ignore missing file
    }
  }

  if (tryOpenAndSeedAtPath(tmpDbPath)) {
    return;
  }

  throw new Error('Failed to initialize SQLite database in any writable directory.');
}

initializeDatabaseWithFallback();

export { DATA_DIR, db };

const PRODUCT_SELECT_WITH_RATINGS = `
  SELECT p.*,
    COALESCE(AVG(r.rating), 0) AS avg_rating,
    COUNT(r.id) AS review_count,
    COALESCE(p.base_likes, 50) + COALESCE((SELECT COUNT(*) FROM product_likes pl WHERE pl.product_id = p.id), 0) AS like_count
  FROM products p
  LEFT JOIN reviews r ON r.product_id = p.id
`;

export function listProducts(): Product[] {
  const rows = db
    .prepare(`${PRODUCT_SELECT_WITH_RATINGS} GROUP BY p.id ORDER BY p.featured DESC, p.created_at DESC`)
    .all() as ProductRow[];
  return rows.map(mapProductRow);
}

export function getProductByIdOrSlug(idOrSlug: string): Product | null {
  const row = db
    .prepare(`${PRODUCT_SELECT_WITH_RATINGS} WHERE p.id = ? OR p.slug = ? GROUP BY p.id`)
    .get(idOrSlug, idOrSlug) as ProductRow | undefined;
  return row ? mapProductRow(row) : null;
}

export function listReviewsForProduct(productId: string): Review[] {
  const rows = db
    .prepare('SELECT * FROM reviews WHERE product_id = ? ORDER BY created_at DESC, id DESC')
    .all(productId) as ReviewRow[];
  return rows.map(mapReviewRow);
}

export function addReview(input: {
  productId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
}): Review {
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO reviews (product_id, author_name, rating, title, comment, verified_purchase, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    )
    .run(
      input.productId,
      input.authorName.trim(),
      Math.max(1, Math.min(5, Math.round(input.rating))),
      input.title.trim(),
      input.comment.trim(),
      now
    );

  const row = db.prepare('SELECT * FROM reviews WHERE id = ?').get(result.lastInsertRowid) as ReviewRow;
  return mapReviewRow(row);
}

export function getProductRatingSummary(
  productId: string,
  visitorId?: string
): { averageRating: number; ratingCount: number; userRating: number } {
  const stats = db
    .prepare(
      `SELECT COALESCE(AVG(rating), 0) AS avg_rating, COUNT(*) AS total_count
       FROM (
         SELECT rating FROM product_ratings WHERE product_id = ?
         UNION ALL
         SELECT rating FROM reviews WHERE product_id = ?
       )`
    )
    .get(productId, productId) as { avg_rating: number | null; total_count: number };

  let userRating = 0;
  if (visitorId && visitorId.trim().length > 0) {
    const userRow = db
      .prepare('SELECT rating FROM product_ratings WHERE product_id = ? AND visitor_id = ?')
      .get(productId, visitorId.trim()) as { rating: number } | undefined;
    if (userRow) {
      userRating = userRow.rating;
    }
  }

  const ratingCount = stats?.total_count ?? 0;
  const averageRating =
    ratingCount > 0 && stats?.avg_rating ? Number(Number(stats.avg_rating).toFixed(1)) : 0;

  return {
    averageRating,
    ratingCount,
    userRating,
  };
}

export function upsertProductRating(input: {
  productId: string;
  visitorId: string;
  rating: number;
}): { averageRating: number; ratingCount: number; userRating: number } {
  const visitorId = input.visitorId.trim();
  const normalizedRating = Math.max(0, Math.min(5, Math.round(input.rating)));

  if (normalizedRating === 0) {
    db.prepare('DELETE FROM product_ratings WHERE product_id = ? AND visitor_id = ?').run(
      input.productId,
      visitorId
    );
  } else {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO product_ratings (product_id, visitor_id, rating, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(product_id, visitor_id) DO UPDATE SET
         rating = excluded.rating,
         updated_at = excluded.updated_at`
    ).run(input.productId, visitorId, normalizedRating, now);
  }

  return getProductRatingSummary(input.productId, visitorId);
}

export function getLikedProductIdsForVisitor(visitorId?: string): string[] {
  const clean = visitorId?.trim();
  if (!clean) return [];
  const rows = db
    .prepare('SELECT product_id FROM product_likes WHERE visitor_id = ?')
    .all(clean) as Array<{ product_id: string }>;
  return rows.map((row) => row.product_id);
}

export function isProductLikedByVisitor(productId: string, visitorId?: string): boolean {
  const clean = visitorId?.trim();
  if (!clean) return false;
  const row = db
    .prepare('SELECT 1 FROM product_likes WHERE product_id = ? AND visitor_id = ?')
    .get(productId, clean);
  return Boolean(row);
}

export function toggleProductLike(input: {
  productId: string;
  visitorId: string;
  liked: boolean;
}): { productId: string; likeCount: number; liked: boolean } {
  const visitorId = input.visitorId.trim();
  const now = new Date().toISOString();

  if (input.liked) {
    db.prepare(
      `INSERT OR IGNORE INTO product_likes (product_id, visitor_id, created_at)
       VALUES (?, ?, ?)`
    ).run(input.productId, visitorId, now);
  } else {
    db.prepare('DELETE FROM product_likes WHERE product_id = ? AND visitor_id = ?').run(
      input.productId,
      visitorId
    );
  }

  const updated = getProductByIdOrSlug(input.productId);
  return {
    productId: input.productId,
    likeCount: updated?.likeCount ?? 50,
    liked: input.liked,
  };
}

export interface UpsertProductPayload {
  name: string;
  category: string;
  productType: ProductType;
  priceInr: number;
  compareAtPriceInr: number | null;
  stock: number;
  featured: boolean;
  description: string;
  specs: ProductSpec[];
  images: string[];
  tags?: string[];
  variants: ProductVariants;
  digitalAssetUrl: string | null;
  digitalAssetName: string | null;
}

export function createProduct(payload: UpsertProductPayload): Product {
  const id = `kva-${crypto.randomBytes(4).toString('hex')}`;
  const baseSlug = slugify(payload.name) || id;
  const existingSlug = db.prepare('SELECT id FROM products WHERE slug = ?').get(baseSlug);
  const slug = existingSlug ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}` : baseSlug;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO products (
      id, slug, name, category, product_type, price_inr, compare_at_price_inr,
      stock, featured, base_likes, description, specs_json, images_json, tags_json, variants_json,
      digital_asset_url, digital_asset_name, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 50, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    slug,
    payload.name.trim(),
    payload.category.trim(),
    payload.productType,
    Math.round(payload.priceInr),
    payload.compareAtPriceInr ? Math.round(payload.compareAtPriceInr) : null,
    Math.max(0, Math.round(payload.stock)),
    payload.featured ? 1 : 0,
    payload.description.trim(),
    JSON.stringify(payload.specs ?? []),
    JSON.stringify(payload.images),
    JSON.stringify(payload.tags ?? []),
    JSON.stringify(payload.variants ?? {}),
    payload.digitalAssetUrl,
    payload.digitalAssetName,
    now,
    now
  );

  return getProductByIdOrSlug(id)!;
}

export function updateProduct(id: string, payload: UpsertProductPayload): Product | null {
  const existing = getProductByIdOrSlug(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE products SET
      name = ?, category = ?, product_type = ?, price_inr = ?, compare_at_price_inr = ?,
      stock = ?, featured = ?, description = ?, specs_json = ?, images_json = ?,
      tags_json = ?, variants_json = ?, digital_asset_url = ?, digital_asset_name = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    payload.name.trim(),
    payload.category.trim(),
    payload.productType,
    Math.round(payload.priceInr),
    payload.compareAtPriceInr ? Math.round(payload.compareAtPriceInr) : null,
    Math.max(0, Math.round(payload.stock)),
    payload.featured ? 1 : 0,
    payload.description.trim(),
    JSON.stringify(payload.specs ?? []),
    JSON.stringify(payload.images),
    JSON.stringify(payload.tags ?? []),
    JSON.stringify(payload.variants ?? {}),
    payload.digitalAssetUrl,
    payload.digitalAssetName,
    now,
    id
  );

  return getProductByIdOrSlug(id);
}

export function deleteProduct(id: string): boolean {
  const result = db.prepare('DELETE FROM products WHERE id = ?').run(id);
  return result.changes > 0;
}

export function createOrderRecord(input: {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: ShippingAddress | null;
  items: OrderItemSnapshot[];
  subtotalInr: number;
  shippingInr: number;
  totalInr: number;
  paymentMethod: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  emailStatus: string;
  emailHtml: string;
}): Order {
  const id = `ord-${crypto.randomBytes(6).toString('hex')}`;
  const orderCount = (db.prepare('SELECT COUNT(*) as count FROM orders').get() as { count: number }).count;
  const orderNumber = `KV-2026-${1001 + orderCount}`;
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    // Decrement physical stock safely
    const decrementStock = db.prepare(
      `UPDATE products SET stock = MAX(0, stock - ?), updated_at = ? WHERE id = ? AND product_type = 'physical'`
    );
    for (const item of input.items) {
      if (item.productType === 'physical') {
        decrementStock.run(item.quantity, now, item.productId);
      }
    }

    db.prepare(
      `INSERT INTO orders (
        id, order_number, customer_name, customer_email, customer_phone,
        shipping_address_json, items_json, subtotal_inr, shipping_inr, total_inr,
        payment_method, payment_status, razorpay_order_id, razorpay_payment_id,
        razorpay_signature, status, email_status, email_html, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, 'pending', ?, ?, ?, ?)`
    ).run(
      id,
      orderNumber,
      input.customerName,
      input.customerEmail,
      input.customerPhone,
      input.shippingAddress ? JSON.stringify(input.shippingAddress) : null,
      JSON.stringify(input.items),
      input.subtotalInr,
      input.shippingInr,
      input.totalInr,
      input.paymentMethod,
      input.razorpayOrderId,
      input.razorpayPaymentId,
      input.razorpaySignature,
      input.emailStatus,
      input.emailHtml,
      now,
      now
    );
  });

  tx();
  return getOrderByNumber(orderNumber)!;
}

export function getOrderByNumber(orderNumber: string): Order | null {
  const normalized = orderNumber.trim();
  if (!normalized) return null;
  const row = db
    .prepare('SELECT * FROM orders WHERE UPPER(order_number) = UPPER(?) OR id = ?')
    .get(normalized, normalized) as OrderRow | undefined;
  return row ? mapOrderRow(row) : null;
}

export function listOrders(): Order[] {
  const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all() as OrderRow[];
  return rows.map(mapOrderRow);
}

export function updateOrderStatus(id: string, status: OrderStatus): Order | null {
  const now = new Date().toISOString();
  const res = db
    .prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ? OR order_number = ?')
    .run(status, now, id, id);
  if (res.changes === 0) return null;
  return getOrderByNumber(id);
}

export function updateOrderEmail(orderNumber: string, emailStatus: string, emailHtml: string): void {
  db.prepare('UPDATE orders SET email_status = ?, email_html = ? WHERE order_number = ?').run(
    emailStatus,
    emailHtml,
    orderNumber
  );
}

export function getAdminDashboardStats(): AdminDashboardStats {
  const orders = listOrders();
  const products = listProducts();

  let totalSalesInr = 0;
  let pendingOrders = 0;
  const productTotals = new Map<string, TopProductStat>();

  const productCategoryMap = new Map<string, string>();
  for (const p of products) {
    productCategoryMap.set(p.id, p.category);
  }

  for (const order of orders) {
    totalSalesInr += order.totalInr;
    if (order.status === 'pending') {
      pendingOrders += 1;
    }

    for (const item of order.items) {
      const existing = productTotals.get(item.productId);
      if (existing) {
        existing.unitsSold += item.quantity;
        existing.revenueInr += item.priceInr * item.quantity;
      } else {
        productTotals.set(item.productId, {
          productId: item.productId,
          name: item.name,
          category: productCategoryMap.get(item.productId) ?? 'Catalog',
          productType: item.productType,
          unitsSold: item.quantity,
          revenueInr: item.priceInr * item.quantity,
        });
      }
    }
  }

  const topProducts = Array.from(productTotals.values())
    .sort((a, b) => b.revenueInr - a.revenueInr)
    .slice(0, 6);

  return {
    totalSalesInr,
    totalOrders: orders.length,
    averageOrderValueInr: orders.length > 0 ? Math.round(totalSalesInr / orders.length) : 0,
    totalProducts: products.length,
    pendingOrders,
    topProducts,
  };
}

export function addNewsletterSubscriber(email: string): {
  email: string;
  alreadySubscribed: boolean;
} {
  const normalized = email.trim().toLowerCase();
  const now = new Date().toISOString();
  const res = db
    .prepare('INSERT OR IGNORE INTO newsletter_subscribers (email, created_at) VALUES (?, ?)')
    .run(normalized, now);
  return {
    email: normalized,
    alreadySubscribed: res.changes === 0,
  };
}
