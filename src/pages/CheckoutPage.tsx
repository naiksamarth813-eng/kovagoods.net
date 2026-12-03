import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import type { CartItem, CheckoutFormInput, Order } from '../types/store';
import { calculateCartTotals } from '../lib/cart';
import { formatInr } from '../lib/catalog';
import { getColorSwatchStyle } from '../lib/colors';
import { validateCheckoutForm } from '../lib/validation';
import { createRazorpayOrderApi, verifyRazorpayPaymentApi } from '../lib/api';
import { ProductImage } from '../components/ProductImage';
import { RazorpayTestModal } from '../components/RazorpayTestModal';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

interface CheckoutPageProps {
  cart: CartItem[];
  onNavigate: (path: string) => void;
  onOrderComplete: (order: Order) => void;
}

function loadRazorpaySdk(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutPage({ cart, onNavigate, onOrderComplete }: CheckoutPageProps) {
  const totals = calculateCartTotals(cart);

  const [form, setForm] = useState<CheckoutFormInput>({
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    shippingAddress: {
      line1: '',
      line2: '',
      city: '',
      state: '',
      postalCode: '',
      country: 'India',
    },
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [simulatorSession, setSimulatorSession] = useState<{
    open: boolean;
    razorpayOrderId: string;
    amountInr: number;
  }>({ open: false, razorpayOrderId: '', amountInr: 0 });

  if (cart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 text-center">
        <h1 className="font-display text-2xl font-semibold text-zinc-900">Your cart is empty</h1>
        <p className="text-sm text-zinc-600 mt-2">
          Add physical goods or digital craft editions before checking out.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/shop')}
          className="mt-6 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
        >
          Browse Catalog
        </button>
      </div>
    );
  }

  const orderItemsPayload = cart.map((item) => ({
    productId: item.productId,
    quantity: item.quantity,
    selection: item.selection,
  }));

  const finalizePaymentVerification = async (paymentPayload: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    paymentMethod: string;
  }) => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const { order } = await verifyRazorpayPaymentApi({
        ...paymentPayload,
        checkout: form,
        items: orderItemsPayload,
      });
      setSimulatorSession({ open: false, razorpayOrderId: '', amountInr: 0 });
      onOrderComplete(order);
    } catch (err) {
      setSimulatorSession({ open: false, razorpayOrderId: '', amountInr: 0 });
      setSubmitError(err instanceof Error ? err.message : 'Payment verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const validation = validateCheckoutForm(form, totals.hasPhysicalItems);
    setErrors(validation.errors);
    if (!validation.valid) {
      return;
    }

    setSubmitting(true);
    try {
      const orderResp = await createRazorpayOrderApi(orderItemsPayload);

      if (orderResp.mode === 'razorpay_live_test') {
        const sdkLoaded = await loadRazorpaySdk();
        if (sdkLoaded && window.Razorpay) {
          const rzp = new window.Razorpay({
            key: orderResp.keyId,
            amount: orderResp.amountPaise,
            currency: orderResp.currency,
            name: 'Kova Goods',
            description: 'Curated Physical & Digital Order',
            order_id: orderResp.razorpayOrderId,
            prefill: {
              name: form.customerName,
              email: form.customerEmail,
              contact: form.customerPhone,
            },
            theme: { color: '#1D4ED8' },
            handler: (response: {
              razorpay_order_id: string;
              razorpay_payment_id: string;
              razorpay_signature: string;
            }) => {
              void finalizePaymentVerification({
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
                paymentMethod: 'Razorpay · UPI / Card',
              });
            },
          });
          rzp.open();
          setSubmitting(false);
          return;
        }
      }

      // Built-in Razorpay Checkout
      setSimulatorSession({
        open: true,
        razorpayOrderId: orderResp.razorpayOrderId,
        amountInr: orderResp.totalInr,
      });
      setSubmitting(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to initialize payment.');
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-20">
      <div className="mb-8 pb-6 border-b border-zinc-200">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-zinc-900">
          Checkout
        </h1>
        <p className="text-sm text-zinc-600 mt-1">
          Complete your order securely via Razorpay (UPI &amp; Cards).
        </p>
      </div>

      {submitError && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700"
        >
          {submitError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <form onSubmit={handleSubmit} noValidate className="lg:col-span-7 space-y-8">
          {/* Contact Information */}
          <section className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-5">
            <h2 className="font-display text-lg font-semibold text-zinc-900">
              Contact Information
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="chk-name" className="block text-xs font-medium text-zinc-700 mb-1">
                  Full Name
                </label>
                <input
                  id="chk-name"
                  type="text"
                  value={form.customerName}
                  onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  placeholder="Rohan Kulkarni"
                />
                {errors.customerName && (
                  <p className="text-xs text-red-600 mt-1">{errors.customerName}</p>
                )}
              </div>

              <div>
                <label htmlFor="chk-email" className="block text-xs font-medium text-zinc-700 mb-1">
                  Email Address (Receipt &amp; Downloads)
                </label>
                <input
                  id="chk-email"
                  type="email"
                  value={form.customerEmail}
                  onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  placeholder="rohan@studio.in"
                />
                {errors.customerEmail && (
                  <p className="text-xs text-red-600 mt-1">{errors.customerEmail}</p>
                )}
              </div>

              <div>
                <label htmlFor="chk-phone" className="block text-xs font-medium text-zinc-700 mb-1">
                  Phone Number
                </label>
                <input
                  id="chk-phone"
                  type="tel"
                  value={form.customerPhone}
                  onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  placeholder="+91 98201 44510"
                />
                {errors.customerPhone && (
                  <p className="text-xs text-red-600 mt-1">{errors.customerPhone}</p>
                )}
              </div>
            </div>
          </section>

          {/* Shipping Address (only when physical goods are in cart) */}
          {totals.hasPhysicalItems ? (
            <section className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-5">
              <h2 className="font-display text-lg font-semibold text-zinc-900">
                Shipping Address
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="chk-line1" className="block text-xs font-medium text-zinc-700 mb-1">
                    Street Address
                  </label>
                  <input
                    id="chk-line1"
                    type="text"
                    value={form.shippingAddress.line1}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        shippingAddress: { ...form.shippingAddress, line1: e.target.value },
                      })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    placeholder="14 Linking Road, Bandra West"
                  />
                  {errors.line1 && <p className="text-xs text-red-600 mt-1">{errors.line1}</p>}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="chk-line2" className="block text-xs font-medium text-zinc-700 mb-1">
                    Apartment / Studio Suite (Optional)
                  </label>
                  <input
                    id="chk-line2"
                    type="text"
                    value={form.shippingAddress.line2 || ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        shippingAddress: { ...form.shippingAddress, line2: e.target.value },
                      })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    placeholder="Floor 3, Unit 302"
                  />
                </div>

                <div>
                  <label htmlFor="chk-city" className="block text-xs font-medium text-zinc-700 mb-1">
                    City
                  </label>
                  <input
                    id="chk-city"
                    type="text"
                    value={form.shippingAddress.city}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        shippingAddress: { ...form.shippingAddress, city: e.target.value },
                      })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    placeholder="Mumbai"
                  />
                  {errors.city && <p className="text-xs text-red-600 mt-1">{errors.city}</p>}
                </div>

                <div>
                  <label htmlFor="chk-state" className="block text-xs font-medium text-zinc-700 mb-1">
                    State
                  </label>
                  <input
                    id="chk-state"
                    type="text"
                    value={form.shippingAddress.state}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        shippingAddress: { ...form.shippingAddress, state: e.target.value },
                      })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    placeholder="Maharashtra"
                  />
                  {errors.state && <p className="text-xs text-red-600 mt-1">{errors.state}</p>}
                </div>

                <div>
                  <label htmlFor="chk-pin" className="block text-xs font-medium text-zinc-700 mb-1">
                    PIN / Postal Code
                  </label>
                  <input
                    id="chk-pin"
                    type="text"
                    value={form.shippingAddress.postalCode}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        shippingAddress: { ...form.shippingAddress, postalCode: e.target.value },
                      })
                    }
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    placeholder="400050"
                  />
                  {errors.postalCode && (
                    <p className="text-xs text-red-600 mt-1">{errors.postalCode}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-country" className="block text-xs font-medium text-zinc-700 mb-1">
                    Country
                  </label>
                  <input
                    id="chk-country"
                    type="text"
                    value={form.shippingAddress.country}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        shippingAddress: { ...form.shippingAddress, country: e.target.value },
                      })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                  {errors.country && <p className="text-xs text-red-600 mt-1">{errors.country}</p>}
                </div>
              </div>
            </section>
          ) : (
            <section className="bg-zinc-50 border border-zinc-200 rounded-2xl p-6 text-sm text-zinc-700">
              Your order contains digital products only. Download links and license keys will be
              delivered immediately on confirmation and via email.
            </section>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 px-6 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
          >
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>
              {submitting
                ? 'Preparing Razorpay Checkout...'
                : `Pay ${formatInr(totals.totalInr)} with Razorpay`}
            </span>
          </button>
        </form>

        {/* Order Summary Sidebar */}
        <aside className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-5 lg:sticky lg:top-24">
          <h2 className="font-display text-lg font-semibold text-zinc-900">Order Summary</h2>

          <div className="divide-y divide-zinc-100">
            {cart.map((item) => {
              const colorSwatch = item.selection.color
                ? getColorSwatchStyle(item.selection.color)
                : null;
              return (
                <div key={item.key} className="py-3.5 flex items-center gap-3.5">
                  <div
                    data-preserve-surface="true"
                    className="w-14 aspect-[4/5] rounded-lg overflow-hidden bg-white p-1 flex items-center justify-center border border-zinc-200 shrink-0"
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

          <div className="pt-4 border-t border-zinc-200 space-y-2.5 text-sm">
            <div className="flex justify-between text-zinc-600">
              <span>Subtotal</span>
              <span className="font-mono text-zinc-900 tabular-nums">
                {formatInr(totals.subtotalInr)}
              </span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>Shipping</span>
              <span className="font-mono text-zinc-900 tabular-nums">
                {totals.shippingInr === 0 ? 'Free' : formatInr(totals.shippingInr)}
              </span>
            </div>
            <div className="pt-3 border-t border-zinc-200 flex justify-between text-base font-semibold text-zinc-900">
              <span>Total</span>
              <span className="font-mono tabular-nums">{formatInr(totals.totalInr)}</span>
            </div>
          </div>

          <div className="pt-2 flex items-center gap-2 text-xs text-zinc-500">
            <ShieldCheck className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
            <span>Supports UPI, Visa, Mastercard, and RuPay via Razorpay.</span>
          </div>
        </aside>
      </div>

      <RazorpayTestModal
        open={simulatorSession.open}
        razorpayOrderId={simulatorSession.razorpayOrderId}
        amountInr={simulatorSession.amountInr}
        customerEmail={form.customerEmail}
        customerPhone={form.customerPhone}
        onSuccess={(payload) => void finalizePaymentVerification(payload)}
        onFailure={(reason) => {
          setSimulatorSession({ open: false, razorpayOrderId: '', amountInr: 0 });
          setSubmitError(reason);
        }}
        onCancel={() => {
          setSimulatorSession({ open: false, razorpayOrderId: '', amountInr: 0 });
        }}
      />
    </div>
  );
}
