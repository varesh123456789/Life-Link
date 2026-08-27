export const ImpactSection = ({ stats, loading }) => {
  const impactCards = [
    {
      id: 'donors',
      label: 'Registered Donors',
      value: stats.registered_donors,
      subtext: 'Volunteers pledged to answer urgent calls',
      color: 'from-[#E21A3A] to-[#990B22]',
      border: 'border-[#E21A3A]/40',
      badge: 'Community',
    },
    {
      id: 'fulfilled',
      label: 'Lives Impacted & Fulfilled',
      value: stats.requests_fulfilled,
      subtext: 'Completed life-saving blood transfers',
      color: 'from-[#22C55E] to-[#15803D]',
      border: 'border-[#22C55E]/40',
      badge: 'Outcomes',
    },
    {
      id: 'requests',
      label: 'Total Requests Handled',
      value: stats.total_requests,
      subtext: 'Emergency and scheduled requirements processed',
      color: 'from-[#F59E0B] to-[#B45309]',
      border: 'border-[#F59E0B]/40',
      badge: 'Network Activity',
    },
    {
      id: 'hospitals',
      label: 'Verified Hospital Centers',
      value: stats.verified_hospitals,
      subtext: 'Clinical facilities partnered for safe collection',
      color: 'from-[#C8102E] to-[#7F1D1D]',
      border: 'border-[#C8102E]/40',
      badge: 'Institutions',
    },
  ];

  return (
    <section id="impact" className="py-24 bg-[#070708] relative overflow-hidden">
      {/* Ambient background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] bg-[#C8102E]/10 rounded-full blur-[170px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#14171A] border border-white/10 text-xs font-bold uppercase tracking-wider text-[#E21A3A] mb-4">
            <span>Community Footprint</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight homepage-heading mb-4">
            Every Number Has a Person Behind It.
          </h2>
          <p className="text-base sm:text-lg text-[#C8CDD2] leading-relaxed">
            Behind every aggregate counter is a recovered patient, a relieved family, and a selfless voluntary donor who answered the call.
          </p>
        </div>

        {/* 4 Ambient Impact Cards */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {impactCards.map((card) => (
            <div
              key={card.id}
              className={`bg-[#0D1013] rounded-3xl p-8 border ${card.border} shadow-2xl relative overflow-hidden flex flex-col justify-between group hover:-translate-y-1.5 transition-all duration-300`}
            >
              {/* Subtle gradient corner flare */}
              <div className={`absolute top-0 right-0 w-28 h-28 bg-gradient-to-bl ${card.color} opacity-10 rounded-bl-full pointer-events-none group-hover:opacity-20 transition-opacity`} />

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#7F878F] bg-[#14171A] px-2.5 py-1 rounded border border-white/5 inline-block mb-4">
                  {card.badge}
                </span>

                <div className="text-4xl sm:text-5xl font-extrabold text-white homepage-heading tracking-tight mb-2">
                  {loading ? (
                    <div className="h-12 w-28 bg-white/10 rounded-lg animate-pulse" />
                  ) : (
                    <span>{Number(card.value || 0).toLocaleString()}</span>
                  )}
                </div>

                <div className="text-sm font-bold text-white mb-2">
                  {card.label}
                </div>

                <p className="text-xs text-[#7F878F] leading-relaxed">
                  {card.subtext}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-white/5 flex items-center justify-between text-[11px] text-[#7F878F]">
                <span>Status: Active</span>
                <span className="text-[#22C55E] font-medium">● Verified</span>
              </div>
            </div>
          ))}
        </div>

        {/* Impact Quote / Ethos Box */}
        <div className="mt-14 bg-[#14171A] rounded-3xl border border-white/10 p-8 lg:p-10 text-center max-w-3xl mx-auto shadow-xl">
          <div className="text-2xl mb-3">🩸</div>
          <blockquote className="text-base sm:text-lg font-medium text-white italic mb-4 leading-relaxed">
            "To the world you may be one person, but to one person you may be the world. One blood donation can save up to three lives."
          </blockquote>
          <div className="text-xs font-semibold text-[#7F878F] uppercase tracking-wider">
            LifeLink Community Principle
          </div>
        </div>

      </div>
    </section>
  );
};
