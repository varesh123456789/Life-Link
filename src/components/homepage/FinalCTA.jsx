import { useHomeNav } from './useHomeNav';

export const FinalCTA = () => {
  const { isLoggedIn, handleDashboard, handleJoin, handleFindBlood } = useHomeNav();

  return (
    <section className="relative py-[clamp(4rem,5vw+2rem,7rem)] border-t border-[var(--border-subtle)]">
      <div className="max-w-content-fluid mx-auto">
        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-7 sm:p-12 lg:p-16 text-center shadow-[var(--card-shadow)]">

          {/* Badge */}
          <div className="inline-flex items-center gap-2 mb-5">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
            <span className="text-xs font-medium text-[var(--text-secondary)]">Community registration</span>
          </div>

          {/* Headline */}
          <h2 className="text-[clamp(1.75rem,2.5vw+0.75rem,2.75rem)] font-semibold text-[var(--text-primary)] tracking-tight mb-4">
            Be ready when it matters
          </h2>

          {/* Subtext */}
          <p className="text-base sm:text-lg lg:text-xl text-[var(--text-secondary)] max-w-2xl mx-auto mb-9 leading-relaxed font-normal">
            Give when you can. Ask when you need. Connect with over 6,500+ blood centers and voluntary community donors.
          </p>

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 max-w-md mx-auto">
            {isLoggedIn ? (
              <button
                type="button"
                onClick={handleDashboard}
                className="w-full sm:w-auto px-8 py-3.5 sm:py-4 rounded-md text-base font-bold bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors flex items-center justify-center gap-2 group cursor-pointer"
              >
                <span>Go to My Dashboard</span>
                <span className="group-hover:translate-x-1 transition-transform">→</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleJoin}
                  className="w-full sm:w-auto px-7 py-3.5 sm:py-4 rounded-md text-base font-bold bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer"
                >
                  Join LifeLink
                </button>

                <button
                  type="button"
                  onClick={handleFindBlood}
                  className="w-full sm:w-auto px-7 py-3.5 sm:py-4 rounded-md text-base font-semibold bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-medium)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-secondary)] transition-colors cursor-pointer"
                >
                  Find Blood
                </button>
              </>
            )}
          </div>

          {/* Footnote reassurance */}
          <div className="mt-8 text-xs text-[var(--text-muted)] flex items-center justify-center gap-4 flex-wrap">
            <span className="inline-flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5 text-[var(--color-success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              <span>Instant registration</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5 text-[var(--color-success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              <span>100% free and voluntary</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5 text-[var(--color-success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              <span>Protected privacy</span>
            </span>
          </div>

        </div>
      </div>
    </section>
  );
};
