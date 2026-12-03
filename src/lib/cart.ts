import type { CartItem, CartSelection, Product } from '../types/store';
import { resolveProductImage } from './catalog';

export const FREE_SHIPPING_THRESHOLD_INR = 3000;
export const STANDARD_SHIPPING_INR = 199;

export function buildCartItemKey(productId: string, selection: CartSelection): string {
  const size = (selection.size ?? '').trim();
  const color = (selection.color ?? '').trim();
  const phoneModel = (selection.phoneModel ?? '').trim();
  return `${productId}::${size}::${color}::${phoneModel}`;
}

export function validateRequiredCartSelection(
  product: Pick<Product, 'variants'>,
  selection: CartSelection
): { valid: boolean; error?: string } {
  const phoneModels = product.variants?.phoneModels;
  if (phoneModels && phoneModels.length > 0) {
    const chosen = selection.phoneModel?.trim();
    if (!chosen) {
      return {
        valid: false,
        error: 'Please select your phone model before adding to cart.',
      };
    }
    if (!phoneModels.includes(chosen)) {
      return {
        valid: false,
        error: 'Selected phone model is not available for this item.',
      };
    }
  }
  return { valid: true };
}

export function addItemToCart(
  items: CartItem[],
  product: Product,
  selection: CartSelection,
  quantity = 1
): CartItem[] {
  if (quantity <= 0 || product.stock <= 0) {
    return items;
  }

  const key = buildCartItemKey(product.id, selection);
  const maxAllowed = product.productType === 'digital' ? 10 : product.stock;
  const existing = items.find((item) => item.key === key);

  if (existing) {
    return items.map((item) =>
      item.key === key
        ? { ...item, quantity: Math.min(maxAllowed, item.quantity + quantity) }
        : item
    );
  }

  const newItem: CartItem = {
    key,
    productId: product.id,
    slug: product.slug,
    name: product.name,
    category: product.category,
    productType: product.productType,
    priceInr: product.priceInr,
    image: resolveProductImage(product, selection.color),
    stock: product.stock,
    selection,
    quantity: Math.min(maxAllowed, quantity),
  };

  return [...items, newItem];
}

export function updateCartItemQuantity(
  items: CartItem[],
  key: string,
  nextQuantity: number
): CartItem[] {
  if (nextQuantity <= 0) {
    return items.filter((item) => item.key !== key);
  }

  return items.map((item) => {
    if (item.key !== key) return item;
    const maxAllowed = item.productType === 'digital' ? 10 : Math.max(1, item.stock);
    return {
      ...item,
      quantity: Math.min(maxAllowed, nextQuantity),
    };
  });
}

export function removeCartItem(items: CartItem[], key: string): CartItem[] {
  return items.filter((item) => item.key !== key);
}

export interface CartTotals {
  itemCount: number;
  hasPhysicalItems: boolean;
  hasDigitalItems: boolean;
  subtotalInr: number;
  shippingInr: number;
  totalInr: number;
  freeShippingRemainingInr: number;
}

export function calculateCartTotals(items: CartItem[]): CartTotals {
  let itemCount = 0;
  let subtotalInr = 0;
  let hasPhysicalItems = false;
  let hasDigitalItems = false;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.quantity));
    if (qty === 0) continue;
    itemCount += qty;
    subtotalInr += item.priceInr * qty;
    if (item.productType === 'physical') {
      hasPhysicalItems = true;
    } else {
      hasDigitalItems = true;
    }
  }

  let shippingInr = 0;
  if (hasPhysicalItems && subtotalInr > 0 && subtotalInr < FREE_SHIPPING_THRESHOLD_INR) {
    shippingInr = STANDARD_SHIPPING_INR;
  }

  const totalInr = subtotalInr + shippingInr;
  const freeShippingRemainingInr =
    hasPhysicalItems && subtotalInr < FREE_SHIPPING_THRESHOLD_INR
      ? FREE_SHIPPING_THRESHOLD_INR - subtotalInr
      : 0;

  return {
    itemCount,
    hasPhysicalItems,
    hasDigitalItems,
    subtotalInr,
    shippingInr,
    totalInr,
    freeShippingRemainingInr,
  };
}
