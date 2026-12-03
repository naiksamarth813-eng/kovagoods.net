export type ProductType = 'physical' | 'digital';

export type OrderStatus = 'pending' | 'shipped' | 'delivered';

export interface ProductVariants {
  sizes?: string[];
  colors?: string[];
  colorImages?: Record<string, string>;
  phoneModels?: string[];
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  slug: string;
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
  tags: string[];
  variants: ProductVariants;
  digitalAssetUrl: string | null;
  digitalAssetName: string | null;
  avgRating: number;
  reviewCount: number;
  likeCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: number;
  productId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface ProductRatingSummary {
  averageRating: number;
  ratingCount: number;
  userRating: number;
}

export interface ProductLikeSummary {
  productId: string;
  likeCount: number;
  liked: boolean;
}

export interface CartSelection {
  size?: string;
  color?: string;
  phoneModel?: string;
}

export interface CartItem {
  key: string;
  productId: string;
  slug: string;
  name: string;
  category: string;
  productType: ProductType;
  priceInr: number;
  image: string;
  stock: number;
  selection: CartSelection;
  quantity: number;
}

export interface ShippingAddress {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface OrderItemSnapshot {
  productId: string;
  name: string;
  productType: ProductType;
  priceInr: number;
  quantity: number;
  selection: CartSelection;
  image: string;
  digitalAssetUrl?: string | null;
  digitalAssetName?: string | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: ShippingAddress | null;
  items: OrderItemSnapshot[];
  subtotalInr: number;
  shippingInr: number;
  totalInr: number;
  paymentMethod: string;
  paymentStatus: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  status: OrderStatus;
  emailStatus: string;
  emailHtml: string;
  createdAt: string;
  updatedAt: string;
}

export interface TopProductStat {
  productId: string;
  name: string;
  category: string;
  productType: ProductType;
  unitsSold: number;
  revenueInr: number;
}

export interface AdminDashboardStats {
  totalSalesInr: number;
  totalOrders: number;
  averageOrderValueInr: number;
  totalProducts: number;
  pendingOrders: number;
  topProducts: TopProductStat[];
}

export interface CheckoutFormInput {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: ShippingAddress;
}

export interface TrackingMilestone {
  key: 'confirmed' | 'production' | 'transit' | 'delivered';
  label: string;
  detail: string;
  location: string;
  state: 'completed' | 'current' | 'upcoming';
  dateLabel: string;
}

export interface MapsGroundingPlace {
  title: string;
  uri: string;
  placeId?: string;
  snippets: Array<{
    text: string;
    uri?: string;
  }>;
}

export interface OrderMapsTrackingInsights {
  orderNumber: string;
  origin: string;
  destination: string;
  summaryMarkdown: string;
  places: MapsGroundingPlace[];
  fetchedAt: string;
}

