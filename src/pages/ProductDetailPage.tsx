import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, Clock, Download, Minus, Plus, RotateCcw, Ruler, Truck, X } from 'lucide-react';
import type { CartSelection, Product, ProductRatingSummary, Review } from '../types/store';
import {
  fetchProductDetail,
  fetchProductRatingSummary,
  saveProductRatingApi,
  submitProductReview,
} from '../lib/api';
import { validateRequiredCartSelection } from '../lib/cart';
import { formatInr, getStockSummary, resolveProductImage } from '../lib/catalog';
import { getColorSwatchStyle } from '../lib/colors';
import { getApparelSizeChart } from '../lib/sizeChart';
import {
  formatRatingCaption,
  getOrCreateRatingVisitorId,
  readSavedProductRating,
  saveProductRating,
} from '../lib/ratings';
import { validateReviewForm } from '../lib/validation';
import { ProductImage } from '../components/ProductImage';
import PeekRating from '../components/PeekRating';
import PulseHeart from '../components/PulseHeart';
import { normalizeHeartCount } from '../lib/likes';

interface ProductDetailPageProps {
  productIdOrSlug: string;
  likedProductIds?: Set<string>;
  onNavigate: (path: string) => void;
  onAddToCart: (product: Product, selection: CartSelection, quantity: number) => void;
  onToggleLike?: (productId: string, nextLiked: boolean) => void;
}

