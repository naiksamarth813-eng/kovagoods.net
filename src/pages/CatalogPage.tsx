import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Product, ProductType } from '../types/store';
import { extractCategories, filterAndSortProducts, type SortOption } from '../lib/catalog';
import { ProductCard } from '../components/ProductCard';

interface CatalogPageProps {
  products: Product[];
  loading: boolean;
  initialCategory?: string;
  initialType?: 'all' | ProductType;
  searchQuery: string;
  likedProductIds?: Set<string>;
  onSearchChange: (next: string) => void;
  onNavigate: (path: string) => void;
  onQuickAdd: (product: Product) => void;
  onToggleLike?: (productId: string, nextLiked: boolean) => void;
}

export function CatalogPage({
  products,
  loading,
  initialCategory = 'All',
  initialType = 'all',
  searchQuery,
  likedProductIds,
  onSearchChange,
  onNavigate,
  onQuickAdd,
  onToggleLike,
}: CatalogPageProps) {
  const [category, setCategory] = useState(initialCategory);
  const [productType, setProductType] = useState<'all' | ProductType>(initialType);
  const [sort, setSort] = useState<SortOption>('featured');

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setProductType(initialType);
  }, [initialType]);

  const categories = extractCategories(products);
  const filtered = filterAndSortProducts(products, {
    search: searchQuery,
    category,
    productType,
    sort,
  });

  const resetFilters = () => {
    onSearchChange('');
    setCategory('All');
    setProductType('all');
    setSort('featured');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-zinc-200">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-zinc-900">
            Product Catalog
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Browse made-to-order apparel and everyday tote bags. Ships in 5–7 business days.
          </p>
        </div>

        <div className="text-xs font-mono text-zinc-500 tabular-nums" data-testid="catalog-count">
          Showing {filtered.length} of {products.length} items
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="py-6 space-y-4">
        <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by name, description, or tag..."
              aria-label="Filter catalog products"
              className="w-full pl-10 pr-9 py-2.5 text-sm bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center p-1 bg-zinc-100 rounded-lg"
              role="group"
              aria-label="Filter by product format"
            >
              {(['all', 'physical', 'digital'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setProductType(type)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    productType === type
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {type === 'all' ? 'All Formats' : type === 'physical' ? 'Physical' : 'Digital'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="catalog-sort" className="text-xs font-medium text-zinc-600">
                Sort
              </label>
              <select
                id="catalog-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortOption)}
                className="px-3 py-2 text-xs font-medium bg-white border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400 hover:text-zinc-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="bg-white border border-zinc-200 rounded-xl aspect-[4/5] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center my-6">
          <h2 className="font-display text-lg font-semibold text-zinc-900">
            No matching products found
          </h2>
          <p className="text-sm text-zinc-600 mt-1">
            Try clearing your search query or switching category filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {filtered.map((product) => (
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
    </div>
  );
}
