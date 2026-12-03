export type PolicySlug =
  | 'privacy-policy'
  | 'refund-policy'
  | 'shipping-policy'
  | 'terms-and-conditions';

export interface PolicySection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface PolicyDocument {
  slug: PolicySlug;
  title: string;
  subtitle: string;
  lastUpdated: string;
  sections: PolicySection[];
}

export const SELLER_DETAILS = {
  storeName: 'Kova Goods',
  sellerName: 'Kova Goods',
  grievanceOfficerName: 'Kova Goods Grievance Desk',
  email: 'support@kovagoods.net',
  phone: '+91 9704665975 / +91 7066179493',
  address: 'Keshav Nagar, Mundhwa, Pune, Maharashtra, India',
  supportHours: '10am-6pm IST, Monday to Saturday',
} as const;

const OPERATED_BY_PHRASE =
  SELLER_DETAILS.sellerName === SELLER_DETAILS.storeName
    ? 'operated by Kova Goods'
    : `operated by ${SELLER_DETAILS.sellerName}, trading as ${SELLER_DETAILS.storeName}`;

export const POLICY_FOOTER_LINKS = [
  { label: 'Privacy Policy', path: '/privacy-policy' },
  { label: 'Refund & Cancellation Policy', path: '/refund-policy' },
  { label: 'Shipping Policy', path: '/shipping-policy' },
  { label: 'Terms & Conditions', path: '/terms-and-conditions' },
  { label: 'Contact Us', path: '/contact' },
] as const;

