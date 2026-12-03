import type { Product, ProductType } from '../types/store';

export type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'rating';

export interface CatalogFilterParams {
  search?: string;
  category?: string;
  productType?: 'all' | ProductType;
  sort?: SortOption;
}

export interface StockSummary {
  code: 'digital_instant' | 'in_stock' | 'low_stock' | 'out_of_stock';
  label: string;
  purchasable: boolean;
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function resolveProductImage(
  product: Pick<Product, 'images' | 'variants'>,
  selectedColor?: string
): string {
  const colorKey = selectedColor?.trim();
  if (colorKey && product.variants?.colorImages) {
    const exact = product.variants.colorImages[colorKey]?.trim();
    if (exact) {
      return exact;
    }
    const lowerKey = colorKey.toLowerCase();
    for (const [key, url] of Object.entries(product.variants.colorImages)) {
      if (key.trim().toLowerCase() === lowerKey && url?.trim()) {
        return url.trim();
      }
    }
  }
  return product.images[0] ?? '';
}

export function getStockSummary(product: Pick<Product, 'productType' | 'stock'>): StockSummary {
  if (product.productType === 'digital') {
    if (product.stock <= 0) {
      return {
        code: 'out_of_stock',
        label: 'License unavailable',
        purchasable: false,
      };
    }
    return {
      code: 'digital_instant',
      label: 'Instant digital download',
      purchasable: true,
    };
  }

  if (product.stock <= 0) {
    return {
      code: 'out_of_stock',
      label: 'Out of stock',
      purchasable: false,
    };
  }

  if (product.stock <= 5) {
    return {
      code: 'low_stock',
      label: `Low stock (${product.stock} left)`,
      purchasable: true,
    };
  }

  return {
    code: 'in_stock',
    label: `In stock (${product.stock} available)`,
    purchasable: true,
  };
}

export function getMatchedTags(product: Pick<Product, 'tags'>, query: string): string[] {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0 || !Array.isArray(product.tags)) {
    return [];
  }
  return product.tags.filter((tag) => {
    const lowerTag = tag.toLowerCase();
    return tokens.some((token) => lowerTag.includes(token));
  });
}

export function searchProducts(products: Product[], query: string): Product[] {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) {
    return products;
  }

  return products.filter((product) => {
    const tagsText = Array.isArray(product.tags) ? product.tags.join(' ') : '';
    const haystack = `${product.name} ${product.description} ${tagsText}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

export function filterAndSortProducts(
  products: Product[],
  params: CatalogFilterParams
): Product[] {
  const query = (params.search ?? '').trim();
  const category = (params.category ?? 'All').trim();
  const productType = params.productType ?? 'all';
  const sort = params.sort ?? 'featured';

  const queryMatched = query ? searchProducts(products, query) : products;

  const filtered = queryMatched.filter((product) => {
    if (category && category !== 'All' && product.category !== category) {
      return false;
    }

    if (productType !== 'all' && product.productType !== productType) {
      return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sort === 'price-asc') {
      return a.priceInr - b.priceInr;
    }
    if (sort === 'price-desc') {
      return b.priceInr - a.priceInr;
    }
    if (sort === 'rating') {
      if (b.avgRating !== a.avgRating) {
        return b.avgRating - a.avgRating;
      }
      return b.reviewCount - a.reviewCount;
    }
    // 'featured': featured first, then newest
    if (a.featured !== b.featured) {
      return a.featured ? -1 : 1;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });

  return sorted;
}

export function extractCategories(products: Product[]): string[] {
  const unique = new Set<string>();
  for (const product of products) {
    if (product.category.trim()) {
      unique.add(product.category.trim());
    }
  }
  return ['All', ...Array.from(unique).sort((a, b) => a.localeCompare(b))];
}
