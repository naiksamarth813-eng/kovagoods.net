import { useCallback, useEffect, useRef, useState } from 'react';
import type { CartItem, CartSelection, Order, Product, ProductType } from './types/store';
import {
  addItemToCart,
  buildCartItemKey,
  calculateCartTotals,
  removeCartItem,
  updateCartItemQuantity,
} from './lib/cart';
import { checkAdminSession, fetchProducts, toggleProductLikeApi } from './lib/api';
import { resolveProductImage } from './lib/catalog';
import {
  normalizeHeartCount,
  readSavedLikedProductIds,
  saveLikedProductIds,
  saveProductLikedState,
} from './lib/likes';
import { getOrCreateRatingVisitorId } from './lib/ratings';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { AdminPage } from './pages/AdminPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { OrderHistory } from './components/OrderHistory';
import { PolicyPage } from './pages/PolicyPage';
import { ContactPage } from './pages/ContactPage';
import { POLICY_DOCUMENTS, type PolicySlug } from './lib/policies';
import {
  loadSavedOrderHistory,
  saveOrderHistory,
  upsertOrderHistoryEntry,
} from './lib/orderHistory';
import { IntroSplash } from './components/IntroSplash';
import Lightfall from './components/Lightfall';
import {
  detectPrefersReducedMotion,
  isHomePath,
  markIntroSplashSeen,
  readIntroSplashSeen,
  shouldShowIntroSplash,
} from './lib/introSplash';
import {
  applyDocumentTheme,
  getLightfallConfig,
  readSavedTheme,
  saveTheme,
  type StoreTheme,
} from './lib/theme';

const CART_STORAGE_KEY = 'kova_store_cart_v1';
const REMOVED_PRODUCT_IDS = new Set(['mto-acid-02', 'mto-mug-04']);

function loadSavedCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as CartItem[]).filter((item) => !REMOVED_PRODUCT_IDS.has(item.productId));
  } catch {
    return [];
  }
}

