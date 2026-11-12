import { useState, useEffect } from 'react';
import KarishmaOrbOverlay from './KarishmaOrbOverlay';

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
        onClick={() => setOrbOpen(true)}
        aria-label="Open Karishma AI Assistant"
        title="Ask Karishma"
        style={hasCookieBanner && bannerOffsetPx ? { bottom: `${bannerOffsetPx}px` } : undefined}
        className={`fixed right-6 md:right-8 flex items-center justify-center w-12 h-12 md:w-14 md:h-14 rounded-full bg-gradient-to-br from-[#B91C1C] to-[#7F1D1D] text-white shadow-xl hover:shadow-[0_0_24px_rgba(185,28,28,0.55)] hover:scale-105 active:scale-95 transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] cursor-pointer group ${hasCookieBanner
            ? 'z-[65] bottom-[225px] sm:bottom-[96px] md:bottom-[88px]'
            : 'z-50 bottom-6 md:bottom-8'
          }`}
      >
        {/* Subtle breathing glow */}
        <span
          className="absolute -inset-1 rounded-full bg-gradient-to-r from-[#B91C1C] to-[#7F1D1D] opacity-40 blur-sm group-hover:opacity-75 transition duration-300 -z-10 animate-pulse pointer-events-none"
          aria-hidden="true"
        />

        {/* Original Karishma Droplet Logo SVG (NOT a smiley) */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="w-6 h-6 md:w-7 md:h-7 text-white transition-transform duration-200 group-hover:scale-110"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path
            d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z"
            fill="currentColor"
            fillOpacity="0.25"
          />
          <path
            d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z"
          />
          <path
            d="M12 9v6m-3-3h6"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>

      {/* Karishma Fullscreen MorphOrb Overlay */}
      <KarishmaOrbOverlay open={orbOpen} onClose={() => setOrbOpen(false)} />
    </>
  );
};

export default KarishmaFloatingButton;
