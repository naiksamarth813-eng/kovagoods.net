import type { Order, OrderStatus } from '../types/store';

export const ORDER_HISTORY_STORAGE_KEY = 'kova_order_history_v1';

export interface OrderHistoryEntry {
  orderNumber: string;
  customerName: string;
  totalInr: number;
  status: OrderStatus;
  itemCount: number;
  createdAt: string;
}

export function normalizeOrderNumberInput(raw: string): string {
  return raw.trim().toUpperCase();
}

export function validateOrderLookupInput(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeOrderNumberInput(raw);
  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      error: 'Please enter an order number (e.g. KV-2026-2001).',
    };
  }
  if (normalized.length < 3) {
    return {
      valid: false,
      normalized,
      error: 'Order number must be at least 3 characters.',
    };
  }
  return { valid: true, normalized };
}

export function toOrderHistoryEntry(order: Order): OrderHistoryEntry {
  const itemCount = order.items.reduce((sum, item) => sum + Math.max(1, item.quantity), 0);
  return {
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    totalInr: order.totalInr,
    status: order.status,
    itemCount,
    createdAt: order.createdAt,
  };
}

export function upsertOrderHistoryEntry(
  entries: OrderHistoryEntry[],
  order: Order,
  maxItems = 10
): OrderHistoryEntry[] {
  const nextEntry = toOrderHistoryEntry(order);
  const filtered = entries.filter(
    (entry) => entry.orderNumber.toLowerCase() !== nextEntry.orderNumber.toLowerCase()
  );
  return [nextEntry, ...filtered].slice(0, Math.max(1, maxItems));
}

export function removeOrderHistoryEntry(
  entries: OrderHistoryEntry[],
  orderNumber: string
): OrderHistoryEntry[] {
  const target = orderNumber.trim().toLowerCase();
  return entries.filter((entry) => entry.orderNumber.toLowerCase() !== target);
}

export function formatOrderStatusMeta(status: OrderStatus): {
  label: string;
  description: string;
  stepIndex: number;
  badgeClass: string;
} {
  if (status === 'delivered') {
    return {
      label: 'Delivered',
      description: 'Order has arrived at the delivery address.',
      stepIndex: 2,
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (status === 'shipped') {
    return {
      label: 'Shipped',
      description: 'Order has been dispatched from Pune and is in transit.',
      stepIndex: 1,
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    };
  }
  return {
    label: 'Pending',
    description: 'Order is queued for made-to-order production.',
    stepIndex: 0,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  };
}

export function isValidOrderStatus(value: unknown): value is OrderStatus {
  return value === 'pending' || value === 'shipped' || value === 'delivered';
}

export function loadSavedOrderHistory(): OrderHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ORDER_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is OrderHistoryEntry =>
          Boolean(item) &&
          typeof item.orderNumber === 'string' &&
          typeof item.totalInr === 'number'
      )
      .map((item) => ({
        ...item,
        status: isValidOrderStatus(item.status) ? item.status : 'pending',
      }));
  } catch {
    return [];
  }
}

export function saveOrderHistory(entries: OrderHistoryEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage quota errors
  }
}
