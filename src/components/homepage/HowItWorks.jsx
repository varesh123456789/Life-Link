export const HowItWorks = () => {
  const steps = [
    {
      num: '01',
      title: 'A Need Appears',
      subtitle: 'Clinical or emergency requirement',
      description: 'A patient, family member, or hospital clinical staff identifies a requirement for compatible blood units.',
      tag: 'Initiation',
    },
    {
      num: '02',
      title: 'A Request Is Created',
      subtitle: 'Structured intake details',
      description: 'The requester specifies required blood group, hospital facility, units needed, and clinical urgency level.',
      tag: 'Broadcast',
    },
    {
      num: '03',
      title: 'LifeLink Finds Connections',
      subtitle: 'Compatibility matrix match',
      description: 'Our system filters available, eligible donors in the designated city based on strict ABO/Rh compatibility.',
      tag: 'Matching',
    },
    {
      num: '04',
      title: 'Donor or Hospital Responds',
      subtitle: 'Direct coordination',
      description: 'A compatible donor receives the match notification, accepts the request, and coordinates appointment logistics.',
      tag: 'Confirmation',
    },
    {
      num: '05',
      title: 'Connection Completed',
      subtitle: 'Life saved & verified',
      description: 'The donation is fulfilled at the verified hospital, closing the request lifecycle and updating donor history.',
      tag: 'Fulfillment',
    },
  ];

  return (
    <section id="how-it-works" className="py-24 bg-[#070708] relative overflow-hidden">
      {/* Subtle background red accent */}
      <div className="absolute top-1/3 -right-60 w-[500px] h-[500px] bg-[#C8102E]/5 rounded-full blur-[150px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#14171A] border border-white/10 text-xs font-bold uppercase tracking-wider text-[#E21A3A] mb-4">
            <span>5-Stage Lifecycle</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight homepage-heading mb-4">
            When Blood Is Needed.
          </h2>
          <p className="text-base sm:text-lg text-[#C8CDD2] leading-relaxed">
            From the moment an emergency is declared to the verified donation outcome, our structured workflow eliminates friction and saves precious time.
          </p>
        </div>

        {/* Desktop Horizontal / Mobile Vertical Timeline */}
        <div className="relative">
          
          {/* Horizontal Connecting Line (Desktop) */}
          <div className="hidden lg:block absolute top-1/2 left-8 right-8 -translate-y-6 h-0.5 bg-gradient-to-r from-[#C8102E]/20 via-[#E21A3A]/40 to-[#22C55E]/30 z-0" />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 relative z-10">
            {steps.map((step, idx) => (
              <div
                key={step.num}
                className="group bg-[#14171A] rounded-2xl p-6 border border-white/10 hover:border-[#E21A3A]/50 transition-all duration-300 flex flex-col justify-between shadow-xl hover:-translate-y-1 relative"
              >
                {/* Step Number Badge */}
                <div className="flex items-center justify-between mb-4">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#191D21] to-[#0D1013] border border-white/15 flex items-center justify-center text-sm font-black text-white group-hover:border-[#E21A3A] transition-colors shadow-inner">
                    {step.num}
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#7F878F] bg-[#191D21] px-2 py-0.5 rounded border border-white/5">
                    {step.tag}
                  </span>
                </div>

                {/* Step Body */}
                <div className="flex-1">
                  <h3 className="text-base font-bold text-white mb-1 homepage-heading group-hover:text-[#E21A3A] transition-colors">
                    {step.title}
                  </h3>
                  <div className="text-xs font-semibold text-[#7F878F] mb-3">
                    {step.subtitle}
                  </div>
                  <p className="text-xs text-[#C8CDD2] leading-relaxed">
                    {step.description}
                  </p>
                </div>

                {/* Bottom Step Indicator */}
                <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-[11px] text-[#7F878F]">
                  <span>Stage {idx + 1} of 5</span>
                  <span className="text-[#22C55E]">●</span>
                </div>
              </div>
            ))}
          </div>

        </div>

      </div>
    </section>
  );
};
