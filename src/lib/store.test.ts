import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product } from '../types/store';
import {
  extractCategories,
  filterAndSortProducts,
  formatInr,
  getMatchedTags,
  getStockSummary,
  resolveProductImage,
  searchProducts,
} from './catalog';
import { getColorSwatchStyle } from './colors';
import {
  addItemToCart,
  buildCartItemKey,
  calculateCartTotals,
  removeCartItem,
  updateCartItemQuantity,
  validateRequiredCartSelection,
} from './cart';
import {
  validateCheckoutForm,
  validateNewsletterEmail,
  validateProductForm,
  validateReviewForm,
} from './validation';
import {
  PRODUCT_RATINGS_STORAGE_KEY,
  clampStarRating,
  formatRatingCaption,
  getOrCreateRatingVisitorId,
  readSavedProductRating,
  saveProductRating,
} from './ratings';
import {
  formatOrderStatusMeta,
  normalizeOrderNumberInput,
  removeOrderHistoryEntry,
  upsertOrderHistoryEntry,
  validateOrderLookupInput,
} from './orderHistory';
import { POLICY_DOCUMENTS, POLICY_FOOTER_LINKS, SELLER_DETAILS } from './policies';
import {
  addBusinessDays,
  buildOrderTrackingTimeline,
  extractMapsGroundingSources,
  isSafeHttpUrl,
} from './tracking';
import {
  INTRO_LIGHTFALL_CONFIG,
  INTRO_LIGHT_TUNNEL_CONFIG,
  INTRO_LINE_SPIRAL_CONFIG,
  INTRO_SPLASH_COLORS,
  INTRO_SPLASH_SESSION_KEY,
  INTRO_TECH_TEXT_CONFIG,
  isHomePath,
  markIntroSplashSeen,
  readIntroSplashSeen,
  resolveIntroDpr,
  resolveLightTunnelCableCount,
  resolveLineSpiralLines,
  shouldShowIntroSplash,
} from './introSplash';
import {
  THEME_STORAGE_KEY,
  getLightfallConfig,
  isPullCordLit,
  normalizeStoredTheme,
  readSavedTheme,
  saveTheme,
  themeFromPullCord,
} from './theme';
import { getApparelSizeChart } from './sizeChart';
import {
  PRODUCT_LIKES_STORAGE_KEY,
  STARTING_HEART_COUNT,
  applyOptimisticLikeToggle,
  normalizeHeartCount,
  readSavedLikedProductIds,
  saveProductLikedState,
} from './likes';

const sampleProducts: Product[] = [
  {
    id: 'p1',
    slug: 'task-lamp',
    name: 'Monolith Task Lamp',
    category: 'Lighting',
    productType: 'physical',
    priceInr: 12900,
    compareAtPriceInr: 14900,
    stock: 8,
    featured: true,
    description: 'Precision machined aluminum architectural desk lamp.',
    specs: [],
    images: ['/img/lamp.jpg'],
    tags: ['brass', 'lighting', 'desk', 'minimalist'],
    variants: {
      sizes: ['Standard'],
      colors: ['Matte Black', 'Brushed Silver'],
      colorImages: { 'Matte Black': '/uploads/lamp-black.png' },
    },
    digitalAssetUrl: null,
    digitalAssetName: null,
    avgRating: 4.9,
    reviewCount: 14,
    likeCount: 50,
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-01T10:00:00Z',
  },
  {
    id: 'p2',
    slug: 'carafe-set',
    name: 'Kanso Ceramic Carafe',
    category: 'Ceramics',
    productType: 'physical',
    priceInr: 2400,
    compareAtPriceInr: null,
    stock: 3,
    featured: false,
    description: 'Hand-thrown matte stoneware pour-over coffee carafe.',
    specs: [],
    images: ['/img/carafe.jpg'],
    tags: ['coffee', 'stoneware', 'pour-over', 'kitchen'],
    variants: { colors: ['Alabaster'] },
    digitalAssetUrl: null,
    digitalAssetName: null,
    avgRating: 4.6,
    reviewCount: 9,
    likeCount: 50,
    createdAt: '2026-10-05T10:00:00Z',
    updatedAt: '2026-10-05T10:00:00Z',
  },
  {
    id: 'p3',
    slug: 'swiss-ui-kit',
    name: 'Systema Grid UI Kit',
    category: 'Digital Craft',
    productType: 'digital',
    priceInr: 1850,
    compareAtPriceInr: null,
    stock: 999,
    featured: true,
    description: 'Editorial Figma and CSS grid design system.',
    specs: [],
    images: ['/img/kit.jpg'],
    tags: ['figma', 'ui', 'typography', 'template'],
    variants: { sizes: ['Personal License', 'Studio License'] },
    digitalAssetUrl: '/api/downloads/systema-ui-kit.zip',
    digitalAssetName: 'systema-ui-kit.zip',
    avgRating: 5.0,
    reviewCount: 22,
    likeCount: 50,
    createdAt: '2026-10-10T10:00:00Z',
    updatedAt: '2026-10-10T10:00:00Z',
  },
];

