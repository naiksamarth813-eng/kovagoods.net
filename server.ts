import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import {
  DATA_DIR,
  db,
  addNewsletterSubscriber,
  addReview,
  createOrderRecord,
  createProduct,
  deleteProduct,
  getAdminDashboardStats,
  getLikedProductIdsForVisitor,
  getOrderByNumber,
  getProductByIdOrSlug,
  getProductRatingSummary,
  isProductLikedByVisitor,
  listOrders,
  listProducts,
  listReviewsForProduct,
  toggleProductLike,
  updateOrderEmail,
  updateOrderStatus,
  updateProduct,
  upsertProductRating,
} from './server/db.ts';
import {
  clearAdminSessionCookie,
  isAdminAuthConfigured,
  isAdminRequest,
  requireAdminAuth,
  setAdminSessionCookie,
  verifyAdminPassword,
} from './server/auth.ts';
import {
  createRazorpayOrder,
  getRazorpayConfig,
  signTestRazorpayPayment,
  verifyRazorpaySignature,
} from './server/razorpay.ts';
import { buildOrderConfirmationEmailHtml, dispatchOrderEmail } from './server/email.ts';
import { fetchOrderMapsTrackingInsights } from './server/tracking.ts';
import {
  hasExplicitPortFlag,
  resolveExistingDistDir,
  resolveServerPort,
  resolveWritableDir,
  shouldServeStaticDist,
} from './server/runtime.ts';
import type {
  CartSelection,
  OrderItemSnapshot,
  OrderStatus,
  ProductSpec,
  ProductType,
  ProductVariants,
  ShippingAddress,
} from './src/types/store.ts';

const APP_ROOT = import.meta.dirname || process.cwd();
const EXPLICIT_PORT_FLAG = hasExplicitPortFlag(process.argv.slice(2));
const PORT = resolveServerPort(process.env.PORT, process.argv.slice(2), {
  defaultAppPort: process.env.DEFAULT_APP_PORT,
  nginxPort: process.env.NGINX_PORT,
});
const FREE_SHIPPING_THRESHOLD_INR = 3000;
const STANDARD_SHIPPING_INR = 199;

interface RawCartLine {
  productId: string;
  quantity: number;
  selection?: CartSelection;
}

function buildAuthoritativeOrderItems(rawItems: RawCartLine[]): {
  items: OrderItemSnapshot[];
  subtotalInr: number;
  shippingInr: number;
  totalInr: number;
  hasPhysicalItems: boolean;
} {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error('Your cart is empty.');
  }

  const items: OrderItemSnapshot[] = [];
  let subtotalInr = 0;
  let hasPhysicalItems = false;

  for (const line of rawItems) {
    const product = getProductByIdOrSlug(String(line.productId || ''));
    if (!product) {
      throw new Error('One or more items in your cart are no longer available.');
    }
    const qty = Math.max(1, Math.floor(Number(line.quantity) || 1));
    if (product.productType === 'physical') {
      hasPhysicalItems = true;
      if (product.stock < qty) {
        throw new Error(`Insufficient stock for "${product.name}" (${product.stock} left).`);
      }
    } else if (product.stock <= 0) {
      throw new Error(`Digital license for "${product.name}" is currently unavailable.`);
    }

    subtotalInr += product.priceInr * qty;
    let selectedColor = line.selection?.color?.trim() || undefined;
    if (selectedColor && product.variants?.colors && product.variants.colors.length > 0) {
      const matchedColor = product.variants.colors.find(
        (c) => c.trim().toLowerCase() === selectedColor!.toLowerCase()
      );
      if (!matchedColor) {
        throw new Error(`Color "${selectedColor}" is no longer available for "${product.name}".`);
      }
      selectedColor = matchedColor;
    }
    let selectedPhoneModel = line.selection?.phoneModel?.trim() || undefined;
    if (product.variants?.phoneModels && product.variants.phoneModels.length > 0) {
      if (!selectedPhoneModel) {
        throw new Error(`Please select a phone model for "${product.name}".`);
      }
      const matchedModel = product.variants.phoneModels.find(
        (m) => m.trim().toLowerCase() === selectedPhoneModel!.toLowerCase()
      );
      if (!matchedModel) {
        throw new Error(
          `Phone model "${selectedPhoneModel}" is not available for "${product.name}".`
        );
      }
      selectedPhoneModel = matchedModel;
    }

    const colorImage =
      selectedColor && product.variants?.colorImages
        ? product.variants.colorImages[selectedColor]?.trim() ||
          Object.entries(product.variants.colorImages).find(
            ([k, v]) => k.trim().toLowerCase() === selectedColor!.toLowerCase() && v?.trim()
          )?.[1]?.trim()
        : undefined;
    items.push({
      productId: product.id,
      name: product.name,
      productType: product.productType,
      priceInr: product.priceInr,
      quantity: qty,
      selection: {
        size: line.selection?.size,
        color: selectedColor,
        phoneModel: selectedPhoneModel,
      },
      image: colorImage || product.images[0] || '',
      digitalAssetUrl: product.digitalAssetUrl,
      digitalAssetName: product.digitalAssetName,
    });
  }

  const shippingInr =
    hasPhysicalItems && subtotalInr < FREE_SHIPPING_THRESHOLD_INR ? STANDARD_SHIPPING_INR : 0;

  return {
    items,
    subtotalInr,
    shippingInr,
    totalInr: subtotalInr + shippingInr,
    hasPhysicalItems,
  };
}

