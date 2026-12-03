export type StoreTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'kova_store_theme_v1';
export const DEFAULT_THEME: StoreTheme = 'dark';

export function isPullCordLit(theme: StoreTheme): boolean {
  return theme === 'light';
}

export function themeFromPullCord(lit: boolean): StoreTheme {
  return lit ? 'light' : 'dark';
}

export function normalizeStoredTheme(raw: string | null | undefined): StoreTheme {
  return raw === 'light' ? 'light' : DEFAULT_THEME;
}

export function readSavedTheme(storage?: Pick<Storage, 'getItem'> | null): StoreTheme {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!target) return DEFAULT_THEME;
    return normalizeStoredTheme(target.getItem(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveTheme(theme: StoreTheme, storage?: Pick<Storage, 'setItem'> | null): void {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!target) return;
    target.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
}

export function applyDocumentTheme(theme: StoreTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.style.colorScheme = theme;
}

export type LightfallViewport = 'desktop' | 'mobile';

export interface LightfallThemeConfig {
  colors: string[];
  backgroundColor: string;
  speed: number;
  streakCount: number;
  streakWidth: number;
  streakLength: number;
  density: number;
  zoom: number;
  depth: number;
  twinkle: number;
  backgroundGlow: number;
  headGlow: number;
  bloom: number;
  glow: number;
  opacity: number;
  dpr: number;
  lightMode: boolean;
  mouseInteraction: boolean;
  holdToWarp: boolean;
  intro: boolean;
}

export function getLightfallConfig(
  theme: StoreTheme,
  viewport: LightfallViewport = 'desktop'
): LightfallThemeConfig {
  const isMobile = viewport === 'mobile';

  if (theme === 'dark') {
    return {
      colors: ['#ffffff', '#cbd5e1'],
      backgroundColor: '#94a3b8',
      speed: 0.3,
      streakCount: 2,
      streakWidth: isMobile ? 0.92 : 0.8,
      streakLength: isMobile ? 1.15 : 1,
      density: isMobile ? 0.72 : 0.6,
      zoom: isMobile ? 2.0 : 3,
      depth: isMobile ? 0.65 : 0.5,
      twinkle: 0.3,
      backgroundGlow: isMobile ? 0.18 : 0.14,
      headGlow: isMobile ? 0.76 : 0.65,
      bloom: isMobile ? 0.46 : 0.35,
      glow: isMobile ? 1.22 : 1,
      opacity: isMobile ? 0.88 : 0.75,
      dpr: 2,
      lightMode: false,
      mouseInteraction: true,
      holdToWarp: true,
      intro: true,
    };
  }

  return {
    colors: ['#0B1F5C', '#2563eb', '#64748b'],
    backgroundColor: '#94a3b8',
    speed: 0.3,
    streakCount: 2,
    streakWidth: isMobile ? 0.92 : 0.8,
    streakLength: isMobile ? 1.15 : 1,
    density: isMobile ? 0.72 : 0.6,
    zoom: isMobile ? 2.0 : 3,
    depth: isMobile ? 0.65 : 0.5,
    twinkle: 0.3,
    backgroundGlow: isMobile ? 0.14 : 0.1,
    headGlow: isMobile ? 0.72 : 0.6,
    bloom: isMobile ? 0.45 : 0.35,
    glow: isMobile ? 1.25 : 1,
    opacity: isMobile ? 0.58 : 0.44,
    dpr: 2,
    lightMode: true,
    mouseInteraction: true,
    holdToWarp: true,
    intro: true,
  };
}

