export const SmartMatching = () => {
  const matchingCriteria = [
    {
      id: 'abo',
      title: 'ABO & Rh Compatibility',
      badge: 'Biological Precision',
      description: 'Matches exact red blood cell and plasma compatibility matrices (e.g., O- universal donor, AB+ universal recipient, and all Rh factor variants).',
      metric: '8 Blood Types Supported',
      icon: (
        <svg className="w-6 h-6 text-[#E21A3A]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
        </svg>
      ),
    },
    {
      id: 'geo',
      title: 'Geographic City Vicinity',
      badge: 'Proximity Routing',
      description: 'Filters matches based on designated hospital city centers to minimize transit latency and ensure swift arrival for urgent donations.',
      metric: 'Zero Cross-Region Latency',
      icon: (
        <svg className="w-6 h-6 text-[#22C55E]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      ),
    },
    {
      id: 'availability',
      title: 'Real-Time Availability & Cool-Down',
      badge: 'Safety Compliance',
      description: 'Automatically respects voluntary availability toggles and enforces standard medical cool-down intervals (90 days) since the last registered donation.',
      metric: 'Donor Health First',
      icon: (
        <svg className="w-6 h-6 text-[#F59E0B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      ),
    },
    {
      id: 'urgency',
      title: 'Clinical Urgency Prioritization',
      badge: 'Triage Protocol',
      description: 'Requests are categorized into Critical, Urgent, and Standard tiers, prioritizing immediate trauma and emergency surgery broadcast alerts.',
      metric: 'Multi-Tier Triage',
      icon: (
        <svg className="w-6 h-6 text-[#E21A3A]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      ),
    },
  ];

  return (
    <section className="py-24 bg-[#0D1013] relative overflow-hidden border-t border-white/5">
      {/* Glow accent */}
      <div className="absolute bottom-0 left-1/4 w-[500px] h-[500px] bg-[#C8102E]/5 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#14171A] border border-white/10 text-xs font-bold uppercase tracking-wider text-[#E21A3A] mb-4">
            <span>Deterministic Matching</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight homepage-heading mb-4">
            The Right Blood. The Right Connection.
          </h2>
          <p className="text-base sm:text-lg text-[#C8CDD2] leading-relaxed">
            Our platform applies medical compatibility matrices, geographic location, and donor readiness to connect matching parties reliably when minutes matter.
          </p>
        </div>

        {/* 4 Matching Criteria Cards */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {matchingCriteria.map((item) => (
            <div
              key={item.id}
              className="bg-[#14171A] rounded-2xl p-6 border border-white/10 hover:border-white/20 transition-all duration-200 flex flex-col justify-between shadow-lg"
            >
              <div>
                <div className="w-12 h-12 rounded-xl bg-[#191D21] border border-white/10 flex items-center justify-center mb-5 shadow-inner">
                  {item.icon}
                </div>

                <span className="text-[10px] font-bold uppercase tracking-wider text-[#7F878F] bg-[#191D21] px-2 py-0.5 rounded border border-white/5 inline-block mb-3">
                  {item.badge}
                </span>

                <h3 className="text-lg font-bold text-white mb-2.5 homepage-heading">
                  {item.title}
                </h3>

                <p className="text-xs text-[#C8CDD2] leading-relaxed mb-6">
                  {item.description}
                </p>
              </div>

              <div className="pt-4 border-t border-white/5 flex items-center justify-between text-xs">
                <span className="text-[#7F878F]">Standard:</span>
                <span className="font-semibold text-white">{item.metric}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Blood Group Matrix Summary */}
        <div className="mt-12 bg-[#14171A]/80 rounded-2xl border border-white/10 p-6 lg:p-8">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
            <div>
              <h4 className="text-base font-bold text-white mb-1">
                Universal & Type-Specific Compatibility
              </h4>
              <p className="text-xs text-[#7F878F]">
                LifeLink cross-references recipient blood types against compatible donor types during every request match.
              </p>
            </div>

            {/* Blood Type Badges */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'].map((type) => (
                <span
                  key={type}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono ${
                    type === 'O-'
                      ? 'bg-[#C8102E]/20 text-[#E21A3A] border border-[#C8102E]/40'
                      : 'bg-[#191D21] text-[#C8CDD2] border border-white/10'
                  }`}
                >
                  {type}
                </span>
              ))}
            </div>
          </div>
        </div>

      </div>
    </section>
  );
};
