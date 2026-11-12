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
  bloodBankTotal = 4685,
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
          .select('*', { count: 'exact', head: true });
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

  const rawBanks  = liveBankCount || bloodBankTotal || stats?.verified_hospitals || 4685;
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

  /* Metric row: editorial label + strong numeric anchor + subtle divider.
     Hybrid typography: sans label, tabular-nums value, micro-mono status. */
  const MetricRow = ({ label, value, statusColor, index }) => (
    <div className="group flex items-baseline justify-between py-2.5"
         style={{ borderBottom: index === 4 ? 'none' : '1px solid var(--border-subtle)' }}>
      <div className="flex items-center gap-2.5 min-w-0">
        {/* Micro marker - restrained, not decorative */}
        <span
          className="shrink-0 w-[3px] h-[3px] rounded-full"
          style={{ background: statusColor || 'var(--text-muted)' }}
          aria-hidden="true"
        />
        <span
          className="text-[13px] font-medium leading-snug tracking-[-0.01em] text-[var(--text-secondary)]"
          style={{ fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif" }}
        >
          {label}
        </span>
      </div>
      <span
        className="shrink-0 text-[15px] font-semibold leading-none tracking-[-0.02em] text-[var(--text-primary)] tabular-nums ml-4"
        style={{ fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif" }}
      >
        {loading ? '--' : value}
      </span>
    </div>
  );

  return (
    /* Double-Bezel shell - uses theme tokens, not hardcoded hex */
    <div
      className="relative w-full max-w-[420px] text-left"
      style={{
        border: '1px solid var(--border-subtle)',
        borderRadius: '16px',
        padding: '3px',
        background: 'var(--bg-canvas)',
        boxShadow: '0 24px 64px -24px rgba(0,0,0,0.18), 0 4px 16px -4px rgba(0,0,0,0.08)',
      }}
    >
      {/* Inner core - uses theme surface and subtle inset shadow */}
      <div
        style={{
          background: 'var(--bg-surface)',
          borderRadius: '13px',
          overflow: 'hidden',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)',
        }}
      >
        {/* Header bar - editorial, not terminal */}
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-baseline gap-2.5">
            <span
              className="text-[11px] font-semibold tracking-[0.12em] uppercase text-[var(--text-primary)]"
              style={{ fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif" }}
            >
              LIVE NETWORK
            </span>
            {/* Small live indicator */}
            <span className="flex items-center gap-1.5 ml-1" aria-label="Live data feed">
              <span className="relative inline-flex h-[7px] w-[7px]" aria-hidden="true">
                <span
                  className="absolute inline-flex h-full w-full rounded-full opacity-60"
                  style={{ background: '#22c55e', animation: 'ping 2s cubic-bezier(0,0,0.2,1) infinite' }}
                />
                <span
                  className="relative inline-flex rounded-full h-[7px] w-[7px]"
                  style={{ background: '#22c55e' }}
                />
              </span>
              <span
                className="text-[10px] font-medium tracking-[0.08em] uppercase"
                style={{
                  fontFamily: "'JetBrains Mono','Geist Mono','Fira Mono','Courier New',monospace",
                  color: '#166534',
                }}
              >
                ● LIVE
              </span>
            </span>
          </div>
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
            <div className="flex flex-col h-full px-5 pt-5 pb-3">
              {/* Small editorial label */}
              <div className="flex items-center gap-2 mb-4">
                <span
                  className="text-[10px] tracking-[0.14em] uppercase font-medium text-[var(--text-muted)]"
                  style={{ fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif" }}
                >
                  National Blood Network Readout
                </span>
              </div>

              {/* Metrics - enhanced visual presence, no dot leaders */}
              <div className="flex-1 space-y-0.5">
                <MetricRow label="Blood banks" value={vBanks} statusColor="#B91C1C" index={0} />
                <MetricRow label="Stock records" value={vStock} statusColor="#B91C1C" index={1} />
                <MetricRow label="Registered donors" value={vDonors} statusColor="rgba(255,255,255,0.35)" index={2} />
                <MetricRow label="Active requests" value={vRequests} statusColor="rgba(255,255,255,0.35)" index={3} />
                <MetricRow label="Requests fulfilled" value={vFulfill} statusColor="#22c55e" index={4} />
              </div>

              {/* Footer metadata - contextual, not debug */}
              <div className="pt-4 mt-auto">
                <div
                  className="flex items-center gap-2 text-[11px] tracking-[0.02em] text-[var(--text-muted)]"
                  style={{ fontFamily: "'JetBrains Mono','Geist Mono','Fira Mono','Courier New',monospace" }}
                >
                  <span className="w-[3px] h-[3px] rounded-full bg-[var(--text-muted)]" aria-hidden="true" />
                  <span>28 states + 8 union territories (36 total) · live data</span>
                </div>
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
              <div className="flex items-center gap-2.5 mb-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" aria-hidden="true" />
                <span
                  className="text-[10px] font-medium tracking-[0.14em] uppercase text-[var(--text-secondary)]"
                  style={{ fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif" }}
                >
                  Pledge
                </span>
              </div>

              <div className="my-auto py-3 space-y-3">
                <h2
                  className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-[1.15] text-[var(--text-primary)]"
                  style={{ fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif" }}
                >
                  Make your{' '}
                  <span className="text-[var(--color-primary)]">promise</span>{' '}
                  count
                </h2>
                <p
                  className="text-base text-[var(--text-secondary)] leading-relaxed italic"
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
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed text-center">
                  Receive your personalized LifeLink pledge certificate.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer bar - integrated controls, subtle */}
        <div
          className="flex items-center justify-between px-5 py-2.5"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          {/* Indicators */}
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Carousel slides">
            {[0, 1].map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => { goToSlide(i); pause(); }}
                className="py-2.5 px-1 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-primary)] rounded"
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
              className="w-8 h-8 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-primary)]"
              aria-label="Previous slide"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => { nextSlide(); pause(); }}
              className="w-8 h-8 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-primary)]"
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
