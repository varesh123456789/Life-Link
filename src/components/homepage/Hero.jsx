import { useHomeNav } from './useHomeNav';

export const Hero = () => {
  const { isLoggedIn, handleDashboard, handleFindBlood } = useHomeNav();

  const handleExploreBloodBanks = () => {
    const target = document.querySelector('#blood-bank-directory') || document.querySelector('#network');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleScrollDown = () => {
    const target = document.querySelector('#stats') || document.querySelector('#services');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      id="hero"
      className="relative min-h-[88vh] pt-28 pb-16 lg:pt-32 lg:pb-20 flex flex-col justify-center overflow-hidden bg-[var(--bg-canvas)]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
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
              Every drop has a{' '}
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
                4,100+ blood bank records
              </span>
              <span className="inline-flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-[var(--color-success)]" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                Direct volunteer matching
              </span>
              <span className="inline-flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-[var(--color-success)]" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                Protected by database RLS
              </span>
            </div>
          </div>

          {/* ── Right column: clean line diagram (no glow, no neon) ──────── */}
          <div className="lg:col-span-5 flex justify-center w-full">
            <div className="relative w-full max-w-[400px] aspect-square rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 flex items-center justify-center">

              {/* Concentric thin rings */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-72 h-72 rounded-full border border-[var(--border-subtle)]" />
                <div className="w-56 h-56 rounded-full border border-[var(--border-subtle)]" />
                <div className="w-36 h-36 rounded-full border border-[var(--border-subtle)]" />
              </div>

              {/* Connection lines */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 400" fill="none">
                <line x1="200" y1="200" x2="200" y2="75"  stroke="var(--border-medium)" strokeWidth="1" strokeDasharray="3 4" />
                <line x1="75"  y1="230" x2="200" y2="200" stroke="var(--border-medium)" strokeWidth="1" strokeDasharray="3 4" />
                <line x1="200" y1="200" x2="325" y2="230" stroke="var(--border-medium)" strokeWidth="1" strokeDasharray="3 4" />
                <path d="M75 230 Q200 130 325 230" stroke="var(--border-subtle)" strokeWidth="1" strokeDasharray="2 4" />
              </svg>

              {/* Center hub */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-[#B91C1C] to-[#7F1D1D] flex items-center justify-center shadow-[var(--card-shadow)]">
                  <svg viewBox="0 0 24 24" className="w-7 h-7 text-white" fill="currentColor" aria-hidden="true">
                    <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
                    <path d="M12 9v6m-3-3h6" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none" />
                  </svg>
                </div>
                <span className="mt-2 text-[10px] font-bold text-[var(--text-muted)] tracking-widest uppercase">
                  LifeLink
                </span>
              </div>

              {/* Top node — Donors */}
              <div className="absolute top-4 left-1/2 -translate-x-1/2 flex flex-col items-center">
                <div className="w-12 h-12 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center">
                  <svg viewBox="0 0 24 24" className="w-5 h-5 text-[var(--color-primary)]" fill="currentColor" aria-hidden="true">
                    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                  </svg>
                </div>
                <span className="mt-1.5 text-[10px] font-bold text-[var(--text-primary)] tracking-wider uppercase">Donors</span>
                <span className="text-[9px] text-[var(--color-success)]">Eligible & ready</span>
              </div>

              {/* Bottom-left node — Requesters */}
              <div className="absolute bottom-6 left-6 sm:left-7 flex flex-col items-center">
                <div className="w-12 h-12 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center">
                  <svg viewBox="0 0 24 24" className="w-5 h-5 text-[var(--color-warning)]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8"  x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>
                <span className="mt-1.5 text-[10px] font-bold text-[var(--text-primary)] tracking-wider uppercase">Requesters</span>
                <span className="text-[9px] text-[var(--color-warning)]">Urgent & planned</span>
              </div>

              {/* Bottom-right node — Blood Banks */}
              <div className="absolute bottom-6 right-6 sm:right-7 flex flex-col items-center">
                <div className="w-12 h-12 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center">
                  <svg viewBox="0 0 24 24" className="w-5 h-5 text-[var(--color-info)]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 21h18" />
                    <path d="M5 21V7l7-4 7 4v14" />
                    <path d="M9 11h6" />
                    <path d="M12 8v6" />
                  </svg>
                </div>
                <span className="mt-1.5 text-[10px] font-bold text-[var(--text-primary)] tracking-wider uppercase">Blood banks</span>
                <span className="text-[9px] text-[var(--color-info)]">Verified centers</span>
              </div>

            </div>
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
