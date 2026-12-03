import { GoogleGenAI } from '@google/genai';
import type { Order, OrderMapsTrackingInsights } from '../src/types/store.ts';
import { extractMapsGroundingSources } from '../src/lib/tracking.ts';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      'Live Google Maps route insights are unavailable until GEMINI_API_KEY is configured on the server.'
    );
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function fetchOrderMapsTrackingInsights(
  order: Order,
  userLocation?: { latitude: number; longitude: number }
): Promise<OrderMapsTrackingInsights> {
  if (!order.shippingAddress) {
    const err = new Error('Shipping route tracking applies only to physical shipments.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const ai = createGeminiClient();
  const origin = 'Pune, Maharashtra, India';
  const addr = order.shippingAddress;
  const destination = `${addr.line1}, ${addr.city}, ${addr.state} ${addr.postalCode}, ${addr.country}`;
  const itemSummary = order.items.map((item) => `${item.quantity}x ${item.name}`).join(', ');

  const statusContext =
    order.status === 'delivered'
      ? `The order has been delivered to ${addr.city}, ${addr.state} (${addr.postalCode}).`
      : order.status === 'shipped'
      ? `The parcel has shipped from our workshop in Pune, Maharashtra and is in transit to ${addr.city}, ${addr.state} (${addr.postalCode}).`
      : `The order is currently in made-to-order production in Pune, Maharashtra (2–3 business days before dispatch) and will ship to ${addr.city}, ${addr.state} (${addr.postalCode}).`;

  const prompt = [
    `Provide accurate, Google Maps-grounded delivery corridor and nearby parcel/courier hub details for this Kova Goods order:`,
    `- Dispatch Origin: ${origin}`,
    `- Delivery Destination: ${destination}`,
    `- Current Order Status: ${order.status} (${statusContext})`,
    `- Items: ${itemSummary}`,
    userLocation
      ? `- Customer shared browser coordinates: ${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)}`
      : null,
    ``,
    `Please include:`,
    `1. The main highway/rail/logistics corridor between Pune, Maharashtra and ${addr.city}, ${addr.state} (approximate road distance and typical courier transit window within our 3–5 business day shipping schedule).`,
    `2. Verified nearby post offices, courier/parcel drop-off or pickup centers near ${addr.city} (${addr.postalCode}) and major transit hub locations along the route so the customer can view them on Google Maps.`,
    `Keep it concise, structured in clean Markdown bullet points, and grounded strictly in Google Maps data. Do not invent tracking numbers or street addresses.`,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are the order tracking and delivery route assistant for Kova Goods (dispatched from Pune, Maharashtra, India). Use the Google Maps tool to surface real transit corridors, hub cities, and local parcel/postal locations near the delivery PIN code. Respond in concise, accurate Markdown. Never invent tracking numbers.',
      tools: [{ googleMaps: {} }],
      ...(userLocation
        ? {
            toolConfig: {
              retrievalConfig: {
                latLng: {
                  latitude: userLocation.latitude,
                  longitude: userLocation.longitude,
                },
              },
            },
          }
        : {}),
    },
  });

  const summaryMarkdown = (response.text ?? '').trim();
  const places = extractMapsGroundingSources(response.candidates);

  return {
    orderNumber: order.orderNumber,
    origin,
    destination: `${addr.city}, ${addr.state} ${addr.postalCode}`,
    summaryMarkdown:
      summaryMarkdown ||
      `Route details retrieved from ${origin} to ${addr.city}, ${addr.state} ${addr.postalCode}.`,
    places,
    fetchedAt: new Date().toISOString(),
  };
}