test('filterAndSortProducts filters by category, type, search and sorts by price', () => {
  const digitalOnly = filterAndSortProducts(sampleProducts, { productType: 'digital' });
  assert.equal(digitalOnly.length, 1);
  assert.equal(digitalOnly[0].id, 'p3');

  const searched = filterAndSortProducts(sampleProducts, { search: 'carafe' });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].id, 'p2');

  const sortedAsc = filterAndSortProducts(sampleProducts, { sort: 'price-asc' });
  assert.deepEqual(
    sortedAsc.map((p) => p.id),
    ['p3', 'p2', 'p1']
  );

  const sortedDesc = filterAndSortProducts(sampleProducts, { sort: 'price-desc' });
  assert.deepEqual(
    sortedDesc.map((p) => p.id),
    ['p1', 'p2', 'p3']
  );
});

test('extractCategories and getStockSummary produce accurate labels', () => {
  assert.deepEqual(extractCategories(sampleProducts), [
    'All',
    'Ceramics',
    'Digital Craft',
    'Lighting',
  ]);
  assert.equal(getStockSummary(sampleProducts[0]).code, 'in_stock');
  assert.equal(getStockSummary(sampleProducts[1]).code, 'low_stock');
  assert.equal(getStockSummary(sampleProducts[2]).code, 'digital_instant');
  assert.equal(getStockSummary({ productType: 'physical', stock: 0 }).purchasable, false);
  assert.match(formatInr(12900), /12,900/);
});

test('cart calculations separate digital free shipping from physical shipping thresholds', () => {
  let cart = addItemToCart([], sampleProducts[2], { size: 'Personal License' }, 1);
  let totals = calculateCartTotals(cart);
  assert.equal(totals.hasPhysicalItems, false);
  assert.equal(totals.hasDigitalItems, true);
  assert.equal(totals.shippingInr, 0);
  assert.equal(totals.totalInr, 1850);

  // Add physical carafe (2400), total physical+digital subtotal = 4250 >= 3000 -> free shipping
  cart = addItemToCart(cart, sampleProducts[1], { color: 'Alabaster' }, 1);
  totals = calculateCartTotals(cart);
  assert.equal(totals.hasPhysicalItems, true);
  assert.equal(totals.shippingInr, 0);
  assert.equal(totals.totalInr, 4250);

  // Remove digital item so subtotal is 2400 < 3000 -> shipping applies
  cart = removeCartItem(cart, cart[0].key);
  totals = calculateCartTotals(cart);
  assert.equal(totals.subtotalInr, 2400);
  assert.equal(totals.shippingInr, 199);
  assert.equal(totals.totalInr, 2599);

  // Update quantity capped at stock (3)
  cart = updateCartItemQuantity(cart, cart[0].key, 10);
  assert.equal(cart[0].quantity, 3);
});

test('checkout validation enforces shipping address only for physical carts', () => {
  const digitalCheckout = validateCheckoutForm(
    {
      customerName: 'Aarav Mehta',
      customerEmail: 'aarav@example.com',
      customerPhone: '9876543210',
      shippingAddress: {
        line1: '',
        city: '',
        state: '',
        postalCode: '',
        country: '',
      },
    },
    false
  );
  assert.equal(digitalCheckout.valid, true);

  const physicalMissingAddress = validateCheckoutForm(
    {
      customerName: 'Aarav Mehta',
      customerEmail: 'aarav@example.com',
      customerPhone: '9876543210',
      shippingAddress: {
        line1: '',
        city: '',
        state: '',
        postalCode: '',
        country: '',
      },
    },
    true
  );
  assert.equal(physicalMissingAddress.valid, false);
  assert.ok(physicalMissingAddress.errors.line1);
  assert.ok(physicalMissingAddress.errors.postalCode);
});

