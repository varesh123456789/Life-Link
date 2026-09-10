import { useState, useEffect, useRef } from 'react';

/**
 * HeroMetricsCarousel
 *
 * A two-slide carousel for the hero section right panel.
 * - Slide 1: Live Platform Metrics
 * - Slide 2: Blood Donation Pledge
 *
 * Features:
 * - Auto-rotates every 5-6 seconds
 * - Manual slide controls with buttons and pagination
 * - Keyboard navigation (ArrowLeft/ArrowRight)
 * - Respects prefers-reduced-motion
 * - Stable height to prevent layout shift
 * - Accessible labels and focus states
 */

export const HeroMetricsCarousel = ({ stats, bloodBankTotal = 4600, loading = false, onPledgeClick }) => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [autoPlayEnabled, setAutoPlayEnabled] = useState(true);
  const autoPlayTimer = useRef(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Check for reduced motion preference
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);

    const handleChange = (e) => {
      setPrefersReducedMotion(e.matches);
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // Auto-play carousel
  useEffect(() => {
    if (!autoPlayEnabled || prefersReducedMotion) {
      if (autoPlayTimer.current) clearInterval(autoPlayTimer.current);
      return;
    }

    autoPlayTimer.current = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % 2);
    }, 5500); // 5.5 seconds

    return () => {
      if (autoPlayTimer.current) clearInterval(autoPlayTimer.current);
    };
  }, [autoPlayEnabled, prefersReducedMotion]);

  const goToSlide = (slideIndex) => {
    setCurrentSlide(slideIndex);
    setAutoPlayEnabled(true); // Resume auto-play after manual interaction
  };

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % 2);
    setAutoPlayEnabled(true);
  };

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + 2) % 2);
    setAutoPlayEnabled(true);
  };

  // Pause auto-play on user interaction
  const handleUserInteraction = () => {
    setAutoPlayEnabled(false);
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight') {
        nextSlide();
        handleUserInteraction();
      } else if (e.key === 'ArrowLeft') {
        prevSlide();
        handleUserInteraction();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const transitionClass = prefersReducedMotion
    ? ''
    : 'transition-all duration-base';

  return (
    <div className="relative w-full max-w-[440px] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] p-5 sm:p-6">
      {/* ── Carousel container with stable min-height ────────────────────── */}
      <div
        className="relative overflow-hidden"
        style={{ minHeight: '320px' }}
        role="region"
        aria-label="Platform statistics and pledge carousel"
        aria-live="polite"
      >
        {/* ── SLIDE 1: Live Platform Metrics ──────────────────────────── */}
        <div
          className={`absolute inset-0 ${transitionClass} ${
            currentSlide === 0 ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            transform: prefersReducedMotion
              ? 'translateX(0)'
              : `translateX(${currentSlide === 0 ? '0' : '100%'})`,
          }}
          aria-hidden={currentSlide !== 0}
        >
          <div className="space-y-5">
            {/* Slide 1 header */}
            <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-success)]" />
                <span className="text-[10px] font-bold tracking-widest uppercase text-[var(--text-muted)]">
                  Live platform metrics
                </span>
              </div>
              <span className="text-[10px] text-[var(--text-muted)]">Updated daily</span>
            </div>

            {/* Slide 1 stats grid */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {/* Blood banks */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 flex flex-col gap-2">
                <div className="w-8 h-8 rounded-md bg-[var(--color-primary-light)] border border-[var(--color-primary)]/15 flex items-center justify-center">
                  <svg className="w-4 h-4 text-[var(--color-primary)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 21h18" />
                    <path d="M5 21V7l7-4 7 4v14" />
                    <path d="M9 11h6" />
                    <path d="M12 8v6" />
                  </svg>
                </div>
                <div className="text-2xl sm:text-[1.7rem] font-extrabold text-[var(--text-primary)] tracking-tight tabular-nums leading-none">
                  {Number(bloodBankTotal).toLocaleString()}<span className="text-[var(--color-primary)]">+</span>
                </div>
                <div className="text-[11px] font-semibold text-[var(--text-secondary)] leading-snug">
                  Blood bank records
                </div>
              </div>

              {/* Donors */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 flex flex-col gap-2">
                <div className="w-8 h-8 rounded-md bg-[var(--color-primary-light)] border border-[var(--color-primary)]/15 flex items-center justify-center">
                  <svg className="w-4 h-4 text-[var(--color-primary)]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                  </svg>
                </div>
                {loading ? (
                  <div className="h-7 w-20 bg-[var(--bg-surface-secondary)] rounded-md animate-pulse" />
                ) : (
                  <div className="text-2xl sm:text-[1.7rem] font-extrabold text-[var(--text-primary)] tracking-tight tabular-nums leading-none">
                    {Number(stats?.registered_donors || 0).toLocaleString()}
                  </div>
                )}
                <div className="text-[11px] font-semibold text-[var(--text-secondary)] leading-snug">
                  Registered donors
                </div>
              </div>

              {/* Requests */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 flex flex-col gap-2">
                <div className="w-8 h-8 rounded-md bg-[var(--color-warning-bg)] border border-[var(--color-warning)]/15 flex items-center justify-center">
                  <svg className="w-4 h-4 text-[var(--color-warning)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                  </svg>
                </div>
                {loading ? (
                  <div className="h-7 w-20 bg-[var(--bg-surface-secondary)] rounded-md animate-pulse" />
                ) : (
                  <div className="text-2xl sm:text-[1.7rem] font-extrabold text-[var(--text-primary)] tracking-tight tabular-nums leading-none">
                    {Number(stats?.total_requests || 0).toLocaleString()}
                  </div>
                )}
                <div className="text-[11px] font-semibold text-[var(--text-secondary)] leading-snug">
                  Blood requests
                </div>
              </div>

              {/* Fulfilled */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 flex flex-col gap-2">
                <div className="w-8 h-8 rounded-md bg-[var(--color-success-bg)] border border-[var(--color-success)]/15 flex items-center justify-center">
                  <svg className="w-4 h-4 text-[var(--color-success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </div>
                {loading ? (
                  <div className="h-7 w-20 bg-[var(--bg-surface-secondary)] rounded-md animate-pulse" />
                ) : (
                  <div className="text-2xl sm:text-[1.7rem] font-extrabold text-[var(--text-primary)] tracking-tight tabular-nums leading-none">
                    {Number(stats?.requests_fulfilled || 0).toLocaleString()}
                  </div>
                )}
                <div className="text-[11px] font-semibold text-[var(--text-secondary)] leading-snug">
                  Requests fulfilled
                </div>
              </div>
            </div>

            {/* Slide 1 footnote */}
            <p className="pt-3 border-t border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)] leading-relaxed">
              Verified data from national blood-center records and platform activity.
            </p>
          </div>
        </div>

        {/* ── SLIDE 2: Blood Donation Pledge ───────────────────────────── */}
        <div
          className={`absolute inset-0 ${transitionClass} ${
            currentSlide === 1 ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            transform: prefersReducedMotion
              ? 'translateX(0)'
              : `translateX(${currentSlide === 1 ? '0' : '100%'})`,
          }}
          aria-hidden={currentSlide !== 1}
        >
          <div className="space-y-6 flex flex-col h-full justify-center">
            {/* Slide 2 header */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
                <span className="text-[10px] font-bold tracking-widest uppercase text-[var(--text-muted)]">
                  Make a difference
                </span>
              </div>

              <div className="space-y-3">
                <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight leading-snug">
                  Make your{' '}
                  <span className="text-[var(--color-primary)]">promise</span>{' '}
                  count
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  "I pledge to donate blood."
                </p>
              </div>
            </div>

            {/* Pledge CTA */}
            <button
              type="button"
              onClick={onPledgeClick}
              className="w-full px-4 py-3 rounded-md text-sm font-semibold bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors focus-ring-brand cursor-pointer flex items-center justify-center gap-2"
              aria-label="Take the pledge to donate blood"
            >
              <span>Take the pledge</span>
              <span>→</span>
            </button>

            {/* Supporting text */}
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Receive your personalized LifeLink pledge certificate.
            </p>
          </div>
        </div>
      </div>

      {/* ── Pagination indicators ────────────────────────────────────────── */}
      <div className="flex items-center justify-center gap-2 mt-6 pt-4 border-t border-[var(--border-subtle)]">
        {[0, 1].map((index) => (
          <button
            key={index}
            type="button"
            onClick={() => {
              goToSlide(index);
              handleUserInteraction();
            }}
            className={`w-2 h-2 rounded-full transition-all ${
              currentSlide === index
                ? 'bg-[var(--color-primary)] w-6'
                : 'bg-[var(--border-medium)] hover:bg-[var(--border-strong)]'
            }`}
            aria-label={`Go to slide ${index + 1}`}
            aria-current={currentSlide === index ? 'true' : 'false'}
          />
        ))}
      </div>

      {/* ── Navigation arrows (mobile-friendly, always visible) ────────── */}
      <button
        type="button"
        onClick={() => {
          prevSlide();
          handleUserInteraction();
        }}
        className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-md bg-[var(--bg-surface-secondary)] border border-[var(--border-medium)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-tertiary)] transition-colors focus-ring-brand cursor-pointer flex items-center justify-center"
        aria-label="Previous slide"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>

      <button
        type="button"
        onClick={() => {
          nextSlide();
          handleUserInteraction();
        }}
        className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-md bg-[var(--bg-surface-secondary)] border border-[var(--border-medium)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-tertiary)] transition-colors focus-ring-brand cursor-pointer flex items-center justify-center"
        aria-label="Next slide"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m9 18 6-6-6-6" />
        </svg>
      </button>
    </div>
  );
};
