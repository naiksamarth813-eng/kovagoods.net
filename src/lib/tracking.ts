import type {
  MapsGroundingPlace,
  Order,
  OrderStatus,
  TrackingMilestone,
} from '../types/store';

export function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function addBusinessDays(isoDate: string, businessDays: number): Date {
  const base = new Date(isoDate);
  const date = Number.isNaN(base.getTime()) ? new Date() : new Date(base.getTime());
  let remaining = Math.max(0, Math.floor(businessDays));
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return date;
}

export function formatShortDate(dateInput: string | Date): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return 'Pending schedule';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getEstimatedDeliveryWindow(order: Pick<Order, 'createdAt' | 'status' | 'shippingAddress'>): {
  label: string;
  dispatchWindow: string;
} {
  if (!order.shippingAddress) {
    return {
      label: 'Instant Digital Delivery',
      dispatchWindow: 'Delivered immediately',
    };
  }
  const dispatchEnd = addBusinessDays(order.createdAt, 3);
  const deliveryStart = addBusinessDays(order.createdAt, 5);
  const deliveryEnd = addBusinessDays(order.createdAt, 7);

  if (order.status === 'delivered') {
    return {
      label: `Delivered (${formatShortDate(deliveryStart)} – ${formatShortDate(deliveryEnd)} window)`,
      dispatchWindow: `Dispatched by ${formatShortDate(dispatchEnd)}`,
    };
  }

  return {
    label: `${formatShortDate(deliveryStart)} – ${formatShortDate(deliveryEnd)} (5–7 business days)`,
    dispatchWindow: `Ships by ${formatShortDate(dispatchEnd)}`,
  };
}

export function buildOrderTrackingTimeline(order: Order): {
  origin: string;
  destination: string;
  estimatedWindowLabel: string;
  dispatchWindow: string;
  isPhysical: boolean;
  milestones: TrackingMilestone[];
} {
  const origin = 'Pune, Maharashtra, India';
  const hasPhysical = Boolean(
    order.shippingAddress || order.items.some((item) => item.productType === 'physical')
  );
  const destination = order.shippingAddress
    ? `${order.shippingAddress.city}, ${order.shippingAddress.state} ${order.shippingAddress.postalCode}`
    : order.customerEmail;

  const { label: estimatedWindowLabel, dispatchWindow } = getEstimatedDeliveryWindow(order);
  const confirmedDate = formatShortDate(order.createdAt);

  if (!hasPhysical) {
    return {
      origin: 'Kova Goods Digital Vault',
      destination,
      estimatedWindowLabel,
      dispatchWindow,
      isPhysical: false,
      milestones: [
        {
          key: 'confirmed',
          label: 'Order Confirmed',
          detail: 'Payment verified via Razorpay.',
          location: 'Online Checkout',
          state: 'completed',
          dateLabel: confirmedDate,
        },
        {
          key: 'delivered',
          label: 'Digital Delivery Ready',
          detail: 'Download links and license keys issued.',
          location: destination,
          state: 'completed',
          dateLabel: confirmedDate,
        },
      ],
    };
  }

  const statusRank: Record<OrderStatus, number> = {
    pending: 1,
    shipped: 2,
    delivered: 3,
  };
  const rank = statusRank[order.status] ?? 1;

  const productionEnd = formatShortDate(addBusinessDays(order.createdAt, 3));
  const deliveryWindow = `${formatShortDate(addBusinessDays(order.createdAt, 5))} – ${formatShortDate(
    addBusinessDays(order.createdAt, 7)
  )}`;

  const milestones: TrackingMilestone[] = [
    {
      key: 'confirmed',
      label: 'Order Confirmed',
      detail: 'Order received and queued for small-batch printing.',
      location: 'Kova Goods · Pune',
      state: 'completed',
      dateLabel: confirmedDate,
    },
    {
      key: 'production',
      label: 'Made-to-Order Production',
      detail:
        rank > 1
          ? 'Printed, quality-checked, and packed for dispatch.'
          : 'Printing and quality check in progress (2–3 business days).',
      location: origin,
      state: rank > 1 ? 'completed' : 'current',
      dateLabel: rank > 1 ? `Completed by ${productionEnd}` : `Est. ${productionEnd}`,
    },
    {
      key: 'transit',
      label: 'In Transit',
      detail:
        rank > 2
          ? `Completed line-haul transit to ${order.shippingAddress?.city || 'destination'}.`
          : rank === 2
          ? `Dispatched from Pune hub toward ${destination}.`
          : 'Awaiting carrier pickup after production.',
      location:
        rank >= 2
          ? `Pune Hub → ${order.shippingAddress?.city || 'Destination'}`
          : 'Pune Dispatch Hub',
      state: rank > 2 ? 'completed' : rank === 2 ? 'current' : 'upcoming',
      dateLabel: rank >= 2 ? '3–5 business days transit' : 'After dispatch',
    },
    {
      key: 'delivered',
      label: 'Delivered',
      detail:
        rank >= 3
          ? `Delivered to ${order.shippingAddress?.line1 || destination}.`
          : `Estimated delivery to ${destination}.`,
      location: destination,
      state: rank >= 3 ? 'completed' : 'upcoming',
      dateLabel: rank >= 3 ? formatShortDate(order.updatedAt || order.createdAt) : deliveryWindow,
    },
  ];

  return {
    origin,
    destination,
    estimatedWindowLabel,
    dispatchWindow,
    isPhysical: true,
    milestones,
  };
}

