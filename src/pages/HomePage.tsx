import { ArrowRight } from 'lucide-react';
import type { Product } from '../types/store';
import { extractCategories } from '../lib/catalog';
import { isPullCordLit, themeFromPullCord, type StoreTheme } from '../lib/theme';
import { ProductCard } from '../components/ProductCard';
import { OrderHistory } from '../components/OrderHistory';
import PullCord from '../components/kokonutui/pull-cord';

interface HomePageProps {
  products: Product[];
  loading: boolean;
  theme: StoreTheme;
  likedProductIds?: Set<string>;
  onThemeChange: (next: StoreTheme) => void;
  onNavigate: (path: string) => void;
  onQuickAdd: (product: Product) => void;
  onToggleLike?: (productId: string, nextLiked: boolean) => void;
}

export function HomePage({
  products,
  loading,
  theme,
  likedProductIds,
  onThemeChange,
  onNavigate,
  onQuickAdd,
  onToggleLike,
}: HomePageProps) {
  const featuredList = products.filter((p) => p.featured);
  const featuredProducts =
    featuredList.length >= 6
      ? featuredList.slice(0, 6)
      : featuredList.length === 4
      ? featuredList
      : featuredList.slice(0, 3);
  const categories = extractCategories(products).filter((c) => c !== 'All');

  const categoryCounts = new Map<string, number>();
  for (const p of products) {
    categoryCounts.set(p.category, (categoryCounts.get(p.category) ?? 0) + 1);
  }

  return (
    <div className="space-y-20">
      {/* Hero Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          <div
            data-hero-card="true"
            className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-8 sm:p-10 lg:p-12 flex flex-col justify-center"
          >
            <div className="space-y-4">
              <p
                data-hero-eyebrow="true"
                className="text-xs font-medium uppercase tracking-wider text-zinc-500"
              >
                Made to order · Ships in 5-7 business days
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-tight text-zinc-900 leading-[1.12] text-balance">
                Welcome to Kova Goods
              </h1>
              <p
                data-hero-subtext="true"
                className="text-base sm:text-lg text-zinc-600 leading-relaxed max-w-sm"
              >
                Printed to order in India.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 gap-4 sm:gap-6">
            <a
              href="/shop?category=Apparel"
              data-preserve-surface="true"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/shop?category=Apparel');
              }}
              className="group rounded-2xl bg-[#0F1F3D] hover:bg-[#152B52] text-white p-5 sm:p-8 min-h-[260px] sm:min-h-[360px] flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
            >
              <div className="font-display text-xl sm:text-2xl lg:text-[1.75rem] font-bold tracking-tight uppercase">
                Apparel
              </div>

              <div className="my-auto py-4 flex items-center justify-center">
                <svg
                  viewBox="0 0 80 80"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="w-20 h-20 sm:w-28 sm:h-28 text-white/95 transition-transform duration-200 group-hover:scale-105"
                >
                  <path d="M27 14C30 21 50 21 53 14" />
                  <path d="M27 14L17 18L7 32L17 41L23 35V66H57V35L63 41L73 32L63 18L53 14" />
                  <path
                    d="M29 15.5C32.5 23.5 47.5 23.5 51 15.5"
                    strokeOpacity="0.55"
                    strokeWidth="1.6"
                  />
                </svg>
              </div>

              <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-white/90 group-hover:text-white">
                <span>Shop now</span>
                <ArrowRight
                  className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </div>
            </a>

            <a
              href="/shop?category=Accessories"
              data-preserve-surface="true"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/shop?category=Accessories');
              }}
              className="group rounded-2xl bg-[#F4C089] hover:bg-[#EEB477] text-zinc-900 p-5 sm:p-8 min-h-[260px] sm:min-h-[360px] flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
            >
              <div className="font-display text-xl sm:text-2xl lg:text-[1.75rem] font-bold tracking-tight uppercase">
                Accessories
              </div>

              <div className="my-auto py-4 flex items-center justify-center">
                <svg
                  viewBox="0 0 80 80"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="w-20 h-20 sm:w-28 sm:h-28 text-zinc-900 transition-transform duration-200 group-hover:scale-105"
                >
                  <path d="M28 30V21C28 14.373 33.373 9 40 9C46.627 9 52 14.373 52 21V30" />
                  <path d="M16 30H64L60 65C59.6 67.8 57.3 69.5 54.5 69.5H25.5C22.7 69.5 20.4 67.8 20 65L16 30Z" />
                  <line
                    x1="17"
                    y1="38"
                    x2="63"
                    y2="38"
                    strokeOpacity="0.55"
                    strokeWidth="1.6"
                  />
                </svg>
              </div>

              <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-zinc-900">
                <span>Shop now</span>
                <ArrowRight
                  className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </div>
            </a>
          </div>
        </div>

        {/* Category Strip */}
        {categories.length > 0 && (
          <div
            className={`mt-8 grid gap-3 ${
              categories.length === 3
                ? 'grid-cols-1 sm:grid-cols-3'
                : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
            }`}
          >
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => onNavigate(`/shop?category=${encodeURIComponent(cat)}`)}
                className="flex items-center justify-between px-4 py-3.5 bg-white border border-zinc-200 rounded-xl text-left hover:border-zinc-400 hover:bg-zinc-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
              >
                <span className="text-sm font-medium text-zinc-900 truncate">{cat}</span>
                <span className="font-mono text-xs text-zinc-500 tabular-nums ml-2">
                  {categoryCounts.get(cat) ?? 0}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Featured Products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" aria-labelledby="featured-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2
              id="featured-heading"
              className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900"
            >
              Made-to-Order Collection
            </h2>
            <p className="text-sm text-zinc-600 mt-1">
              Produced in small batches once you order. Ships in 5–7 business days.
            </p>
          </div>
          <a
            href="/shop"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/shop');
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
          >
            <span>View all {products.length} products</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="bg-white border border-zinc-200 rounded-xl h-80 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div
            className={
              featuredProducts.length === 4
                ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6'
                : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8'
            }
          >
            {featuredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                liked={likedProductIds?.has(product.id) ?? false}
                onNavigate={onNavigate}
                onQuickAdd={onQuickAdd}
                onToggleLike={onToggleLike}
              />
            ))}
          </div>
        )}
      </section>

      {/* Order History / Check Order */}
      <OrderHistory onNavigate={onNavigate} mode="embedded" />

      {/* Interactive Theme Pull Cord */}
      <section
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
        aria-labelledby="theme-cord-heading"
      >
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="max-w-md space-y-2 text-center md:text-left">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Interactive Theme Switch
            </p>
            <h2
              id="theme-cord-heading"
              className="font-display text-2xl font-semibold tracking-tight text-zinc-900"
            >
              Switch between white &amp; black theme
            </h2>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Grab and pull the lamp cord down to turn off the lights and switch the site into black
              theme. Pull it again anytime to turn the white theme back on.
            </p>
            <p className="text-xs font-mono text-zinc-500 pt-1" data-testid="home-active-theme-label">
              Active theme: {theme === 'dark' ? 'Black Theme' : 'White Theme'}
            </p>
          </div>

          <div data-pull-cord="true" data-testid="home-theme-pull-cord" className="shrink-0">
            <PullCord
              checked={isPullCordLit(theme)}
              onCheckedChange={(lit) => onThemeChange(themeFromPullCord(lit))}
              label="Website Theme"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