const UPLOADS_DIR = resolveWritableDir(
  [
    path.join(DATA_DIR, 'uploads'),
    path.join(os.tmpdir(), 'kova-store-data', 'uploads'),
  ],
  '.kva-upload-probe'
);

function sanitizeProductVariants(raw: unknown): ProductVariants {
  const input = (raw && typeof raw === 'object' ? raw : {}) as ProductVariants;
  const sizes = Array.isArray(input.sizes)
    ? input.sizes.map((s) => String(s).trim()).filter(Boolean)
    : undefined;
  const colors = Array.isArray(input.colors)
    ? input.colors.map((c) => String(c).trim()).filter(Boolean)
    : undefined;
  const phoneModels = Array.isArray(input.phoneModels)
    ? input.phoneModels.map((m) => String(m).trim()).filter(Boolean)
    : undefined;

  let colorImages: Record<string, string> | undefined;
  if (input.colorImages && typeof input.colorImages === 'object') {
    const cleaned: Record<string, string> = {};
    for (const [color, url] of Object.entries(input.colorImages)) {
      const cleanColor = color.trim();
      const cleanUrl = typeof url === 'string' ? url.trim() : '';
      if (cleanColor && cleanUrl) {
        cleaned[cleanColor] = cleanUrl;
      }
    }
    if (Object.keys(cleaned).length > 0) {
      colorImages = cleaned;
    }
  }

  return {
    ...(sizes && sizes.length > 0 ? { sizes } : {}),
    ...(colors && colors.length > 0 ? { colors } : {}),
    ...(colorImages ? { colorImages } : {}),
    ...(phoneModels && phoneModels.length > 0 ? { phoneModels } : {}),
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '12mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Health
  app.get('/api/health', (_req, res) => {
    try {
      db.prepare('SELECT 1').get();
      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  // Newsletter signup
  app.post('/api/newsletter', (req, res) => {
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!rawEmail || !emailRegex.test(rawEmail) || rawEmail.length > 160) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const result = addNewsletterSubscriber(rawEmail);
    res.status(result.alreadySubscribed ? 200 : 201).json({
      ok: true,
      email: result.email,
      alreadySubscribed: result.alreadySubscribed,
    });
  });

  // Public Catalog & Reviews
  app.get('/api/products', (req, res) => {
    const products = listProducts();
    const visitorId = typeof req.query.visitorId === 'string' ? req.query.visitorId : undefined;
    const likedProductIds = getLikedProductIdsForVisitor(visitorId);
    res.json({ products, likedProductIds });
  });

  app.get('/api/products/:id', (req, res) => {
    const product = getProductByIdOrSlug(req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const reviews = listReviewsForProduct(product.id);
    const visitorId = typeof req.query.visitorId === 'string' ? req.query.visitorId : undefined;
    const liked = isProductLikedByVisitor(product.id, visitorId);
    res.json({ product, reviews, liked });
  });

  app.post('/api/products/:id/reviews', (req, res) => {
    const product = getProductByIdOrSlug(req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const authorName = String(req.body?.authorName || '').trim();
    const title = String(req.body?.title || '').trim();
    const comment = String(req.body?.comment || '').trim();
    const rating = Number(req.body?.rating);

    if (authorName.length < 2 || title.length < 2 || comment.length < 5) {
      res.status(400).json({ error: 'Please complete your name, review headline, and comment.' });
      return;
    }
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating must be between 1 and 5.' });
      return;
    }

    const review = addReview({
      productId: product.id,
      authorName,
      rating,
      title,
      comment,
    });

    const updatedProduct = getProductByIdOrSlug(product.id)!;
    const reviews = listReviewsForProduct(product.id);
    res.status(201).json({ review, product: updatedProduct, reviews });
  });

  app.get('/api/products/:id/rating', (req, res) => {
    const product = getProductByIdOrSlug(req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const visitorId = typeof req.query.visitorId === 'string' ? req.query.visitorId : undefined;
    res.json(getProductRatingSummary(product.id, visitorId));
  });

  app.put('/api/products/:id/rating', (req, res) => {
    const product = getProductByIdOrSlug(req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const visitorId = String(req.body?.visitorId || '').trim();
    const rating = Number(req.body?.rating);

    if (!visitorId || visitorId.length < 4 || visitorId.length > 128) {
      res.status(400).json({ error: 'Valid visitor identifier is required.' });
      return;
    }
    if (!Number.isInteger(rating) || rating < 0 || rating > 5) {
      res.status(400).json({ error: 'Rating must be an integer between 0 and 5.' });
      return;
    }

    const summary = upsertProductRating({
      productId: product.id,
      visitorId,
      rating,
    });
    res.json(summary);
  });

  app.put('/api/products/:id/like', (req, res) => {
    const product = getProductByIdOrSlug(req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const visitorId = String(req.body?.visitorId || '').trim();
    const liked = req.body?.liked;

    if (!visitorId || visitorId.length < 4 || visitorId.length > 128) {
      res.status(400).json({ error: 'Valid visitor identifier is required.' });
      return;
    }
    if (typeof liked !== 'boolean') {
      res.status(400).json({ error: 'Liked state must be a boolean.' });
      return;
    }

    const summary = toggleProductLike({
      productId: product.id,
      visitorId,
      liked,
    });
    res.json(summary);
  });

  // Razorpay Payments (Test Mode & Live Keys)
  app.post('/api/payments/razorpay/create-order', async (req, res) => {
    try {
      const rawItems = (req.body?.items ?? []) as RawCartLine[];
      const computed = buildAuthoritativeOrderItems(rawItems);
      const receipt = `rcpt_${Date.now()}`;
      const rzpOrder = await createRazorpayOrder(computed.totalInr, receipt);

      res.json({
        ...rzpOrder,
        subtotalInr: computed.subtotalInr,
        shippingInr: computed.shippingInr,
        totalInr: computed.totalInr,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to initiate Razorpay order.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/payments/razorpay/simulator-sign', (req, res) => {
    const config = getRazorpayConfig();
    if (config.mode !== 'simulator') {
      res.status(403).json({ error: 'Simulator endpoint disabled when live Razorpay keys are configured.' });
      return;
    }

    const razorpayOrderId = String(req.body?.razorpayOrderId || '').trim();
    if (!razorpayOrderId) {
      res.status(400).json({ error: 'Missing razorpayOrderId.' });
      return;
    }

    const razorpayPaymentId = `pay_test_${crypto.randomBytes(6).toString('hex')}`;
    const razorpaySignature = signTestRazorpayPayment(razorpayOrderId, razorpayPaymentId);

    res.json({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });
  });

  app.post('/api/payments/razorpay/verify', async (req, res) => {
    try {
      const razorpayOrderId = String(req.body?.razorpayOrderId || '').trim();
      const razorpayPaymentId = String(req.body?.razorpayPaymentId || '').trim();
      const razorpaySignature = String(req.body?.razorpaySignature || '').trim();
      const paymentMethod = String(req.body?.paymentMethod || 'Razorpay Test').trim();

      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        res.status(400).json({ error: 'Incomplete Razorpay verification payload.' });
        return;
      }

      if (!verifyRazorpaySignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
        res.status(400).json({ error: 'Invalid payment signature verification.' });
        return;
      }

      const customerName = String(req.body?.customerName || '').trim();
      const customerEmail = String(req.body?.customerEmail || '').trim();
      const customerPhone = String(req.body?.customerPhone || '').trim();
      const rawItems = (req.body?.items ?? []) as RawCartLine[];
      const shippingAddress = (req.body?.shippingAddress ?? null) as ShippingAddress | null;

      if (!customerName || !customerEmail || !customerPhone) {
        res.status(400).json({ error: 'Customer contact details are required.' });
        return;
      }

      const computed = buildAuthoritativeOrderItems(rawItems);
      if (computed.hasPhysicalItems) {
        if (
          !shippingAddress ||
          !shippingAddress.line1?.trim() ||
          !shippingAddress.city?.trim() ||
          !shippingAddress.postalCode?.trim()
        ) {
          res.status(400).json({ error: 'Shipping address is required for physical items.' });
          return;
        }
      }

      const order = createOrderRecord({
        customerName,
        customerEmail,
        customerPhone,
        shippingAddress: computed.hasPhysicalItems ? shippingAddress : null,
        items: computed.items,
        subtotalInr: computed.subtotalInr,
        shippingInr: computed.shippingInr,
        totalInr: computed.totalInr,
        paymentMethod,
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        emailStatus: 'pending',
        emailHtml: '',
      });

      const emailHtml = buildOrderConfirmationEmailHtml({
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        shippingAddress: order.shippingAddress,
        items: order.items,
        subtotalInr: order.subtotalInr,
        shippingInr: order.shippingInr,
        totalInr: order.totalInr,
        paymentMethod: order.paymentMethod,
        razorpayPaymentId: order.razorpayPaymentId,
      });

      const emailStatus = await dispatchOrderEmail({
        to: order.customerEmail,
        orderNumber: order.orderNumber,
        html: emailHtml,
      });

      updateOrderEmail(order.orderNumber, emailStatus, emailHtml);
      const finalizedOrder = getOrderByNumber(order.orderNumber)!;

      res.status(201).json({ order: finalizedOrder });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Order verification failed.';
      res.status(400).json({ error: message });
    }
  });

  // Public Order Receipt & Digital Downloads
  app.get('/api/orders/:orderNumber', (req, res) => {
    const order = getOrderByNumber(req.params.orderNumber);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order });
  });

  app.post('/api/orders/:orderNumber/tracking-insights', async (req, res) => {
    const order = getOrderByNumber(req.params.orderNumber);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!order.shippingAddress) {
      res.status(400).json({
        error: 'Digital-only orders are delivered electronically and do not use parcel route tracking.',
      });
      return;
    }

    let userLocation: { latitude: number; longitude: number } | undefined;
    const rawLat = req.body?.userLat;
    const rawLng = req.body?.userLng;
    if (rawLat !== undefined || rawLng !== undefined) {
      const latitude = Number(rawLat);
      const longitude = Number(rawLng);
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        res.status(400).json({ error: 'Invalid location coordinates provided.' });
        return;
      }
      userLocation = { latitude, longitude };
    }

    try {
      const insights = await fetchOrderMapsTrackingInsights(order, userLocation);
      res.json({ insights });
    } catch (error) {
      const errWithStatus = error as Error & { statusCode?: number; status?: number };
      let statusCode =
        typeof errWithStatus?.statusCode === 'number'
          ? errWithStatus.statusCode
          : typeof errWithStatus?.status === 'number' && errWithStatus.status >= 400
          ? errWithStatus.status
          : 502;
      let message =
        error instanceof Error && error.message
          ? error.message
          : 'Unable to retrieve Google Maps route insights right now.';

      if (message.trim().startsWith('{')) {
        try {
          const parsed = JSON.parse(message) as {
            error?: { code?: number; message?: string; status?: string };
          };
          if (typeof parsed?.error?.code === 'number') {
            statusCode = parsed.error.code;
          }
          if (parsed?.error?.status === 'RESOURCE_EXHAUSTED' || statusCode === 429) {
            message =
              'Live Google Maps route insights temporarily reached the API rate/quota limit. Please check your API key quota in Settings > Secrets or try again shortly.';
          } else if (parsed?.error?.message) {
            message = parsed.error.message;
          }
        } catch {
          // Keep original message if not valid JSON
        }
      }

      res.status(statusCode).json({ error: message });
    }
  });

  app.get('/api/downloads/:slug', (req, res) => {
    const product = getProductByIdOrSlug(req.params.slug);
    const filename = product?.digitalAssetName || `${req.params.slug}-license.txt`;
    const content = [
      `KOVA STORE — DIGITAL PRODUCT DELIVERY`,
      `====================================`,
      `Product: ${product?.name ?? req.params.slug}`,
      `Category: ${product?.category ?? 'Digital Craft'}`,
      `License Key: KOVA-${crypto.randomBytes(4).toString('hex').toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      `Issued At: ${new Date().toISOString()}`,
      ``,
      `Thank you for purchasing from KOVA Store.`,
      `This file confirms your commercial & personal digital asset license.`,
    ].join('\n');

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(content);
  });

  // Admin Auth
  app.get('/api/admin/me', (req, res) => {
    res.json({
      authenticated: isAdminRequest(req),
      configured: isAdminAuthConfigured(),
    });
  });

  app.post('/api/admin/login', (req, res) => {
    if (!isAdminAuthConfigured()) {
      res.status(503).json({
        error: 'Admin login is disabled until ADMIN_PASSWORD and SESSION_SECRET are configured.',
      });
      return;
    }

    const password = String(req.body?.password || '');
    if (!password || !verifyAdminPassword(password)) {
      res.status(401).json({ error: 'Incorrect administrator password.' });
      return;
    }
    setAdminSessionCookie(req, res);
    res.json({ authenticated: true });
  });

  app.post('/api/admin/logout', (req, res) => {
    clearAdminSessionCookie(req, res);
    res.json({ authenticated: false });
  });

  // Require valid SESSION_SECRET-signed session for all remaining /api/admin/* routes
  app.use('/api/admin', requireAdminAuth);

  // Protected Admin Endpoints
  app.get('/api/admin/dashboard', requireAdminAuth, (_req, res) => {
    const stats = getAdminDashboardStats();
    const orders = listOrders();
    const products = listProducts();
    res.json({ stats, orders, products });
  });

  app.post('/api/admin/upload-image', requireAdminAuth, (req, res) => {
    try {
      const dataUrl = String(req.body?.dataUrl || '').trim();
      const match = /^data:image\/(png|jpeg|jpg|webp|gif|avif|bmp|svg\+xml);base64,([A-Za-z0-9+/=]+)$/i.exec(
        dataUrl
      );
      if (!match) {
        res.status(400).json({
          error: 'Invalid image file. Upload a PNG, JPG, WEBP, GIF, AVIF, BMP, or SVG image.',
        });
        return;
      }

      const rawMimeSubtype = match[1].toLowerCase();
      const ext =
        rawMimeSubtype === 'jpeg'
          ? 'jpg'
          : rawMimeSubtype === 'svg+xml'
          ? 'svg'
          : rawMimeSubtype;
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.byteLength === 0 || buffer.byteLength > 8 * 1024 * 1024) {
        res.status(400).json({ error: 'Image must be smaller than 8 MB.' });
        return;
      }

      const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, filename), buffer);

      res.status(201).json({ url: `/uploads/${filename}` });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to upload image.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/admin/products', requireAdminAuth, (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const category = String(req.body?.category || '').trim();
      const productType = (req.body?.productType === 'digital' ? 'digital' : 'physical') as ProductType;
      const priceInr = Number(req.body?.priceInr);
      const compareAtPriceInr = req.body?.compareAtPriceInr ? Number(req.body.compareAtPriceInr) : null;
      const stock = Number(req.body?.stock ?? 0);
      const featured = Boolean(req.body?.featured);
      const description = String(req.body?.description || '').trim();
      const images = Array.isArray(req.body?.images)
        ? (req.body.images as string[]).map((s) => s.trim()).filter(Boolean)
        : [];
      const tags = Array.isArray(req.body?.tags)
        ? Array.from(new Set((req.body.tags as unknown[]).map((s) => String(s).trim().toLowerCase()).filter(Boolean)))
        : [];
      const specs = Array.isArray(req.body?.specs) ? (req.body.specs as ProductSpec[]) : [];
      const variants = sanitizeProductVariants(req.body?.variants);
      const digitalAssetUrl = req.body?.digitalAssetUrl ? String(req.body.digitalAssetUrl).trim() : null;
      const digitalAssetName = req.body?.digitalAssetName ? String(req.body.digitalAssetName).trim() : null;

      if (!name || !category || !Number.isFinite(priceInr) || priceInr <= 0 || !description || images.length === 0) {
        res.status(400).json({ error: 'Missing required product fields (name, category, price, description, image).' });
        return;
      }

      const product = createProduct({
        name,
        category,
        productType,
        priceInr,
        compareAtPriceInr,
        stock,
        featured,
        description,
        specs,
        images,
        tags,
        variants,
        digitalAssetUrl:
          productType === 'digital' ? digitalAssetUrl || `/api/downloads/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : null,
        digitalAssetName: productType === 'digital' ? digitalAssetName || 'Digital-Asset-License.txt' : null,
      });

      res.status(201).json({ product });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to create product.';
      res.status(400).json({ error: message });
    }
  });

  app.put('/api/admin/products/:id', requireAdminAuth, (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const category = String(req.body?.category || '').trim();
      const productType = (req.body?.productType === 'digital' ? 'digital' : 'physical') as ProductType;
      const priceInr = Number(req.body?.priceInr);
      const compareAtPriceInr = req.body?.compareAtPriceInr ? Number(req.body.compareAtPriceInr) : null;
      const stock = Number(req.body?.stock ?? 0);
      const featured = Boolean(req.body?.featured);
      const description = String(req.body?.description || '').trim();
      const images = Array.isArray(req.body?.images)
        ? (req.body.images as string[]).map((s) => s.trim()).filter(Boolean)
        : [];
      const tags = Array.isArray(req.body?.tags)
        ? Array.from(new Set((req.body.tags as unknown[]).map((s) => String(s).trim().toLowerCase()).filter(Boolean)))
        : [];
      const specs = Array.isArray(req.body?.specs) ? (req.body.specs as ProductSpec[]) : [];
      const variants = sanitizeProductVariants(req.body?.variants);
      const digitalAssetUrl = req.body?.digitalAssetUrl ? String(req.body.digitalAssetUrl).trim() : null;
      const digitalAssetName = req.body?.digitalAssetName ? String(req.body.digitalAssetName).trim() : null;

      if (!name || !category || !Number.isFinite(priceInr) || priceInr <= 0 || !description || images.length === 0) {
        res.status(400).json({ error: 'Missing required product fields.' });
        return;
      }

      const product = updateProduct(req.params.id, {
        name,
        category,
        productType,
        priceInr,
        compareAtPriceInr,
        stock,
        featured,
        description,
        specs,
        images,
        tags,
        variants,
        digitalAssetUrl:
          productType === 'digital' ? digitalAssetUrl || `/api/downloads/${req.params.id}` : null,
        digitalAssetName: productType === 'digital' ? digitalAssetName || 'Digital-Asset-License.txt' : null,
      });

      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }

      res.json({ product });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update product.';
      res.status(400).json({ error: message });
    }
  });

  app.delete('/api/admin/products/:id', requireAdminAuth, (req, res) => {
    const deleted = deleteProduct(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/admin/orders', requireAdminAuth, (_req, res) => {
    res.json({ orders: listOrders() });
  });

  app.patch('/api/admin/orders/:id', requireAdminAuth, (req, res) => {
    const nextStatus = String(req.body?.status || '') as OrderStatus;
    if (nextStatus !== 'pending' && nextStatus !== 'shipped' && nextStatus !== 'delivered') {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }

    const order = updateOrderStatus(req.params.id, nextStatus);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    res.json({ order });
  });

  // Return structured 404 for unknown API paths instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Vite dev middleware or static build
  const tmpDistDir = path.join(os.tmpdir(), 'kova-store-dist');
  const distCandidates = [
    path.resolve(APP_ROOT, 'dist'),
    path.resolve(process.cwd(), 'dist'),
    tmpDistDir,
  ];
  let distDir = resolveExistingDistDir(distCandidates);
  let distIndexFile = path.join(distDir, 'index.html');
  let hasDistBuild = fs.existsSync(distIndexFile);

  const useStaticProd = shouldServeStaticDist({
    nodeEnv: process.env.NODE_ENV,
    npmLifecycleEvent: process.env.npm_lifecycle_event,
    execArgv: process.execArgv,
    hasDistBuild,
    kService: process.env.K_SERVICE,
  });

  let distBuildPromise: Promise<void> | null = null;
  if (useStaticProd && !hasDistBuild) {
    const writableDistDir = resolveWritableDir(
      [path.resolve(APP_ROOT, 'dist'), tmpDistDir],
      '.kva-dist-probe'
    );
    distBuildPromise = (async () => {
      try {
        const { build } = await import('vite');
        await build({
          root: APP_ROOT,
          logLevel: 'warn',
          build: {
            outDir: writableDistDir,
            emptyOutDir: true,
          },
        });
        distDir = writableDistDir;
        distIndexFile = path.join(distDir, 'index.html');
        hasDistBuild = fs.existsSync(distIndexFile);
      } catch (buildErr) {
        console.warn('Unable to build dist/ automatically at startup:', buildErr);
      }
    })();
  }

  const serveStaticDist = () => {
    let staticMiddleware = express.static(distDir);
    let staticMiddlewareDir = distDir;
    app.use(async (req, res, next) => {
      if (distBuildPromise) {
        await distBuildPromise;
        if (staticMiddlewareDir !== distDir) {
          staticMiddleware = express.static(distDir);
          staticMiddlewareDir = distDir;
        }
      }
      staticMiddleware(req, res, next);
    });
    app.use(async (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      if (distBuildPromise) {
        await distBuildPromise;
      }
      if (fs.existsSync(distIndexFile)) {
        res.sendFile(distIndexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  };

  if (!useStaticProd) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (viteErr) {
      if (hasDistBuild) {
        console.warn('Vite dev middleware unavailable, serving built dist/:', viteErr);
        serveStaticDist();
      } else {
        throw viteErr;
      }
    }
  } else {
    serveStaticDist();
  }

  let activeServer: ReturnType<typeof app.listen> | null = null;
  const startListening = (targetPort: number, allowPortFallback: boolean) => {
    const server = app.listen(targetPort, '0.0.0.0', () => {
      console.log(`KOVA Store server listening on http://localhost:${targetPort}`);
    });
    activeServer = server;

    server.on('error', (err: NodeJS.ErrnoException) => {
      if (allowPortFallback && err.code === 'EADDRINUSE') {
        const fallbackPort = resolveServerPort(undefined, [], {
          defaultAppPort: process.env.DEFAULT_APP_PORT,
        });
        if (fallbackPort !== targetPort) {
          console.warn(
            `Port ${targetPort} is already in use; retrying on port ${fallbackPort}.`
          );
          startListening(fallbackPort, false);
          return;
        }
      }
      console.error('HTTP server error:', err);
      process.exit(1);
    });
  };

  startListening(PORT, !EXPLICIT_PORT_FLAG);

  const shutdown = () => {
    const closeTarget = activeServer;
    if (!closeTarget) {
      try {
        db.close();
      } catch {
        // ignore close errors
      }
      process.exit(0);
      return;
    }
    closeTarget.close(() => {
      try {
        db.close();
      } catch {
        // ignore close errors
      }
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
