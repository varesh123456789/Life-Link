export const TrustSection = () => {
  const trustPillars = [
    {
      id: 'verified',
      title: 'Verified Hospital Intake',
      subtitle: 'Super-Admin Authentication',
      description: 'Medical facilities undergo strict manual credential verification by platform administrators before they are cleared to post requests or receive donors.',
      icon: (
        <svg className="w-6 h-6 text-[#22C55E]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      ),
    },
    {
      id: 'rls',
      title: 'Protected Access & RLS',
      subtitle: 'Postgres Row-Level Security',
      description: 'Personal contact records and donation profiles are guarded by database-level Row Level Security policies, ensuring only authorized match participants access relevant data.',
      icon: (
        <svg className="w-6 h-6 text-[#E21A3A]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      ),
    },
    {
      id: 'privacy',
      title: 'Reliable, Private Coordination',
      subtitle: 'Zero Public Exposure',
      description: 'Donor availability, personal phone numbers, and location details are never exposed to public search or unauthenticated scraping. Only direct matches share coordinates.',
      icon: (
        <svg className="w-6 h-6 text-[#F59E0B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      ),
    },
  ];

  return (
    <section id="trust" className="py-24 bg-[#0D1013] relative overflow-hidden border-t border-white/5">
      {/* Background ambient lighting */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#C8102E]/5 rounded-full blur-[160px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#14171A] border border-white/10 text-xs font-bold uppercase tracking-wider text-[#E21A3A] mb-4">
            <span>Privacy & Security</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight homepage-heading mb-4">
            Because Blood Is Personal.
          </h2>
          <p className="text-base sm:text-lg text-[#C8CDD2] leading-relaxed">
            Safety, verification, and privacy are engineered into every layer of our database architecture and clinical workflows.
          </p>
        </div>

        {/* 3 Pillars Grid */}
        <div className="grid md:grid-cols-3 gap-8">
          {trustPillars.map((pillar) => (
            <div
              key={pillar.id}
              className="bg-[#14171A] rounded-3xl p-8 border border-white/10 hover:border-white/20 transition-all duration-300 flex flex-col justify-between shadow-xl"
            >
              <div>
                <div className="w-14 h-14 rounded-2xl bg-[#191D21] border border-white/10 flex items-center justify-center mb-6 shadow-inner">
                  {pillar.icon}
                </div>

                <div className="text-[10px] font-bold uppercase tracking-wider text-[#7F878F] mb-1">
                  {pillar.subtitle}
                </div>

                <h3 className="text-xl font-bold text-white mb-3 homepage-heading">
                  {pillar.title}
                </h3>

                <p className="text-xs sm:text-sm text-[#C8CDD2] leading-relaxed">
                  {pillar.description}
                </p>
              </div>

              <div className="mt-8 pt-4 border-t border-white/5 flex items-center gap-2 text-xs text-[#22C55E]">
                <span>✓</span>
                <span className="font-semibold">Verified Architecture</span>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
};
