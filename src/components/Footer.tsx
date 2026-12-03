import { useState, type FormEvent } from 'react';
import { CheckCircle2, Mail } from 'lucide-react';
import { subscribeNewsletter } from '../lib/api';
import { POLICY_FOOTER_LINKS, SELLER_DETAILS } from '../lib/policies';
import { validateNewsletterEmail } from '../lib/validation';

interface FooterProps {
  onNavigate: (path: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subscribedEmail, setSubscribedEmail] = useState<string | null>(null);

  const handleNewsletterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateNewsletterEmail(email);
    if (!check.valid) {
      setError(check.error || 'Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await subscribeNewsletter(check.normalizedEmail);
      setSubscribedEmail(res.email);
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to subscribe right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="relative z-10 border-t border-zinc-200 bg-white mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Newsletter Signup */}
        <section
          aria-labelledby="footer-newsletter-heading"
          className="pb-10 mb-10 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
        >
          <div className="max-w-md space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Newsletter
            </p>
            <h2
              id="footer-newsletter-heading"
              className="font-display text-lg sm:text-xl font-semibold tracking-tight text-zinc-900"
            >
              Stay updated on new drops &amp; restocks
            </h2>
            <p className="text-sm text-zinc-600">
              Occasional notes when small-batch tees and carryalls restock.
            </p>
          </div>

          <div className="w-full lg:max-w-md">
            {subscribedEmail ? (
              <div
                role="status"
                data-testid="footer-newsletter-success"
                className="px-4 py-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-sm">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="font-semibold">You&apos;re subscribed!</div>
                    <div className="text-xs mt-0.5 opacity-90">
                      Updates will be sent to{' '}
                      <span className="font-mono font-medium">{subscribedEmail}</span>.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSubscribedEmail(null)}
                  className="text-xs font-medium underline underline-offset-2 shrink-0 hover:opacity-80"
                >
                  Change
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleNewsletterSubmit}
                noValidate
                className="space-y-2"
                data-testid="footer-newsletter-form"
              >
                <label htmlFor="footer-newsletter-email" className="sr-only">
                  Email address
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Mail
                      className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="footer-newsletter-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="you@example.com"
                      aria-label="Email address"
                      aria-invalid={Boolean(error)}
                      className="w-full h-10 pl-9 pr-3 text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-blue-700 focus:ring-1 focus:ring-blue-700"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-10 px-5 rounded-lg bg-zinc-900 text-white hover:bg-blue-700 disabled:opacity-60 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
                  >
                    {submitting ? 'Subscribing...' : 'Subscribe'}
                  </button>
                </div>
                {error && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {error}
                  </p>
                )}
              </form>
            )}
          </div>
        </section>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8">
          <div className="sm:col-span-2">
            <div className="font-display text-lg font-bold tracking-tight text-zinc-900 mb-3">
              Kova Goods
            </div>
            <p className="text-sm text-zinc-600 max-w-md leading-relaxed">
              Small-batch made-to-order apparel and everyday carryalls. Dispatched within 5-7
              business days.
            </p>
            <div className="mt-4 space-y-1 text-xs text-zinc-500">
              {SELLER_DETAILS.sellerName !== SELLER_DETAILS.storeName && (
                <div className="font-medium text-zinc-700">{SELLER_DETAILS.sellerName}</div>
              )}
              <div>Keshav Nagar, Mundhwa, Pune, Maharashtra, India</div>
              <div>9704665975 &amp; 7066179493</div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">
              Storefront
            </h3>
            <ul className="space-y-2 text-sm text-zinc-600">
              <li>
                <a
                  href="/shop"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/shop');
                  }}
                  className="hover:text-zinc-900 transition-colors"
                >
                  All Products
                </a>
              </li>
              <li>
                <a
                  href="/shop?category=Apparel"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/shop?category=Apparel');
                  }}
                  className="hover:text-zinc-900 transition-colors"
                >
                  Apparel
                </a>
              </li>
              <li>
                <a
                  href="/shop?category=Accessories"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/shop?category=Accessories');
                  }}
                  className="hover:text-zinc-900 transition-colors"
                >
                  Accessories
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">
              Policies
            </h3>
            <ul className="space-y-2 text-sm text-zinc-600">
              {POLICY_FOOTER_LINKS.map((link) => (
                <li key={link.path}>
                  <a
                    href={link.path}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(link.path);
                    }}
                    className="hover:text-zinc-900 transition-colors"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">
              Operations
            </h3>
            <ul className="space-y-2 text-sm text-zinc-600">
              <li>
                <a
                  href="/admin"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/admin');
                  }}
                  className="hover:text-zinc-900 transition-colors"
                >
                  Admin Console
                </a>
              </li>
              <li>
                <a
                  href="/orders"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/orders');
                  }}
                  className="hover:text-zinc-900 transition-colors"
                >
                  Order History
                </a>
              </li>
              <li>
                <a
                  href="/checkout"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/checkout');
                  }}
                  className="hover:text-zinc-900 transition-colors"
                >
                  Checkout
                </a>
              </li>
              <li className="text-zinc-500">{SELLER_DETAILS.email}</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-zinc-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500">
          <span>© 2026 {SELLER_DETAILS.sellerName}. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
}