export const POLICY_DOCUMENTS: Record<PolicySlug, PolicyDocument> = {
  'privacy-policy': {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    subtitle: 'How Kova Goods collects, uses, and protects your personal information when you shop with us.',
    lastUpdated: 'November 2026',
    sections: [
      {
        heading: 'Who We Are',
        paragraphs: [
          `This store is ${OPERATED_BY_PHRASE}, located at ${SELLER_DETAILS.address}. We respect your privacy and handle your personal information carefully.`,
        ],
      },
      {
        heading: 'Information We Collect',
        paragraphs: [
          'When you place an order on our store, we collect only the details needed to fulfill and deliver it:',
        ],
        bullets: [
          'Your full name',
          'Email address',
          'Phone number',
          'Shipping address',
        ],
      },
      {
        heading: 'How We Use Your Information',
        paragraphs: [
          'We use your name, email, phone number, and shipping address only to process your order, share order confirmation and delivery updates, and deliver your products to you.',
          'We never sell, rent, or trade your personal data to third parties. Necessary shipping details are shared only with our delivery partners so your package can reach you.',
        ],
      },
      {
        heading: 'Payment Security',
        paragraphs: [
          'All online payments are handled securely by Razorpay. We do not collect or store your credit card, debit card, UPI, or bank account credentials on our servers.',
        ],
      },
      {
        heading: 'Contact Us About Privacy',
        paragraphs: [
          `If you have any questions about your personal information or want us to update or delete your order contact records, please email us at ${SELLER_DETAILS.email} or call ${SELLER_DETAILS.phone} during support hours (${SELLER_DETAILS.supportHours}).`,
        ],
      },
    ],
  },
  'refund-policy': {
    slug: 'refund-policy',
    title: 'Refund & Cancellation Policy',
    subtitle: 'Clear rules for made-to-order cancellations, replacements, and refunds at Kova Goods.',
    lastUpdated: 'November 2026',
    sections: [
      {
        heading: 'Made-to-Order Production',
        paragraphs: [
          `Every product sold by ${SELLER_DETAILS.storeName} (${OPERATED_BY_PHRASE}) is made to order specifically after you place your purchase.`,
        ],
      },
      {
        heading: 'Order Cancellations (Within 12 Hours)',
        paragraphs: [
          'Orders can be cancelled within 12 hours of placing the order, before production starts.',
          `To request a cancellation within the 12-hour window, please email ${SELLER_DETAILS.email} with your order number as soon as possible. Once production has started, the order cannot be cancelled.`,
        ],
      },
      {
        heading: 'Returns, Sizing & Phone Model Selection',
        paragraphs: [
          'Because items are made to order, we do not accept returns or issue refunds for a change of mind or wrong size choice. A size chart is available on apparel product pages—please check measurements carefully before ordering.',
          'Please double-check your phone model before ordering. We cannot accept returns for a wrong phone model selection.',
        ],
      },
      {
        heading: 'Damaged, Defective, or Wrong Items (48-Hour Window)',
        paragraphs: [
          `If your item arrives damaged, defective, or is the wrong product/variant, please email clear photos of the item and packaging to ${SELLER_DETAILS.email} within 48 hours of delivery along with your order number.`,
          'Once our team reviews the photos and verifies the issue, we will reprint, replace, or refund your order at no extra cost.',
        ],
      },
      {
        heading: 'Refund Processing Time',
        paragraphs: [
          'Approved refunds are credited back to your original payment method within 5–7 business days after approval.',
        ],
      },
    ],
  },
  'shipping-policy': {
    slug: 'shipping-policy',
    title: 'Shipping Policy',
    subtitle: 'Made-to-order production timelines and delivery across India from Kova Goods.',
    lastUpdated: 'November 2026',
    sections: [
      {
        heading: 'Production & Delivery Timeline',
        paragraphs: [
          'All products are made to order in small batches:',
        ],
        bullets: [
          'Production takes 2–3 business days after your order is confirmed.',
          'Delivery takes 3–5 business days across India after dispatch.',
          'In total, please allow about 5–7 business days from placing your order to receiving it.',
        ],
      },
      {
        heading: 'Shipping Coverage & Rates',
        paragraphs: [
          'We currently ship across India from Pune, Maharashtra. Standard shipping is ₹199 on physical orders below ₹3,000, and shipping is free on orders of ₹3,000 or more.',
        ],
      },
      {
        heading: 'Order Tracking',
        paragraphs: [
          'After placing your order, you can check its status anytime using your order number in the Check Order / Order History section on our home page or on the Order History page.',
        ],
      },
      {
        heading: 'Shipping Questions or Delays',
        paragraphs: [
          `If your order has not arrived within the expected timeframe or if the package appears damaged on arrival, contact ${SELLER_DETAILS.storeName} at ${SELLER_DETAILS.email} or ${SELLER_DETAILS.phone} (${SELLER_DETAILS.supportHours}).`,
        ],
      },
    ],
  },
  'terms-and-conditions': {
    slug: 'terms-and-conditions',
    title: 'Terms & Conditions',
    subtitle: 'Simple terms governing purchases and use of the Kova Goods online store.',
    lastUpdated: 'November 2026',
    sections: [
      {
        heading: 'Overview',
        paragraphs: [
          `This online store is ${OPERATED_BY_PHRASE}, located at ${SELLER_DETAILS.address}. By browsing or placing an order on this store, you agree to the terms listed on this page.`,
        ],
      },
      {
        heading: 'Products, Sizing & Phone Models',
        paragraphs: [
          'All products are made to order. Product photos are provided to show each colorway and print as accurately as possible. A size chart is available on apparel pages to help you pick the right size before ordering, and phone case buyers must select the correct phone model before adding an item to their cart.',
        ],
      },
      {
        heading: 'Pricing & Payments',
        paragraphs: [
          'All prices are shown in Indian Rupees (INR). Payments are processed securely through Razorpay. Your order is confirmed once payment is verified.',
        ],
      },
      {
        heading: 'Production, Shipping & Cancellations',
        paragraphs: [
          `Production takes 2–3 business days and shipping across India takes 3–5 business days (about 5–7 business days in total). Orders may be cancelled within 12 hours of placement, before production starts, by emailing ${SELLER_DETAILS.email}.`,
        ],
      },
      {
        heading: 'Returns & Refunds',
        paragraphs: [
          `No returns are accepted for change of mind, wrong size choice, or wrong phone model selection. Please double-check your phone model before ordering. If an item arrives damaged, defective, or incorrect, email photos to ${SELLER_DETAILS.email} within 48 hours of delivery so we can arrange a reprint, replacement, or refund. Approved refunds go to the original payment method within 5–7 business days.`,
        ],
      },
      {
        heading: 'Privacy & Contact',
        paragraphs: [
          `We collect only your name, email, phone, and shipping address to process and deliver orders, and we never sell personal data. For any questions, reach us at ${SELLER_DETAILS.email} or ${SELLER_DETAILS.phone} (${SELLER_DETAILS.supportHours}).`,
        ],
      },
      {
        heading: 'Grievance Officer',
        paragraphs: [
          `Grievance Officer: ${SELLER_DETAILS.grievanceOfficerName}`,
          `Email: ${SELLER_DETAILS.email} · Phone: ${SELLER_DETAILS.phone} (${SELLER_DETAILS.supportHours})`,
          'We acknowledge complaints within 48 hours and aim to resolve them within one month.',
        ],
      },
    ],
  },
};
