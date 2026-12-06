import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../lib/supabaseClient';

/**
 * HeroMetricsCarousel - LifeLink National Network (premium product interface)
 *
 * Slide 1: Live network readout - editorial density, hybrid typography,
 * subtle dividers, dual-theme via LifeLink CSS tokens.
 * Slide 2: Blood Donation Pledge (preserved).
 */
export const HeroMetricsCarousel = ({
  stats,
  bloodBankTotal = 6500,
  loading = false,
  onPledgeClick,
}) => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [autoPlayEnabled, setAutoPlayEnabled] = useState(true);
  const autoPlayTimer = useRef(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const [stockRecordsCount, setStockRecordsCount] = useState(362559);
  const [liveBankCount, setLiveBankCount] = useState(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!autoPlayEnabled || prefersReducedMotion) {
      if (autoPlayTimer.current) clearInterval(autoPlayTimer.current);
      return;
    }
    autoPlayTimer.current = setInterval(() => {
      setCurrentSlide((p) => (p + 1) % 2);
    }, 5500);
    return () => { if (autoPlayTimer.current) clearInterval(autoPlayTimer.current); };
  }, [autoPlayEnabled, prefersReducedMotion]);

  const goToSlide = (i) => { setCurrentSlide(i); setAutoPlayEnabled(true); };
  const nextSlide = () => { setCurrentSlide((p) => (p + 1) % 2); setAutoPlayEnabled(true); };
  const prevSlide = () => { setCurrentSlide((p) => (p - 1 + 2) % 2); setAutoPlayEnabled(true); };
  const pause = () => setAutoPlayEnabled(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') { nextSlide(); pause(); }
      else if (e.key === 'ArrowLeft') { prevSlide(); pause(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { count } = await supabase
          .from('blood_stock_import_staging')
          .select('bank_id', { count: 'planned', head: true });
        if (alive && typeof count === 'number' && count > 0) setStockRecordsCount(count);
      } catch { /* retain initial */ }
      try {
        const { count } = await supabase
          .from('blood_banks')
          .select('*', { count: 'exact', head: true });
        if (alive && typeof count === 'number' && count > 0) setLiveBankCount(count);
      } catch { /* retain initial */ }
    })();
    return () => { alive = false; };
  }, []);

  const formatStock = (v) => {
    if (!v) return '362K+';
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M+`;
    if (v >= 1_000) return `${Math.floor(v / 1_000)}K+`;
    return Number(v).toLocaleString();
  };

  const rawBanks  = liveBankCount || bloodBankTotal || stats?.verified_hospitals || 6552;
  const vBanks    = `${Number(rawBanks).toLocaleString()}+`;
  const vStock    = formatStock(stockRecordsCount);
  const vDonors   = Number(stats?.registered_donors  || 0).toLocaleString();
  const vRequests = Number(stats?.total_requests      || 0).toLocaleString();
  const vFulfill  = Number(stats?.requests_fulfilled  || 0).toLocaleString();

  const slide = (i) => prefersReducedMotion
    ? (currentSlide === i ? {} : { display: 'none' })
    : {
        transform: `translateX(${(i - currentSlide) * 100}%)`,
        transition: 'transform 500ms cubic-bezier(0.16,1,0.3,1)',
      };

  /* Metric row: calm editorial label + clean tabular value, zero random markers. */
  const MetricRow = ({ label, value, index }) => (
    <div
      className="flex items-center justify-between py-3"
      style={{ borderBottom: index === 4 ? 'none' : '1px solid var(--border-subtle)' }}
    >
      <span
        className="text-sm font-normal leading-snug text-[var(--text-secondary)]"
        style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
      >
        {label}
      </span>
      <span
        className="shrink-0 text-[15px] font-medium leading-none text-[var(--text-primary)] tabular-nums ml-4"
        style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
      >
        {loading ? '--' : value}
      </span>
    </div>
  );

  return (
    /* Restrained single-border shell - clean surface and subtle hairline */
    <div
      className="relative w-full max-w-[420px] text-left overflow-hidden transition-all duration-300"
      style={{
        borderRadius: '20px',
        background: 'rgba(255, 255, 255, 0.035)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        border: '1px solid rgba(255, 255, 255, 0.10)',
        boxShadow:
          '0 20px 48px -12px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
      }}
    >
      <div>
        {/* Header bar - calm hierarchy */}
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          }}
        >
          <span
            className="text-sm font-semibold text-white/90 tracking-tight"
            style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
          >
            Live network
          </span>
        </div>

        {/* Slide area */}
        <div
          className="relative overflow-hidden"
          style={{ minHeight: '300px' }}
          role="region"
          aria-label="Platform statistics and donation pledge"
          aria-live="polite"
        >
          {/* Slide 1 - Live Network Metrics */}
          <div
            className="absolute inset-0"
            style={slide(0)}
            aria-hidden={currentSlide !== 0}
          >
            <div className="flex flex-col justify-center h-full px-5 pt-4 pb-3">
              <p
                className="text-xs font-normal text-[var(--text-muted)] mb-3"
                style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
              >
                National overview
              </p>

              <div className="divide-y-0">
                <MetricRow label="Blood banks" value={vBanks} index={0} />
                <MetricRow label="Stock records" value={vStock} index={1} />
                <MetricRow label="Registered donors" value={vDonors} index={2} />
                <MetricRow label="Active requests" value={vRequests} index={3} />
                <MetricRow label="Requests fulfilled" value={vFulfill} index={4} />
              </div>
            </div>
          </div>

          {/* Slide 2 - Pledge (preserved) */}
          <div
            className="absolute inset-0"
            style={slide(1)}
            aria-hidden={currentSlide !== 1}
          >
            <div className="flex flex-col h-full px-5 pt-6 pb-3 justify-between">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" aria-hidden="true" />
                <span
                  className="text-xs font-medium text-[var(--text-secondary)]"
                  style={{ fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif" }}
                >
                  Pledge
                </span>
              </div>

              <div className="my-auto py-3 space-y-3">
                <h2
                  className="text-[26px] sm:text-[28px] font-semibold tracking-tight leading-[1.15] text-[var(--text-primary)]"
                  style={{ fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif" }}
                >
                  Make your{' '}
                  <span className="text-[var(--color-primary)]">promise</span>{' '}
                  count
                </h2>
                <p
                  className="text-sm text-[var(--text-secondary)] leading-relaxed"
                  style={{ fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif" }}
                >
                  "I pledge to donate blood."
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={onPledgeClick}
                  className="w-full px-5 py-3 rounded-xl text-[15px] font-semibold bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors focus-ring-brand cursor-pointer flex items-center justify-center gap-2.5 shadow-sm"
                  aria-label="Take the pledge to donate blood"
                >
                  <span>Take the pledge</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer bar - integrated controls, subtle */}
        <div
          className="flex items-center justify-between px-5 py-2.5"
          style={{
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            background: 'linear-gradient(0deg, rgba(255, 255, 255, 0.03) 0%, transparent 100%)',
          }}
        >
          {/* Indicators */}
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Carousel slides">
            {[0, 1].map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => { goToSlide(i); pause(); }}
                className="min-h-[36px] min-w-[36px] px-1.5 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-primary)] rounded"
                aria-label={`Go to slide ${i + 1}`}
                aria-selected={currentSlide === i}
                role="tab"
              >
                <span
                  className={`h-[3px] rounded-full transition-all duration-300 pointer-events-none ${
                    currentSlide === i ? 'w-6 bg-[var(--color-primary)]' : 'w-2.5 bg-[var(--border-medium)] hover:bg-[var(--text-muted)]'
                  }`}
                />
              </button>
            ))}
          </div>

          {/* Prev / Next - minimal */}
          <div className="flex items-center gap-1" aria-label="Carousel navigation">
            <button
              type="button"
              onClick={() => { prevSlide(); pause(); }}
              className="w-10 h-10 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-primary)]"
              aria-label="Previous slide"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => { nextSlide(); pause(); }}
              className="w-10 h-10 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-primary)]"
              aria-label="Next slide"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const HeroMetricsCard = HeroMetricsCarousel;
