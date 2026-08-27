import { useHomeNav } from './useHomeNav';

export const Hero = () => {
  const { isLoggedIn, handleDashboard, handleFindBlood, handleBecomeDonor } = useHomeNav();

  const handleScrollDown = () => {
    const target = document.querySelector('#stats') || document.querySelector('#features');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section id="hero" className="relative min-h-[92vh] pt-28 pb-16 lg:pt-36 lg:pb-24 flex flex-col justify-center overflow-hidden">
      {/* Background ambient lighting effects */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[550px] bg-[#C8102E]/15 rounded-full blur-[120px] pointer-events-none -z-10 animate-glow-pulse" />
      <div className="absolute bottom-10 right-10 w-[300px] h-[300px] bg-[#E21A3A]/10 rounded-full blur-[90px] pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          
          {/* Left Column: Hero Copy & Actions */}
          <div className="lg:col-span-7 text-center lg:text-left">
            {/* Eyebrow badge */}
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#14171A] border border-white/10 shadow-sm mb-6">
              <span className="w-2 h-2 rounded-full bg-[#E21A3A] animate-ping" />
              <span className="text-xs font-bold tracking-widest uppercase text-[#C8CDD2]">
                CONNECTED BY BLOOD
              </span>
            </div>

            {/* Main Headline */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-[1.12] homepage-heading mb-6">
              Every Drop{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#E21A3A] to-[#C8102E] home-text-glow">
                Has a Destination.
              </span>
            </h1>

            {/* Subtext */}
            <p className="text-lg sm:text-xl text-[#C8CDD2] max-w-2xl mx-auto lg:mx-0 font-normal leading-relaxed mb-8">
              One connected platform for people who give blood, people who need it, and hospitals that make the connection possible.
            </p>

            {/* CTA Button Group */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 mb-10">
              {isLoggedIn ? (
                <button
                  onClick={handleDashboard}
                  className="w-full sm:w-auto px-9 py-4 rounded-xl text-base font-bold bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white hover:brightness-110 shadow-lg shadow-[#C8102E]/30 transition-all transform hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-[#E21A3A] focus:ring-offset-2 focus:ring-offset-[#070708] flex items-center justify-center gap-2 group"
                >
                  <span>Go to My Dashboard</span>
                  <span className="group-hover:translate-x-1 transition-transform">→</span>
                </button>
              ) : (
                <>
                  <button
                    onClick={handleFindBlood}
                    className="w-full sm:w-auto px-8 py-4 rounded-xl text-base font-bold bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white hover:brightness-110 shadow-lg shadow-[#C8102E]/30 transition-all transform hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-[#E21A3A] focus:ring-offset-2 focus:ring-offset-[#070708]"
                  >
                    Find Blood
                  </button>

                  <button
                    onClick={handleBecomeDonor}
                    className="w-full sm:w-auto px-8 py-4 rounded-xl text-base font-semibold bg-[#14171A] text-white hover:bg-[#191D21] border border-white/15 hover:border-[#C8102E]/50 transition-all transform hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-white/20"
                  >
                    Become a Donor
                  </button>
                </>
              )}
            </div>

            {/* Trust Micro-Badges */}
            <div className="pt-6 border-t border-white/10 flex flex-wrap items-center justify-center lg:justify-start gap-6 text-xs text-[#7F878F]">
              <div className="flex items-center gap-2">
                <svg className="w-4 h-4 text-[#22C55E]" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                <span>Verified Hospital Matching</span>
              </div>
              <div className="flex items-center gap-2">
                <svg className="w-4 h-4 text-[#22C55E]" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                <span>Direct Clinical Coordination</span>
              </div>
              <div className="flex items-center gap-2">
                <svg className="w-4 h-4 text-[#22C55E]" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                <span>Privacy-Protected Network</span>
              </div>
            </div>
          </div>

          {/* Right Column: Original Network Visualization Graphic */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="relative w-full max-w-[420px] aspect-square rounded-3xl bg-[#0D1013]/80 p-6 border border-white/10 shadow-2xl home-red-glow-ambient flex items-center justify-center">
              
              {/* Radial background rings */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-72 h-72 rounded-full border border-white/5 animate-pulse-ring" />
                <div className="w-56 h-56 rounded-full border border-[#C8102E]/20" />
                <div className="w-36 h-36 rounded-full border border-white/10" />
              </div>

              {/* Network SVG lines & nodes */}
              <svg className="w-full h-full" viewBox="0 0 400 400" fill="none">
                {/* Connecting Lines with animated dashes */}
                {/* Hub (200, 200) to Donor (90, 110) */}
                <line x1="200" y1="200" x2="90" y2="110" stroke="rgba(200, 16, 46, 0.4)" strokeWidth="2" strokeDasharray="5 5" className="animate-dash-flow" />
                
                {/* Hub (200, 200) to Requester (310, 110) */}
                <line x1="200" y1="200" x2="310" y2="110" stroke="rgba(226, 26, 58, 0.4)" strokeWidth="2" strokeDasharray="5 5" className="animate-dash-flow" />

                {/* Hub (200, 200) to Hospital (200, 310) */}
                <line x1="200" y1="200" x2="200" y2="310" stroke="rgba(34, 197, 94, 0.4)" strokeWidth="2" strokeDasharray="5 5" className="animate-dash-flow" />

                {/* Inter-node subtle arcs */}
                <path d="M90 110 Q200 60 310 110" stroke="rgba(255, 255, 255, 0.08)" strokeWidth="1.5" strokeDasharray="3 3" />
                <path d="M90 110 Q120 250 200 310" stroke="rgba(255, 255, 255, 0.08)" strokeWidth="1.5" strokeDasharray="3 3" />
                <path d="M310 110 Q280 250 200 310" stroke="rgba(255, 255, 255, 0.08)" strokeWidth="1.5" strokeDasharray="3 3" />
              </svg>

              {/* Central LifeLink Hub Node */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#E21A3A] to-[#990B22] p-1 shadow-xl shadow-[#C8102E]/40 flex flex-col items-center justify-center text-center group cursor-default transition-transform hover:scale-105">
                  <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center mb-1">
                    <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-white" stroke="currentColor" strokeWidth="2.5">
                      <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" fill="white" />
                    </svg>
                  </div>
                  <span className="text-[11px] font-black tracking-wider text-white uppercase">
                    LifeLink
                  </span>
                </div>
                <span className="mt-2 text-[10px] font-semibold text-[#E21A3A] tracking-wider uppercase bg-[#14171A] px-2 py-0.5 rounded border border-[#C8102E]/30">
                  Core Network
                </span>
              </div>

              {/* Node 1: DONORS (Top Left) */}
              <div className="absolute top-7 left-6 sm:left-8 flex flex-col items-center">
                <div className="w-14 h-14 rounded-2xl bg-[#191D21] border border-white/15 p-2 shadow-lg flex flex-col items-center justify-center group hover:border-[#E21A3A]/60 transition-colors">
                  <span className="text-xl">❤️</span>
                </div>
                <div className="mt-1.5 text-center">
                  <div className="text-xs font-bold text-white tracking-wide">DONORS</div>
                  <div className="text-[9px] text-[#22C55E] font-medium">Eligible & Ready</div>
                </div>
              </div>

              {/* Node 2: REQUESTERS (Top Right) */}
              <div className="absolute top-7 right-6 sm:right-8 flex flex-col items-center">
                <div className="w-14 h-14 rounded-2xl bg-[#191D21] border border-white/15 p-2 shadow-lg flex flex-col items-center justify-center group hover:border-[#E21A3A]/60 transition-colors">
                  <span className="text-xl">🆘</span>
                </div>
                <div className="mt-1.5 text-center">
                  <div className="text-xs font-bold text-white tracking-wide">REQUESTERS</div>
                  <div className="text-[9px] text-[#F59E0B] font-medium">Urgent & Planned</div>
                </div>
              </div>

              {/* Node 3: HOSPITALS (Bottom Center) */}
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center">
                <div className="w-14 h-14 rounded-2xl bg-[#191D21] border border-white/15 p-2 shadow-lg flex flex-col items-center justify-center group hover:border-[#22C55E]/60 transition-colors">
                  <span className="text-xl">🏥</span>
                </div>
                <div className="mt-1.5 text-center">
                  <div className="text-xs font-bold text-white tracking-wide">HOSPITALS</div>
                  <div className="text-[9px] text-[#22C55E] font-medium">Verified Centers</div>
                </div>
              </div>

              {/* Subtle status tag */}
              <div className="absolute bottom-2 right-3 text-[9px] text-[#7F878F] font-mono">
                NET_ID: #LL-SYNC
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* Hero Footer: Scroll to explore */}
      <div className="mt-12 flex justify-center">
        <button
          onClick={handleScrollDown}
          className="group flex flex-col items-center gap-2 text-xs font-medium text-[#7F878F] hover:text-white transition-colors focus:outline-none"
          aria-label="Scroll to explore"
        >
          <span>Scroll to explore</span>
          <div className="w-6 h-10 rounded-full border border-white/20 flex items-start justify-center p-1 group-hover:border-[#E21A3A] transition-colors">
            <div className="w-1.5 h-2 bg-[#E21A3A] rounded-full animate-bounce mt-1" />
          </div>
        </button>
      </div>
    </section>
  );
};
