import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { CartItem } from '../types/store';
import { calculateCartTotals, FREE_SHIPPING_THRESHOLD_INR } from '../lib/cart';
import { formatInr } from '../lib/catalog';
import { getColorSwatchStyle } from '../lib/colors';
import { ProductImage } from './ProductImage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (key: string, quantity: number) => void;
  onRemoveItem: (key: string) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  const totals = calculateCartTotals(items);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping cart">
      <div
        className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-md bg-white h-full flex flex-col border-l border-zinc-200 shadow-xl">
        <div className="px-6 py-5 border-b border-zinc-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-zinc-900">Your Cart</h2>
            <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
              {totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {totals.hasPhysicalItems && totals.freeShippingRemainingInr > 0 && (
          <div className="px-6 py-3 bg-zinc-50 border-b border-zinc-200 text-xs text-zinc-600">
            Add{' '}
            <span className="font-mono font-semibold text-zinc-900 tabular-nums">
              {formatInr(totals.freeShippingRemainingInr)}
            </span>{' '}
            more for free shipping (orders over {formatInr(FREE_SHIPPING_THRESHOLD_INR)}).
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-zinc-100">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="w-10 h-10 text-zinc-300 mb-3 stroke-[1.5]" aria-hidden="true" />
              <p className="text-sm font-medium text-zinc-900">Your cart is empty</p>
              <p className="text-xs text-zinc-500 mt-1 max-w-[26ch]">
                Explore physical objects and digital craft tools in our catalog.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const colorSwatch = item.selection.color
                ? getColorSwatchStyle(item.selection.color)
                : null;

              return (
                <div key={item.key} className="py-4 flex gap-4">
                  <div
                    data-preserve-surface="true"
                    className="w-16 aspect-[4/5] rounded-lg overflow-hidden bg-white p-1 flex items-center justify-center shrink-0 border border-zinc-200"
                  >
                    <ProductImage
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-contain object-center"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-zinc-900 truncate">{item.name}</h3>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.key)}
                        aria-label={`Remove ${item.name} from cart`}
                        className="text-zinc-400 hover:text-red-600 p-1 -m-1 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="text-xs text-zinc-500 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>{item.productType === 'digital' ? 'Digital Download' : 'Physical'}</span>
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

                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center border border-zinc-200 rounded-lg">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.key, item.quantity - 1)}
                          aria-label={`Decrease quantity of ${item.name}`}
                          className="w-8 h-8 inline-flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span
                          className="w-8 text-center font-mono text-xs font-medium text-zinc-900 tabular-nums"
                          data-testid={`cart-qty-${item.productId}`}
                        >
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.key, item.quantity + 1)}
                          aria-label={`Increase quantity of ${item.name}`}
                          className="w-8 h-8 inline-flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="font-mono text-sm font-semibold text-zinc-900 tabular-nums">
                        {formatInr(item.priceInr * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {items.length > 0 && (
          <div className="p-6 border-t border-zinc-200 bg-zinc-50 space-y-3">
            <div className="flex items-center justify-between text-sm text-zinc-600">
              <span>Subtotal</span>
              <span className="font-mono text-zinc-900 tabular-nums">
                {formatInr(totals.subtotalInr)}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm text-zinc-600">
              <span>Shipping</span>
              <span className="font-mono text-zinc-900 tabular-nums">
                {totals.shippingInr === 0 ? 'Free' : formatInr(totals.shippingInr)}
              </span>
            </div>
            <div className="pt-3 border-t border-zinc-200 flex items-center justify-between text-base font-semibold text-zinc-900">
              <span>Total</span>
              <span className="font-mono tabular-nums">{formatInr(totals.totalInr)}</span>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="w-full mt-2 py-3 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
