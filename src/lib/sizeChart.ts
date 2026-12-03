import type { Product } from '../types/store';

export interface SizeChartRow {
  size: string;
  chestInches: string;
  lengthInches: string;
}

export interface ApparelSizeChart {
  title: string;
  note: string;
  rows: SizeChartRow[];
}

const HOODIE_MEASUREMENTS: Record<string, { chestInches: string; lengthInches: string }> = {
  S: { chestInches: '40"', lengthInches: '27"' },
  M: { chestInches: '42"', lengthInches: '28"' },
  L: { chestInches: '44"', lengthInches: '29"' },
  XL: { chestInches: '46"', lengthInches: '30"' },
  XXL: { chestInches: '48"', lengthInches: '31"' },
  '2XL': { chestInches: '48"', lengthInches: '31"' },
  '3XL': { chestInches: '50"', lengthInches: '32"' },
};

const OVERSIZED_TEE_MEASUREMENTS: Record<string, { chestInches: string; lengthInches: string }> = {
  XS: { chestInches: '40"', lengthInches: '27"' },
  S: { chestInches: '42"', lengthInches: '28"' },
  M: { chestInches: '44"', lengthInches: '29"' },
  L: { chestInches: '46"', lengthInches: '30"' },
  XL: { chestInches: '48"', lengthInches: '31"' },
  XXL: { chestInches: '50"', lengthInches: '32"' },
  '2XL': { chestInches: '50"', lengthInches: '32"' },
};

export function getApparelSizeChart(
  product: Pick<Product, 'id' | 'slug' | 'name' | 'category' | 'productType' | 'variants'>
): ApparelSizeChart | null {
  if (product.productType !== 'physical' || product.category !== 'Apparel') {
    return null;
  }

  const sizes = product.variants?.sizes?.map((s) => s.trim()).filter(Boolean) ?? [];
  if (sizes.length === 0) {
    return null;
  }

  const identifier = `${product.id} ${product.slug} ${product.name}`.toLowerCase();
  const isHoodie = identifier.includes('hoodie');
  const table = isHoodie ? HOODIE_MEASUREMENTS : OVERSIZED_TEE_MEASUREMENTS;

  const rows: SizeChartRow[] = [];
  for (const size of sizes) {
    const entry = table[size.toUpperCase()];
    if (entry) {
      rows.push({
        size,
        chestInches: entry.chestInches,
        lengthInches: entry.lengthInches,
      });
    }
  }

  if (rows.length === 0) {
    return null;
  }

  return {
    title: `${product.name} — Size Chart`,
    note: 'Garment measurements in inches (±0.5" tolerance). Since items are made to order, please verify chest and length measurements before ordering.',
    rows,
  };
}
