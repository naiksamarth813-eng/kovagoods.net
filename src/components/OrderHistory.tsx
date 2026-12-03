import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Package,
  Search,
  Truck,
  X,
} from 'lucide-react';
import type { Order } from '../types/store';
import { fetchOrderByNumber } from '../lib/api';
import { formatInr } from '../lib/catalog';
import { getColorSwatchStyle } from '../lib/colors';
import {
  formatOrderStatusMeta,
  loadSavedOrderHistory,
  removeOrderHistoryEntry,
  saveOrderHistory,
  upsertOrderHistoryEntry,
  validateOrderLookupInput,
  type OrderHistoryEntry,
} from '../lib/orderHistory';
import { ProductImage } from './ProductImage';
import { OrderTrackingPanel } from './OrderTrackingPanel';

interface OrderHistoryProps {
  initialOrderNumber?: string;
  onNavigate: (path: string) => void;
  mode?: 'embedded' | 'page';
}

export function OrderHistory({
  initialOrderNumber = '',
  onNavigate,
  mode = 'embedded',
}: OrderHistoryProps) {
  const [orderInput, setOrderInput] = useState(initialOrderNumber);
  const [historyEntries, setHistoryEntries] = useState<OrderHistoryEntry[]>(loadSavedOrderHistory);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lookupOrder = useCallback(async (rawOrderNumber: string) => {
    const check = validateOrderLookupInput(rawOrderNumber);
    if (!check.valid) {
      setError(check.error || 'Please enter a valid order number.');
      return;
    }

    setLoading(true);
    setError(null);
    setOrderInput(check.normalized);

    try {
      const order = await fetchOrderByNumber(check.normalized);
      setSelectedOrder(order);
      setHistoryEntries((prev) => {
        const next = upsertOrderHistoryEntry(prev, order);
        saveOrderHistory(next);
        return next;
      });
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : `No order found matching "${check.normalized}".`;
      setError(
        message.toLowerCase().includes('not found')
          ? `Order "${check.normalized}" was not found. Please check your order number and try again.`
          : message
      );
      setSelectedOrder(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialOrderNumber.trim()) {
      void lookupOrder(initialOrderNumber);
    }
  }, [initialOrderNumber, lookupOrder]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void lookupOrder(orderInput);
  };

  const handleRemoveEntry = (orderNumber: string) => {
    setHistoryEntries((prev) => {
      const next = removeOrderHistoryEntry(prev, orderNumber);
      saveOrderHistory(next);
      return next;
    });
    if (selectedOrder && selectedOrder.orderNumber.toLowerCase() === orderNumber.toLowerCase()) {
      setSelectedOrder(null);
    }
  };

  const statusMeta = selectedOrder ? formatOrderStatusMeta(selectedOrder.status) : null;

  return (
    <section
      className={
        mode === 'page'
          ? 'max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-20 space-y-6'
          : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'
      }
      aria-labelledby="order-history-heading"
    >
      <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 mb-1.5">
              Order History
            </p>
            {mode === 'page' ? (
              <h1
                id="order-history-heading"
                className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900"
              >
                Check your past orders
              </h1>
            ) : (
              <h2
                id="order-history-heading"
                className="font-display text-2xl font-semibold tracking-tight text-zinc-900"
              >
                Track &amp; View Order History
              </h2>
            )}
            <p className="text-sm text-zinc-600 mt-1">
              Enter your order number to check fulfillment progress, items, and delivery details.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="w-full lg:w-auto lg:min-w-[420px] flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5"
            noValidate
          >
            <div className="flex-1">
              <label
                htmlFor="check-order-input"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                Check Order
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="check-order-input"
                  type="text"
                  value={orderInput}
                  onChange={(e) => {
                    setOrderInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter order number (e.g. KV-2026-2001)"
                  aria-label="Check Order"
                  className="w-full h-10 pl-9 pr-8 text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-blue-700 focus:ring-1 focus:ring-blue-700 font-mono"
                />
                {orderInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setOrderInput('');
                      setError(null);
                    }}
                    aria-label="Clear order number"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
            >
              {loading ? 'Checking...' : 'Check Order'}
            </button>
          </form>
        </div>

        {error && (
          <div
            role="alert"
            className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700 flex items-center justify-between gap-3"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss order lookup error"
              className="text-red-500 hover:text-red-700 shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Saved Past Orders Strip */}
        {historyEntries.length > 0 && (
          <div className="pt-4 border-t border-zinc-100">
            <div className="text-xs font-medium text-zinc-500 mb-2.5">
              Recent Order History ({historyEntries.length})
            </div>
            <div className="flex flex-wrap gap-2.5">
              {historyEntries.map((entry) => {
                const entryStatus = formatOrderStatusMeta(entry.status);
                const isActive =
                  selectedOrder?.orderNumber.toLowerCase() === entry.orderNumber.toLowerCase();
                return (
                  <div
                    key={entry.orderNumber}
                    className={`inline-flex items-center rounded-xl border text-xs transition-colors ${
                      isActive
                        ? 'border-blue-700 bg-blue-50/70'
                        : 'border-zinc-200 bg-zinc-50/60 hover:border-zinc-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void lookupOrder(entry.orderNumber)}
                      className="px-3 py-2 flex items-center gap-2.5 text-left"
                    >
                      <span className="font-mono font-semibold text-zinc-900">
                        {entry.orderNumber}
                      </span>
                      <span className="text-zinc-500 tabular-nums">
                        {entry.itemCount} {entry.itemCount === 1 ? 'item' : 'items'}
                      </span>
                      <span className="font-mono font-medium text-zinc-800 tabular-nums">
                        {formatInr(entry.totalInr)}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${entryStatus.badgeClass}`}
                      >
                        {entryStatus.label}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveEntry(entry.orderNumber)}
                      aria-label={`Remove ${entry.orderNumber} from order history`}
                      className="pr-2.5 pl-1 py-2 text-zinc-400 hover:text-zinc-700"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Selected Order Result */}
        {selectedOrder && statusMeta && (
          <div
            className="pt-6 border-t border-zinc-200 space-y-6"
            data-testid="order-history-result"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-display text-lg font-semibold text-zinc-900 font-mono">
                    {selectedOrder.orderNumber}
                  </h3>
                  <span
                    data-testid="order-detail-status"
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium rounded-md border ${statusMeta.badgeClass}`}
                  >
                    {selectedOrder.status === 'delivered' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : selectedOrder.status === 'shipped' ? (
                      <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{statusMeta.label}</span>
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mt-1">
                  Placed on{' '}
                  {new Date(selectedOrder.createdAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}{' '}
                  · {selectedOrder.paymentMethod.replace(/\s*\(Test\)/gi, '')}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(`/order/${encodeURIComponent(selectedOrder.orderNumber)}`)
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 transition-colors"
                >
                  <span>View Full Receipt</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  aria-label="Hide order details"
                  className="p-2 rounded-lg border border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50 transition-colors"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Shipment Tracking Timeline & Google Maps Grounding */}
            <OrderTrackingPanel order={selectedOrder} />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 divide-y divide-zinc-100 border border-zinc-200 rounded-xl px-4">
                {selectedOrder.items.map((item, idx) => {
                  const colorSwatch = item.selection.color
                    ? getColorSwatchStyle(item.selection.color)
                    : null;
                  return (
                    <div key={`${item.productId}-${idx}`} className="py-3.5 flex items-center gap-3.5">
                      <div
                        data-preserve-surface="true"
                        className="w-14 aspect-[4/5] rounded-lg bg-white border border-zinc-200 p-1 flex items-center justify-center overflow-hidden shrink-0"
                      >
                        <ProductImage
                          src={item.image}
                          alt={item.name}
                          className="w-full h-full object-contain object-center"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-zinc-900 truncate">
                          {item.name}
                        </div>
                        <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                          <span>Qty {item.quantity}</span>
                          {item.selection.phoneModel && (
                            <span>
                              · Model:{' '}
                              <span className="text-zinc-700 font-medium">
                                {item.selection.phoneModel}
                              </span>
                            </span>
                          )}
                          {item.selection.size && <span>· Size: {item.selection.size}</span>}
                          {item.selection.color && colorSwatch && (
                            <span className="inline-flex items-center gap-1">
                              <span>· {item.selection.phoneModel ? 'Design' : 'Color'}:</span>
                              <span
                                aria-hidden="true"
                                className={`w-2.5 h-2.5 rounded-full inline-block border ${
                                  colorSwatch.isLight ? 'border-zinc-300' : 'border-black/15'
                                }`}
                                style={{ background: colorSwatch.background }}
                              />
                              <span className="text-zinc-700 font-medium">
                                {item.selection.color}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="font-mono text-sm font-semibold text-zinc-900 tabular-nums shrink-0">
                        {formatInr(item.priceInr * item.quantity)}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="lg:col-span-5 bg-zinc-50 border border-zinc-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-3 text-sm">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    <Package className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delivery &amp; Summary</span>
                  </div>
                  <div className="text-xs text-zinc-600 space-y-0.5">
                    <div className="font-semibold text-zinc-900 text-sm">
                      {selectedOrder.customerName}
                    </div>
                    {selectedOrder.shippingAddress ? (
                      <>
                        <div>{selectedOrder.shippingAddress.line1}</div>
                        <div>
                          {selectedOrder.shippingAddress.city},{' '}
                          {selectedOrder.shippingAddress.state}{' '}
                          {selectedOrder.shippingAddress.postalCode}
                        </div>
                      </>
                    ) : (
                      <div>Digital delivery to {selectedOrder.customerEmail}</div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-zinc-600 pb-1">
                    <span>Order Status</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>
                  <div className="flex justify-between text-zinc-600">
                    <span>Subtotal</span>
                    <span className="font-mono text-zinc-900 tabular-nums">
                      {formatInr(selectedOrder.subtotalInr)}
                    </span>
                  </div>
                  <div className="flex justify-between text-zinc-600">
                    <span>Shipping</span>
                    <span className="font-mono text-zinc-900 tabular-nums">
                      {selectedOrder.shippingInr === 0
                        ? 'Free'
                        : formatInr(selectedOrder.shippingInr)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-zinc-200 flex justify-between text-sm font-semibold text-zinc-900">
                    <span>Total Paid</span>
                    <span className="font-mono tabular-nums">
                      {formatInr(selectedOrder.totalInr)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
