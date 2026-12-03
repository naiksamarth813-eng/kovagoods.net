import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Package,
  RefreshCw,
  Truck,
} from 'lucide-react';
import type { Order, OrderMapsTrackingInsights } from '../types/store';
import { fetchOrderMapsTracking } from '../lib/api';
import { buildOrderTrackingTimeline, isSafeHttpUrl } from '../lib/tracking';

interface OrderTrackingPanelProps {
  order: Order;
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\[[^\]]+\]\(([^)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }

    const full = match[0];
    if (full.startsWith('**') && full.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyCounter++}`} className="font-semibold text-zinc-900">
          {full.slice(2, -2)}
        </strong>
      );
    } else {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(full);
      if (linkMatch && isSafeHttpUrl(linkMatch[2])) {
        tokens.push(
          <a
            key={`a-${keyCounter++}`}
            href={linkMatch[2].trim()}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-700 hover:underline font-medium inline-flex items-center gap-0.5"
          >
            <span>{linkMatch[1]}</span>
          </a>
        );
      } else {
        tokens.push(full);
      }
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

function SafeMarkdownBlock({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let keyCounter = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`ul-${keyCounter++}`} className="space-y-1.5 pl-4 list-disc text-xs sm:text-sm text-zinc-700">
        {listItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineMarkdown(item)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(line) || /^\d+\.\s+(.+)$/.exec(line);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      continue;
    }

    flushList();

    if (/^#{1,4}\s+/.test(line)) {
      const headingText = line.replace(/^#{1,4}\s+/, '');
      blocks.push(
        <h4
          key={`h-${keyCounter++}`}
          className="text-xs font-semibold uppercase tracking-wider text-zinc-900 pt-1"
        >
          {renderInlineMarkdown(headingText)}
        </h4>
      );
    } else {
      blocks.push(
        <p key={`p-${keyCounter++}`} className="text-xs sm:text-sm text-zinc-700 leading-relaxed">
          {renderInlineMarkdown(line)}
        </p>
      );
    }
  }

  flushList();

  return <div className="space-y-2.5">{blocks}</div>;
}

export function OrderTrackingPanel({ order }: OrderTrackingPanelProps) {
  const timeline = buildOrderTrackingTimeline(order);
  const [insights, setInsights] = useState<OrderMapsTrackingInsights | null>(null);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const [usingUserLocation, setUsingUserLocation] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const loadMapsInsights = useCallback(
    async (coords?: { latitude: number; longitude: number }) => {
      if (!order.shippingAddress) return;
      setLoadingInsights(true);
      setInsightsError(null);
      try {
        const result = await fetchOrderMapsTracking(order.orderNumber, coords);
        setInsights(result);
      } catch (err) {
        setInsightsError(
          err instanceof Error
            ? err.message
            : 'Unable to load Google Maps route insights right now.'
        );
      } finally {
        setLoadingInsights(false);
      }
    },
    [order.orderNumber, order.shippingAddress]
  );

  useEffect(() => {
    setInsights(null);
    setInsightsError(null);
    setUsingUserLocation(false);
    setGeoMessage(null);
    if (order.shippingAddress) {
      void loadMapsInsights();
    }
  }, [order.orderNumber, order.shippingAddress, loadMapsInsights]);

  const handleUseMyLocation = () => {
    setGeoMessage(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoMessage('Location services are unavailable in this browser.');
      return;
    }

    setLoadingInsights(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUsingUserLocation(true);
        setGeoMessage('Updated route lookup using your current location.');
        void loadMapsInsights({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      () => {
        setLoadingInsights(false);
        setGeoMessage('Location permission declined; showing standard destination route.');
      },
      { timeout: 8000 }
    );
  };

  return (
    <div className="space-y-5" data-testid="order-tracking-panel">
      {/* Route Summary Banner */}
      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-zinc-200">
          <div className="flex items-start gap-2.5">
            <Truck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Shipment Route
              </div>
              <div className="text-sm font-semibold text-zinc-900 mt-0.5">
                {timeline.origin} <span className="text-zinc-400 mx-1">→</span>{' '}
                {timeline.destination}
              </div>
            </div>
          </div>

          <div className="sm:text-right">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Estimated Delivery
            </div>
            <div className="text-xs sm:text-sm font-semibold text-zinc-900 mt-0.5">
              {timeline.estimatedWindowLabel}
            </div>
          </div>
        </div>

        {/* Detailed Fulfillment & Transit Milestones */}
        <ol
          className={`grid grid-cols-1 ${
            timeline.milestones.length === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-2'
          } gap-4`}
          aria-label="Shipment tracking milestones"
        >
          {timeline.milestones.map((step, idx) => {
            const isDone = step.state === 'completed';
            const isCurrent = step.state === 'current';
            return (
              <li
                key={step.key}
                className={`rounded-lg border p-3 transition-colors ${
                  isCurrent
                    ? 'bg-white border-blue-700 shadow-xs'
                    : isDone
                    ? 'bg-white border-zinc-200'
                    : 'bg-zinc-50/70 border-zinc-200/80'
                }`}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 ${
                      isDone
                        ? 'bg-emerald-600 text-white'
                        : isCurrent
                        ? 'bg-blue-700 text-white'
                        : 'bg-white border border-zinc-300 text-zinc-400'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : isCurrent ? (
                      <Clock className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      idx + 1
                    )}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      isDone || isCurrent ? 'text-zinc-900' : 'text-zinc-500'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-600 leading-relaxed">{step.detail}</p>
                <div className="mt-2 pt-2 border-t border-zinc-100 flex flex-col gap-0.5 text-[11px] text-zinc-500">
                  <span className="truncate font-medium text-zinc-600">{step.location}</span>
                  <span className="font-mono text-[10px] text-zinc-500">{step.dateLabel}</span>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Google Maps Grounding: Live Route & Hub Insights */}
      {timeline.isPhysical && order.shippingAddress && (
        <div
          className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 space-y-4"
          data-testid="maps-grounding-card"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-100">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 shrink-0">
                <MapPin className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h4 className="font-display text-sm font-semibold text-zinc-900">
                  Google Maps Route &amp; Delivery Hubs
                </h4>
                <p className="text-xs text-zinc-500">
                  Live transit corridor from Pune, Maharashtra to {order.shippingAddress.city},{' '}
                  {order.shippingAddress.postalCode}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={loadingInsights}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors disabled:opacity-50 ${
                  usingUserLocation
                    ? 'border-blue-700 bg-blue-50 text-blue-700'
                    : 'border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{usingUserLocation ? 'Location Shared' : 'Use My Location'}</span>
              </button>
              <button
                type="button"
                onClick={() => void loadMapsInsights()}
                disabled={loadingInsights}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingInsights ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {geoMessage && (
            <p className="text-xs text-zinc-500 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
              <span>{geoMessage}</span>
            </p>
          )}

          {loadingInsights && (
            <div className="py-6 flex items-center justify-center gap-2.5 text-xs text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin text-blue-700" aria-hidden="true" />
              <span>Fetching live Google Maps corridor &amp; parcel hub data...</span>
            </div>
          )}

          {!loadingInsights && insightsError && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <span>{insightsError}</span>
              <button
                type="button"
                onClick={() => void loadMapsInsights()}
                className="px-3 py-1.5 rounded-md bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100/60 shrink-0 self-start sm:self-auto"
              >
                Retry
              </button>
            </div>
          )}

          {!loadingInsights && insights && (
            <div className="space-y-4">
              <SafeMarkdownBlock markdown={insights.summaryMarkdown} />

              {insights.places.length > 0 && (
                <div className="pt-3 border-t border-zinc-100 space-y-2.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Verified Google Maps Locations &amp; Links</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {insights.places.map((place) => (
                      <div
                        key={place.uri}
                        className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 flex flex-col justify-between gap-2"
                      >
                        <a
                          href={place.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-start justify-between gap-2 text-xs font-semibold text-zinc-900 hover:text-blue-700"
                        >
                          <span className="inline-flex items-start gap-1.5">
                            <MapPin
                              className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{place.title}</span>
                          </span>
                          <ExternalLink
                            className="w-3.5 h-3.5 text-zinc-400 group-hover:text-blue-700 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        </a>

                        {place.snippets.length > 0 && (
                          <div className="space-y-1 pl-5">
                            {place.snippets.map((snippet, idx) => (
                              <Fragment key={idx}>
                                {snippet.uri ? (
                                  <a
                                    href={snippet.uri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block text-[11px] text-zinc-600 hover:text-blue-700 underline decoration-zinc-300"
                                  >
                                    {snippet.text}
                                  </a>
                                ) : (
                                  <p className="text-[11px] text-zinc-600">{snippet.text}</p>
                                )}
                              </Fragment>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