test('product validation catches missing required fields', () => {
  const invalid = validateProductForm({
    name: '',
    category: '',
    productType: 'physical',
    priceInr: 0,
    stock: -1,
    description: 'short',
    images: [],
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.priceInr);
  assert.ok(invalid.errors.stock);
  assert.ok(invalid.errors.images);
});

test('getColorSwatchStyle handles single, light, and two-tone color names', () => {
  const white = getColorSwatchStyle('White');
  assert.equal(white.background, '#FFFFFF');
  assert.equal(white.isLight, true);

  const bottleGreen = getColorSwatchStyle('Bottle Green');
  assert.equal(bottleGreen.background, '#1B4D3E');
  assert.equal(bottleGreen.isLight, false);

  const charcoal = getColorSwatchStyle('Black Charcoal Melange');
  assert.equal(charcoal.background, '#27272A');
  assert.equal(charcoal.isLight, false);

  const twoTone = getColorSwatchStyle('Black/White');
  assert.match(twoTone.background, /^linear-gradient\(135deg, #18181B 50%, #FFFFFF 50%\)$/);
  assert.equal(twoTone.isLight, false);

  const oliveOffWhite = getColorSwatchStyle('Olive Green/Off White');
  assert.match(oliveOffWhite.background, /^linear-gradient\(135deg, #4E5D3B 50%, #F4F1EA 50%\)$/);

  const coffeeOffWhite = getColorSwatchStyle('Coffee Brown/Off White');
  assert.match(coffeeOffWhite.background, /^linear-gradient\(135deg, #4B3629 50%, #F4F1EA 50%\)$/);
});

test('resolveProductImage picks color image when uploaded and falls back to placeholder', () => {
  const product = sampleProducts[0];
  assert.equal(resolveProductImage(product, 'Matte Black'), '/uploads/lamp-black.png');
  assert.equal(resolveProductImage(product, 'matte black'), '/uploads/lamp-black.png');
  assert.equal(resolveProductImage(product, 'Brushed Silver'), '/img/lamp.jpg');
  assert.equal(resolveProductImage(product, undefined), '/img/lamp.jpg');
});

test('addItemToCart saves selected color and resolves color-specific image', () => {
  const product = sampleProducts[0];
  let cart = addItemToCart([], product, { size: 'Standard', color: 'Matte Black' }, 1);
  cart = addItemToCart(cart, product, { size: 'Standard', color: 'Brushed Silver' }, 1);

  assert.equal(cart.length, 2);
  assert.equal(cart[0].selection.color, 'Matte Black');
  assert.equal(cart[0].image, '/uploads/lamp-black.png');
  assert.equal(cart[1].selection.color, 'Brushed Silver');
  assert.equal(cart[1].image, '/img/lamp.jpg');
});

test('searchProducts filters products by name, description, and tags in real time', () => {
  // Match by name
  assert.deepEqual(
    searchProducts(sampleProducts, 'Monolith').map((p) => p.id),
    ['p1']
  );

  // Match by description
  assert.deepEqual(
    searchProducts(sampleProducts, 'hand-thrown matte').map((p) => p.id),
    ['p2']
  );

  // Match by tag not present in name/description
  assert.deepEqual(
    searchProducts(sampleProducts, 'typography').map((p) => p.id),
    ['p3']
  );
  assert.deepEqual(getMatchedTags(sampleProducts[2], 'typography'), ['typography']);

  // Multi-token match spanning description + tag
  assert.deepEqual(
    searchProducts(sampleProducts, 'aluminum minimalist').map((p) => p.id),
    ['p1']
  );

  // Empty/whitespace returns all products
  assert.equal(searchProducts(sampleProducts, '   ').length, 3);
});

test('orderHistory helpers validate, format status, and manage recent order entries', () => {
  assert.equal(normalizeOrderNumberInput('  kv-2026-2001 '), 'KV-2026-2001');
  assert.equal(validateOrderLookupInput('   ').valid, false);
  assert.equal(validateOrderLookupInput('kv').valid, false);
  assert.deepEqual(validateOrderLookupInput(' kv-2026-2001 '), {
    valid: true,
    normalized: 'KV-2026-2001',
  });

  assert.equal(formatOrderStatusMeta('pending').stepIndex, 0);
  assert.equal(formatOrderStatusMeta('pending').label, 'Pending');
  assert.equal(formatOrderStatusMeta('shipped').stepIndex, 1);
  assert.equal(formatOrderStatusMeta('shipped').label, 'Shipped');
  assert.equal(formatOrderStatusMeta('delivered').stepIndex, 2);
  assert.equal(formatOrderStatusMeta('delivered').label, 'Delivered');

  const mockOrder = {
    id: 'ord-1',
    orderNumber: 'KV-2026-2001',
    customerName: 'Ananya Deshmukh',
    customerEmail: 'ananya@example.com',
    customerPhone: '9820144510',
    shippingAddress: null,
    items: [
      {
        productId: 'mto-tote-03',
        name: 'Everyday Large Tote Bag',
        productType: 'physical' as const,
        priceInr: 449,
        quantity: 2,
        selection: { color: 'Black' },
        image: '/assets/aistudio/Front_1_c_2_43576a67.jpg',
      },
    ],
    subtotalInr: 898,
    shippingInr: 199,
    totalInr: 1097,
    paymentMethod: 'Razorpay · UPI',
    paymentStatus: 'paid',
    razorpayOrderId: 'rzp_1',
    razorpayPaymentId: 'pay_1',
    status: 'delivered' as const,
    emailStatus: 'sent_preview',
    emailHtml: '',
    createdAt: '2026-11-10T10:20:00.000Z',
    updatedAt: '2026-11-10T10:20:00.000Z',
  };

  let entries = upsertOrderHistoryEntry([], mockOrder);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].itemCount, 2);

  // Upserting same order deduplicates case-insensitively
  entries = upsertOrderHistoryEntry(entries, { ...mockOrder, status: 'shipped' });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].status, 'shipped');

  entries = removeOrderHistoryEntry(entries, 'kv-2026-2001');
  assert.equal(entries.length, 0);
});

test('policy documents and footer links cover all required pages and details without placeholders', () => {
  assert.deepEqual(
    POLICY_FOOTER_LINKS.map((l) => l.path),
    ['/privacy-policy', '/refund-policy', '/shipping-policy', '/terms-and-conditions', '/contact']
  );

  const privacyText = JSON.stringify(POLICY_DOCUMENTS['privacy-policy']);
  assert.match(privacyText, /Kova Goods/);
  assert.match(privacyText, /never sell/i);
  assert.match(privacyText, /Razorpay/);
  assert.match(privacyText, /support@kovagoods\.net/);

  const refundText = JSON.stringify(POLICY_DOCUMENTS['refund-policy']);
  assert.match(refundText, /Kova Goods/);
  assert.match(refundText, /12 hours/);
  assert.match(refundText, /48 hours/);
  assert.match(refundText, /5–7 business days/);
  assert.match(refundText, /support@kovagoods\.net/);
  assert.match(
    refundText,
    /Please double-check your phone model before ordering\. We cannot accept returns for a wrong phone model selection\./
  );

  const shippingText = JSON.stringify(POLICY_DOCUMENTS['shipping-policy']);
  assert.match(shippingText, /Kova Goods/);
  assert.match(shippingText, /2–3 business days/);
  assert.match(shippingText, /3–5 business days/);
  assert.match(shippingText, /5–7 business days/);
  assert.match(shippingText, /support@kovagoods\.net/);

  const termsText = JSON.stringify(POLICY_DOCUMENTS['terms-and-conditions']);
  assert.match(termsText, /Kova Goods/);
  assert.match(termsText, /Grievance Officer/);
  assert.match(termsText, /support@kovagoods\.net/);
  assert.match(
    termsText,
    /We acknowledge complaints within 48 hours and aim to resolve them within one month\./
  );

  assert.equal(SELLER_DETAILS.storeName, 'Kova Goods');
  assert.equal(SELLER_DETAILS.email, 'support@kovagoods.net');
  assert.equal(SELLER_DETAILS.phone, '+91 9704665975 / +91 7066179493');
  assert.equal(SELLER_DETAILS.address, 'Keshav Nagar, Mundhwa, Pune, Maharashtra, India');
  assert.match(SELLER_DETAILS.supportHours, /10am-6pm IST, Monday to Saturday/);

  // Ensure zero bracketed placeholders or website URLs remain anywhere in seller details or policies
  const policyStrings = [
    ...Object.values(SELLER_DETAILS),
    ...Object.values(POLICY_DOCUMENTS).flatMap((doc) => [
      doc.title,
      doc.subtitle,
      doc.lastUpdated,
      ...doc.sections.flatMap((section) => [
        section.heading,
        ...section.paragraphs,
        ...(section.bullets ?? []),
      ]),
    ]),
  ];
  for (const text of policyStrings) {
    assert.equal(/\[[^\]]*\]/.test(text), false, `Found bracket placeholder in: ${text}`);
    assert.equal(/https?:\/\//i.test(text), false, `Found unexpected URL in: ${text}`);
  }
});

test('order tracking timeline and Maps grounding extractors work accurately', () => {
  const plus5 = addBusinessDays('2026-11-16T10:00:00.000Z', 5); // Monday -> next Monday
  assert.equal(plus5.toISOString().slice(0, 10), '2026-11-23');

  const shippedOrder = {
    id: 'ord-track-1',
    orderNumber: 'KV-2026-2099',
    customerName: 'Rohan Kulkarni',
    customerEmail: 'rohan@example.com',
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
        productType: 'physical' as const,
        priceInr: 649,
        quantity: 1,
        selection: { size: 'L', color: 'Black Charcoal Melange' },
        image: '/assets/aistudio/Front_1_c_11_cbe20f88.jpg',
      },
    ],
    subtotalInr: 649,
    shippingInr: 199,
    totalInr: 848,
    paymentMethod: 'Razorpay · UPI',
    paymentStatus: 'paid',
    razorpayOrderId: 'rzp_1',
    razorpayPaymentId: 'pay_1',
    status: 'shipped' as const,
    emailStatus: 'sent_preview',
    emailHtml: '',
    createdAt: '2026-11-16T10:00:00.000Z',
    updatedAt: '2026-11-18T10:00:00.000Z',
  };

  const timeline = buildOrderTrackingTimeline(shippedOrder);
  assert.equal(timeline.origin, 'Pune, Maharashtra, India');
  assert.equal(timeline.destination, 'Bengaluru, Karnataka 560038');
  assert.equal(timeline.milestones.length, 4);
  assert.equal(timeline.milestones[0].state, 'completed');
  assert.equal(timeline.milestones[1].state, 'completed');
  assert.equal(timeline.milestones[2].state, 'current');
  assert.equal(timeline.milestones[3].state, 'upcoming');

  assert.equal(isSafeHttpUrl('https://maps.google.com/?cid=123'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);

  const places = extractMapsGroundingSources([
    {
      groundingMetadata: {
        groundingChunks: [
          {
            maps: {
              title: 'Indiranagar Post Office',
              uri: 'https://maps.google.com/?cid=111',
              placeId: 'place_1',
              placeAnswerSources: {
                reviewSnippets: [
                  { title: 'Fast parcel counter', uri: 'https://maps.google.com/?cid=111&rev=1' },
                ],
              },
            },
          },
          {
            maps: {
              title: 'Indiranagar Post Office Duplicate',
              uri: 'https://maps.google.com/?cid=111',
            },
          },
          {
            maps: {
              title: 'Malicious Link',
              uri: 'javascript:alert(1)',
            },
          },
        ],
      },
    },
  ]);

  assert.equal(places.length, 1);
  assert.equal(places[0].title, 'Indiranagar Post Office');
  assert.equal(places[0].snippets.length, 1);
  assert.equal(places[0].snippets[0].text, 'Fast parcel counter');
});

test('introSplash eligibility enforces home-only routes, reduced motion, and session storage', () => {
  assert.equal(isHomePath('/'), true);
  assert.equal(isHomePath(''), true);
  assert.equal(isHomePath('/shop'), false);
  assert.equal(isHomePath('/product/oversized-raglan-tee'), false);
  assert.equal(isHomePath('/checkout'), false);
  assert.equal(isHomePath('/admin'), false);
  assert.equal(isHomePath('/privacy-policy'), false);

  assert.equal(
    shouldShowIntroSplash({
      pathname: '/',
      hasSeenSession: false,
      prefersReducedMotion: false,
    }),
    true
  );

  // Never show on non-home routes
  for (const route of ['/shop', '/product/tote', '/checkout', '/admin', '/admin/login', '/privacy-policy', '/orders', '/track']) {
    assert.equal(
      shouldShowIntroSplash({
        pathname: route,
        hasSeenSession: false,
        prefersReducedMotion: false,
      }),
      false
    );
  }

  // Shows static splash for reduced-motion visitors on first home visit
  assert.equal(
    shouldShowIntroSplash({
      pathname: '/',
      hasSeenSession: false,
      prefersReducedMotion: true,
    }),
    true
  );

  // Respects sessionStorage memory
  assert.equal(
    shouldShowIntroSplash({
      pathname: '/',
      hasSeenSession: true,
      prefersReducedMotion: false,
    }),
    false
  );

  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  assert.equal(readIntroSplashSeen(mockStorage), false);
  markIntroSplashSeen(mockStorage);
  assert.equal(mem.get(INTRO_SPLASH_SESSION_KEY), '1');
  assert.equal(readIntroSplashSeen(mockStorage), true);
});

test('introSplash uses Lightfall + TechText configs, static black/charcoal fallback, and mobile DPR caps', () => {
  assert.equal(INTRO_SPLASH_COLORS.background, '#050507');
  assert.match(INTRO_SPLASH_COLORS.staticGradient, /radial-gradient/);
  assert.equal(INTRO_SPLASH_COLORS.wordmarkColor, '#FFFFFF');
  assert.equal(INTRO_SPLASH_COLORS.wordmarkAccent, '#E2E8F0');
  assert.equal(INTRO_SPLASH_COLORS.enterButtonBg, '#FFFFFF');
  assert.equal(INTRO_SPLASH_COLORS.enterButtonText, '#050507');
  assert.equal(INTRO_SPLASH_COLORS.skipText, '#D4D4D8');

  assert.deepEqual(INTRO_LIGHTFALL_CONFIG.colors, ['#ffffff', '#e2e8f0', '#94a3b8']);
  assert.equal(INTRO_LIGHTFALL_CONFIG.backgroundColor, '#94a3b8');
  assert.equal(INTRO_LIGHTFALL_CONFIG.speed, 0.3);
  assert.equal(INTRO_LIGHTFALL_CONFIG.streakCount, 2);
  assert.equal(INTRO_LIGHTFALL_CONFIG.streakWidth, 0.8);
  assert.equal(INTRO_LIGHTFALL_CONFIG.streakLength, 1);
  assert.equal(INTRO_LIGHTFALL_CONFIG.density, 0.6);
  assert.equal(INTRO_LIGHTFALL_CONFIG.twinkle, 0.3);
  assert.equal(INTRO_LIGHTFALL_CONFIG.backgroundGlow, 0.1);
  assert.equal(INTRO_LIGHTFALL_CONFIG.headGlow, 0.6);
  assert.equal(INTRO_LIGHTFALL_CONFIG.bloom, 0.35);
  assert.equal(INTRO_LIGHTFALL_CONFIG.mouseInteraction, true);
  assert.equal(INTRO_LIGHTFALL_CONFIG.holdToWarp, true);
  assert.equal(INTRO_LIGHTFALL_CONFIG.intro, true);

  assert.equal(INTRO_TECH_TEXT_CONFIG.text, 'Kova Goods');
  assert.equal(INTRO_TECH_TEXT_CONFIG.fontWeight, 600);
  assert.equal(INTRO_TECH_TEXT_CONFIG.fontSize, 150);
  assert.equal(INTRO_TECH_TEXT_CONFIG.reveal, 'letter');
  assert.equal(INTRO_TECH_TEXT_CONFIG.dashLength, 4);
  assert.equal(INTRO_TECH_TEXT_CONFIG.dashGap, 2);
  assert.equal(INTRO_TECH_TEXT_CONFIG.specks, 15);
  assert.equal(INTRO_TECH_TEXT_CONFIG.intro, 'none');
  assert.equal(INTRO_TECH_TEXT_CONFIG.introDuration, 2);
  assert.equal(INTRO_TECH_TEXT_CONFIG.clickKick, true);
  assert.equal(INTRO_TECH_TEXT_CONFIG.guides, false);

  // Phone widths cap DPR at 1.5; desktop/tablet caps DPR at 2
  assert.equal(resolveIntroDpr(3, 390), 1.5);
  assert.equal(resolveIntroDpr(2, 767), 1.5);
  assert.equal(resolveIntroDpr(1, 390), 1);
  assert.equal(resolveIntroDpr(3, 1440), 2);
  assert.equal(resolveIntroDpr(1.25, 1024), 1.25);

  assert.equal(INTRO_LIGHT_TUNNEL_CONFIG.cableColor, '#8a00ff');
  assert.equal(resolveLightTunnelCableCount(390), 32);
  assert.equal(resolveLightTunnelCableCount(1440), 56);
  assert.deepEqual(INTRO_LINE_SPIRAL_CONFIG.colors, ['#ffffff', '#d4d4d8', '#71717a']);
  assert.equal(resolveLineSpiralLines(390), 30);
  assert.equal(resolveLineSpiralLines(1440), 52);
});

test('theme helpers default to dark on first visit, handle blocked storage, and persist selection', () => {
  assert.equal(isPullCordLit('light'), true);
  assert.equal(isPullCordLit('dark'), false);
  assert.equal(themeFromPullCord(true), 'light');
  assert.equal(themeFromPullCord(false), 'dark');
  assert.equal(normalizeStoredTheme(null), 'dark');
  assert.equal(normalizeStoredTheme('dark'), 'dark');
  assert.equal(normalizeStoredTheme('light'), 'light');
  assert.equal(normalizeStoredTheme('unexpected'), 'dark');

  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  assert.equal(readSavedTheme(mockStorage), 'dark');
  saveTheme('light', mockStorage);
  assert.equal(mem.get(THEME_STORAGE_KEY), 'light');
  assert.equal(readSavedTheme(mockStorage), 'light');
  saveTheme('dark', mockStorage);
  assert.equal(readSavedTheme(mockStorage), 'dark');

  const throwingStorage = {
    getItem: () => {
      throw new Error('SecurityError: storage blocked');
    },
    setItem: () => {
      throw new Error('SecurityError: storage blocked');
    },
  };
  assert.equal(readSavedTheme(throwingStorage), 'dark');
  assert.doesNotThrow(() => saveTheme('light', throwingStorage));
});

test('validateNewsletterEmail validates and normalizes subscriber emails', () => {
  assert.equal(validateNewsletterEmail('   ').valid, false);
  assert.equal(validateNewsletterEmail('not-an-email').valid, false);
  assert.deepEqual(validateNewsletterEmail('  Alex@Example.COM '), {
    valid: true,
    normalizedEmail: 'alex@example.com',
  });
});

test('getLightfallConfig adapts streak colors, lightMode, and mobile richness while capping DPR at 2', () => {
  const lightCfg = getLightfallConfig('light', 'desktop');
  assert.equal(lightCfg.lightMode, true);
  assert.equal(lightCfg.dpr, 2);
  assert.ok(lightCfg.colors.length >= 1);
  assert.ok(!lightCfg.colors.includes('#ffffff'));

  const darkCfg = getLightfallConfig('dark', 'desktop');
  assert.equal(darkCfg.lightMode, false);
  assert.equal(darkCfg.dpr, 2);
  assert.ok(darkCfg.colors.includes('#ffffff'));
  assert.ok(darkCfg.backgroundGlow > 0);

  const mobileLight = getLightfallConfig('light', 'mobile');
  assert.equal(mobileLight.dpr, 2);
  assert.ok(mobileLight.glow > lightCfg.glow);
  assert.ok(mobileLight.bloom > lightCfg.bloom);
  assert.ok(mobileLight.depth > lightCfg.depth);
  assert.ok(mobileLight.zoom < lightCfg.zoom);
  assert.ok(mobileLight.density > lightCfg.density);

  const mobileDark = getLightfallConfig('dark', 'mobile');
  assert.equal(mobileDark.dpr, 2);
  assert.ok(mobileDark.glow > darkCfg.glow);
  assert.ok(mobileDark.bloom > darkCfg.bloom);
  assert.ok(mobileDark.depth > darkCfg.depth);
});

test('validateReviewForm enforces 1-5 rating and required review fields', () => {
  const invalid = validateReviewForm({
    authorName: 'A',
    rating: 0,
    title: '',
    comment: 'ok',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.rating);
  assert.ok(invalid.errors.authorName);
  assert.ok(invalid.errors.title);
  assert.ok(invalid.errors.comment);

  const valid = validateReviewForm({
    authorName: 'Rohan Kulkarni',
    rating: 5,
    title: 'Heavyweight fabric',
    comment: 'Super clean raglan stitch and holds shape well.',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('product rating persistence helpers clamp, save, clear, and format captions', () => {
  assert.equal(clampStarRating(4.6), 5);
  assert.equal(clampStarRating(-1), 0);
  assert.equal(clampStarRating('invalid'), 0);

  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  assert.equal(readSavedProductRating('mto-raglan-01', mockStorage), 0);
  saveProductRating('mto-raglan-01', 4, mockStorage);
  assert.equal(readSavedProductRating('mto-raglan-01', mockStorage), 4);
  assert.ok(mem.get(PRODUCT_RATINGS_STORAGE_KEY)?.includes('mto-raglan-01'));

  // Clearing sets to 0 and removes entry
  saveProductRating('mto-raglan-01', 0, mockStorage);
  assert.equal(readSavedProductRating('mto-raglan-01', mockStorage), 0);

  const v1 = getOrCreateRatingVisitorId(mockStorage);
  const v2 = getOrCreateRatingVisitorId(mockStorage);
  assert.equal(v1, v2);
  assert.ok(v1.length >= 6);

  assert.equal(
    formatRatingCaption({ userRating: 0, averageRating: 0, ratingCount: 0 }),
    'Rate this item'
  );
  assert.equal(
    formatRatingCaption({ userRating: 5, averageRating: 4.5, ratingCount: 2 }),
    'Your rating: 5/5 · 4.5 (2 ratings)'
  );
});

test('Graffiti Statue Oversized Hoodie swatches, color image resolution, cart retention, and size chart work cleanly', () => {
  const hoodie: Product = {
    id: 'mto-hoodie-04',
    slug: 'graffiti-statue-oversized-hoodie',
    name: 'Graffiti Statue Oversized Hoodie',
    category: 'Apparel',
    productType: 'physical',
    priceInr: 1499,
    compareAtPriceInr: 1999,
    stock: 50,
    featured: true,
    description:
      'Oversized hoodie with a front graffiti-statue print. Made to order. Ships in 5-7 business days. 400 GSM Cotton Poly Sandwich Fabric (90% Cotton, 10% Polyester).',
    specs: [],
    images: ['/assets/aistudio/h2_638b169f.jpg'],
    tags: ['hoodie', 'oversized'],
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
    avgRating: 0,
    reviewCount: 0,
    likeCount: 50,
    createdAt: '2026-11-28T05:00:00.000Z',
    updatedAt: '2026-11-28T05:00:00.000Z',
  };

  assert.equal(resolveProductImage(hoodie, 'Black'), '/assets/aistudio/h2_638b169f.jpg');
  assert.equal(resolveProductImage(hoodie, 'White'), '/assets/aistudio/h1_cb065a42.jpg');
  assert.equal(resolveProductImage(hoodie, 'Navy Blue'), '/assets/aistudio/h3_62701620.jpg');
  assert.equal(resolveProductImage(hoodie, 'Off White'), '/assets/aistudio/h4_b918a37d.jpg');

  assert.equal(getColorSwatchStyle('Black').isLight, false);
  assert.equal(getColorSwatchStyle('White').isLight, true);
  assert.equal(getColorSwatchStyle('Navy Blue').background, '#1D3557');
  assert.equal(getColorSwatchStyle('Off White').isLight, true);

  const cart = addItemToCart([], hoodie, { size: 'L', color: 'Navy Blue' }, 1);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].selection.color, 'Navy Blue');
  assert.equal(cart[0].selection.size, 'L');
  assert.equal(cart[0].image, '/assets/aistudio/h3_62701620.jpg');

  const hoodieChart = getApparelSizeChart(hoodie);
  assert.ok(hoodieChart);
  assert.deepEqual(
    hoodieChart.rows.map((r) => r.size),
    ['S', 'M', 'L', 'XL', 'XXL']
  );
  assert.equal(hoodieChart.rows[2].chestInches, '44"');

  const toteChart = getApparelSizeChart({
    id: 'mto-tote-03',
    slug: 'everyday-large-tote-bag',
    name: 'Everyday Large Tote Bag',
    category: 'Accessories',
    productType: 'physical',
    variants: { colors: ['Black', 'White'] },
  });
  assert.equal(toteChart, null);
});

test('product heart likes start at 50, toggle optimistically without dropping below 50, and persist safely', () => {
  assert.equal(STARTING_HEART_COUNT, 50);
  assert.equal(normalizeHeartCount(undefined), 50);
  assert.equal(normalizeHeartCount(12), 50);
  assert.equal(normalizeHeartCount(57.4), 57);

  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  assert.deepEqual(readSavedLikedProductIds(mockStorage), []);
  saveProductLikedState('p1', true, mockStorage);
  assert.deepEqual(readSavedLikedProductIds(mockStorage), ['p1']);
  assert.ok(mem.get(PRODUCT_LIKES_STORAGE_KEY)?.includes('p1'));
  saveProductLikedState('p1', false, mockStorage);
  assert.deepEqual(readSavedLikedProductIds(mockStorage), []);

  const throwingStorage = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.deepEqual(readSavedLikedProductIds(throwingStorage), []);
  assert.doesNotThrow(() => saveProductLikedState('p1', true, throwingStorage));

  const likedOnce = applyOptimisticLikeToggle(sampleProducts, new Set(), 'p1', true);
  assert.equal(likedOnce.products[0].likeCount, 51);
  assert.equal(likedOnce.likedIds.has('p1'), true);

  const unlikedBack = applyOptimisticLikeToggle(likedOnce.products, likedOnce.likedIds, 'p1', false);
  assert.equal(unlikedBack.products[0].likeCount, 50);
  assert.equal(unlikedBack.likedIds.has('p1'), false);

  const clampedFloor = applyOptimisticLikeToggle(sampleProducts, new Set(), 'p1', false);
  assert.equal(clampedFloor.products[0].likeCount, 50);
});

test('Art Print Phone Case validates required phone model, separates cart items by model & design, resolves swatches, and filters under Accessories', () => {
  const qikinkPhoneModels = [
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
  ];

  const phoneCase: Product = {
    id: 'mto-phone-case-05',
    slug: 'art-print-phone-case',
    name: 'Art Print Phone Case',
    category: 'Accessories',
    productType: 'physical',
    priceInr: 300,
    compareAtPriceInr: 799,
    stock: 50,
    featured: true,
    description:
      'Designed for clarity, protection, and everyday reliability.\nConstruction: A hybrid build combining flexible TPU sides with a durable PC back for enhanced shock absorption and long-term use.',
    specs: [],
    images: [
      '/assets/aistudio/c2_e289b3ef.jpg',
      '/assets/aistudio/c3_651d04e6.jpg',
      '/assets/aistudio/c1_cfe1923b.jpg',
    ],
    tags: ['phone case', 'iphone case'],
    variants: {
      colors: ['Red Dragon (Black)', 'Dancers (Dark)', 'Dancers (Light)'],
      colorImages: {
        'Red Dragon (Black)': '/assets/aistudio/c2_e289b3ef.jpg',
        'Dancers (Dark)': '/assets/aistudio/c3_651d04e6.jpg',
        'Dancers (Light)': '/assets/aistudio/c1_cfe1923b.jpg',
      },
      phoneModels: qikinkPhoneModels,
    },
    digitalAssetUrl: null,
    digitalAssetName: null,
    avgRating: 0,
    reviewCount: 0,
    likeCount: 50,
    createdAt: '2026-11-30T05:00:00.000Z',
    updatedAt: '2026-11-30T05:00:00.000Z',
  };

  const tote: Product = {
    ...sampleProducts[1],
    id: 'mto-tote-03',
    slug: 'everyday-large-tote-bag',
    name: 'Everyday Large Tote Bag',
    category: 'Accessories',
    priceInr: 449,
    variants: { colors: ['Black', 'White'] },
  };

  // Required phone model validation
  assert.equal(
    validateRequiredCartSelection(phoneCase, { color: 'Red Dragon (Black)' }).valid,
    false
  );
  assert.equal(
    validateRequiredCartSelection(phoneCase, { color: 'Red Dragon (Black)', phoneModel: '   ' }).valid,
    false
  );
  assert.equal(
    validateRequiredCartSelection(phoneCase, {
      color: 'Red Dragon (Black)',
      phoneModel: 'Samsung Galaxy S24',
    }).valid,
    false
  );
  for (const model of qikinkPhoneModels) {
    assert.equal(
      validateRequiredCartSelection(phoneCase, {
        color: 'Red Dragon (Black)',
        phoneModel: model,
      }).valid,
      true
    );
  }
  // Products without phoneModels pass validation without a phoneModel
  assert.equal(validateRequiredCartSelection(tote, { color: 'Black' }).valid, true);

  // Design swatches
  const dragonSwatch = getColorSwatchStyle('Red Dragon (Black)');
  assert.equal(dragonSwatch.background, 'linear-gradient(135deg, #18181B 50%, #B91C1C 50%)');
  assert.equal(dragonSwatch.isLight, false);

  const dancersDarkSwatch = getColorSwatchStyle('Dancers (Dark)');
  assert.equal(dancersDarkSwatch.background, 'linear-gradient(135deg, #3F3F46 50%, #F4F4F5 50%)');
  assert.equal(dancersDarkSwatch.isLight, false);

  const dancersLightSwatch = getColorSwatchStyle('Dancers (Light)');
  assert.equal(dancersLightSwatch.background, 'linear-gradient(135deg, #E4E4E7 50%, #27272A 50%)');
  assert.equal(dancersLightSwatch.isLight, true);

  // Cart key separation & design image preservation
  assert.notEqual(
    buildCartItemKey(phoneCase.id, { color: 'Red Dragon (Black)', phoneModel: 'iPhone 15' }),
    buildCartItemKey(phoneCase.id, { color: 'Red Dragon (Black)', phoneModel: 'iPhone 15 Pro' })
  );

  let cart = addItemToCart(
    [],
    phoneCase,
    { color: 'Red Dragon (Black)', phoneModel: 'iPhone 15' },
    1
  );
  cart = addItemToCart(
    cart,
    phoneCase,
    { color: 'Dancers (Dark)', phoneModel: 'iPhone 15' },
    1
  );
  cart = addItemToCart(
    cart,
    phoneCase,
    { color: 'Dancers (Light)', phoneModel: 'iPhone 16 Pro Max' },
    1
  );

  assert.equal(cart.length, 3);
  assert.equal(cart[0].image, '/assets/aistudio/c2_e289b3ef.jpg');
  assert.equal(cart[0].selection.phoneModel, 'iPhone 15');
  assert.equal(cart[1].image, '/assets/aistudio/c3_651d04e6.jpg');
  assert.equal(cart[1].selection.color, 'Dancers (Dark)');
  assert.equal(cart[2].image, '/assets/aistudio/c1_cfe1923b.jpg');
  assert.equal(cart[2].selection.phoneModel, 'iPhone 16 Pro Max');

  // Filtering Accessories includes both Tote and Art Print Phone Case
  const accessories = filterAndSortProducts([...sampleProducts, tote, phoneCase], {
    category: 'Accessories',
  });
  assert.deepEqual(
    accessories.map((p) => p.id).sort(),
    ['mto-phone-case-05', 'mto-tote-03']
  );
});
