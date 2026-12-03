import type {
  AdminDashboardStats,
  CartSelection,
  CheckoutFormInput,
  Order,
  OrderMapsTrackingInsights,
  OrderStatus,
  Product,
  ProductLikeSummary,
  ProductRatingSummary,
  ProductSpec,
  ProductType,
  ProductVariants,
  Review,
} from '../types/store';

export class UnauthorizedError extends Error {
  constructor(message = 'Admin authentication required.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (response.status === 401) {
    throw new UnauthorizedError(data.error || 'Admin authentication required.');
  }
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export async function fetchProducts(
  visitorId?: string
): Promise<{ products: Product[]; likedProductIds: string[] }> {
  const qs = visitorId ? `?visitorId=${encodeURIComponent(visitorId)}` : '';
  const data = await requestJson<{ products: Product[]; likedProductIds?: string[] }>(
    `/api/products${qs}`
  );
  return {
    products: data.products,
    likedProductIds: Array.isArray(data.likedProductIds) ? data.likedProductIds : [],
  };
}

export async function fetchProductDetail(
  idOrSlug: string,
  visitorId?: string
): Promise<{ product: Product; reviews: Review[]; liked?: boolean }> {
  const qs = visitorId ? `?visitorId=${encodeURIComponent(visitorId)}` : '';
  return requestJson<{ product: Product; reviews: Review[]; liked?: boolean }>(
    `/api/products/${encodeURIComponent(idOrSlug)}${qs}`
  );
}

export async function submitProductReview(
  productId: string,
  payload: { authorName: string; rating: number; title: string; comment: string }
): Promise<{ review: Review; product: Product; reviews: Review[] }> {
  return requestJson(`/api/products/${encodeURIComponent(productId)}/reviews`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchProductRatingSummary(
  productId: string,
  visitorId: string
): Promise<ProductRatingSummary> {
  return requestJson<ProductRatingSummary>(
    `/api/products/${encodeURIComponent(productId)}/rating?visitorId=${encodeURIComponent(visitorId)}`
  );
}

export async function saveProductRatingApi(
  productId: string,
  payload: { visitorId: string; rating: number }
): Promise<ProductRatingSummary> {
  return requestJson<ProductRatingSummary>(
    `/api/products/${encodeURIComponent(productId)}/rating`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
}

export async function toggleProductLikeApi(
  productId: string,
  payload: { visitorId: string; liked: boolean }
): Promise<ProductLikeSummary> {
  return requestJson<ProductLikeSummary>(
    `/api/products/${encodeURIComponent(productId)}/like`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
}

export interface CreateRazorpayOrderResponse {
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
  mode: 'razorpay_live_test' | 'simulator';
  keyId: string;
  subtotalInr: number;
  shippingInr: number;
  totalInr: number;
}

export async function createRazorpayOrderApi(
  items: Array<{ productId: string; quantity: number; selection: CartSelection }>
): Promise<CreateRazorpayOrderResponse> {
  return requestJson('/api/payments/razorpay/create-order', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
}

export async function signSimulatorRazorpayOrder(razorpayOrderId: string): Promise<{
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}> {
  return requestJson('/api/payments/razorpay/simulator-sign', {
    method: 'POST',
    body: JSON.stringify({ razorpayOrderId }),
  });
}

export async function verifyRazorpayPaymentApi(payload: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  paymentMethod: string;
  checkout: CheckoutFormInput;
  items: Array<{ productId: string; quantity: number; selection: CartSelection }>;
}): Promise<{ order: Order }> {
  return requestJson('/api/payments/razorpay/verify', {
    method: 'POST',
    body: JSON.stringify({
      razorpayOrderId: payload.razorpayOrderId,
      razorpayPaymentId: payload.razorpayPaymentId,
      razorpaySignature: payload.razorpaySignature,
      paymentMethod: payload.paymentMethod,
      customerName: payload.checkout.customerName,
      customerEmail: payload.checkout.customerEmail,
      customerPhone: payload.checkout.customerPhone,
      shippingAddress: payload.checkout.shippingAddress,
      items: payload.items,
    }),
  });
}

export async function fetchOrderByNumber(orderNumber: string): Promise<Order> {
  const data = await requestJson<{ order: Order }>(
    `/api/orders/${encodeURIComponent(orderNumber)}`
  );
  return data.order;
}

export async function fetchOrderMapsTracking(
  orderNumber: string,
  coords?: { latitude: number; longitude: number }
): Promise<OrderMapsTrackingInsights> {
  const data = await requestJson<{ insights: OrderMapsTrackingInsights }>(
    `/api/orders/${encodeURIComponent(orderNumber)}/tracking-insights`,
    {
      method: 'POST',
      body: JSON.stringify(
        coords
          ? { userLat: coords.latitude, userLng: coords.longitude }
          : {}
      ),
    }
  );
  return data.insights;
}

export async function subscribeNewsletter(email: string): Promise<{
  ok: boolean;
  email: string;
  alreadySubscribed: boolean;
}> {
  return requestJson('/api/newsletter', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

// Admin APIs
export interface AdminSessionStatus {
  authenticated: boolean;
  configured: boolean;
}

export async function checkAdminSession(): Promise<AdminSessionStatus> {
  return requestJson<AdminSessionStatus>('/api/admin/me');
}

export async function loginAdmin(password: string): Promise<boolean> {
  const data = await requestJson<{ authenticated: boolean }>('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
  return data.authenticated;
}

export async function logoutAdmin(): Promise<void> {
  await requestJson('/api/admin/logout', { method: 'POST' });
}

export async function fetchAdminDashboard(): Promise<{
  stats: AdminDashboardStats;
  orders: Order[];
  products: Product[];
}> {
  return requestJson('/api/admin/dashboard');
}

export interface UpsertProductInput {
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

export async function createAdminProduct(payload: UpsertProductInput): Promise<Product> {
  const data = await requestJson<{ product: Product }>('/api/admin/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.product;
}

export async function updateAdminProduct(
  id: string,
  payload: UpsertProductInput
): Promise<Product> {
  const data = await requestJson<{ product: Product }>(
    `/api/admin/products/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
  return data.product;
}

export async function deleteAdminProduct(id: string): Promise<void> {
  await requestJson(`/api/admin/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function updateAdminOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<Order> {
  const data = await requestJson<{ order: Order }>(
    `/api/admin/orders/${encodeURIComponent(orderId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  );
  return data.order;
}

export async function uploadAdminProductImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const data = await requestJson<{ url: string }>('/api/admin/upload-image', {
    method: 'POST',
    body: JSON.stringify({
      filename: file.name,
      dataUrl,
    }),
  });
  return data.url;
}
