export const INTRO_SPLASH_SESSION_KEY = 'kova_intro_splash_seen_v1';

export const INTRO_SPLASH_COLORS = {
  background: '#050507',
  staticGradient: 'radial-gradient(circle at 50% 42%, #18181b 0%, #09090b 54%, #050507 100%)',
  wordmarkColor: '#FFFFFF',
  wordmarkAccent: '#E2E8F0',
  wordmarkShadow: '0 2px 14px rgba(5, 5, 7, 0.9), 0 1px 4px rgba(0, 0, 0, 0.75)',
  wordmarkCanvasFilter:
    'drop-shadow(0 2px 14px rgba(5, 5, 7, 0.9)) drop-shadow(0 1px 4px rgba(0, 0, 0, 0.75))',
  enterButtonBg: '#FFFFFF',
  enterButtonText: '#050507',
  skipText: '#D4D4D8',
} as const;

export const INTRO_LIGHTFALL_CONFIG = {
  colors: ['#ffffff', '#e2e8f0', '#94a3b8'] as const,
  backgroundColor: '#94a3b8',
  speed: 0.3,
  streakCount: 2,
  streakWidth: 0.8,
  streakLength: 1,
  density: 0.6,
  twinkle: 0.3,
  backgroundGlow: 0.1,
  headGlow: 0.6,
  bloom: 0.35,
  glow: 1,
  opacity: 0.95,
  lightMode: false,
  mouseInteraction: true,
  holdToWarp: true,
  intro: true,
} as const;

export const INTRO_TECH_TEXT_CONFIG = {
  text: 'Kova Goods',
  fontWeight: 600,
  fontSize: 150,
  reveal: 'letter' as const,
  dashLength: 4,
  dashGap: 2,
  specks: 15,
  intro: 'none' as const,
  introDuration: 2,
  clickKick: true,
  guides: false,
  letterSpacing: -0.03,
} as const;

export const INTRO_LINE_SPIRAL_CONFIG = {
  colors: ['#ffffff', '#d4d4d8', '#71717a'] as const,
  glow: 0.85,
  streaks: 0.8,
  warp: 0.38,
  twist: 1.45,
  lines: 52,
  mobileLines: 30,
  layers: 3,
  speed: 0.62,
  brightness: 1.0,
  opacity: 0.95,
  mouseInteraction: true,
  clickBurst: true,
} as const;

export const INTRO_LIGHT_TUNNEL_CONFIG = {
  cableColor: '#8a00ff',
  pulseColor: '#ff002e',
  tunnelColor: '#8a00ff',
  cableCount: 56,
  mobileCableCount: 32,
  pulseDensity: 0.5,
  flowDirection: 'inward' as const,
  mouseInteraction: true,
  clickSurge: true,
  pulseSpeed: 1,
  brightness: 1.2,
} as const;

export interface IntroSplashCheckInput {
  pathname: string;
  search?: string;
  hasSeenSession: boolean;
  prefersReducedMotion?: boolean;
}

export function resolveIntroDpr(devicePixelRatio: number, viewportWidth: number): number {
  const safeDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const maxDpr = viewportWidth > 0 && viewportWidth < 768 ? 1.5 : 2;
  return Math.min(safeDpr, maxDpr);
}

export function resolveLineSpiralLines(viewportWidth: number): number {
  return viewportWidth > 0 && viewportWidth < 768
    ? INTRO_LINE_SPIRAL_CONFIG.mobileLines
    : INTRO_LINE_SPIRAL_CONFIG.lines;
}

export function resolveLightTunnelCableCount(viewportWidth: number): number {
  return viewportWidth > 0 && viewportWidth < 768
    ? INTRO_LIGHT_TUNNEL_CONFIG.mobileCableCount
    : INTRO_LIGHT_TUNNEL_CONFIG.cableCount;
}

export function isHomePath(pathname: string): boolean {
  const normalized = pathname.trim();
  return normalized === '' || normalized === '/';
}

export function shouldShowIntroSplash(input: IntroSplashCheckInput): boolean {
  if (!isHomePath(input.pathname)) return false;
  if (input.hasSeenSession) return false;
  if (input.search) {
    const params = new URLSearchParams(input.search);
    if (params.get('autostart') === '1') return false;
  }
  return true;
}

export function readIntroSplashSeen(storage?: Pick<Storage, 'getItem'> | null): boolean {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.sessionStorage : null);
    if (!target) return false;
    return target.getItem(INTRO_SPLASH_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function markIntroSplashSeen(storage?: Pick<Storage, 'setItem'> | null): void {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.sessionStorage : null);
    if (!target) return;
    target.setItem(INTRO_SPLASH_SESSION_KEY, '1');
  } catch {
    // ignore storage errors in restricted browsing modes
  }
}

export function detectPrefersReducedMotion(): boolean {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
