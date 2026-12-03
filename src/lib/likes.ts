import type { Product } from '../types/store';

export const STARTING_HEART_COUNT = 50;
export const PRODUCT_LIKES_STORAGE_KEY = 'kova_product_likes_v1';

export function normalizeHeartCount(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return STARTING_HEART_COUNT;
  return Math.max(STARTING_HEART_COUNT, Math.round(num));
}

export function readSavedLikedProductIds(
  storage?: Pick<Storage, 'getItem'> | null
): string[] {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!target) return [];
    const raw = target.getItem(PRODUCT_LIKES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(parsed.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean))
    );
  } catch {
    return [];
  }
}

export function saveLikedProductIds(
  productIds: Iterable<string>,
  storage?: Pick<Storage, 'setItem'> | null
): string[] {
  const unique = Array.from(
    new Set(Array.from(productIds).map((id) => id.trim()).filter(Boolean))
  );
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    target?.setItem(PRODUCT_LIKES_STORAGE_KEY, JSON.stringify(unique));
  } catch {
    // ignore storage quota or blocked storage errors
  }
  return unique;
}

export function saveProductLikedState(
  productId: string,
  liked: boolean,
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): string[] {
  const existing = new Set(readSavedLikedProductIds(storage));
  const cleanId = productId.trim();
  if (cleanId) {
    if (liked) {
      existing.add(cleanId);
    } else {
      existing.delete(cleanId);
    }
  }
  return saveLikedProductIds(existing, storage);
}

export function applyOptimisticLikeToggle(
  products: Product[],
  likedIds: Set<string>,
  productId: string,
  nextLiked: boolean
): { products: Product[]; likedIds: Set<string> } {
  const wasLiked = likedIds.has(productId);
  const nextLikedIds = new Set(likedIds);
  if (nextLiked) {
    nextLikedIds.add(productId);
  } else {
    nextLikedIds.delete(productId);
  }

  const delta = nextLiked === wasLiked ? 0 : nextLiked ? 1 : -1;
  const nextProducts = products.map((product) => {
    if (product.id !== productId) return product;
    const baseCount = normalizeHeartCount(product.likeCount);
    return {
      ...product,
      likeCount: normalizeHeartCount(baseCount + delta),
    };
  });

  return {
    products: nextProducts,
    likedIds: nextLikedIds,
  };
}
