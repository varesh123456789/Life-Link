import { useState, useEffect, lazy, Suspense } from 'react';
import { BotMessageSquareIcon } from '@/components/ui/bot-message-square';

const KarishmaOrbOverlay = lazy(() => import('./KarishmaOrbOverlay'));

/**
 * KarishmaFloatingButton - The original floating chatbot launcher.
 *
 * Requirements:
 * - Floating button positioned fixed at bottom-right of viewport.
 * - Original Karishma droplet logo SVG (NOT a smiley).
 * - Original crimson gradient (#B91C1C to #7F1D1D) with pulse/shimmer animation.
 * - Accessible on desktop and mobile.
 * - Opens KarishmaOrbOverlay on click, closes cleanly back to page.
 * - Single global mount point to prevent duplicates.
 */
export const KarishmaFloatingButton = () => {
  const [orbOpen, setOrbOpen] = useState(false);
  const [hasLoadedOverlay, setHasLoadedOverlay] = useState(false);
  const [hasCookieBanner, setHasCookieBanner] = useState(false);
  const [bannerOffsetPx, setBannerOffsetPx] = useState(null);
  const [bannerMeasureTick, setBannerMeasureTick] = useState(0);

  useEffect(() => {
    try {
      const consent = localStorage.getItem('lifelink-cookie-consent');
      if (!consent) {
        setHasCookieBanner(true);
      }
    } catch {
      // ignore
    }

    const handleBannerState = (e) => {
      const isOpen = !!e.detail?.open;
      setHasCookieBanner(isOpen);
      setBannerMeasureTick((t) => t + 1);
      if (!isOpen) setBannerOffsetPx(null);
    };

    window.addEventListener('lifelink-cookie-banner-state', handleBannerState);
    return () => window.removeEventListener('lifelink-cookie-banner-state', handleBannerState);
  }, []);

  // Measure actual bottom cookie banner height so FAB never sits behind it on narrow mobile viewports
  useEffect(() => {
    if (!hasCookieBanner) {
      setBannerOffsetPx(null);
      return;
    }

    let ro = null;
    const measureBanner = () => {
      const candidates = document.querySelectorAll('div.fixed.bottom-0.left-0.right-0');
      let maxH = 0;
      for (const el of candidates) {
        const rect = el.getBoundingClientRect();
        if (rect.height >= 40 && rect.height <= 420 && rect.bottom >= window.innerHeight - 20) {
          if (rect.height > maxH) maxH = rect.height;
          if (ro) ro.observe(el);
        }
      }
      if (maxH > 0) {
        setBannerOffsetPx(Math.ceil(maxH) + 16);
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measureBanner);
    }

    measureBanner();
    const raf = requestAnimationFrame(measureBanner);
    const timer = setTimeout(measureBanner, 150);
    window.addEventListener('resize', measureBanner);

    let mo = null;
    if (typeof MutationObserver !== 'undefined' && document.body) {
      mo = new MutationObserver(measureBanner);
      mo.observe(document.body, { childList: true, subtree: true });
    }

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener('resize', measureBanner);
      if (ro) ro.disconnect();
      if (mo) mo.disconnect();
    };
  }, [hasCookieBanner, bannerMeasureTick]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setHasLoadedOverlay(true);
          setOrbOpen(true);
        }}
        aria-label="Open Karishma AI Assistant"
        title="Ask Karishma"
        style={hasCookieBanner && bannerOffsetPx ? { bottom: `${bannerOffsetPx}px` } : undefined}
        className={`fixed right-5 md:right-8 items-center justify-center w-12 h-12 md:w-14 md:h-14 rounded-full bg-black text-[#F59E0B] border-2 border-[#D97706]/70 shadow-[0_4px_20px_rgba(217,119,6,0.25)] hover:border-[#F59E0B] hover:shadow-[0_6px_25px_rgba(245,158,11,0.4)] hover:bg-[#0A0A0A] transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] cursor-pointer group ${hasCookieBanner
            ? 'hidden sm:flex z-[65] sm:bottom-[96px] md:bottom-[88px]'
            : 'flex z-50 bottom-6 md:bottom-8'
          }`}
      >
        <BotMessageSquareIcon
          size={24}
          className="text-[#F59E0B] drop-shadow-[0_0_8px_rgba(245,158,11,0.5)] group-hover:text-[#FBBF24] group-hover:scale-110 transition-all duration-300"
        />
      </button>

      {/* Karishma Fullscreen MorphOrb Overlay (lazy-loaded on first interaction) */}
      {(hasLoadedOverlay || orbOpen) && (
        <Suspense fallback={null}>
          <KarishmaOrbOverlay open={orbOpen} onClose={() => setOrbOpen(false)} />
        </Suspense>
      )}
    </>
  );
};

export default KarishmaFloatingButton;