export function ProductDetailPage({
  productIdOrSlug,
  likedProductIds,
  onNavigate,
  onAddToCart,
  onToggleLike,
}: ProductDetailPageProps) {
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [manualGalleryImage, setManualGalleryImage] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<string | undefined>(undefined);
  const [selectedColor, setSelectedColor] = useState<string | undefined>(undefined);
  const [selectedPhoneModel, setSelectedPhoneModel] = useState<string>('');
  const [phoneModelError, setPhoneModelError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const [localLiked, setLocalLiked] = useState(false);

  const [quickRating, setQuickRating] = useState(0);
  const [ratingSummary, setRatingSummary] = useState<ProductRatingSummary>({
    averageRating: 0,
    ratingCount: 0,
    userRating: 0,
  });

  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewErrors, setReviewErrors] = useState<Record<string, string>>({});
  const [reviewSubmitError, setReviewSubmitError] = useState<string | null>(null);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setManualGalleryImage(null);
    setSelectedPhoneModel('');
    setPhoneModelError(null);
    setQuantity(1);
    setSizeChartOpen(false);
    setLocalLiked(false);
    setQuickRating(0);
    setRatingSummary({ averageRating: 0, ratingCount: 0, userRating: 0 });
    setReviews([]);
    setReviewRating(0);
    setReviewAuthor('');
    setReviewTitle('');
    setReviewComment('');
    setReviewErrors({});
    setReviewSubmitError(null);
    setReviewSubmitted(false);

    const visitorId = getOrCreateRatingVisitorId();

    fetchProductDetail(productIdOrSlug, visitorId)
      .then(async ({ product: loaded, reviews: loadedReviews, liked: loadedLiked }) => {
        if (!active) return;
        const savedLocal = readSavedProductRating(loaded.id);
        setProduct(loaded);
        setReviews(loadedReviews);
        setLocalLiked(Boolean(loadedLiked));
        setQuickRating(savedLocal);
        setRatingSummary({
          averageRating: loaded.avgRating,
          ratingCount: loaded.reviewCount,
          userRating: savedLocal,
        });
        setSelectedSize(loaded.variants.sizes?.[0]);
        setSelectedColor(loaded.variants.colors?.[0]);

        try {
          const summary = await fetchProductRatingSummary(loaded.id, visitorId);
          if (!active) return;
          if (summary.userRating > 0) {
            saveProductRating(loaded.id, summary.userRating);
            setQuickRating(summary.userRating);
            setRatingSummary(summary);
          } else if (savedLocal > 0) {
            const synced = await saveProductRatingApi(loaded.id, {
              visitorId,
              rating: savedLocal,
            });
            if (!active) return;
            setRatingSummary(synced);
          } else {
            setRatingSummary(summary);
          }
        } catch {
          // keep localStorage state if rating endpoint is temporarily unavailable
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load product.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [productIdOrSlug]);

  const handleAdd = () => {
    if (!product) return;
    const selectionCheck = validateRequiredCartSelection(product, {
      size: selectedSize,
      color: selectedColor,
      phoneModel: selectedPhoneModel,
    });
    if (!selectionCheck.valid) {
      setPhoneModelError(
        selectionCheck.error || 'Please select your phone model before adding to cart.'
      );
      document.getElementById('pdp-phone-model')?.focus();
      return;
    }
    setPhoneModelError(null);
    const hasModels = Boolean(product.variants.phoneModels && product.variants.phoneModels.length > 0);
    onAddToCart(
      product,
      {
        size: selectedSize,
        color: selectedColor,
        phoneModel: hasModels ? selectedPhoneModel : undefined,
      },
      quantity
    );
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1800);
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!product) return;

    const validation = validateReviewForm({
      authorName: reviewAuthor,
      rating: reviewRating,
      title: reviewTitle,
      comment: reviewComment,
    });
    if (!validation.valid) {
      setReviewErrors(validation.errors);
      setReviewSubmitError(null);
      return;
    }

    setReviewSubmitting(true);
    setReviewErrors({});
    setReviewSubmitError(null);
    setReviewSubmitted(false);

    try {
      const res = await submitProductReview(product.id, {
        authorName: reviewAuthor.trim(),
        rating: reviewRating,
        title: reviewTitle.trim(),
        comment: reviewComment.trim(),
      });
      setProduct(res.product);
      setReviews(res.reviews);
      setReviewRating(0);
      setReviewAuthor('');
      setReviewTitle('');
      setReviewComment('');
      setReviewSubmitted(true);
      try {
        const refreshedSummary = await fetchProductRatingSummary(
          product.id,
          getOrCreateRatingVisitorId()
        );
        setRatingSummary(refreshedSummary);
      } catch {
        // ignore secondary refresh errors
      }
    } catch (err) {
      setReviewSubmitError(err instanceof Error ? err.message : 'Unable to submit review right now.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleQuickRate = async (nextRating: number) => {
    if (!product) return;
    setQuickRating(nextRating);
    saveProductRating(product.id, nextRating);
    setRatingSummary((prev) => ({
      ...prev,
      userRating: nextRating,
    }));

    try {
      const summary = await saveProductRatingApi(product.id, {
        visitorId: getOrCreateRatingVisitorId(),
        rating: nextRating,
      });
      setRatingSummary(summary);
    } catch {
      // localStorage persistence remains intact if network call fails
    }
  };

  const handleHeartChange = (nextLiked: boolean, nextCount: number) => {
    if (!product) return;
    setLocalLiked(nextLiked);
    setProduct((prev) =>
      prev ? { ...prev, likeCount: normalizeHeartCount(nextCount) } : prev
    );
    onToggleLike?.(product.id, nextLiked);
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <div className="lg:col-span-6 aspect-[4/5] bg-[#F4F4F5] rounded-2xl animate-pulse" />
          <div className="lg:col-span-6 h-96 bg-white border border-zinc-200 rounded-2xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 text-center">
        <h1 className="font-display text-2xl font-semibold text-zinc-900">Product not found</h1>
        <p className="text-sm text-zinc-600 mt-2">{error || 'This item may have been removed.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/shop')}
          className="mt-6 px-5 py-2.5 rounded-lg bg-zinc-900 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          Back to Catalog
        </button>
      </div>
    );
  }

  const stock = getStockSummary(product);
  const maxQty = product.productType === 'digital' ? 10 : Math.max(1, product.stock);
  const sizeChart = getApparelSizeChart(product);
  const phoneModels = product.variants.phoneModels ?? [];
  const hasPhoneModels = phoneModels.length > 0;
  const descriptionLines = product.description
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const colorResolvedImage = resolveProductImage(product, selectedColor);
  const currentImage = manualGalleryImage ?? colorResolvedImage;
  const galleryImages = Array.from(
    new Set([
      ...product.images,
      ...Object.values(product.variants.colorImages ?? {}).map((u) => u.trim()).filter(Boolean),
    ])
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-20">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs text-zinc-500 mb-8" aria-label="Breadcrumb">
        <button
          type="button"
          onClick={() => onNavigate('/shop')}
          className="inline-flex items-center gap-1 text-zinc-600 hover:text-zinc-900 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Catalog</span>
        </button>
        <span aria-hidden="true">/</span>
        <button
          type="button"
          onClick={() => onNavigate(`/shop?category=${encodeURIComponent(product.category)}`)}
          className="hover:text-zinc-900 transition-colors"
        >
          {product.category}
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-900 font-medium truncate">{product.name}</span>
      </nav>

      {/* Main Split: Gallery + Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Image Gallery */}
        <div className="lg:col-span-6 space-y-4">
          <div
            data-preserve-surface="true"
            className="aspect-[4/5] w-full bg-white border border-zinc-200 rounded-2xl overflow-hidden flex items-center justify-center p-4 sm:p-6"
          >
            <ProductImage
              src={currentImage}
              fallbackSrc={product.images[0]}
              alt={selectedColor ? `${product.name} — ${selectedColor}` : product.name}
              className="w-full h-full object-contain object-center"
            />
          </div>

          {galleryImages.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              {galleryImages.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  data-preserve-surface="true"
                  onClick={() => setManualGalleryImage(img)}
                  aria-label={`View gallery image ${idx + 1} for ${product.name}`}
                  className={`w-20 aspect-[4/5] rounded-lg overflow-hidden border-2 bg-white p-1 flex items-center justify-center shrink-0 transition-colors ${
                    currentImage === img
                      ? 'border-blue-700'
                      : 'border-zinc-200 hover:border-zinc-400'
                  }`}
                >
                  <ProductImage
                    src={img}
                    fallbackSrc={product.images[0]}
                    alt={`${product.name} thumbnail ${idx + 1}`}
                    className="w-full h-full object-contain object-center"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-6 bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 lg:sticky lg:top-24 space-y-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-zinc-500 mb-2">
              <span>{product.category}</span>
              <span aria-hidden="true">·</span>
              <span>{product.productType === 'digital' ? 'Digital Edition' : 'Physical Object'}</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900 text-balance">
              {product.name}
            </h1>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-2xl font-semibold text-zinc-900 tabular-nums">
                  {formatInr(product.priceInr)}
                </span>
                {product.compareAtPriceInr && product.compareAtPriceInr > product.priceInr && (
                  <span className="font-mono text-sm text-zinc-400 line-through tabular-nums">
                    {formatInr(product.compareAtPriceInr)}
                  </span>
                )}
              </div>

              <div data-testid="pdp-pulse-heart">
                <PulseHeart
                  liked={likedProductIds ? likedProductIds.has(product.id) : localLiked}
                  count={normalizeHeartCount(product.likeCount)}
                  onChange={handleHeartChange}
                  showCount
                  icon="heart"
                  idleOutline
                  size={26}
                  corner={32}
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
                />
              </div>
            </div>

            <div
              className="mt-1.5 flex flex-wrap items-end gap-3"
              data-testid="pdp-price-rating"
            >
              <PeekRating
                value={quickRating}
                onChange={handleQuickRate}
                count={5}
                shape="star"
                labels={['Poor', 'Fair', 'Good', 'Great', 'Superb']}
                activeColor="#f5b400"
                idleColor="#a1a1aa"
                tipColor="#27272a"
                tipTextColor="#f5f5f5"
                size={22}
                lift={6}
                magnify={1.15}
                riseDuration={320}
                popScale={1.3}
                showTip
                allowClear
                ariaLabel={`Rate ${product.name}`}
              />
              <span
                className="text-xs font-medium text-zinc-500 pb-1.5"
                data-testid="pdp-price-rating-status"
              >
                {formatRatingCaption({
                  userRating: quickRating,
                  averageRating: ratingSummary.averageRating,
                  ratingCount: ratingSummary.ratingCount,
                })}
              </span>
            </div>

            <div
              className={`mt-2 text-xs font-medium ${
                stock.code === 'out_of_stock'
                  ? 'text-red-700'
                  : stock.code === 'low_stock'
                  ? 'text-amber-700'
                  : 'text-emerald-700'
              }`}
              data-testid="pdp-stock-status"
            >
              {stock.label}
            </div>
          </div>

          <div
            className="px-3.5 py-2.5 rounded-lg bg-zinc-50 border border-zinc-200 text-xs text-zinc-800 font-medium flex items-center gap-2"
            data-testid="pdp-made-to-order-note"
          >
            <Clock className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />
            <span>Made to order. Ships in 5-7 business days.</span>
          </div>

          {descriptionLines.length > 1 ? (
            <div className="space-y-2" data-testid="pdp-product-details">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                Product details
              </h2>
              <ul className="list-disc pl-4 space-y-1.5 text-sm text-zinc-600 leading-relaxed">
                {descriptionLines.map((line, index) => {
                  const colonIndex = line.indexOf(':');
                  if (colonIndex > 0 && colonIndex < 24) {
                    const labelPart = line.slice(0, colonIndex + 1);
                    const detailPart = line.slice(colonIndex + 1);
                    return (
                      <li key={index}>
                        <strong className="font-semibold text-zinc-800">{labelPart}</strong>
                        {detailPart}
                      </li>
                    );
                  }
                  return <li key={index}>{line}</li>;
                })}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-zinc-600 leading-relaxed">{product.description}</p>
          )}

          {/* Variant Selectors */}
          {product.variants.sizes && product.variants.sizes.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-xs font-medium text-zinc-700">
                  {product.productType === 'digital' ? 'License / Format' : 'Size / Configuration'}
                </div>
                {sizeChart && (
                  <button
                    type="button"
                    onClick={() => setSizeChartOpen(true)}
                    data-testid="pdp-size-chart-link"
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
                  >
                    <Ruler className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Size chart</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {product.variants.sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      selectedSize === size
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          )}

          {product.variants.colors && product.variants.colors.length > 0 && (
            <div>
              <div className="text-xs font-medium text-zinc-700 mb-2">
                {product.productType === 'digital'
                  ? 'Package'
                  : hasPhoneModels
                  ? 'Design'
                  : 'Color'}
                {selectedColor ? `: ${selectedColor}` : ''}
              </div>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label={hasPhoneModels ? 'Design options' : 'Color swatches'}
              >
                {product.variants.colors.map((color) => {
                  const swatch = getColorSwatchStyle(color);
                  const designImage = hasPhoneModels
                    ? product.variants.colorImages?.[color]?.trim()
                    : undefined;
                  const isSelected = selectedColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedColor(color);
                        setManualGalleryImage(null);
                      }}
                      className={`inline-flex items-center gap-2 ${
                        designImage ? 'px-2.5 py-1.5' : 'px-3 py-2'
                      } text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                        isSelected
                          ? 'border-blue-700 bg-blue-50 text-blue-800'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                      }`}
                    >
                      {designImage && (
                        <span
                          data-preserve-surface="true"
                          className="w-7 h-9 rounded bg-white border border-zinc-200 p-0.5 flex items-center justify-center overflow-hidden shrink-0"
                        >
                          <ProductImage
                            src={designImage}
                            fallbackSrc={product.images[0]}
                            alt=""
                            className="w-full h-full object-contain object-center"
                          />
                        </span>
                      )}
                      {product.productType !== 'digital' && (
                        <span
                          aria-hidden="true"
                          className={`w-4 h-4 rounded-full shrink-0 border ${
                            swatch.isLight ? 'border-zinc-300' : 'border-black/15'
                          }`}
                          style={{ background: swatch.background }}
                        />
                      )}
                      <span>{color}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {hasPhoneModels && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <label htmlFor="pdp-phone-model" className="text-xs font-medium text-zinc-700">
                  Phone Model <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <span className="text-[11px] text-zinc-500">Required</span>
              </div>
              <select
                id="pdp-phone-model"
                value={selectedPhoneModel}
                onChange={(e) => {
                  setSelectedPhoneModel(e.target.value);
                  if (e.target.value) {
                    setPhoneModelError(null);
                  }
                }}
                required
                aria-required="true"
                aria-invalid={Boolean(phoneModelError)}
                className={`w-full h-11 px-3.5 text-sm bg-white border rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-700 ${
                  phoneModelError ? 'border-red-500' : 'border-zinc-200'
                }`}
              >
                <option value="">Select your phone model</option>
                {phoneModels.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
              {phoneModelError && (
                <p
                  role="alert"
                  data-testid="pdp-phone-model-error"
                  className="text-xs font-medium text-red-600 mt-1.5"
                >
                  {phoneModelError}
                </p>
              )}
            </div>
          )}

          {/* Quantity & Add to Cart */}
          <div className="pt-2 flex items-center gap-3">
            <div className="inline-flex items-center border border-zinc-200 rounded-lg h-11">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="w-10 h-full inline-flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center font-mono text-sm font-medium text-zinc-900 tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                aria-label="Increase quantity"
                className="w-10 h-full inline-flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!stock.purchasable}
              onClick={handleAdd}
              className="flex-1 h-11 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
            >
              {addedFeedback ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Added to Cart</span>
                </>
              ) : (
                <span>{stock.purchasable ? 'Add to Cart' : 'Out of Stock'}</span>
              )}
            </button>
          </div>

          <div className="pt-4 border-t border-zinc-100 text-xs text-zinc-600 space-y-2.5">
            <div className="flex items-center gap-2">
              {product.productType === 'digital' ? (
                <>
                  <Download className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />
                  <span>Instant download link + license key sent immediately after payment.</span>
                </>
              ) : (
                <>
                  <Truck className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />
                  <span>Free insured shipping on orders over {formatInr(3000)}.</span>
                </>
              )}
            </div>

            {hasPhoneModels && (
              <div className="flex items-start gap-2 pt-2 border-t border-zinc-100" data-testid="pdp-returns-note">
                <RotateCcw className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <div className="font-medium text-zinc-800">Returns</div>
                  <p>
                    Damaged, defective, or wrong items are replaced or refunded within 48 hours of
                    delivery.
                  </p>
                  <p className="text-zinc-800 font-medium">
                    Please double-check your phone model before ordering. We cannot accept returns
                    for a wrong model selection.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Specifications */}
      <div className="mt-16 pt-12 border-t border-zinc-200">
        <div className="max-w-2xl">
          <h2 className="font-display text-xl font-semibold text-zinc-900 mb-4">
            Specifications
          </h2>
          {product.specs.length === 0 ? (
            <p className="text-sm text-zinc-600">Standard studio edition specifications.</p>
          ) : (
            <dl className="divide-y divide-zinc-200 border-t border-b border-zinc-200">
              {product.specs.map((spec) => (
                <div key={spec.label} className="py-3.5 flex justify-between gap-4 text-sm">
                  <dt className="text-zinc-500">{spec.label}</dt>
                  <dd className="text-zinc-900 font-medium text-right">{spec.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>

      {/* Customer Ratings & Reviews */}
      <section
        className="mt-16 pt-12 border-t border-zinc-200"
        aria-labelledby="pdp-reviews-heading"
        data-testid="pdp-reviews-section"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-6 sm:p-7 space-y-6">
            <div>
              <h2
                id="pdp-reviews-heading"
                className="font-display text-xl font-semibold text-zinc-900"
              >
                Customer Rating &amp; Reviews
              </h2>
              <div className="mt-3 flex items-center gap-3">
                <PeekRating
                  readOnly
                  lift={0}
                  value={product.reviewCount > 0 ? Math.round(product.avgRating) : 0}
                  count={5}
                  shape="star"
                  activeColor="#f5b400"
                  idleColor="#a1a1aa"
                  size={22}
                />
                <span className="text-sm font-medium text-zinc-700" data-testid="pdp-rating-summary">
                  {product.reviewCount > 0
                    ? `${product.avgRating.toFixed(1)} out of 5 (${product.reviewCount} ${
                        product.reviewCount === 1 ? 'review' : 'reviews'
                      })`
                    : 'No reviews yet'}
                </span>
              </div>
            </div>

            <form
              onSubmit={handleReviewSubmit}
              noValidate
              className="pt-5 border-t border-zinc-100 space-y-4"
              data-testid="pdp-review-form"
            >
              <div>
                <div className="text-xs font-medium text-zinc-700 mb-1">Rate this product</div>
                <PeekRating
                  value={reviewRating}
                  onChange={(next) => {
                    setReviewRating(next);
                    setReviewSubmitted(false);
                    if (reviewErrors.rating) {
                      setReviewErrors((prev) => ({ ...prev, rating: '' }));
                    }
                  }}
                  count={5}
                  shape="star"
                  labels={['Poor', 'Fair', 'Good', 'Great', 'Superb']}
                  activeColor="#f5b400"
                  idleColor="#a1a1aa"
                  tipColor="#27272a"
                  tipTextColor="#f5f5f5"
                  size={30}
                  lift={7}
                  magnify={1.15}
                  riseDuration={320}
                  popScale={1.3}
                  showTip
                  allowClear
                  ariaLabel="Product star rating"
                />
                {reviewErrors.rating && (
                  <p role="alert" className="text-xs font-medium text-red-600 mt-1">
                    {reviewErrors.rating}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="review-author" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Your name
                </label>
                <input
                  id="review-author"
                  type="text"
                  value={reviewAuthor}
                  onChange={(e) => {
                    setReviewAuthor(e.target.value);
                    if (reviewErrors.authorName) {
                      setReviewErrors((prev) => ({ ...prev, authorName: '' }));
                    }
                  }}
                  placeholder="Aarav Mehta"
                  className="w-full h-10 px-3 text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-blue-700 focus:ring-1 focus:ring-blue-700"
                />
                {reviewErrors.authorName && (
                  <p role="alert" className="text-xs font-medium text-red-600 mt-1">
                    {reviewErrors.authorName}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="review-title" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Headline
                </label>
                <input
                  id="review-title"
                  type="text"
                  value={reviewTitle}
                  onChange={(e) => {
                    setReviewTitle(e.target.value);
                    if (reviewErrors.title) {
                      setReviewErrors((prev) => ({ ...prev, title: '' }));
                    }
                  }}
                  placeholder="Great weight and print finish"
                  className="w-full h-10 px-3 text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-blue-700 focus:ring-1 focus:ring-blue-700"
                />
                {reviewErrors.title && (
                  <p role="alert" className="text-xs font-medium text-red-600 mt-1">
                    {reviewErrors.title}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="review-comment" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Review
                </label>
                <textarea
                  id="review-comment"
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => {
                    setReviewComment(e.target.value);
                    if (reviewErrors.comment) {
                      setReviewErrors((prev) => ({ ...prev, comment: '' }));
                    }
                  }}
                  placeholder="Share how the fit, fabric, or quality held up."
                  className="w-full p-3 text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-blue-700 focus:ring-1 focus:ring-blue-700"
                />
                {reviewErrors.comment && (
                  <p role="alert" className="text-xs font-medium text-red-600 mt-1">
                    {reviewErrors.comment}
                  </p>
                )}
              </div>

              {reviewSubmitError && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {reviewSubmitError}
                </p>
              )}

              {reviewSubmitted && (
                <div
                  role="status"
                  data-testid="pdp-review-success"
                  className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700"
                >
                  Thank you — your rating and review have been published.
                </div>
              )}

              <button
                type="submit"
                disabled={reviewSubmitting}
                className="w-full h-10 px-4 rounded-lg bg-zinc-900 text-white hover:bg-blue-700 disabled:opacity-60 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
              >
                {reviewSubmitting ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {reviews.length === 0 ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 text-sm text-zinc-600">
                No customer reviews yet for {product.name}. Select a star rating to leave the first
                review.
              </div>
            ) : (
              reviews.map((review) => (
                <article
                  key={review.id}
                  className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <PeekRating
                      readOnly
                      lift={0}
                      value={review.rating}
                      count={5}
                      shape="star"
                      activeColor="#f5b400"
                      idleColor="#a1a1aa"
                      size={18}
                    />
                    <span className="text-xs font-mono text-zinc-500">
                      {new Date(review.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-zinc-900">
                    {review.title}
                  </h3>
                  <p className="text-sm text-zinc-600 leading-relaxed">{review.comment}</p>
                  <div className="text-xs font-medium text-zinc-500 pt-1">
                    {review.authorName}
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      </section>

      {sizeChart && sizeChartOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdp-size-chart-title"
          data-testid="pdp-size-chart-modal"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setSizeChartOpen(false);
            }
          }}
        >
          <div
            className="fixed inset-0 bg-zinc-950/50 backdrop-blur-[1px]"
            onClick={() => setSizeChartOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-md bg-white border border-zinc-200 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="pdp-size-chart-title"
                  className="font-display text-lg font-semibold text-zinc-900"
                >
                  {sizeChart.title}
                </h2>
                <p className="text-xs text-zinc-500 mt-1">All measurements in inches.</p>
              </div>
              <button
                type="button"
                onClick={() => setSizeChartOpen(false)}
                aria-label="Close size chart"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-x-auto border border-zinc-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 text-zinc-600 border-b border-zinc-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Size</th>
                    <th className="py-2.5 px-4 font-semibold">Chest (in)</th>
                    <th className="py-2.5 px-4 font-semibold">Length (in)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-zinc-900 font-mono tabular-nums">
                  {sizeChart.rows.map((row) => (
                    <tr key={row.size}>
                      <td className="py-2.5 px-4 font-sans font-semibold">{row.size}</td>
                      <td className="py-2.5 px-4">{row.chestInches}</td>
                      <td className="py-2.5 px-4">{row.lengthInches}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-zinc-600 leading-relaxed">{sizeChart.note}</p>
          </div>
        </div>
      )}
    </div>
  );
}
