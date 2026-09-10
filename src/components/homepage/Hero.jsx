import { useNavigate } from 'react-router-dom';
import { useHomeNav } from './useHomeNav';
import { HeroMetricsCarousel } from './HeroMetricsCarousel';

export const Hero = ({ stats, bloodBankTotal = 4600, loading = false }) => {
  const navigate = useNavigate();
  const { isLoggedIn, handleDashboard, handleFindBlood } = useHomeNav();

  const handlePledgeClick = () => {
    navigate('/pledge');
  };

  const handleExploreBloodBanks = () => {
    const target = document.querySelector('#blood-bank-directory') || document.querySelector('#network');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleScrollDown = () => {
    const target = document.querySelector('#services');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      id="hero"
      className="relative min-h-[88vh] pt-28 pb-16 lg:pt-32 lg:pb-20 flex flex-col justify-center overflow-hidden bg-[var(--bg-canvas)]"
    >
      <div className="max-w-content-fluid mx-auto w-full">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-8 items-center">

          {/* ── Left column: copy & CTAs ────────────────────────────────── */}
          <div className="lg:col-span-7 text-center lg:text-left">
            {/* Eyebrow */}
            <div className="inline-flex items-center gap-2 mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
              <span className="text-[11px] font-semibold tracking-widest uppercase text-[var(--text-muted)]">
                Connected by blood
              </span>
            </div>

            {/* Headline */}
            <h1
              className="text-[var(--text-primary)] font-extrabold tracking-tight leading-[1.08] mb-6"
              style={{ fontSize: 'clamp(2.25rem, 5vw, 3.75rem)' }}
            >
              Every{' '}
              <span className="text-[var(--color-primary)]">blood</span> has a
              <br />
              <span className="text-[var(--color-primary)]">destination.</span>
            </h1>

            {/* Subhead */}
            <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-xl mx-auto lg:mx-0 leading-relaxed mb-9">
              LifeLink connects blood donors, people in need, accredited blood
              banks, and organized donation drives through one verified public
              healthcare network.
            </p>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 mb-10 w-full sm:w-auto">
              {isLoggedIn ? (
                <button
                  type="button"
                  onClick={handleDashboard}
                  className="w-full sm:w-auto px-6 py-3 rounded-md text-sm font-semibold bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors focus-ring-brand flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Go to my dashboard</span>
                  <span>→</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleFindBlood}
                    className="w-full sm:w-auto px-6 py-3 rounded-md text-sm font-semibold bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors focus-ring-brand cursor-pointer"
                  >
                    Find blood
                  </button>

                  <button
                    type="button"
                    onClick={handleExploreBloodBanks}
                    className="w-full sm:w-auto px-6 py-3 rounded-md text-sm font-semibold bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-medium)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-secondary)] transition-colors focus-ring-brand cursor-pointer"
                  >
                    Explore blood banks
                  </button>
                </>
              )}
            </div>

            {/* Trust micro-row */}
            <div className="pt-6 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-[var(--color-success)]" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                Direct volunteer matching
              </span>
              <span className="inline-flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-[var(--color-success)]" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                Protected by database RLS
              </span>
              <span className="inline-flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-[var(--color-success)]" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                Verified national directory
              </span>
            </div>
          </div>

          {/* ── Right column: Two-slide carousel metrics/pledge card ──── */}
          <div className="lg:col-span-5 flex justify-center w-full">
            <HeroMetricsCarousel
              stats={stats}
              bloodBankTotal={bloodBankTotal}
              loading={loading}
              onPledgeClick={handlePledgeClick}
            />
          </div>
        </div>
      </div>

      {/* Hairline scroll chevron */}
      <div className="mt-12 flex justify-center">
        <button
          type="button"
          onClick={handleScrollDown}
          className="flex flex-col items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors focus:outline-none cursor-pointer"
          aria-label="Scroll to next section"
        >
          <span>Explore services</span>
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>
    </section>
  );
};
