import type { CheckoutFormInput } from '../types/store';

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateCheckoutForm(
  input: CheckoutFormInput,
  requiresShipping: boolean
): ValidationResult {
  const errors: Record<string, string> = {};

  if (!input.customerName.trim() || input.customerName.trim().length < 2) {
    errors.customerName = 'Enter your full name.';
  }

  if (!EMAIL_REGEX.test(input.customerEmail.trim())) {
    errors.customerEmail = 'Enter a valid email address for order confirmation.';
  }

  const digits = input.customerPhone.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    errors.customerPhone = 'Enter a valid 10-digit phone number.';
  }

  if (requiresShipping) {
    if (!input.shippingAddress.line1.trim()) {
      errors.line1 = 'Enter your street address.';
    }
    if (!input.shippingAddress.city.trim()) {
      errors.city = 'Enter your city.';
    }
    if (!input.shippingAddress.state.trim()) {
      errors.state = 'Enter your state or region.';
    }
    if (!input.shippingAddress.postalCode.trim() || input.shippingAddress.postalCode.trim().length < 4) {
      errors.postalCode = 'Enter a valid postal / PIN code.';
    }
    if (!input.shippingAddress.country.trim()) {
      errors.country = 'Enter your country.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface ProductFormInput {
  name: string;
  category: string;
  productType: 'physical' | 'digital';
  priceInr: number;
  stock: number;
  description: string;
  images: string[];
}

export function validateProductForm(input: ProductFormInput): ValidationResult {
  const errors: Record<string, string> = {};

  if (!input.name.trim() || input.name.trim().length < 2) {
    errors.name = 'Product name must be at least 2 characters.';
  }
  if (!input.category.trim()) {
    errors.category = 'Category is required.';
  }
  if (!Number.isFinite(input.priceInr) || input.priceInr <= 0) {
    errors.priceInr = 'Price must be greater than 0.';
  }
  if (!Number.isFinite(input.stock) || input.stock < 0) {
    errors.stock = 'Stock cannot be negative.';
  }
  if (!input.description.trim() || input.description.trim().length < 10) {
    errors.description = 'Provide a clear product description (10+ characters).';
  }
  if (input.images.filter((url) => url.trim().length > 0).length === 0) {
    errors.images = 'Add at least one product image URL.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface NewsletterValidationResult {
  valid: boolean;
  normalizedEmail: string;
  error?: string;
}

export function validateNewsletterEmail(rawEmail: string): NewsletterValidationResult {
  const normalizedEmail = rawEmail.trim().toLowerCase();
  if (!normalizedEmail) {
    return {
      valid: false,
      normalizedEmail,
      error: 'Please enter your email address.',
    };
  }
  if (!EMAIL_REGEX.test(normalizedEmail) || normalizedEmail.length > 160) {
    return {
      valid: false,
      normalizedEmail,
      error: 'Please enter a valid email address.',
    };
  }
  return {
    valid: true,
    normalizedEmail,
  };
}

export interface ReviewFormInput {
  authorName: string;
  rating: number;
  title: string;
  comment: string;
}

export function validateReviewForm(input: ReviewFormInput): ValidationResult {
  const errors: Record<string, string> = {};

  if (!Number.isFinite(input.rating) || input.rating < 1 || input.rating > 5) {
    errors.rating = 'Select a star rating from 1 to 5.';
  }
  if (input.authorName.trim().length < 2) {
    errors.authorName = 'Enter your name (at least 2 characters).';
  }
  if (input.title.trim().length < 2) {
    errors.title = 'Enter a short review headline.';
  }
  if (input.comment.trim().length < 5) {
    errors.comment = 'Write a brief review (at least 5 characters).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

