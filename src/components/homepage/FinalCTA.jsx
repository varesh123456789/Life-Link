import { useHomeNav } from './useHomeNav';

export const FinalCTA = () => {
  const { isLoggedIn, handleDashboard, handleJoin, handleFindBlood } = useHomeNav();

  return (
    <section className="py-24 bg-[#070708] relative overflow-hidden">
      {/* Background glow flares */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-[#C8102E]/20 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="bg-gradient-to-br from-[#14171A] to-[#0D1013] rounded-3xl border border-[#C8102E]/30 p-8 sm:p-12 lg:p-16 text-center shadow-2xl relative overflow-hidden">
          
          {/* Subtle decorative concentric rings */}
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full border border-white/5 pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full border border-[#C8102E]/10 pointer-events-none" />

          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#191D21] border border-white/10 text-xs font-bold uppercase tracking-wider text-[#E21A3A] mb-6">
            <span className="w-2 h-2 rounded-full bg-[#E21A3A] animate-ping" />
            <span>Join the Life-Saving Community</span>
          </div>

          {/* Headline */}
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight homepage-heading mb-4">
            Be Ready When It Matters.
          </h2>

          {/* Subtext */}
          <p className="text-lg sm:text-xl text-[#C8CDD2] max-w-2xl mx-auto mb-10 leading-relaxed font-normal">
            Give when you can. Ask when you need. Join a verified network built on speed, trust, and human compassion.
          </p>

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 max-w-md mx-auto">
            {isLoggedIn ? (
              <button
                onClick={handleDashboard}
                className="w-full sm:w-auto px-9 py-4 rounded-xl text-base font-bold bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white hover:brightness-110 shadow-lg shadow-[#C8102E]/40 transition-all transform hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-[#E21A3A] flex items-center justify-center gap-2 group"
              >
                <span>Go to My Dashboard</span>
                <span className="group-hover:translate-x-1 transition-transform">→</span>
              </button>
            ) : (
              <>
                <button
                  onClick={handleJoin}
                  className="w-full sm:w-auto px-8 py-4 rounded-xl text-base font-bold bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white hover:brightness-110 shadow-lg shadow-[#C8102E]/40 transition-all transform hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-[#E21A3A]"
                >
                  Join LifeLink
                </button>

                <button
                  onClick={handleFindBlood}
                  className="w-full sm:w-auto px-8 py-4 rounded-xl text-base font-semibold bg-[#191D21] text-white hover:bg-[#20252A] border border-white/15 hover:border-[#C8102E]/50 transition-all transform hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-white/20"
                >
                  Find Blood
                </button>
              </>
            )}
          </div>

          {/* Footnote reassurance */}
          <div className="mt-8 text-xs text-[#7F878F] flex items-center justify-center gap-4 flex-wrap">
            <span>✓ Instant registration</span>
            <span>✓ 100% Free & Voluntary</span>
            <span>✓ Protected Privacy</span>
          </div>

        </div>
      </div>
    </section>
  );
};