interface RawReviewSnippet {
  title?: unknown;
  reviewId?: unknown;
  uri?: unknown;
  snippet?: unknown;
  text?: unknown;
}

interface RawGroundingChunk {
  maps?: {
    uri?: unknown;
    title?: unknown;
    placeId?: unknown;
    placeAnswerSources?: {
      reviewSnippets?: RawReviewSnippet[];
    };
  };
}

interface RawCandidate {
  groundingMetadata?: {
    groundingChunks?: RawGroundingChunk[];
  };
}

export function extractMapsGroundingSources(candidates: unknown): MapsGroundingPlace[] {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return [];
  }

  const firstCandidate = candidates[0] as RawCandidate | undefined;
  const chunks = firstCandidate?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) {
    return [];
  }

  const seenUris = new Set<string>();
  const places: MapsGroundingPlace[] = [];

  for (const chunk of chunks) {
    const maps = chunk?.maps;
    if (!maps || !isSafeHttpUrl(maps.uri)) {
      continue;
    }
    const uri = maps.uri.trim();
    if (seenUris.has(uri)) {
      continue;
    }
    seenUris.add(uri);

    const rawTitle = typeof maps.title === 'string' ? maps.title.trim() : '';
    const title = rawTitle || 'View Location on Google Maps';
    const placeId = typeof maps.placeId === 'string' ? maps.placeId.trim() : undefined;

    const rawSnippets = maps.placeAnswerSources?.reviewSnippets;
    const snippets: Array<{ text: string; uri?: string }> = [];
    if (Array.isArray(rawSnippets)) {
      for (const snip of rawSnippets) {
        const textCandidate =
          typeof snip?.title === 'string' && snip.title.trim()
            ? snip.title.trim()
            : typeof snip?.snippet === 'string' && snip.snippet.trim()
            ? snip.snippet.trim()
            : typeof snip?.text === 'string' && snip.text.trim()
            ? snip.text.trim()
            : '';
        const snipUri = isSafeHttpUrl(snip?.uri) ? snip.uri.trim() : undefined;
        if (textCandidate || snipUri) {
          snippets.push({
            text: textCandidate || 'Place details on Google Maps',
            ...(snipUri ? { uri: snipUri } : {}),
          });
        }
      }
    }

    places.push({
      title,
      uri,
      ...(placeId ? { placeId } : {}),
      snippets,
    });
  }

  return places;
}
