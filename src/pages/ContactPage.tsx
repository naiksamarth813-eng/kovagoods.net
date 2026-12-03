import { ArrowLeft, Clock, Mail, MapPin, Phone, ShieldAlert, Store } from 'lucide-react';
import { SELLER_DETAILS } from '../lib/policies';

interface ContactPageProps {
  onNavigate: (path: string) => void;
}

export function ContactPage({ onNavigate }: ContactPageProps) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-20 space-y-8">
      <nav className="flex items-center gap-2 text-xs text-zinc-500" aria-label="Breadcrumb">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1 text-zinc-600 hover:text-zinc-900 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Home</span>
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-900 font-medium">Contact Us</span>
      </nav>

      <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-10 space-y-8">
        <header className="pb-6 border-b border-zinc-200">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 mb-2">
            Kova Goods · Customer Support
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900">
            Contact Us
          </h1>
          <p className="text-sm text-zinc-600 mt-2 leading-relaxed">
            Have a question about your Kova Goods order, sizing, phone model selection,
            cancellation, or delivery? Reach out to our support team using the details below.
          </p>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              <Store className="w-4 h-4 text-zinc-700" aria-hidden="true" />
              <span>Store Name</span>
            </div>
            <p className="text-sm font-semibold text-zinc-900">
              {SELLER_DETAILS.sellerName === SELLER_DETAILS.storeName
                ? SELLER_DETAILS.storeName
                : `${SELLER_DETAILS.storeName} (${SELLER_DETAILS.sellerName})`}
            </p>
          </div>

          <div className="p-5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              <Clock className="w-4 h-4 text-zinc-700" aria-hidden="true" />
              <span>Support Hours</span>
            </div>
            <p className="text-sm font-semibold text-zinc-900">{SELLER_DETAILS.supportHours}</p>
          </div>

          <div className="p-5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              <Mail className="w-4 h-4 text-zinc-700" aria-hidden="true" />
              <span>Email</span>
            </div>
            <p className="text-sm font-semibold text-zinc-900">{SELLER_DETAILS.email}</p>
          </div>

          <div className="p-5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              <Phone className="w-4 h-4 text-zinc-700" aria-hidden="true" />
              <span>Phone</span>
            </div>
            <p className="text-sm font-semibold text-zinc-900">{SELLER_DETAILS.phone}</p>
          </div>

          <div className="sm:col-span-2 p-5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              <MapPin className="w-4 h-4 text-zinc-700" aria-hidden="true" />
              <span>Business Address</span>
            </div>
            <p className="text-sm font-semibold text-zinc-900">{SELLER_DETAILS.address}</p>
          </div>
        </div>

        <section className="pt-6 border-t border-zinc-200 space-y-3">
          <h2 className="font-display text-base font-semibold text-zinc-900">
            Quick Reminders for Order Support
          </h2>
          <ul className="list-disc pl-5 space-y-1.5 text-sm text-zinc-700">
            <li>
              <strong>Order Cancellations:</strong> Email {SELLER_DETAILS.email} with your order
              number within <strong>12 hours</strong> of placing your order, before production
              starts.
            </li>
            <li>
              <strong>Damaged, Defective, or Wrong Items:</strong> Email photos of the item and
              packaging to {SELLER_DETAILS.email} within <strong>48 hours</strong> of delivery so we
              can arrange a reprint, replacement, or refund.
            </li>
            <li>
              <strong>Production &amp; Delivery:</strong> Orders take 2–3 business days to produce
              and 3–5 business days to deliver across India (about 5–7 business days in total).
            </li>
          </ul>
        </section>

        <section
          className="pt-6 border-t border-zinc-200 space-y-3"
          aria-labelledby="grievance-officer-heading"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-zinc-700" aria-hidden="true" />
            <h2
              id="grievance-officer-heading"
              className="font-display text-base font-semibold text-zinc-900"
            >
              Grievance Officer
            </h2>
          </div>
          <div className="p-5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1.5 text-sm text-zinc-700">
            <p>
              <strong className="text-zinc-900">Name:</strong>{' '}
              {SELLER_DETAILS.grievanceOfficerName}
            </p>
            <p>
              <strong className="text-zinc-900">Email:</strong> {SELLER_DETAILS.email}
            </p>
            <p>
              <strong className="text-zinc-900">Phone:</strong> {SELLER_DETAILS.phone}
            </p>
            <p className="pt-1 text-zinc-600">
              We acknowledge complaints within 48 hours and aim to resolve them within one month.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
