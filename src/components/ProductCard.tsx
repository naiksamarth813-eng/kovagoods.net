import type { Product } from '../types/store';
import { formatInr, getStockSummary } from '../lib/catalog';
import { ProductImage } from './ProductImage';
import PulseHeart from './PulseHeart';

interface ProductCardProps {
  product: Product;
  liked?: boolean;
  onNavigate: (path: string) => void;
  onQuickAdd: (product: Product) => void;
  onToggleLike?: (productId: string, nextLiked: boolean) => void;
}

export function ProductCard({
  product,
  liked = false,
  onNavigate,
  onQuickAdd,
  onToggleLike,
}: ProductCardProps) {
  const stock = getStockSummary(product);
  const requiresModelSelection = Boolean(
    product.variants.phoneModels && product.variants.phoneModels.length > 0
  );

  return (
    <article className="group h-full flex flex-col bg-white border border-zinc-200 rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5">
      <a
        href={`/product/${product.slug}`}
        data-preserve-surface="true"
        onClick={(e) => {
          e.preventDefault();
          onNavigate(`/product/${product.slug}`);
        }}
        className="mx-3 mt-3 flex items-center justify-center aspect-[4/5] bg-white border border-zinc-200/80 rounded-lg p-3 sm:p-4 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
      >
        <ProductImage
          src={product.images[0]}
          alt={product.name}
          className="w-full h-full object-contain object-center"
        />
      </a>

      <div className="flex flex-col flex-1 p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span>{product.category}</span>
            <span aria-hidden="true">·</span>
            <span>{product.productType === 'digital' ? 'Digital' : 'Physical'}</span>
          </div>
          <PulseHeart
            liked={liked}
            count={product.likeCount ?? 50}
            onChange={(nextLiked) => onToggleLike?.(product.id, nextLiked)}
            showCount
            icon="heart"
            idleOutline
            size={22}
            corner={24}
            likedColor="#ff395c"
            idleColor="#8b8b93"
            pillColor="#232326"
            textColor="#f5f5f5"
            duration={560}
            dotSize={0.3}
            overshoot={1.7}
            beat={3}
            rollDuration={350}
            label={`Like ${product.name}`}
            className="shrink-0"
          />
        </div>

        <h3 className="font-display text-base font-semibold text-zinc-900 leading-snug mb-2">
          <a
            href={`/product/${product.slug}`}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/product/${product.slug}`);
            }}
            className="hover:text-blue-700 transition-colors focus-visible:outline-none focus-visible:underline"
          >
            {product.name}
          </a>
        </h3>

        <div className="mt-auto pt-3 border-t border-zinc-100 flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[15px] font-semibold text-zinc-900 tabular-nums">
              {formatInr(product.priceInr)}
            </span>
            {product.compareAtPriceInr && product.compareAtPriceInr > product.priceInr && (
              <span className="font-mono text-xs text-zinc-400 line-through tabular-nums">
                {formatInr(product.compareAtPriceInr)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!stock.purchasable}
            onClick={() => onQuickAdd(product)}
            aria-label={
              requiresModelSelection
                ? `Select phone model for ${product.name}`
                : `Add ${product.name} to cart`
            }
            className="px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 disabled:opacity-45 disabled:cursor-not-allowed bg-zinc-900 text-white hover:bg-blue-700"
          >
            {!stock.purchasable
              ? 'Sold Out'
              : requiresModelSelection
              ? 'Select Model'
              : 'Add to Cart'}
          </button>
        </div>
      </div>
    </article>
  );
}
