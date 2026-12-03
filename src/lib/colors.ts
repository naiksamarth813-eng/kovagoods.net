export interface SwatchStyle {
  background: string;
  isLight: boolean;
}

const COLOR_HEX_MAP: Record<string, string> = {
  black: '#18181B',
  'black charcoal melange': '#27272A',
  charcoal: '#3F3F46',
  'matte charcoal': '#27272A',
  graphite: '#3F3F46',
  white: '#FFFFFF',
  'off white': '#F4F1EA',
  offwhite: '#F4F1EA',
  cream: '#F5F0E6',
  ivory: '#FAF8F2',
  beige: '#D6CBB9',
  sand: '#C9B99F',
  'olive green': '#4E5D3B',
  olive: '#4E5D3B',
  'bottle green': '#1B4D3E',
  green: '#2E6B4E',
  'navy blue': '#1D3557',
  navy: '#1D3557',
  blue: '#2563EB',
  maroon: '#6E1E2B',
  burgundy: '#6E1E2B',
  red: '#B91C1C',
  'coffee brown': '#4B3629',
  brown: '#5C4033',
  grey: '#71717A',
  gray: '#71717A',
  silver: '#D4D4D8',
};

const DESIGN_TWO_TONE_SWATCHES: Record<string, SwatchStyle> = {
  'red dragon (black)': {
    background: 'linear-gradient(135deg, #18181B 50%, #B91C1C 50%)',
    isLight: false,
  },
  'dancers (dark)': {
    background: 'linear-gradient(135deg, #3F3F46 50%, #F4F4F5 50%)',
    isLight: false,
  },
  'dancers (light)': {
    background: 'linear-gradient(135deg, #E4E4E7 50%, #27272A 50%)',
    isLight: true,
  },
};

const LIGHT_COLORS = new Set(['white', 'off white', 'offwhite', 'cream', 'ivory', 'silver']);

function resolveSingleHex(token: string): { hex: string; isLight: boolean } {
  const normalized = token.trim().toLowerCase();
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(normalized)) {
    return {
      hex: normalized,
      isLight: normalized === '#fff' || normalized === '#ffffff',
    };
  }
  const matched = COLOR_HEX_MAP[normalized];
  if (matched) {
    return {
      hex: matched,
      isLight: LIGHT_COLORS.has(normalized),
    };
  }
  return { hex: '#A1A1AA', isLight: false };
}

export function getColorSwatchStyle(colorName: string): SwatchStyle {
  const trimmed = colorName.trim();
  if (!trimmed) {
    return { background: '#D4D4D8', isLight: true };
  }

  const designSwatch = DESIGN_TWO_TONE_SWATCHES[trimmed.toLowerCase()];
  if (designSwatch) {
    return designSwatch;
  }

  if (trimmed.includes('/')) {
    const parts = trimmed
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const first = resolveSingleHex(parts[0]);
      const second = resolveSingleHex(parts[1]);
      return {
        background: `linear-gradient(135deg, ${first.hex} 50%, ${second.hex} 50%)`,
        isLight: first.isLight && second.isLight,
      };
    }
  }

  const single = resolveSingleHex(trimmed);
  return {
    background: single.hex,
    isLight: single.isLight,
  };
}
