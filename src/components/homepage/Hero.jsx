import { useNavigate } from 'react-router-dom';
import { useHomeNav } from './useHomeNav';
import { HeroMetricsCarousel } from './HeroMetricsCarousel';

export const Hero = ({ stats, bloodBankTotal = 6500, loading = false }) => {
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
      className="relative min-h-[82vh] pt-20 pb-12 sm:pt-28 sm:pb-16 lg:pt-32 lg:pb-20 flex flex-col justify-center overflow-hidden"
    >
      <div className="max-w-content-fluid mx-auto w-full">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-8 items-center">

          {/* ── Left column: copy & CTAs ────────────────────────────────── */}
          <div className="lg:col-span-7 text-center lg:text-left">
            {/* Headline */}
            <h1
              className="text-[var(--text-primary)] font-semibold tracking-tight leading-[1.08] mb-6 pt-2"
              style={{ fontSize: 'clamp(2.25rem, 5vw, 3.75rem)' }}
            >
              Every <span className="text-[var(--color-primary)]">donation</span> has a
              <br />
              destination.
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
