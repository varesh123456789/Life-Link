export const TrustSection = () => {
  const trustPillars = [
    {
      id: 'verified',
      index: '01',
      title: 'Accredited blood center data',
      subtitle: 'Official directory records',
      description: 'Directory records include official licensing status, nodal officer listings, service timings, and component preparation capability markers.',
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      ),
    },
    {
      id: 'rls',
      index: '02',
      title: 'Protected access and RLS',
      subtitle: 'Postgres row-level security',
      description: 'Personal contact records and donation profiles are guarded by database-level Row Level Security policies, ensuring only authorized match participants access relevant data.',
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      ),
    },
    {
      id: 'privacy',
      index: '03',
      title: 'Private coordination',
      subtitle: 'Zero public scraping',
      description: 'Donor availability, personal phone numbers, and location details are never exposed to public scraping or search. Only direct matches share necessary coordinates.',
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v4M12 16h.01" />
        </svg>
      ),
    },
  ];

  return (
    <section id="trust" className="relative py-[clamp(4rem,5vw+2rem,7rem)] border-t border-[var(--border-subtle)]">
      <div className="max-w-content-fluid mx-auto">

        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-[clamp(1.75rem,2.5vw+0.75rem,2.75rem)] font-semibold text-[var(--text-primary)] tracking-tight mb-3">
            Clinical privacy and verification
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Safety, verification, and privacy are engineered into every layer of our database architecture and clinical workflows.
          </p>
        </div>

        {/* Unified 3-Column Specification Ledger */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
          {trustPillars.map((pillar) => (
            <div key={pillar.id} className="p-6 sm:p-8 space-y-4">
              <div className="flex items-center justify-between text-[var(--text-muted)]">
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  {pillar.icon}
                  <span className="text-xs font-medium">{pillar.subtitle}</span>
                </div>
                <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                  {pillar.index}
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="text-base sm:text-lg font-semibold text-[var(--text-primary)]">
                  {pillar.title}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  {pillar.description}
                </p>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
};
