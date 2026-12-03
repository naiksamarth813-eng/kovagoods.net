import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Mail, PackageCheck } from 'lucide-react';
import type { Order } from '../types/store';
import { fetchOrderByNumber } from '../lib/api';
import { formatInr } from '../lib/catalog';
import { getColorSwatchStyle } from '../lib/colors';
import { ProductImage } from '../components/ProductImage';
import { OrderTrackingPanel } from '../components/OrderTrackingPanel';
import { formatOrderStatusMeta } from '../lib/orderHistory';

interface OrderConfirmationPageProps {
  orderNumber: string;
  onNavigate: (path: string) => void;
}

export function OrderConfirmationPage({
  orderNumber,
  onNavigate,
}: OrderConfirmationPageProps) {
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEmailPreview, setShowEmailPreview] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchOrderByNumber(orderNumber)
      .then((loaded) => {
        if (active) setOrder(loaded);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load order.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [orderNumber]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-12">
        <div className="h-72 bg-white border border-zinc-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 text-center">
        <h1 className="font-display text-2xl font-semibold text-zinc-900">Order not found</h1>
        <p className="text-sm text-zinc-600 mt-2">{error || 'Verify your order reference.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/shop')}
          className="mt-6 px-5 py-2.5 rounded-lg bg-zinc-900 text-white text-sm font-medium"
        >
          Continue Shopping
        </button>
      </div>
    );
  }

  const digitalItems = order.items.filter((i) => i.productType === 'digital' && i.digitalAssetUrl);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-20 space-y-8">
      <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-100">
          <div className="flex items-start gap-3.5">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
                Payment Verified · {order.paymentMethod.replace(/\s*\(Test\)/gi, '')}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-900 mt-1">
                Order {order.orderNumber} Confirmed
              </h1>
              <p className="text-sm text-zinc-600 mt-1">
                A confirmation email has been dispatched to{' '}
                <span className="font-medium text-zinc-900">{order.customerEmail}</span>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowEmailPreview((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            <span>{showEmailPreview ? 'Hide Email Receipt' : 'View Confirmation Email'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 text-sm">
          <div>
            <div className="text-xs text-zinc-500 mb-1">Fulfillment Status</div>
            <div className="inline-flex items-center gap-1.5 font-medium text-zinc-900">
              <PackageCheck className="w-4 h-4 text-blue-700" aria-hidden="true" />
              <span
                className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md border ${
                  formatOrderStatusMeta(order.status).badgeClass
                }`}
              >
                {formatOrderStatusMeta(order.status).label}
              </span>
            </div>
          </div>

          <div>
            <div className="text-xs text-zinc-500 mb-1">Razorpay Payment ID</div>
            <div className="font-mono text-xs text-zinc-900 break-all">
              {order.razorpayPaymentId}
            </div>
          </div>

          <div>
            <div className="text-xs text-zinc-500 mb-1">Email Dispatch</div>
            <div className="text-xs font-medium text-zinc-900">
              {order.emailStatus === 'sent_smtp'
                ? 'Delivered via SMTP'
                : 'Confirmation Generated & Logged'}
            </div>
          </div>
        </div>
      </div>

      <OrderTrackingPanel order={order} />

      {showEmailPreview && (
        <section
          className="bg-white border border-zinc-200 rounded-2xl overflow-hidden"
          aria-label="Confirmation Email Preview"
        >
          <div className="px-6 py-3 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between text-xs text-zinc-600">
            <span>
              To: <span className="font-medium text-zinc-900">{order.customerEmail}</span> ·
              Subject: Order {order.orderNumber} Confirmed — Kova Goods
            </span>
          </div>
          <div
            data-preserve-surface="true"
            className="p-4 sm:p-6 bg-white text-zinc-900 overflow-x-auto"
            dangerouslySetInnerHTML={{ __html: order.emailHtml }}
          />
        </section>
      )}

      {digitalItems.length > 0 && (
        <section className="bg-zinc-50 border border-zinc-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-zinc-900">
            Instant Digital Downloads
          </h2>
          <div className="divide-y divide-zinc-200">
            {digitalItems.map((item, idx) => (
              <div
                key={`${item.productId}-${idx}`}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-medium text-zinc-900">{item.name}</div>
                  <div className="text-xs text-zinc-500">
                    {item.digitalAssetName || 'Digital License Package'}
                  </div>
                </div>
                <a
                  href={item.digitalAssetUrl || '#'}
                  download
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download Asset</span>
                </a>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Itemized Receipt & Shipping */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
        <section className="md:col-span-7 bg-white border border-zinc-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-zinc-900">Items Ordered</h2>
          <div className="divide-y divide-zinc-100">
            {order.items.map((item, idx) => {
              const colorSwatch = item.selection.color
                ? getColorSwatchStyle(item.selection.color)
                : null;
              return (
                <div key={`${item.productId}-${idx}`} className="py-3.5 flex items-center gap-4">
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
                    <div className="text-sm font-medium text-zinc-900 truncate">{item.name}</div>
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
                          <span className="text-zinc-700 font-medium">{item.selection.color}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="font-mono text-sm font-medium text-zinc-900 tabular-nums">
                    {formatInr(item.priceInr * item.quantity)}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-zinc-200 space-y-2 text-sm">
            <div className="flex justify-between text-zinc-600">
              <span>Subtotal</span>
              <span className="font-mono text-zinc-900 tabular-nums">
                {formatInr(order.subtotalInr)}
              </span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>Shipping</span>
              <span className="font-mono text-zinc-900 tabular-nums">
                {order.shippingInr === 0 ? 'Free' : formatInr(order.shippingInr)}
              </span>
            </div>
            <div className="pt-2 border-t border-zinc-200 flex justify-between font-semibold text-zinc-900">
              <span>Total Paid</span>
              <span className="font-mono tabular-nums">{formatInr(order.totalInr)}</span>
            </div>
          </div>
        </section>

        <section className="md:col-span-5 bg-white border border-zinc-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-zinc-900">
            Customer &amp; Delivery
          </h2>
          <div className="text-sm text-zinc-600 space-y-1">
            <div className="font-medium text-zinc-900">{order.customerName}</div>
            <div>{order.customerEmail}</div>
            <div>{order.customerPhone}</div>
          </div>

          {order.shippingAddress ? (
            <div className="pt-4 border-t border-zinc-100 text-sm text-zinc-600 leading-relaxed">
              <div className="text-xs uppercase tracking-wider text-zinc-400 mb-1">
                Shipping To
              </div>
              <div>{order.shippingAddress.line1}</div>
              {order.shippingAddress.line2 && <div>{order.shippingAddress.line2}</div>}
              <div>
                {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
                {order.shippingAddress.postalCode}
              </div>
              <div>{order.shippingAddress.country}</div>
            </div>
          ) : (
            <div className="pt-4 border-t border-zinc-100 text-sm text-zinc-600">
              Digital delivery — no physical shipment required.
            </div>
          )}

          <div className="pt-4">
            <button
              type="button"
              onClick={() => onNavigate('/shop')}
              className="w-full py-2.5 px-4 rounded-lg bg-zinc-900 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
            >
              Continue Shopping
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
