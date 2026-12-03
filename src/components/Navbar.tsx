import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Lightbulb, Menu, Search, ShoppingBag, X } from 'lucide-react';
import type { Product } from '../types/store';
import { formatInr, getMatchedTags, searchProducts } from '../lib/catalog';
import { isPullCordLit, themeFromPullCord, type StoreTheme } from '../lib/theme';
import { ProductImage } from './ProductImage';
import PullCord from './kokonutui/pull-cord';

interface NavbarProps {
  currentPath: string;
  cartCount: number;
  products: Product[];
  searchQuery: string;
  theme: StoreTheme;
  onThemeChange: (next: StoreTheme) => void;
  onSearchChange: (next: string) => void;
  onNavigate: (path: string) => void;
  onOpenCart: () => void;
}

export function Navbar({
  currentPath,
  cartCount,
  products,
  searchQuery,
  theme,
  onThemeChange,
  onSearchChange,
  onNavigate,
  onOpenCart,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [cordOpen, setCordOpen] = useState(false);
  const desktopSearchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const themeCordRef = useRef<HTMLDivElement>(null);

  const navLinks = [
    { label: 'Home', path: '/' },
    { label: 'Catalog', path: '/shop' },
    { label: 'Apparel', path: '/shop?category=Apparel' },
    { label: 'Track Order', path: '/orders' },
    { label: 'Admin', path: '/admin' },
  ];

  const isActive = (linkPath: string) => {
    const fullCurrent = window.location.pathname + window.location.search;
    if (linkPath === '/') return currentPath === '/';
    if (linkPath.includes('?')) return fullCurrent === linkPath;
    if (linkPath === '/shop') return currentPath === '/shop' && !window.location.search;
    if (linkPath === '/orders') return currentPath === '/orders' || currentPath === '/track';
    return currentPath.startsWith(linkPath);
  };

  const trimmedQuery = searchQuery.trim();
  const filteredResults = useMemo(
    () => (trimmedQuery ? searchProducts(products, trimmedQuery) : []),
    [products, trimmedQuery]
  );

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      const inDesktop = desktopSearchRef.current?.contains(target);
      const inMobile = mobileSearchRef.current?.contains(target);
      const inCord = themeCordRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setSearchOpen(false);
      }
      if (!inCord) {
        setCordOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCordOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleLinkClick = (path: string) => {
    setMobileMenuOpen(false);
    setSearchOpen(false);
    onNavigate(path);
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    setSearchOpen(false);
    if (trimmedQuery) {
      onNavigate(`/shop?q=${encodeURIComponent(trimmedQuery)}`);
    } else {
      onNavigate('/shop');
    }
  };

  const handleSelectProduct = (slug: string) => {
    setMobileMenuOpen(false);
    setSearchOpen(false);
    onNavigate(`/product/${slug}`);
  };

  const renderSearchResults = () => {
    if (!searchOpen || !trimmedQuery) return null;

    return (
      <div
        className="absolute left-0 right-0 top-full mt-2 bg-white border border-zinc-200 rounded-xl shadow-lg overflow-hidden z-50"
        role="region"
        aria-label="Live product search results"
        data-testid="navbar-search-results"
      >
        {filteredResults.length === 0 ? (
          <div className="px-4 py-5 text-center">
            <p className="text-sm font-medium text-zinc-900">
              No products matching &ldquo;{trimmedQuery}&rdquo;
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              Try searching by product name, material description, or tag.
            </p>
          </div>
        ) : (
          <div>
            <div className="px-3.5 py-2 bg-zinc-50 border-b border-zinc-100 flex items-center justify-between text-[11px] font-medium text-zinc-500">
              <span>
                {filteredResults.length} matching{' '}
                {filteredResults.length === 1 ? 'product' : 'products'}
              </span>
              <span className="font-mono">Name · Description · Tags</span>
            </div>

            <ul className="max-h-80 overflow-y-auto divide-y divide-zinc-100">
              {filteredResults.slice(0, 6).map((product) => {
                const matchedTags = getMatchedTags(product, trimmedQuery);
                return (
                  <li key={product.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectProduct(product.slug)}
                      className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-zinc-50 transition-colors focus-visible:outline-none focus-visible:bg-zinc-50"
                    >
                      <div
                        data-preserve-surface="true"
                        className="w-10 aspect-[4/5] rounded-md bg-white border border-zinc-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden"
                      >
                        <ProductImage
                          src={product.images[0]}
                          alt={product.name}
                          className="w-full h-full object-contain object-center"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-zinc-900 truncate">
                          {product.name}
                        </div>
                        <div className="text-xs text-zinc-500 truncate">
                          {matchedTags.length > 0
                            ? `Tags: ${matchedTags.slice(0, 3).join(', ')}`
                            : product.description}
                        </div>
                      </div>

                      <div className="font-mono text-xs font-semibold text-zinc-900 tabular-nums shrink-0">
                        {formatInr(product.priceInr)}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>

            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                onNavigate(`/shop?q=${encodeURIComponent(trimmedQuery)}`);
              }}
              className="w-full px-3.5 py-2.5 text-xs font-semibold text-blue-700 bg-zinc-50 hover:bg-zinc-100 border-t border-zinc-100 text-center transition-colors"
            >
              View all {filteredResults.length}{' '}
              {filteredResults.length === 1 ? 'result' : 'results'} in Catalog
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-zinc-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-6">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('/');
          }}
          className="font-display text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
        >
          Kova Goods
        </a>

        {/* Zone 2: Primary Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 lg:gap-7 shrink-0" aria-label="Main navigation">
          {navLinks.map((link) => (
            <a
              key={link.path}
              href={link.path}
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick(link.path);
              }}
              className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors hover:text-zinc-900 py-1 border-b-2 ${
                isActive(link.path)
                  ? 'text-zinc-900 border-blue-700'
                  : 'text-zinc-600 border-transparent hover:border-zinc-300'
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Desktop Real-Time Product Search */}
        <div ref={desktopSearchRef} className="hidden md:block relative flex-1 max-w-sm">
          <form onSubmit={handleSearchSubmit} role="search">
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearchOpen(false);
                }
              }}
              placeholder="Search products, tags..."
              aria-label="Search products"
              className="w-full h-10 pl-9 pr-8 text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700 transition-colors [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  setSearchOpen(false);
                }}
                aria-label="Clear product search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          {renderSearchResults()}
        </div>

        {/* Zone 3: Theme Pull Cord & Cart Action */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div ref={themeCordRef} className="relative">
            <button
              type="button"
              onClick={() => setCordOpen((prev) => !prev)}
              aria-label={
                theme === 'dark'
                  ? 'Open theme pull cord (Black theme active)'
                  : 'Open theme pull cord (White theme active)'
              }
              aria-expanded={cordOpen}
              data-testid="navbar-theme-cord-trigger"
              title={theme === 'dark' ? 'Pull cord: Black theme' : 'Pull cord: White theme'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
            >
              <Lightbulb
                className={`w-4 h-4 ${theme === 'light' ? 'text-amber-500' : 'text-zinc-400'}`}
                aria-hidden="true"
              />
            </button>

            {cordOpen && (
              <div
                data-pull-cord="true"
                data-testid="navbar-theme-cord-popover"
                className="fixed right-4 top-[68px] md:absolute md:right-0 md:top-full md:mt-2 z-50 rounded-3xl shadow-2xl"
              >
                <PullCord
                  checked={isPullCordLit(theme)}
                  onCheckedChange={(lit) => onThemeChange(themeFromPullCord(lit))}
                  label="Website Theme"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Open shopping cart with ${cartCount} items`}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-zinc-900 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 min-h-[40px]"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Cart</span>
            <span className="font-mono text-xs tabular-nums" data-testid="nav-cart-count">
              ({cartCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Real-Time Product Search */}
      <div ref={mobileSearchRef} className="md:hidden px-4 pb-3 relative">
        <form onSubmit={handleSearchSubmit} role="search" className="relative">
          <Search
            className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setSearchOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearchOpen(false);
              }
            }}
            placeholder="Search products, tags..."
            aria-label="Search products"
            className="w-full h-10 pl-9 pr-8 text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700 [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                setSearchOpen(false);
              }}
              aria-label="Clear product search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>

        {renderSearchResults()}
      </div>

      {mobileMenuOpen && (
        <nav
          className="md:hidden border-t border-zinc-200 bg-white px-4 py-3 flex flex-col gap-1"
          aria-label="Mobile navigation"
        >
          {navLinks.map((link) => (
            <a
              key={link.path}
              href={link.path}
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick(link.path);
              }}
              className={`px-3 py-2.5 text-sm font-medium rounded-lg ${
                isActive(link.path)
                  ? 'bg-zinc-100 text-blue-700'
                  : 'text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}