export default function App() {
  const [locationUrl, setLocationUrl] = useState(() => window.location.pathname + window.location.search);
  const [searchQuery, setSearchQuery] = useState(
    () => new URLSearchParams(window.location.search).get('q') || ''
  );
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [likedProductIds, setLikedProductIds] = useState<Set<string>>(
    () => new Set(readSavedLikedProductIds())
  );
  const likedProductIdsRef = useRef(likedProductIds);
  likedProductIdsRef.current = likedProductIds;
  const [cart, setCart] = useState<CartItem[]>(loadSavedCart);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [adminAuth, setAdminAuth] = useState<{
    status: 'checking' | 'authenticated' | 'unauthenticated';
    configured: boolean;
  }>({ status: 'checking', configured: true });
  const [showIntroSplash, setShowIntroSplash] = useState(() =>
    shouldShowIntroSplash({
      pathname: window.location.pathname,
      search: window.location.search,
      hasSeenSession: readIntroSplashSeen(),
      prefersReducedMotion: detectPrefersReducedMotion(),
    })
  );
  const [theme, setTheme] = useState<StoreTheme>(() => {
    const initial = readSavedTheme();
    applyDocumentTheme(initial);
    return initial;
  });
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(max-width: 767px)');
    if (!mq) return;
    const update = () => setIsMobileViewport(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    applyDocumentTheme(theme);
    saveTheme(theme);
  }, [theme]);

  const handleThemeChange = useCallback((next: StoreTheme) => {
    applyDocumentTheme(next);
    saveTheme(next);
    setTheme(next);
  }, []);

  const handleIntroSplashComplete = useCallback(() => {
    markIntroSplashSeen();
    setShowIntroSplash(false);
  }, []);

  const refreshProducts = useCallback(async () => {
    try {
      const visitorId = getOrCreateRatingVisitorId();
      const { products: list, likedProductIds: serverLiked } = await fetchProducts(visitorId);
      setProducts(list);
      const nextLiked = new Set(serverLiked);
      likedProductIdsRef.current = nextLiked;
      setLikedProductIds(nextLiked);
      saveLikedProductIds(nextLiked);
      setCart((prev) => {
        if (prev.length === 0) return prev;
        const byId = new Map(list.map((p) => [p.id, p]));
        return prev
          .filter((item) => byId.has(item.productId))
          .map((item) => {
            const latest = byId.get(item.productId)!;
            const availableColors = latest.variants.colors ?? [];
            const hasValidColor =
              availableColors.length === 0 ||
              (item.selection.color && availableColors.includes(item.selection.color));
            const nextColor = hasValidColor ? item.selection.color : availableColors[0];
            const nextSelection = { ...item.selection, color: nextColor };
            return {
              ...item,
              key: buildCartItemKey(latest.id, nextSelection),
              selection: nextSelection,
              name: latest.name,
              priceInr: latest.priceInr,
              stock: latest.stock,
              image: resolveProductImage(latest, nextColor),
            };
          });
      });
    } catch (err) {
      console.error('Failed to fetch products:', err);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    void refreshProducts();
  }, [refreshProducts]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    const onPopState = () => {
      const nextUrl = window.location.pathname + window.location.search;
      setLocationUrl(nextUrl);
      const q = new URLSearchParams(window.location.search).get('q');
      if (q !== null) {
        setSearchQuery(q);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string, options?: { replace?: boolean }) => {
    const parsed = new URL(path, 'http://localhost');
    const nextQ = parsed.searchParams.get('q');
    if (nextQ !== null) {
      setSearchQuery(nextQ);
    }
    if (path !== window.location.pathname + window.location.search) {
      if (options?.replace) {
        window.history.replaceState({}, '', path);
      } else {
        window.history.pushState({}, '', path);
      }
      setLocationUrl(path);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleAddToCart = useCallback(
    (product: Product, selection: CartSelection, quantity: number) => {
      setCart((prev) => addItemToCart(prev, product, selection, quantity));
      setCartDrawerOpen(true);
    },
    []
  );

  const handleQuickAdd = useCallback(
    (product: Product) => {
      if (product.variants.phoneModels && product.variants.phoneModels.length > 0) {
        navigate(`/product/${product.slug}`);
        return;
      }
      const defaultSelection: CartSelection = {
        size: product.variants.sizes?.[0],
        color: product.variants.colors?.[0],
      };
      handleAddToCart(product, defaultSelection, 1);
    },
    [handleAddToCart, navigate]
  );

  const handleToggleLike = useCallback((productId: string, nextLiked: boolean) => {
    const prevLiked = likedProductIdsRef.current;
    const wasLiked = prevLiked.has(productId);
    const nextLikedSet = new Set(prevLiked);
    if (nextLiked) {
      nextLikedSet.add(productId);
    } else {
      nextLikedSet.delete(productId);
    }
    likedProductIdsRef.current = nextLikedSet;
    setLikedProductIds(nextLikedSet);
    saveProductLikedState(productId, nextLiked);

    if (nextLiked !== wasLiked) {
      const delta = nextLiked ? 1 : -1;
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? { ...p, likeCount: normalizeHeartCount(normalizeHeartCount(p.likeCount) + delta) }
            : p
        )
      );
    }

    const visitorId = getOrCreateRatingVisitorId();
    void toggleProductLikeApi(productId, { visitorId, liked: nextLiked })
      .then((summary) => {
        setProducts((prev) =>
          prev.map((p) =>
            p.id === summary.productId
              ? { ...p, likeCount: normalizeHeartCount(summary.likeCount) }
              : p
          )
        );
        setLikedProductIds((prev) => {
          const synced = new Set(prev);
          if (summary.liked) {
            synced.add(summary.productId);
          } else {
            synced.delete(summary.productId);
          }
          likedProductIdsRef.current = synced;
          saveLikedProductIds(synced);
          return synced;
        });
      })
      .catch(() => {
        // Keep optimistic and localStorage state if network temporarily fails
      });
  }, []);

  const handleOrderComplete = useCallback(
    (order: Order) => {
      setCart([]);
      saveOrderHistory(upsertOrderHistoryEntry(loadSavedOrderHistory(), order));
      void refreshProducts();
      navigate(`/order/${encodeURIComponent(order.orderNumber)}`);
    },
    [navigate, refreshProducts]
  );

  const parsedUrl = new URL(locationUrl, 'http://localhost');
  const pathname = parsedUrl.pathname;
  const searchParams = parsedUrl.searchParams;
  const isAdminPath = pathname === '/admin' || pathname.startsWith('/admin/');
  const totals = calculateCartTotals(cart);

  useEffect(() => {
    if (showIntroSplash && !isHomePath(pathname)) {
      markIntroSplashSeen();
      setShowIntroSplash(false);
    }
  }, [pathname, showIntroSplash]);

  useEffect(() => {
    let pageTitle = 'Kova Goods — Curated Physical Objects & Digital Craft';
    if (pathname === '/shop') {
      const category = searchParams.get('category');
      pageTitle = category ? `${category} — Kova Goods` : 'Catalog — Kova Goods';
    } else if (pathname.startsWith('/product/')) {
      const slug = decodeURIComponent(pathname.slice('/product/'.length));
      const matched = products.find((p) => p.slug === slug || p.id === slug);
      pageTitle = matched ? `${matched.name} — Kova Goods` : 'Product — Kova Goods';
    } else if (pathname === '/checkout') {
      pageTitle = 'Checkout — Kova Goods';
    } else if (pathname === '/orders' || pathname === '/track') {
      pageTitle = pathname === '/track' ? 'Track Order — Kova Goods' : 'Order History — Kova Goods';
    } else if (pathname.startsWith('/order/')) {
      const orderNumber = decodeURIComponent(pathname.slice('/order/'.length));
      pageTitle = `Order ${orderNumber} — Kova Goods`;
    } else if (
      pathname === '/privacy-policy' ||
      pathname === '/refund-policy' ||
      pathname === '/shipping-policy' ||
      pathname === '/terms-and-conditions'
    ) {
      const slug = pathname.slice(1) as PolicySlug;
      pageTitle = `${POLICY_DOCUMENTS[slug].title} — Kova Goods`;
    } else if (pathname === '/contact') {
      pageTitle = 'Contact Us — Kova Goods';
    } else if (isAdminPath) {
      pageTitle = 'Admin — Kova Goods';
    }

    document.title = pageTitle;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) {
      ogTitle.setAttribute('content', pageTitle);
    }
  }, [pathname, searchParams, products, isAdminPath]);

  useEffect(() => {
    if (!isAdminPath) {
      setAdminAuth((prev) => ({ ...prev, status: 'checking' }));
      return;
    }
    let cancelled = false;
    setAdminAuth((prev) => ({ ...prev, status: 'checking' }));
    checkAdminSession()
      .then((session) => {
        if (cancelled) return;
        setAdminAuth({
          status: session.authenticated ? 'authenticated' : 'unauthenticated',
          configured: session.configured,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setAdminAuth({ status: 'unauthenticated', configured: false });
      });
    return () => {
      cancelled = true;
    };
  }, [isAdminPath]);

  useEffect(() => {
    if (!isAdminPath || adminAuth.status === 'checking') return;
    if (adminAuth.status === 'unauthenticated' && pathname !== '/admin/login') {
      navigate('/admin/login', { replace: true });
    } else if (adminAuth.status === 'authenticated' && pathname === '/admin/login') {
      navigate('/admin', { replace: true });
    }
  }, [isAdminPath, adminAuth.status, pathname, navigate]);

  const handleRequireAdminLogin = useCallback(() => {
    setAdminAuth((prev) => ({ ...prev, status: 'unauthenticated' }));
    navigate('/admin/login', { replace: true });
  }, [navigate]);

  const handleAdminLoginSuccess = useCallback(() => {
    setAdminAuth({ status: 'authenticated', configured: true });
    navigate('/admin', { replace: true });
  }, [navigate]);

  const renderPage = () => {
    if (pathname === '/' || pathname === '') {
      return (
        <HomePage
          products={products}
          loading={loadingProducts}
          theme={theme}
          likedProductIds={likedProductIds}
          onThemeChange={handleThemeChange}
          onNavigate={navigate}
          onQuickAdd={handleQuickAdd}
          onToggleLike={handleToggleLike}
        />
      );
    }

    if (pathname === '/shop') {
      const initialCategory = searchParams.get('category') || 'All';
      const rawType = searchParams.get('type');
      const initialType: 'all' | ProductType =
        rawType === 'physical' || rawType === 'digital' ? rawType : 'all';

      return (
        <CatalogPage
          products={products}
          loading={loadingProducts}
          initialCategory={initialCategory}
          initialType={initialType}
          searchQuery={searchQuery}
          likedProductIds={likedProductIds}
          onSearchChange={setSearchQuery}
          onNavigate={navigate}
          onQuickAdd={handleQuickAdd}
          onToggleLike={handleToggleLike}
        />
      );
    }

    if (pathname.startsWith('/product/')) {
      const slug = decodeURIComponent(pathname.slice('/product/'.length));
      return (
        <ProductDetailPage
          productIdOrSlug={slug}
          likedProductIds={likedProductIds}
          onNavigate={navigate}
          onAddToCart={handleAddToCart}
          onToggleLike={handleToggleLike}
        />
      );
    }

    if (pathname === '/checkout') {
      return (
        <CheckoutPage
          cart={cart}
          onNavigate={navigate}
          onOrderComplete={handleOrderComplete}
        />
      );
    }

    if (pathname === '/orders' || pathname === '/track') {
      const initialOrderNumber = searchParams.get('order') || '';
      return (
        <OrderHistory
          initialOrderNumber={initialOrderNumber}
          onNavigate={navigate}
          mode="page"
        />
      );
    }

    if (pathname.startsWith('/order/')) {
      const orderNumber = decodeURIComponent(pathname.slice('/order/'.length));
      return <OrderConfirmationPage orderNumber={orderNumber} onNavigate={navigate} />;
    }

    if (
      pathname === '/privacy-policy' ||
      pathname === '/refund-policy' ||
      pathname === '/shipping-policy' ||
      pathname === '/terms-and-conditions'
    ) {
      return <PolicyPage slug={pathname.slice(1) as 'privacy-policy' | 'refund-policy' | 'shipping-policy' | 'terms-and-conditions'} onNavigate={navigate} />;
    }

    if (pathname === '/contact') {
      return <ContactPage onNavigate={navigate} />;
    }

    if (isAdminPath) {
      if (adminAuth.status === 'checking') {
        return (
          <div className="max-w-md mx-auto px-4 pt-20">
            <div
              className="h-64 bg-white border border-zinc-200 rounded-2xl animate-pulse"
              aria-label="Verifying admin session"
            />
          </div>
        );
      }

      if (adminAuth.status !== 'authenticated' || pathname === '/admin/login') {
        return (
          <AdminLoginPage
            configured={adminAuth.configured}
            onLoginSuccess={handleAdminLoginSuccess}
            onNavigate={navigate}
          />
        );
      }

      return (
        <AdminPage
          onCatalogUpdated={() => void refreshProducts()}
          onSessionExpired={handleRequireAdminLogin}
          onSignedOut={handleRequireAdminLogin}
        />
      );
    }

    return (
      <HomePage
        products={products}
        loading={loadingProducts}
        theme={theme}
        likedProductIds={likedProductIds}
        onThemeChange={handleThemeChange}
        onNavigate={navigate}
        onQuickAdd={handleQuickAdd}
        onToggleLike={handleToggleLike}
      />
    );
  };

  const isHome = isHomePath(pathname);
  const splashActive = showIntroSplash && isHome;
  const siteLightfallConfig = getLightfallConfig(theme, isMobileViewport ? 'mobile' : 'desktop');

  return (
    <>
      {splashActive && (
        <IntroSplash onComplete={handleIntroSplashComplete} />
      )}
      <div className="min-h-screen flex flex-col relative bg-transparent text-zinc-900 store-shell transition-colors duration-300">
        <div
          data-testid="site-lightfall-bg"
          data-lightfall-mode={theme}
          data-lightfall-viewport={isMobileViewport ? 'mobile' : 'desktop'}
          className="fixed inset-0 z-0 pointer-events-none bg-[#FAFAFA] dark:bg-black transition-colors duration-300"
          aria-hidden="true"
        >
          {isHome && !splashActive && <Lightfall {...siteLightfallConfig} />}
        </div>

        <Navbar
          currentPath={pathname}
          cartCount={totals.itemCount}
          products={products}
          searchQuery={searchQuery}
          theme={theme}
          onThemeChange={handleThemeChange}
          onSearchChange={setSearchQuery}
          onNavigate={navigate}
          onOpenCart={() => setCartDrawerOpen(true)}
        />

        <main className="flex-1 relative z-10">{renderPage()}</main>

        <Footer onNavigate={navigate} />

        <CartDrawer
          open={cartDrawerOpen}
          items={cart}
          onClose={() => setCartDrawerOpen(false)}
          onUpdateQuantity={(key, qty) => setCart((prev) => updateCartItemQuantity(prev, key, qty))}
          onRemoveItem={(key) => setCart((prev) => removeCartItem(prev, key))}
          onCheckout={() => {
            setCartDrawerOpen(false);
            navigate('/checkout');
          }}
        />
      </div>
    </>
  );
}
