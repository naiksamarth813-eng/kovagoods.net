import { useCallback, useEffect, useRef, useState } from 'react';
import TechText from './TechText';
import Lightfall from './Lightfall';
import {
  INTRO_LIGHTFALL_CONFIG,
  INTRO_SPLASH_COLORS,
  INTRO_TECH_TEXT_CONFIG,
  detectPrefersReducedMotion,
  markIntroSplashSeen,
  resolveIntroDpr,
} from '../lib/introSplash';

export const INTRO_SPLASH_DURATION_SEC = 6;
export const INTRO_SPLASH_FADE_MS = 600;

interface IntroSplashProps {
  onComplete: () => void;
}

export function IntroSplash({ onComplete }: IntroSplashProps) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => detectPrefersReducedMotion());
  const [introComplete, setIntroComplete] = useState<boolean>(() => detectPrefersReducedMotion());
  const [fadingOut, setFadingOut] = useState(false);
  const [lightfallFailed, setLightfallFailed] = useState(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const [devicePixelRatio, setDevicePixelRatio] = useState<number>(() =>
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  );
  const dismissedRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const sync = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) {
        setIntroComplete(true);
      }
    };
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    const syncViewport = () => {
      setViewportWidth(window.innerWidth);
      setDevicePixelRatio(window.devicePixelRatio || 1);
    };
    syncViewport();
    window.addEventListener('resize', syncViewport, { passive: true });
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  const dismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    markIntroSplashSeen();
    if (reducedMotion) {
      onComplete();
      return;
    }
    setFadingOut(true);
  }, [onComplete, reducedMotion]);

  useEffect(() => {
    if (fadingOut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        dismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [dismiss, fadingOut]);

  useEffect(() => {
    if (!fadingOut) return;
    const fadeTimer = window.setTimeout(() => {
      onComplete();
    }, INTRO_SPLASH_FADE_MS);

    return () => {
      window.clearTimeout(fadeTimer);
    };
  }, [fadingOut, onComplete]);

  const handleIntroComplete = useCallback(() => {
    setIntroComplete(true);
  }, []);

  const introDpr = resolveIntroDpr(devicePixelRatio, viewportWidth);
  const showLightfall = !reducedMotion && !lightfallFailed;

  return (
    <div
      data-testid="intro-splash"
      data-intro-complete={introComplete ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      role="dialog"
      aria-modal={!fadingOut}
      aria-hidden={fadingOut}
      aria-label="Kova Goods welcome splash"
      style={{
        backgroundColor: INTRO_SPLASH_COLORS.background,
        backgroundImage: INTRO_SPLASH_COLORS.staticGradient,
      }}
      className={`fixed inset-0 z-50 w-screen h-[100dvh] flex flex-col justify-between transition-opacity duration-[600ms] ease-out motion-reduce:transition-none ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div
        className="fixed inset-0 w-screen h-[100dvh] z-0 pointer-events-none"
        data-testid="splash-background"
        data-background-engine={showLightfall ? 'lightfall' : 'static-monochrome-gradient'}
        data-dpr={String(introDpr)}
      >
        {showLightfall && (
          <Lightfall
            colors={[...INTRO_LIGHTFALL_CONFIG.colors]}
            backgroundColor={INTRO_LIGHTFALL_CONFIG.backgroundColor}
            speed={INTRO_LIGHTFALL_CONFIG.speed}
            streakCount={INTRO_LIGHTFALL_CONFIG.streakCount}
            streakWidth={INTRO_LIGHTFALL_CONFIG.streakWidth}
            streakLength={INTRO_LIGHTFALL_CONFIG.streakLength}
            density={INTRO_LIGHTFALL_CONFIG.density}
            twinkle={INTRO_LIGHTFALL_CONFIG.twinkle}
            backgroundGlow={INTRO_LIGHTFALL_CONFIG.backgroundGlow}
            headGlow={INTRO_LIGHTFALL_CONFIG.headGlow}
            bloom={INTRO_LIGHTFALL_CONFIG.bloom}
            glow={INTRO_LIGHTFALL_CONFIG.glow}
            opacity={INTRO_LIGHTFALL_CONFIG.opacity}
            lightMode={INTRO_LIGHTFALL_CONFIG.lightMode}
            mouseInteraction={INTRO_LIGHTFALL_CONFIG.mouseInteraction}
            holdToWarp={INTRO_LIGHTFALL_CONFIG.holdToWarp}
            intro={INTRO_LIGHTFALL_CONFIG.intro}
            dpr={introDpr}
            className="w-full h-full"
            onError={() => setLightfallFailed(true)}
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 68% 58% at 50% 48%, rgba(5, 5, 7, 0.72) 0%, rgba(5, 5, 7, 0.44) 52%, rgba(5, 5, 7, 0.6) 100%)',
          }}
        />
      </div>

      <div className="relative z-10 flex-1 w-full min-h-0 flex items-center justify-center px-3 sm:px-6 overflow-hidden">
        {reducedMotion ? (
          <h1
            data-testid="intro-splash-static-wordmark"
            className="text-center select-none font-normal tracking-[-0.03em] text-white leading-none px-2"
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontSize: 'clamp(3.25rem, 13vw, 9.375rem)',
              textShadow: INTRO_SPLASH_COLORS.wordmarkShadow,
            }}
          >
            Kova Goods
          </h1>
        ) : (
          <TechText
            text={INTRO_TECH_TEXT_CONFIG.text}
            fontWeight={INTRO_TECH_TEXT_CONFIG.fontWeight}
            fontSize={INTRO_TECH_TEXT_CONFIG.fontSize}
            reveal={INTRO_TECH_TEXT_CONFIG.reveal}
            dashLength={INTRO_TECH_TEXT_CONFIG.dashLength}
            dashGap={INTRO_TECH_TEXT_CONFIG.dashGap}
            specks={INTRO_TECH_TEXT_CONFIG.specks}
            intro={INTRO_TECH_TEXT_CONFIG.intro}
            introDuration={INTRO_TECH_TEXT_CONFIG.introDuration}
            clickKick={INTRO_TECH_TEXT_CONFIG.clickKick}
            guides={INTRO_TECH_TEXT_CONFIG.guides}
            letterSpacing={INTRO_TECH_TEXT_CONFIG.letterSpacing}
            color={INTRO_SPLASH_COLORS.wordmarkColor}
            accentColor={INTRO_SPLASH_COLORS.wordmarkAccent}
            textShadowColor="rgba(5, 5, 7, 0.9)"
            textShadowBlur={14}
            fontFamily="Georgia, 'Times New Roman', serif"
            onIntroComplete={handleIntroComplete}
          />
        )}
      </div>

      <div className="relative z-20 shrink-0 pb-8 sm:pb-10 pt-3 px-4 flex flex-wrap items-center justify-center gap-4 sm:gap-6">
        <button
          type="button"
          onClick={dismiss}
          data-testid="intro-enter-button"
          className={`inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-3 text-sm font-medium tracking-wide rounded-lg border bg-white text-[#050507] border-white/95 hover:bg-zinc-200 shadow-[0_8px_26px_-6px_rgba(255,255,255,0.25)] transition-all duration-500 ease-out cursor-pointer touch-manipulation ${
            introComplete
              ? `opacity-100 ${reducedMotion ? '' : 'intro-cta-pulse'}`
              : 'opacity-95'
          }`}
        >
          Enter store →
        </button>
        <button
          type="button"
          onClick={dismiss}
          data-testid="intro-skip-button"
          className="inline-flex items-center justify-center min-h-[44px] min-w-[60px] px-4 py-2.5 text-xs sm:text-sm font-medium text-zinc-300 hover:text-white underline underline-offset-4 rounded-lg transition-colors cursor-pointer touch-manipulation"
        >
          Skip
        </button>
      </div>
    </div>
  );
}
