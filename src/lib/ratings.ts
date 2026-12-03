export const PRODUCT_RATINGS_STORAGE_KEY = 'kova_product_ratings_v1';
export const RATING_VISITOR_ID_KEY = 'kova_rating_visitor_id_v1';

export function clampStarRating(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(5, Math.round(num)));
}

export function readSavedProductRatings(
  storage?: Pick<Storage, 'getItem'> | null
): Record<string, number> {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!target) return {};
    const raw = target.getItem(PRODUCT_RATINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const clamped = clampStarRating(v);
      if (clamped > 0) out[k] = clamped;
    }
    return out;
  } catch {
    return {};
  }
}

export function readSavedProductRating(
  productId: string,
  storage?: Pick<Storage, 'getItem'> | null
): number {
  if (!productId) return 0;
  const map = readSavedProductRatings(storage);
  return map[productId] ?? 0;
}

export function saveProductRating(
  productId: string,
  rating: number,
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): Record<string, number> {
  const nextMap = readSavedProductRatings(storage);
  const clamped = clampStarRating(rating);
  if (clamped === 0) {
    delete nextMap[productId];
  } else if (productId) {
    nextMap[productId] = clamped;
  }

  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (target) {
      target.setItem(PRODUCT_RATINGS_STORAGE_KEY, JSON.stringify(nextMap));
    }
  } catch {
    // ignore storage quota errors
  }
  return nextMap;
}

export function getOrCreateRatingVisitorId(
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): string {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    const existing = target?.getItem(RATING_VISITOR_ID_KEY)?.trim();
    if (existing && existing.length >= 6) return existing;

    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `v_${crypto.randomUUID()}`
        : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    target?.setItem(RATING_VISITOR_ID_KEY, generated);
    return generated;
  } catch {
    return 'v_guest_default';
  }
}

export function formatRatingCaption(params: {
  userRating: number;
  averageRating: number;
  ratingCount: number;
}): string {
  const { userRating, averageRating, ratingCount } = params;
  const hasRatings = ratingCount > 0;
  const avgLabel = hasRatings
    ? `${averageRating.toFixed(1)} (${ratingCount} ${ratingCount === 1 ? 'rating' : 'ratings'})`
    : '';

  if (userRating > 0) {
    return hasRatings ? `Your rating: ${userRating}/5 · ${avgLabel}` : `Your rating: ${userRating}/5`;
  }
  return hasRatings ? `${avgLabel} · Rate this item` : 'Rate this item';
}
