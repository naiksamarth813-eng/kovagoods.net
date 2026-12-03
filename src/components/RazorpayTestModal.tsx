import { useState } from 'react';
import { CreditCard, ShieldCheck, Smartphone, X } from 'lucide-react';
import { formatInr } from '../lib/catalog';
import { signSimulatorRazorpayOrder } from '../lib/api';

interface RazorpayTestModalProps {
  open: boolean;
  razorpayOrderId: string;
  amountInr: number;
  customerEmail: string;
  customerPhone: string;
  onSuccess: (payload: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    paymentMethod: string;
  }) => void;
  onFailure: (reason: string) => void;
  onCancel: () => void;
}

export function RazorpayTestModal({
  open,
  razorpayOrderId,
  amountInr,
  customerEmail,
  customerPhone,
  onSuccess,
  onFailure,
  onCancel,
}: RazorpayTestModalProps) {
  const [method, setMethod] = useState<'upi' | 'card'>('upi');
  const [upiId, setUpiId] = useState('success@razorpay');
  const [cardNumber, setCardNumber] = useState('4111 1111 1111 1111');
  const [cardExpiry, setCardExpiry] = useState('12/28');
  const [cardCvv, setCardCvv] = useState('123');
  const [processing, setProcessing] = useState(false);

  if (!open) return null;

  const handleCompletePayment = async () => {
    setProcessing(true);
    try {
      if (method === 'upi' && !upiId.includes('@')) {
        onFailure('Enter a valid UPI ID (e.g. name@upi).');
        setProcessing(false);
        return;
      }
      if (method === 'card' && cardNumber.replace(/\s+/g, '').length < 12) {
        onFailure('Enter a valid 16-digit card number.');
        setProcessing(false);
        return;
      }

      const signed = await signSimulatorRazorpayOrder(razorpayOrderId);
      onSuccess({
        ...signed,
        paymentMethod: method === 'upi' ? 'Razorpay · UPI' : 'Razorpay · Card',
      });
    } catch (err) {
      onFailure(err instanceof Error ? err.message : 'Payment verification failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Razorpay Checkout"
    >
      <div className="w-full max-w-md bg-white rounded-xl border border-zinc-200 shadow-2xl overflow-hidden">
        <div
          data-preserve-surface="true"
          className="bg-zinc-900 text-white px-6 py-4 flex items-center justify-between"
        >
          <div>
            <div className="text-xs text-zinc-400 uppercase tracking-wider">
              Razorpay Checkout
            </div>
            <div className="font-display text-base font-semibold mt-0.5">Kova Goods</div>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-base font-semibold tabular-nums">
              {formatInr(amountInr)}
            </span>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel payment"
              className="p-1 rounded hover:bg-zinc-800 text-zinc-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-6 py-3 bg-zinc-50 border-b border-zinc-200 text-xs text-zinc-600 flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500">Order Reference</span>
            <span className="font-mono text-zinc-900 truncate">{razorpayOrderId}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500">Customer</span>
            <span className="text-zinc-700 truncate">{customerEmail} · {customerPhone}</span>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMethod('upi')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium transition-colors ${
                method === 'upi'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Smartphone className="w-4 h-4" aria-hidden="true" />
              <span>UPI / QR</span>
            </button>
            <button
              type="button"
              onClick={() => setMethod('card')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium transition-colors ${
                method === 'card'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <CreditCard className="w-4 h-4" aria-hidden="true" />
              <span>Card</span>
            </button>
          </div>

          {method === 'upi' ? (
            <div className="space-y-3">
              <div>
                <label htmlFor="rzp-upi-id" className="block text-xs font-medium text-zinc-700 mb-1">
                  UPI ID / VPA
                </label>
                <input
                  id="rzp-upi-id"
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  placeholder="success@razorpay"
                />
                <p className="text-xs text-zinc-500 mt-1.5">
                  Enter your UPI ID / VPA to complete your payment.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label htmlFor="rzp-card-num" className="block text-xs font-medium text-zinc-700 mb-1">
                  Card Number
                </label>
                <input
                  id="rzp-card-num"
                  type="text"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rzp-card-exp" className="block text-xs font-medium text-zinc-700 mb-1">
                    Expiry
                  </label>
                  <input
                    id="rzp-card-exp"
                    type="text"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>
                <div>
                  <label htmlFor="rzp-card-cvv" className="block text-xs font-medium text-zinc-700 mb-1">
                    CVV
                  </label>
                  <input
                    id="rzp-card-cvv"
                    type="password"
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus-visible:ring-blue-700"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 space-y-2">
            <button
              type="button"
              disabled={processing}
              onClick={handleCompletePayment}
              className="w-full py-3 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {processing ? 'Verifying Payment...' : `Pay ${formatInr(amountInr)}`}
            </button>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-xs text-zinc-500">
            <ShieldCheck className="w-4 h-4 text-zinc-400" aria-hidden="true" />
            <span>HMAC-SHA256 signature verified on server</span>
          </div>
        </div>
      </div>
    </div>
  );
}
