export const HospitalNetwork = ({ stats }) => {
  const hospitalFeatures = [
    {
      title: 'Institutional Verification by Super-Admins',
      description: 'Every hospital administrator account is vetted against state medical license numbers and physical institution credentials before receiving match clearance.',
      badge: 'Rigorous Verification',
    },
    {
      title: 'Clinical Blood Request Management',
      description: 'Hospital staff can directly create, track, and manage incoming donor admissions for surgical, ICU, and trauma department requirements.',
      badge: 'Clinical Coordination',
    },
    {
      title: 'Direct Donor Admission & Outcome Tracking',
      description: 'When a matching donor arrives, hospital staff confirm fulfillment directly in the system to verify successful outcomes and update records.',
      badge: 'Verified Outcomes',
    },
  ];

  return (
    <section className="py-24 bg-[#070708] relative overflow-hidden">
      {/* Background glow */}
      <div className="absolute top-1/2 right-10 w-[500px] h-[500px] bg-[#C8102E]/5 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#14171A] border border-white/10 text-xs font-bold uppercase tracking-wider text-[#E21A3A] mb-4">
            <span>Healthcare Infrastructure</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight homepage-heading mb-4">
            Hospitals at the Heart of the Network.
          </h2>
          <p className="text-base sm:text-lg text-[#C8CDD2] leading-relaxed">
            Partnering with authorized healthcare facilities to maintain safety protocols, verify clinical standards, and execute life-saving blood transfers.
          </p>
        </div>

        {/* Feature Grid & Hospital Showcase Card */}
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          
          {/* Left Column: 3 Pillars */}
          <div className="lg:col-span-7 space-y-6">
            {hospitalFeatures.map((feat, idx) => (
              <div
                key={idx}
                className="bg-[#0D1013] rounded-2xl p-6 sm:p-8 border border-white/10 hover:border-white/20 transition-all shadow-lg flex flex-col sm:flex-row gap-5 items-start"
              >
                <div className="w-12 h-12 rounded-xl bg-[#14171A] border border-white/10 flex items-center justify-center flex-shrink-0 text-xl shadow-inner">
                  🏥
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#22C55E] bg-[#14171A] px-2 py-0.5 rounded border border-white/5">
                      {feat.badge}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2 homepage-heading">
                    {feat.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#C8CDD2] leading-relaxed">
                    {feat.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Right Column: Hospital Network Stats & Intake Card */}
          <div className="lg:col-span-5">
            <div className="bg-[#14171A] rounded-3xl border border-white/10 p-8 shadow-2xl relative overflow-hidden">
              <div className="flex items-center justify-between mb-6">
                <span className="text-xs font-bold uppercase tracking-wider text-[#7F878F]">
                  Clinical Operations
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] animate-pulse" />
              </div>

              <div className="text-4xl font-extrabold text-white homepage-heading mb-1">
                {stats.verified_hospitals}
              </div>
              <div className="text-sm font-semibold text-[#E21A3A] mb-6">
                Verified Medical Centers Onboarded
              </div>

              <p className="text-xs text-[#C8CDD2] leading-relaxed mb-6">
                Hospital admins are granted dedicated operational portals with strict audit tracking, emergency patient intake coordination, and donor reception management.
              </p>

              {/* Protocol Checklist */}
              <div className="space-y-2.5 pt-6 border-t border-white/10 text-xs text-[#C8CDD2]">
                <div className="flex items-center gap-2">
                  <span className="text-[#22C55E] font-bold">✓</span>
                  <span>License ID & Institutional Verification</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[#22C55E] font-bold">✓</span>
                  <span>Real-time Donor Match Routing</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[#22C55E] font-bold">✓</span>
                  <span>Super-Admin Audit Oversight</span>
                </div>
              </div>
            </div>
          </div>

        </div>

      </div>
    </section>
  );
};
