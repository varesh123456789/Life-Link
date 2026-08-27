export const StatsStrip = ({ stats, loading }) => {
  const metricItems = [
    {
      id: 'donors',
      label: 'Registered Donors',
      sublabel: 'Verified & active volunteers',
      value: stats.registered_donors,
      icon: (
        <svg className="w-5 h-5 text-[#E21A3A]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      id: 'fulfilled',
      label: 'Requests Fulfilled',
      sublabel: 'Completed life-saving donations',
      value: stats.requests_fulfilled,
      icon: (
        <svg className="w-5 h-5 text-[#22C55E]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
      ),
    },
    {
      id: 'requests',
      label: 'Blood Requests',
      sublabel: 'Coordinated across hospitals',
      value: stats.total_requests,
      icon: (
        <svg className="w-5 h-5 text-[#F59E0B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
      ),
    },
    {
      id: 'hospitals',
      label: 'Verified Hospitals',
      sublabel: 'Licensed medical facilities',
      value: stats.verified_hospitals,
      icon: (
        <svg className="w-5 h-5 text-[#E21A3A]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 9h6M12 6v6" />
        </svg>
      ),
    },
  ];

  return (
    <section id="stats" className="relative z-10 -mt-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
      <div className="bg-[#14171A]/90 backdrop-blur-xl rounded-2xl border border-white/10 shadow-2xl p-6 lg:p-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8 divide-y sm:divide-y-0 sm:divide-x divide-white/5">
          {metricItems.map((item, idx) => (
            <div
              key={item.id}
              className={`flex flex-col justify-between ${
                idx !== 0 ? 'pt-4 sm:pt-0 sm:pl-6' : ''
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#7F878F]">
                  {item.label}
                </span>
                <div className="p-1.5 rounded-lg bg-white/5 border border-white/5">
                  {item.icon}
                </div>
              </div>

              <div className="my-1">
                {loading ? (
                  <div className="h-9 w-24 bg-white/10 rounded-md animate-pulse" />
                ) : (
                  <div className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight homepage-heading flex items-baseline gap-1">
                    <span>{Number(item.value || 0).toLocaleString()}</span>
                  </div>
                )}
              </div>

              <p className="text-xs text-[#7F878F] font-normal mt-1">
                {item.sublabel}
              </p>
            </div>
          ))}
        </div>

        {/* Live aggregate status footer note */}
        <div className="mt-6 pt-4 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between text-[11px] text-[#7F878F] gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
            <span>Aggregate public totals verified via secure database RPC</span>
          </div>
          <div className="text-[#C8CDD2]/80">
            Real counts updated automatically across the community
          </div>
        </div>
      </div>
    </section>
  );
};
