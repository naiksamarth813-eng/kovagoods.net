import nodemailer from 'nodemailer';
import type { OrderItemSnapshot, ShippingAddress } from '../src/types/store.ts';

function formatInrServer(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildOrderConfirmationEmailHtml(params: {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  shippingAddress: ShippingAddress | null;
  items: OrderItemSnapshot[];
  subtotalInr: number;
  shippingInr: number;
  totalInr: number;
  paymentMethod: string;
  razorpayPaymentId: string;
}): string {
  const rowsHtml = params.items
    .map((item) => {
      const variantParts = [
        item.selection.phoneModel ? `Model: ${item.selection.phoneModel}` : null,
        item.selection.size ? `Size: ${item.selection.size}` : null,
        item.selection.color ? `${item.selection.phoneModel ? 'Design' : 'Color'}: ${item.selection.color}` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      return `
        <tr>
          <td style="padding:12px 0;border-bottom:1px solid #e4e4e7;font-size:14px;color:#18181b;">
            <strong>${escapeHtml(item.name)}</strong>
            ${variantParts ? `<div style="font-size:12px;color:#71717a;margin-top:2px;">${escapeHtml(variantParts)}</div>` : ''}
            <div style="font-size:12px;color:#52525b;margin-top:2px;">Type: ${item.productType === 'digital' ? 'Digital Instant Download' : 'Physical Shipment'} · Qty: ${item.quantity}</div>
          </td>
          <td style="padding:12px 0;border-bottom:1px solid #e4e4e7;font-size:14px;color:#18181b;text-align:right;font-family:monospace;">
            ${formatInrServer(item.priceInr * item.quantity)}
          </td>
        </tr>
      `;
    })
    .join('');

  const digitalLinks = params.items.filter((i) => i.productType === 'digital' && i.digitalAssetUrl);
  const digitalBlock =
    digitalLinks.length > 0
      ? `
        <div style="margin-top:24px;padding:16px;background:#f4f4f5;border-radius:8px;">
          <div style="font-size:13px;font-weight:600;color:#18181b;margin-bottom:8px;">Digital Downloads Ready</div>
          ${digitalLinks
            .map(
              (item) =>
                `<div style="font-size:13px;color:#1d4ed8;margin:4px 0;">${escapeHtml(item.name)} — ${escapeHtml(item.digitalAssetName || 'Download Asset')}</div>`
            )
            .join('')}
        </div>
      `
      : '';

  const addressBlock = params.shippingAddress
    ? `
      <div style="margin-top:20px;">
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:#71717a;margin-bottom:4px;">Shipping Destination</div>
        <div style="font-size:14px;color:#18181b;line-height:1.5;">
          ${escapeHtml(params.customerName)}<br/>
          ${escapeHtml(params.shippingAddress.line1)}${params.shippingAddress.line2 ? `, ${escapeHtml(params.shippingAddress.line2)}` : ''}<br/>
          ${escapeHtml(params.shippingAddress.city)}, ${escapeHtml(params.shippingAddress.state)} ${escapeHtml(params.shippingAddress.postalCode)}<br/>
          ${escapeHtml(params.shippingAddress.country)}
        </div>
      </div>
    `
    : `<div style="margin-top:20px;font-size:14px;color:#52525b;">Fulfillment: Instant Digital Delivery</div>`;

  return `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;padding:32px 24px;background:#ffffff;color:#18181b;">
      <div style="font-size:18px;font-weight:700;letter-spacing:-0.02em;margin-bottom:24px;">Kova Goods</div>
      <h1 style="font-size:22px;font-weight:600;margin:0 0 8px;">Order ${escapeHtml(params.orderNumber)} Confirmed</h1>
      <p style="font-size:14px;color:#52525b;margin:0 0 24px;">
        Thank you, ${escapeHtml(params.customerName)}. Your payment via ${escapeHtml(params.paymentMethod)} (${escapeHtml(params.razorpayPaymentId)}) has been verified.
      </p>

      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr>
            <th style="text-align:left;font-size:12px;color:#71717a;padding-bottom:8px;border-bottom:1px solid #18181b;">Item</th>
            <th style="text-align:right;font-size:12px;color:#71717a;padding-bottom:8px;border-bottom:1px solid #18181b;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div style="margin-top:16px;text-align:right;font-size:14px;line-height:1.8;">
        <div><span style="color:#71717a;">Subtotal:</span> <span style="font-family:monospace;">${formatInrServer(params.subtotalInr)}</span></div>
        <div><span style="color:#71717a;">Shipping:</span> <span style="font-family:monospace;">${params.shippingInr === 0 ? 'Free' : formatInrServer(params.shippingInr)}</span></div>
        <div style="font-size:16px;font-weight:700;margin-top:4px;"><span>Total Paid:</span> <span style="font-family:monospace;">${formatInrServer(params.totalInr)}</span></div>
      </div>

      ${digitalBlock}
      ${addressBlock}

      <div style="margin-top:32px;padding-top:16px;border-top:1px solid #e4e4e7;font-size:12px;color:#71717a;">
        Kova Goods · Order reference ${escapeHtml(params.orderNumber)} · Receipt sent to ${escapeHtml(params.customerEmail)}
      </div>
    </div>
  `;
}

export async function dispatchOrderEmail(params: {
  to: string;
  orderNumber: string;
  html: string;
}): Promise<'sent_smtp' | 'sent_preview'> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT || '587');
  const from = process.env.SMTP_FROM?.trim() || 'Kova Goods <support@kovagoods.net>';

  if (host && user && pass) {
    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      await transporter.sendMail({
        from,
        to: params.to,
        subject: `Order ${params.orderNumber} Confirmed — Kova Goods`,
        html: params.html,
      });
      return 'sent_smtp';
    } catch (error) {
      console.error('SMTP email dispatch failed, storing preview:', error);
    }
  }

  return 'sent_preview';
}
